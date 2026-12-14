"""Analytical SQL. Each query is read-only and leans on window functions.

Named WINDOW clauses keep the partitioning in one place, so the running
totals and the quarter-over-quarter growth can never drift apart.
"""

REVENUE_RUNNING_TOTAL = """
SELECT
    c.company_id,
    c.company_name,
    fr.quarter_end_date,
    fr.revenue,
    fr.net_profit,
    fr.eps,
    SUM(fr.revenue)    OVER running AS running_revenue_total,
    SUM(fr.net_profit) OVER running AS running_profit_total,
    ROUND(
        (fr.revenue - LAG(fr.revenue) OVER by_quarter)
        / NULLIF(ABS(LAG(fr.revenue) OVER by_quarter), 0) * 100,
        2
    ) AS qoq_revenue_growth_pct,
    ROW_NUMBER() OVER by_quarter AS quarter_index
FROM financial_result fr
JOIN company c ON c.company_id = fr.company_id
WINDOW by_quarter AS (PARTITION BY fr.company_id ORDER BY fr.quarter_end_date),
       running    AS (by_quarter ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
ORDER BY c.company_name, fr.quarter_end_date
"""

PROFIT_RANKING = """
SELECT
    c.company_id,
    c.company_name,
    fr.quarter_end_date,
    fr.revenue,
    fr.net_profit,
    fr.eps,
    RANK()       OVER by_profit AS profit_rank,
    DENSE_RANK() OVER by_profit AS profit_dense_rank,
    ROUND(
        PERCENT_RANK() OVER (PARTITION BY fr.quarter_end_date ORDER BY fr.net_profit)::NUMERIC,
        4
    ) AS profit_percentile,
    RANK() OVER (PARTITION BY fr.quarter_end_date ORDER BY fr.revenue DESC) AS revenue_rank
FROM financial_result fr
JOIN company c ON c.company_id = fr.company_id
WINDOW by_profit AS (PARTITION BY fr.quarter_end_date ORDER BY fr.net_profit DESC)
ORDER BY fr.quarter_end_date DESC, profit_rank, c.company_name
"""

# Valuation comes from the shared holding_valuation view, so the gateway and
# this service can never disagree about what a holding is worth. Holdings with
# no market price keep NULL valuation fields instead of being valued at cost.
PNL_SUMMARY = """
SELECT
    portfolio_id,
    portfolio_name,
    ticker_symbol,
    security_name,
    sector,
    quantity_owned,
    average_buy_price,
    current_price,
    price_date,
    cost_basis,
    market_value,
    unrealised_pnl,
    pnl_percentage,
    SUM(unrealised_pnl) OVER (
        ORDER BY market_value DESC NULLS LAST, ticker_symbol
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS running_pnl_total,
    SUM(market_value)   OVER () AS total_market_value,
    SUM(unrealised_pnl) OVER () AS total_unrealised_pnl
FROM holding_valuation
WHERE user_id = $1
ORDER BY unrealised_pnl DESC NULLS LAST, ticker_symbol
"""

USER_EXISTS = "SELECT EXISTS (SELECT 1 FROM app_user WHERE user_id = $1)"
