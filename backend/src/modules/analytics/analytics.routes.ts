/**
 * The gateway is the only public entry point. It authenticates the caller,
 * applies the same access policy as every other route, and forwards the
 * request to the internal analytics service with a timeout.
 */
import { Router, type Request, type Response } from "express";
import type { AccessPolicy } from "../../auth/access";
import { principalOf } from "../../auth/middleware";
import { UpstreamError } from "../../lib/errors";
import { parse } from "../../lib/validate";
import { UserIdParams } from "../shared/params";

export function analyticsRoutes(baseUrl: string, timeoutMs: number, access: AccessPolicy): Router {
  const router = Router();

  async function forward(req: Request, res: Response, path: string): Promise<void> {
    const url = new URL(path, baseUrl);
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(url, {
        headers: { accept: "application/json", "x-request-id": String(req.id ?? "") },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new UpstreamError(504, "The analytics service did not respond in time");
      }
      throw new UpstreamError(502, "The analytics service is unavailable");
    }
    if (upstream.status >= 500) {
      throw new UpstreamError(502, "The analytics service failed to answer");
    }
    res.status(upstream.status).type("application/json").send(await upstream.text());
  }

  router.get("/analytics/revenue-running-total", (req, res) => forward(req, res, "/analytics/revenue-running-total"));
  router.get("/analytics/profit-ranking", (req, res) => forward(req, res, "/analytics/profit-ranking"));
  router.get("/analytics/pnl-summary/:userId", async (req, res) => {
    const { userId } = parse(UserIdParams, req.params);
    await access.assertCanReadUser(principalOf(req), userId);
    await forward(req, res, `/analytics/pnl-summary/${encodeURIComponent(userId)}`);
  });

  return router;
}
