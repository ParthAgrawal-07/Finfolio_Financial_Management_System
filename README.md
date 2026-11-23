# FinFolio

FinFolio is an IT214 Database Management Systems project that models a financial portfolio platform. Its PostgreSQL schema connects investor accounts, holdings, trades, and watchlists to security prices, quarterly company results, and analyst reports. The repository includes a React dashboard prototype and two independently runnable API services.

## Run the demo

**Dashboard only** (Node.js 20+ and npm)

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173) and choose an account from the demo login screen. Open Portfolio to inspect holdings and Analytics to see quarterly trends. The dashboard and its login use local fixtures in [`useMockData.ts`](frontend/src/hooks/useMockData.ts) and [`LoginPage.tsx`](frontend/src/components/pages/LoginPage.tsx).

**PostgreSQL and APIs** (Docker with Compose v2, from the repository root)

```bash
cp .env.example .env
docker compose up --build
```

| What to inspect | Local URL |
| --- | --- |
| React dashboard | [localhost:5173](http://localhost:5173) |
| Express portfolio holdings for a seeded user | [localhost:3001/api/v1/portfolio/U001/holdings](http://localhost:3001/api/v1/portfolio/U001/holdings) |
| FastAPI Swagger UI | [localhost:8000/docs](http://localhost:8000/docs) |
| FastAPI running revenue totals | [localhost:8000/analytics/revenue-running-total](http://localhost:8000/analytics/revenue-running-total) |

PostgreSQL applies [`db/init.sql`](db/init.sql) when it creates a fresh database volume. Use the bundled data for local demonstrations.

## Database design

| Artifact | What it shows |
| --- | --- |
| [Coursework proposal](docs/coursework/Project_Proposal.docx) | Problem scope, stakeholders, and requirements |
| [Final ER diagram](docs/coursework/diagrams/Project_ERD_Final.pdf) | Entities, relationships, and cardinalities |
| [Final relational model](docs/coursework/diagrams/Project_Relational_Final.pdf) | Relations, primary keys, and foreign keys |
| [Normalization proof](docs/coursework/Normalization_Proof.pdf) | Functional dependencies and Boyce–Codd normal form (BCNF) analysis |
| [SQL query report](docs/coursework/SQLQuery.pdf) | Fifteen coursework queries, including portfolio valuation and advisor reporting |
| [SQL walkthrough](db/analysis.sql) | Executable portfolio valuation, quarterly revenue, and watchlist analysis |
| [Coursework index](docs/coursework/README.md) | Editable Dia diagrams, earlier drafts, original DDL, and seed documentation |

To run the walkthrough without starting the application services, start PostgreSQL with `docker compose up -d --wait postgres` after copying the environment file. Then run:

```bash
docker compose exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/analysis.sql
```

The 22-table schema uses composite keys for holdings and daily prices. The valuation query selects the latest available price **per security**, since securities may have different latest quote dates. The revenue query uses a window function to compute a running total for each company. The watchlist query uses an anti-join to exclude anyone who placed an order through any of their accounts.

## Implementation

| Component | Responsibility |
| --- | --- |
| [`db/`](db/) | PostgreSQL schema, sample data, and analysis |
| [`backend/`](backend/) | Express routes for holdings, transactions, and user profiles, plus Redis caching for holdings |
| [`analytics/`](analytics/) | FastAPI endpoints for company revenue, profit ranking, and portfolio profit and loss |
| [`frontend/`](frontend/) | React, TypeScript, Vite, and Recharts dashboard with synthetic fixtures |

Developed for IT214 Database Management Systems at Dhirubhai Ambani University. The proposal credits the coursework team.
