# FinFolio

[![CI](https://github.com/ParthAgrawal-07/Finfolio_Financial_Management_System/actions/workflows/ci.yml/badge.svg)](https://github.com/ParthAgrawal-07/Finfolio_Financial_Management_System/actions/workflows/ci.yml)
![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-336791?logo=postgresql&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Express%205-3178C6?logo=typescript&logoColor=white)
![Python](https://img.shields.io/badge/Python-FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)

FinFolio is a wealth management platform for clients and their financial advisors. Clients see their portfolio, cash accounts, fixed deposits and transaction history. Advisors see the same views for the clients assigned to them, read-only. Both get market data and company analytics for 15 NSE-listed companies.

It started as an IT214 Database Management Systems project and has been rebuilt as a production-style full-stack application. The focus is correctness: money is exact, the database enforces the business rules, every endpoint is behind authentication and an access policy, and the whole stack is tested against a real PostgreSQL in CI.

## Highlights

- **A database that protects itself.** An append-only cash ledger moves balances through a trigger, a `CHECK` makes overdrafts impossible even under concurrent withdrawals, and composite foreign keys stop a client from being recorded as an advisor. [Design notes](docs/DATABASE.md)
- **Exact money end to end.** `NUMERIC` in PostgreSQL, decimal strings over the wire, no floating point until a number is drawn on screen.
- **Safe retries.** Posting a deposit or withdrawal accepts an `Idempotency-Key`, so a retried request never moves money twice.
- **Authentication and access control.** bcrypt passwords, short-lived JWTs, rate-limited login, and one access policy: clients read their own data, advisors also read their assigned clients' data, and only owners move money.
- **Two services, one source of truth.** A TypeScript API gateway and a Python analytics service share the same SQL views for valuation, so they can't disagree about what a holding is worth.
- **Built to degrade gracefully.** Redis caching fails open, the analytics proxy has a timeout, and both services validate their configuration at startup.
- **Tested and automated.** 69 backend tests and 11 analytics tests run against a real database; CI also lints, type-checks, builds the frontend and the Docker images, and checks the seed data.

## Architecture

```mermaid
flowchart LR
    browser["Browser<br/>React SPA"] -->|"/ and /api/*"| nginx["nginx<br/>(frontend container)"]
    nginx -->|"/api/*"| gateway["API gateway<br/>Express 5 + TypeScript"]
    gateway --> pg[("PostgreSQL 16")]
    gateway -. "fail-open cache" .-> redis[("Redis 7")]
    gateway -->|"/analytics/*"| analytics["Analytics service<br/>FastAPI + asyncpg"]
    analytics -->|"read-only sessions"| pg
    analytics -. "fail-open cache" .-> redis
```

Only nginx is published to the host. The gateway is the single entry point: it authenticates every request, applies the access policy, and proxies analytics calls to the internal FastAPI service.

The twelve design decisions behind this, each with its reason and trade-off, are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data model

```mermaid
erDiagram
    app_user ||--o{ account : owns
    app_user ||--o{ portfolio : owns
    app_user ||--o{ advisory_assignment : "advisor / client"
    advisory_assignment ||--o{ advisor_review : reviewed
    account ||--o{ cash_transaction : "append-only ledger"
    account ||--o{ trade_order : places
    trade_order ||--o{ trade_execution : "fills"
    portfolio ||--o{ portfolio_holding : contains
    security ||--o{ portfolio_holding : "held as"
    security ||--o{ market_price : "daily OHLC"
    company ||--o{ security : issues
    company ||--o{ financial_result : "quarterly"
    company ||--o{ company_sector : "sectors"
    analyst ||--o{ analyst_report : writes
    security ||--o{ analyst_report : rated
```

22 tables, 15 domains, 17 indexes, 2 triggers and 2 shared views. [docs/DATABASE.md](docs/DATABASE.md) lists every change from the original coursework schema and why it was made.

## Tech stack

| Layer | Technology |
| --- | --- |
| Database | PostgreSQL 16: domains, CHECK constraints, triggers, window-function views |
| API gateway | Node.js 22, Express 5, TypeScript, zod, pg, ioredis, jsonwebtoken, bcryptjs, pino, helmet |
| Analytics | Python 3.13, FastAPI, asyncpg, pydantic-settings, redis-py |
| Frontend | React 18, Vite 5, Tailwind CSS, Recharts, served by nginx |
| Cache | Redis 7 (optional; everything works without it) |
| Quality | Vitest + Supertest, pytest + httpx, ESLint 9, Ruff, GitHub Actions |
| Delivery | Multi-stage Dockerfiles with non-root users and health checks, Docker Compose |

## Quick start (Docker)

You need Docker with Compose v2.

```bash
git clone https://github.com/ParthAgrawal-07/Finfolio_Financial_Management_System.git
cd Finfolio_Financial_Management_System
cp .env.example .env
```

Edit `.env` and set `POSTGRES_PASSWORD`, `REDIS_PASSWORD` and `JWT_SECRET` (at least 32 characters, for example from `openssl rand -base64 48`). Compose refuses to start without them. Then:

```bash
docker compose up --build
```

Open http://localhost:8080 and sign in with a demo account. Every demo account uses the password `demo123`.

| Email | Role | What you'll see |
| --- | --- | --- |
| `rahul.sharma@finfolio.example` | Client | Own portfolio, accounts, deposits and transactions |
| `priya.desai@finfolio.example` | Client | Same, for a different client |
| `amit.patel@finfolio.example` | Advisor | Client book with assets under advice; read-only views of four clients |

The database is created from `db/initdb/` on the first start. To reset it, run `docker compose down -v`.

### Development with hot reload

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

This runs Vite on http://localhost:5173 with hot reload, the gateway and analytics service in watch mode, and exposes PostgreSQL (5432), the gateway (3001) and analytics (8000) on `127.0.0.1` only.

### Running without Docker

With PostgreSQL 16 running locally:

```bash
# 1. Database
createdb finfolio_db
for f in db/initdb/*.sql; do psql -v ON_ERROR_STOP=1 -d finfolio_db -f "$f"; done

# 2. Analytics service (port 8000)
cd analytics
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
DATABASE_URL=postgresql://localhost/finfolio_db uvicorn app.main:create_app --factory --port 8000

# 3. API gateway (port 3001), in a second terminal
cd backend
npm ci
DATABASE_URL=postgresql://localhost/finfolio_db JWT_SECRET="$(openssl rand -base64 48)" npm run dev

# 4. Frontend (port 5173), in a third terminal
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` to the gateway. `REDIS_URL` is optional for both services.

## API

All endpoints are under `/api/v1` and, except login, need `Authorization: Bearer <token>`. Money is returned as decimal strings. Errors share one shape: `{ "error": { "code", "message", "details?", "request_id" } }`.

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/login` | Email and password in, token and profile out. Rate limited. |
| `GET` | `/auth/me` | The signed-in user's profile |
| `GET` | `/users/:userId/portfolio` | Holdings with market value and unrealised P&L (cached, `X-Cache` header) |
| `GET` | `/users/:userId/accounts` | Cash accounts and balances |
| `GET` | `/users/:userId/fixed-deposits` | Fixed deposits with maturity value |
| `GET` | `/users/:userId/transactions?limit=&cursor=` | Ledger entries, newest first, keyset-paginated |
| `POST` | `/accounts/:accountId/transactions` | Deposit or withdrawal. Optional `Idempotency-Key` header. `422 INSUFFICIENT_FUNDS` on overdraft. |
| `GET` | `/market/securities` | Securities with latest price, daily change and analyst consensus (cached) |
| `GET` | `/advisors/me/clients` | An advisor's clients with assets under advice |
| `GET` | `/analytics/revenue-running-total` | Quarterly revenue, running total and QoQ growth per company |
| `GET` | `/analytics/profit-ranking` | Companies ranked by net profit within each quarter |
| `GET` | `/analytics/pnl-summary/:userId` | Portfolio-level unrealised P&L |

`/users/:userId/*` and `/analytics/pnl-summary/:userId` answer for your own id, or for an assigned client if you're an advisor; anything else is `403`. Both services also expose `GET /health` (process up) and `GET /ready` (database reachable).

Example of an idempotent deposit:

```bash
curl -X POST http://localhost:8080/api/v1/accounts/ACC01/transactions \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: deposit-2026-12-14-001" \
  -d '{"txn_type": "Deposit", "amount": "2500.00", "description": "Salary top-up"}'
```

Sending the same request again returns the original result with `Idempotent-Replayed: true`, and the balance moves only once.

## Testing

The backend and analytics tests build a fresh database from `db/initdb/` and run against it, so they need a PostgreSQL server. The test database name must contain `test`, as a guard against wiping real data.

```bash
# API gateway: lint, types, 69 tests
cd backend
npm run lint && npm run typecheck
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/finfolio_test npm test

# Analytics: lint, format, 11 tests
cd analytics
pip install -r requirements-dev.txt
ruff check . && ruff format --check .
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/finfolio_analytics_test pytest

# Frontend: lint and production build
cd frontend
npm run lint && npm run build

# Database: example analytical queries on the seeded database
psql -d finfolio_db -f db/analysis.sql
```

GitHub Actions runs all of this on every push and pull request, and also builds the Docker images and checks that `db/initdb/02_seed.sql` matches what `db/seed/generate_seed.py` produces.

## Project structure

```
.
├── backend/              API gateway (Express + TypeScript)
│   ├── src/
│   │   ├── auth/         JWT, authentication middleware, access policy
│   │   ├── cache/        Redis read-through cache that fails open
│   │   ├── config/       Environment validation
│   │   ├── db/           Connection pool and transaction helper
│   │   ├── lib/          Errors, logging, money and validation helpers
│   │   └── modules/      auth, portfolio, accounts (ledger), market, advisors, analytics proxy
│   └── test/             Vitest + Supertest against a real database
├── analytics/            FastAPI analytics service
│   ├── app/              Config, read-only pool, queries, routes, cache
│   └── tests/
├── frontend/             React SPA, nginx config, Dockerfile
│   └── src/              API client, auth context, data hooks, pages
├── db/
│   ├── initdb/           01_schema.sql, 02_seed.sql (loaded by Docker and the tests)
│   ├── seed/             Deterministic seed generator
│   └── analysis.sql      Example analytical queries
├── docs/
│   ├── ARCHITECTURE.md   System design and decision records
│   ├── DATABASE.md       Schema design and changes from the coursework model
│   └── coursework/       Original IT214 proposal, ER diagrams, normalization proof
├── docker-compose.yml        Production-style stack (only port 8080 published)
├── docker-compose.dev.yml    Hot-reload overrides
└── .github/workflows/ci.yml  CI pipeline
```

## Screenshots

Screenshots aren't included yet. Run the quick start above to see the dashboard, or add images under `docs/images/` and link them here.

## Roadmap

- Derive holdings from trade executions so positions and trades can't drift apart
- `HttpOnly` cookie sessions with refresh-token rotation
- Analytics on a read replica with its own read-only role
- Playwright end-to-end tests and an OpenAPI spec

## Coursework origins

The original database design, from requirements through the ER model, relational model and BCNF normalization proof, is kept in [docs/coursework](docs/coursework/README.md). [docs/DATABASE.md](docs/DATABASE.md) explains how the production schema builds on it.

Developed for IT214 Database Management Systems at Dhirubhai Ambani University. The proposal credits the coursework team.
