-- Portfolio valuation using the latest available quote for each security.
-- An unpriced holding contributes to cost basis and is counted separately.
-- A portfolio's value and unrealized P&L require a quote for every holding.
WITH latest_price AS (
    SELECT DISTINCT ON (security_id)
        security_id,
        close_price
    FROM market_price
    WHERE close_price IS NOT NULL
    ORDER BY security_id, trade_date DESC
)
SELECT
    p.portfolio_id,
    p.portfolio_name,
    SUM(h.quantity_owned * h.average_buy_price) AS invested_value,
    COUNT(*) FILTER (WHERE lp.close_price IS NULL) AS unpriced_holdings,
    CASE WHEN COUNT(*) FILTER (WHERE lp.close_price IS NULL) = 0
        THEN SUM(h.quantity_owned * lp.close_price)
    END AS market_value,
    CASE WHEN COUNT(*) FILTER (WHERE lp.close_price IS NULL) = 0
        THEN SUM(h.quantity_owned * (lp.close_price - h.average_buy_price))
    END AS unrealized_pnl
FROM portfolio AS p
JOIN portfolio_holding AS h ON h.portfolio_id = p.portfolio_id
LEFT JOIN latest_price AS lp ON lp.security_id = h.security_id
GROUP BY p.portfolio_id, p.portfolio_name
ORDER BY unrealized_pnl DESC NULLS LAST, p.portfolio_id;

-- Track cumulative company revenue using the quarterly observations.
SELECT
    c.company_name,
    f.quarter_end_date,
    f.revenue,
    f.net_profit,
    SUM(f.revenue) OVER (
        PARTITION BY f.company_id
        ORDER BY f.quarter_end_date
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS cumulative_revenue
FROM financial_result AS f
JOIN company AS c ON c.company_id = f.company_id
ORDER BY c.company_name, f.quarter_end_date;

-- Find watchlist users who have never submitted an order from any account.
SELECT w.user_id, COUNT(*) AS watchlist_count
FROM watchlist AS w
WHERE NOT EXISTS (
    SELECT 1
    FROM account AS a
    JOIN trade_order AS t ON t.account_id = a.account_id
    WHERE a.user_id = w.user_id
)
GROUP BY w.user_id
ORDER BY watchlist_count DESC, w.user_id;
