import { Router } from "express";
import type { AccessPolicy } from "../../auth/access";
import { principalOf } from "../../auth/middleware";
import { parse } from "../../lib/validate";
import { UserIdParams } from "../shared/params";
import type { PortfolioService } from "./portfolio.service";

export function portfolioRoutes(portfolios: PortfolioService, access: AccessPolicy): Router {
  const router = Router();

  router.get("/users/:userId/portfolio", async (req, res) => {
    const { userId } = parse(UserIdParams, req.params);
    await access.assertCanReadUser(principalOf(req), userId);
    const { value, hit } = await portfolios.forUser(userId);
    res.set("X-Cache", hit ? "HIT" : "MISS").json({ data: value });
  });

  return router;
}
