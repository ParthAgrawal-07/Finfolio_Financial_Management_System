# Architecture and design decisions

FinFolio has three services and two data stores. This page explains how they fit together and why each important choice was made. The database schema has its own page: [DATABASE.md](DATABASE.md).

## System overview

```mermaid
flowchart LR
    browser["Browser<br/>React + Vite SPA"]
    subgraph edge["frontend container"]
        nginx["nginx<br/>static files + /api proxy"]
    end
    subgraph api["backend container"]
        gateway["API gateway<br/>Express 5 + TypeScript"]
    end
    subgraph an["analytics container"]
        analytics["Analytics service<br/>FastAPI + asyncpg"]
    end
    pg[("PostgreSQL 16<br/>schema, triggers, views")]
    redis[("Redis 7<br/>read-through cache")]

    browser -->|HTTPS| nginx
    nginx -->|/api/*| gateway
    gateway -->|"read/write (pg pool)"| pg
    gateway -->|"cache (fail-open)"| redis
    gateway -->|"/analytics/* (timeout)"| analytics
    analytics -->|read-only sessions| pg
    analytics -->|"cache (fail-open)"| redis
```

Only the frontend container publishes a port. PostgreSQL, Redis, the gateway and the analytics service sit on the internal Compose network.

### Request flow

1. The browser loads the SPA from nginx and calls `/api/v1/...` on the same origin, so no CORS is needed in production.
2. nginx forwards `/api/` to the gateway.
3. The gateway checks the JWT, applies the access policy, and either answers from PostgreSQL (optionally through Redis) or forwards analytics calls to the analytics service.
4. The analytics service runs window-function queries on read-only connections and returns JSON with exact decimal strings.

## Codebase layout

```
backend/src
├── app.ts                 # createApp(deps): builds the Express app; no globals, easy to test
├── server.ts              # reads config, opens pool/cache, starts listening, shuts down cleanly
├── config/env.ts          # zod-validated environment, read once at startup
├── auth/                  # JWT issue/verify, authenticate middleware, AccessPolicy
├── db/                    # pg pool, withTransaction helper
├── cache/                 # Cache interface, RedisCache (fail-open), NoopCache
├── lib/                   # typed errors, logger, money helpers, zod parse helper
└── modules/<feature>/     # routes → service → repository per feature
```

Each feature module keeps its HTTP layer (`*.routes.ts`), business rules (`*.service.ts`) and SQL (`*.repository.ts`) apart. Routes parse and authorise; services decide; repositories only talk to the database.

## Decision records

Each record states the decision, the reason, and what it costs.

### 1. One gateway in front of everything

**Decision.** The browser talks only to the Express gateway. The analytics service is not exposed; the gateway proxies `/api/v1/analytics/*` to it.

**Why.** Authentication, access control, rate limiting, request ids and error formatting live in one place. The original project let the browser call FastAPI directly with no auth, so anyone could read any user's P&L.

**Cost.** One extra network hop for analytics calls. The gateway applies a timeout (`ANALYTICS_TIMEOUT_MS`) and returns `502`/`504` with a clear error code instead of hanging.

### 2. Money is a decimal string, never a float

**Decision.** PostgreSQL stores money as `NUMERIC(18,2)`. Both services send it to the client as a string such as `"125000.50"`. The gateway validates input amounts as strings with at most two decimals, and the frontend converts to `number` only for display.

**Why.** `0.1 + 0.2 !== 0.3` in binary floating point. The original API cast every amount to `FLOAT`, so balances could drift by fractions of a paisa and comparisons could fail. The `pg` driver already returns `NUMERIC` as a string, and Python's `Decimal` is formatted with `format(value, "f")`, so no value is ever rounded on the way out.

**Cost.** Clients have to parse strings. That is the usual convention for financial APIs.

### 3. The database enforces the rules

**Decision.** Balances move only through a trigger on the append-only ledger; overdrafts are a `CHECK`; roles are composite foreign keys. See [DATABASE.md](DATABASE.md).

**Why.** Application checks can be skipped by a new endpoint, a script or a bug. Constraints can't. It also removes a race: the trigger's row lock serialises two withdrawals on one account, so there's no read-check-write window.

**Cost.** Some business logic is in SQL, which needs SQL tests. The backend test suite runs against a real PostgreSQL built from the same files Docker uses.

### 4. Idempotent money movement

**Decision.** `POST /api/v1/accounts/:id/transactions` accepts an `Idempotency-Key` header. The key is stored in `idempotency_key` in the same transaction as the posting. A repeat with the same key returns the original response with `Idempotent-Replayed: true`. The same key with a different body gets `409 IDEMPOTENCY_KEY_REUSED`.

**Why.** Networks fail after the server commits but before the client hears back. Without a key, the client's retry would move the money twice.

**Cost.** One small table and one extra insert per posting.

