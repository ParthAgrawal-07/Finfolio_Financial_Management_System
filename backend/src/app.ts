/**
 * Builds the Express application from explicit dependencies. Nothing here
 * reads the environment or opens connections, which is what lets the tests
 * create an app against a throwaway database.
 */
import { randomUUID } from "node:crypto";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { AccessPolicy } from "./auth/access";
import { authenticate } from "./auth/middleware";
import { TokenService } from "./auth/tokens";
import type { Cache } from "./cache/cache";
import type { Config } from "./config/env";
import type { Db } from "./db/pool";
import { AppError, NotFoundError } from "./lib/errors";
import type { Logger } from "./lib/logger";
import { AccountsRepository } from "./modules/accounts/accounts.repository";
import { accountRoutes } from "./modules/accounts/accounts.routes";
import { LedgerService } from "./modules/accounts/ledger.service";
import { advisorRoutes } from "./modules/advisors/advisors.routes";
import { analyticsRoutes } from "./modules/analytics/analytics.routes";
import { authRoutes } from "./modules/auth/auth.routes";
import { AuthService } from "./modules/auth/auth.service";
import { marketRoutes } from "./modules/market/market.routes";
import { PortfolioRepository } from "./modules/portfolio/portfolio.repository";
import { portfolioRoutes } from "./modules/portfolio/portfolio.routes";
import { PortfolioService } from "./modules/portfolio/portfolio.service";

export interface AppDependencies {
  config: Config;
  db: Db;
  cache: Cache;
  logger: Logger;
}

export function createApp({ config, db, cache, logger }: AppDependencies): express.Express {
  const tokens = new TokenService(config.JWT_SECRET, config.JWT_TTL_SECONDS);
  const access = new AccessPolicy(db);
  const requireAuth = authenticate(tokens);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", "loopback");

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers["x-request-id"];
        const id = typeof incoming === "string" && /^[\w-]{1,64}$/.test(incoming) ? incoming : randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGINS, exposedHeaders: ["X-Request-Id", "X-Cache", "Idempotent-Replayed"] }));
  app.use(express.json({ limit: "16kb" }));

  // Liveness: the process is up. Readiness: it can reach PostgreSQL.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.get("/ready", async (_req, res) => {
    try {
      await db.query("SELECT 1");
      res.json({ status: "ready" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });

  const api = express.Router();
  api.use("/auth", authRoutes(new AuthService(db, tokens), requireAuth, config.LOGIN_RATE_LIMIT_PER_MINUTE));

  // Everything below this line requires a valid access token.
  api.use(requireAuth);
  api.use(portfolioRoutes(new PortfolioService(new PortfolioRepository(db), cache, config.CACHE_TTL_SECONDS), access));
  api.use(accountRoutes(new AccountsRepository(db), new LedgerService(db), access));
  api.use(marketRoutes(db, cache, config.CACHE_TTL_SECONDS));
  api.use(advisorRoutes(db));
  api.use(analyticsRoutes(config.ANALYTICS_URL, config.ANALYTICS_TIMEOUT_MS, access));
  app.use("/api/v1", api);

  app.use((req) => {
    throw new NotFoundError(`Route ${req.method} ${req.path}`);
  });

  const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
    const requestId = String(req.id ?? "");
    if (err instanceof AppError) {
      res.status(err.status).json({
        error: { code: err.code, message: err.message, details: err.details, request_id: requestId },
      });
      return;
    }
    // express.json() raises a SyntaxError with status 400 for malformed bodies.
    if (err instanceof SyntaxError && "status" in err && err.status === 400) {
      res.status(400).json({ error: { code: "MALFORMED_JSON", message: "The request body is not valid JSON", request_id: requestId } });
      return;
    }
    req.log.error({ err }, "unhandled error");
    res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong", request_id: requestId } });
  };
  app.use(errorHandler);

  return app;
}
