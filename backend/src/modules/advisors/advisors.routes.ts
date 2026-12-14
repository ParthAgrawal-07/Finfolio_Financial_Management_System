import { Router } from "express";
import { principalOf } from "../../auth/middleware";
import type { Queryable } from "../../db/pool";
import { ForbiddenError } from "../../lib/errors";

export function advisorRoutes(db: Queryable): Router {
  const router = Router();

  /** An advisor's book: assigned clients and the market value they hold. */
  router.get("/advisors/me/clients", async (req, res) => {
    const principal = principalOf(req);
    if (principal.role !== "Advisor") throw new ForbiddenError("Only advisors have a client book");

    const { rows } = await db.query(
      `SELECT u.user_id, u.first_name, u.last_name,
              to_char(a.assigned_on, 'YYYY-MM-DD')                    AS assigned_on,
              COALESCE(sum(hv.market_value), 0)::numeric(18, 2)::text AS assets_under_advice,
              count(hv.security_id)::int                               AS holdings_count
         FROM advisory_assignment a
         JOIN app_user u               ON u.user_id = a.client_id
         LEFT JOIN holding_valuation hv ON hv.user_id = a.client_id
        WHERE a.advisor_id = $1
        GROUP BY u.user_id, u.first_name, u.last_name, a.assigned_on
        ORDER BY sum(hv.market_value) DESC NULLS LAST`,
      [principal.userId],
    );
    res.json({ data: rows });
  });

  return router;
}
