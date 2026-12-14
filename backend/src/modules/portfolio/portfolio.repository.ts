import type { Queryable } from "../../db/pool";

/** Monetary fields are decimal strings straight from PostgreSQL NUMERIC. */
export interface HoldingRow {
  portfolio_id: string;
  portfolio_name: string;
  security_id: string;
  ticker_symbol: string;
  security_name: string;
  sector: string;
  quantity_owned: number;
  average_buy_price: string;
  current_price: string | null;
  price_date: string | null;
  cost_basis: string;
  market_value: string | null;
  unrealised_pnl: string | null;
  pnl_percentage: string | null;
}

export interface PortfolioSummary {
  holdings_count: number;
  unpriced_holdings: number;
  cost_basis: string;
  market_value: string | null;
  unrealised_pnl: string | null;
  unrealised_pnl_percentage: string | null;
}

export class PortfolioRepository {
  constructor(private readonly db: Queryable) {}

  async holdings(userId: string): Promise<HoldingRow[]> {
    const { rows } = await this.db.query<HoldingRow>(
      `SELECT portfolio_id, portfolio_name, security_id, ticker_symbol, security_name, sector,
              quantity_owned, average_buy_price, current_price,
              to_char(price_date, 'YYYY-MM-DD') AS price_date,
              cost_basis, market_value, unrealised_pnl, pnl_percentage
         FROM holding_valuation
        WHERE user_id = $1
        ORDER BY market_value DESC NULLS LAST, ticker_symbol`,
      [userId],
    );
    return rows;
  }

  /** Totals are computed in SQL so no rounding happens in JavaScript. */
  async summary(userId: string): Promise<PortfolioSummary> {
    const { rows } = await this.db.query<PortfolioSummary>(
      `SELECT count(*)::int                                        AS holdings_count,
              count(*) FILTER (WHERE current_price IS NULL)::int   AS unpriced_holdings,
              COALESCE(sum(cost_basis), 0)::numeric(18, 2)::text   AS cost_basis,
              CASE WHEN count(*) FILTER (WHERE current_price IS NULL) = 0
                   THEN COALESCE(sum(market_value), 0)::numeric(18, 2)::text END   AS market_value,
              CASE WHEN count(*) FILTER (WHERE current_price IS NULL) = 0
                   THEN COALESCE(sum(unrealised_pnl), 0)::numeric(18, 2)::text END AS unrealised_pnl,
              CASE WHEN count(*) FILTER (WHERE current_price IS NULL) = 0 AND sum(cost_basis) > 0
                   THEN round(sum(unrealised_pnl) / sum(cost_basis) * 100, 2)::text END
                                                                   AS unrealised_pnl_percentage
         FROM holding_valuation
        WHERE user_id = $1`,
      [userId],
    );
    return rows[0]!;
  }
}
