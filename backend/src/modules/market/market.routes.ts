import { Router } from "express";
import type { Cache } from "../../cache/cache";
import type { Queryable } from "../../db/pool";

export interface SecurityQuote {
  security_id: string;
  ticker_symbol: string;
  name: string;
  exchange: string;
  sector: string;
  trade_date: string | null;
  close_price: string | null;
  change: string | null;
  change_percentage: string | null;
  volume: number | null;
  consensus_rating: string | null;
  average_target_price: string | null;
}

export function marketRoutes(db: Queryable, cache: Cache, ttlSeconds: number): Router {
  const router = Router();

  router.get("/market/securities", async (_req, res) => {
    const { value, hit } = await cache.getOrLoad("market:securities", ttlSeconds, async () => {
      const { rows } = await db.query<SecurityQuote>(
        `SELECT s.security_id, s.ticker_symbol, s.name, s.exchange,
                COALESCE(cs.sector, 'Unclassified')                 AS sector,
                to_char(lp.trade_date, 'YYYY-MM-DD')                AS trade_date,
                lp.close_price,
                (lp.close_price - lp.previous_close)::text          AS change,
                round((lp.close_price / NULLIF(lp.previous_close, 0) - 1) * 100, 2)::text
                                                                    AS change_percentage,
                lp.volume::float8                                   AS volume,
                r.consensus_rating,
                r.average_target_price
           FROM security s
           LEFT JOIN company_sector cs      ON cs.company_id = s.company_id AND cs.is_primary
           LEFT JOIN latest_market_price lp ON lp.security_id = s.security_id
           LEFT JOIN LATERAL (
                SELECT mode() WITHIN GROUP (ORDER BY rating)        AS consensus_rating,
                       round(avg(target_price), 2)::text            AS average_target_price
                  FROM analyst_report ar WHERE ar.security_id = s.security_id
           ) r ON true
          ORDER BY s.ticker_symbol`,
      );
      return rows;
    });
    res.set("X-Cache", hit ? "HIT" : "MISS").json({ data: value });
  });

  return router;
}