### 5. Keyset pagination for transaction history

**Decision.** `GET /users/:id/transactions?limit=20&cursor=...` orders by `(created_at DESC, transaction_id DESC)` and returns an opaque `next_cursor`.

**Why.** `OFFSET` gets slower the deeper you page and skips or repeats rows when new transactions arrive between pages. A keyset cursor uses the index and stays stable.

**Cost.** No "jump to page 37". A transaction feed doesn't need it.

### 6. Access control: owner or assigned advisor, read-only for advisors

**Decision.** `AccessPolicy` is the single answer to "may this user read that user's data?". A client may read their own data. An advisor may also read clients listed for them in `advisory_assignment`. Only the account owner can post a transaction.

**Why.** One policy object means every route asks the question the same way, and the tests cover it once per resource.

**403 or 404.** Reading another user's resource returns `403`, because user ids are not secret inside the firm. Posting to an account you don't own returns `404`, because that path takes an account id, and confirming that an account exists would leak information.

### 7. JWT in `sessionStorage`

**Decision.** Login returns a short-lived HS256 token (1 hour, issuer and audience checked). The SPA keeps it in `sessionStorage` and sends it as a bearer token. A `401` from any call logs the user out.

**Why.** It needs no cookie or CSRF machinery for a single-origin SPA, and the token is gone when the tab closes. Passwords are bcrypt-hashed. Login compares against a dummy hash for unknown emails, so response time doesn't reveal which emails exist, and it is rate limited per IP.

**Cost.** A token in JavaScript-readable storage is exposed if the page ever has an XSS bug. The mitigations are React's escaping, `helmet`'s security headers and the short lifetime. Moving to an `HttpOnly` cookie with refresh-token rotation is listed under future work.

### 8. Cache that can't take the app down

**Decision.** Portfolio and market reads go through a read-through Redis cache with a TTL. The client has no offline queue, so while Redis is down a command fails at once instead of waiting, and any Redis error is logged and treated as a miss. Without `REDIS_URL` the gateway uses a no-op cache. Responses say `X-Cache: HIT` or `MISS`.

**Why.** The cache is an optimisation. A Redis outage should make the app slower, not broken.

**Cost.** Data can be up to one TTL old (60 seconds by default). Market data and valuations tolerate that; the ledger and balances are never cached.

### 9. Read-only analytics sessions

**Decision.** The analytics service opens its asyncpg pool with `default_transaction_read_only = on`, a `statement_timeout` (5 seconds by default) and UTC time.

**Why.** It only needs to read. If a query bug or injection ever reached it, PostgreSQL would refuse writes, and a runaway query can't hold a connection forever.

**Cost.** None in practice. A separate read-only database role would be stricter still.

### 10. One definition of "what is a holding worth"

**Decision.** Valuation logic lives in the `holding_valuation` and `latest_market_price` views. The gateway's portfolio endpoint and the analytics P&L summary both read them.

**Why.** In the original project the two services calculated P&L differently and could disagree on the same screen.

### 11. Configuration fails fast

**Decision.** Both services validate their environment at startup (zod in Node, pydantic-settings in Python). `docker compose` refuses to start without `POSTGRES_PASSWORD`, `REDIS_PASSWORD` and `JWT_SECRET`, and the gateway rejects a `JWT_SECRET` shorter than 32 characters.

**Why.** The original Compose file shipped a default database password. A missing setting should stop the deploy, not show up as an error on the first request.

### 12. Observability basics

Every request gets an `X-Request-Id` (reused if the caller sends one) that appears in the structured `pino` logs. Errors return one JSON shape, `{ "error": { "code", "message", "details?", "request_id" } }`, and unexpected errors never leak stack traces. `/health` reports that the process is up; `/ready` also checks PostgreSQL, so an orchestrator can hold traffic until the database is reachable.

## Testing strategy

| Layer | Tool | What it covers |
| --- | --- | --- |
| Database | CI job | Schema and seed apply cleanly; `analysis.sql` runs; the committed seed matches its generator |
| Gateway | Vitest + Supertest on a real PostgreSQL | Login, token checks, access policy per resource, ledger posting, overdraft, idempotency replay and reuse, pagination, analytics proxy errors, cache fail-open, money parsing |
| Analytics | pytest + httpx on a real PostgreSQL | Each endpoint, decimal formatting, unknown user `404`, input validation, health and readiness |
| Frontend | ESLint + `tsc` + production build | Type safety of the API layer and components |

## Future work

- Derive holdings from trade executions, or update both in one transaction, so positions can't drift from trades.
- Move the token to an `HttpOnly`, `SameSite=Strict` cookie with refresh-token rotation and server-side revocation.
- Point the analytics service at a read replica under its own read-only role.
- Partition `market_price` by date once history grows.
- Add Playwright end-to-end tests and OpenAPI documentation for the gateway.
