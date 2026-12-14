-- FinFolio SQL walkthrough. Run against a seeded database:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/analysis.sql

-- 1. Portfolio valuation at the latest available quote for each security.
--    A portfolio's market value and P&L are reported only when every holding
--    has a quote; otherwise the unpriced holdings are counted instead of being
--    silently valued at cost.
SELECT
    portfolio_id,
    portfolio_name,
    SUM(cost_basis)                                   AS invested_value,
    COUNT(*) FILTER (WHERE current_price IS NULL)     AS unpriced_holdings,
    CASE WHEN COUNT(*) FILTER (WHERE current_price IS NULL) = 0
         THEN SUM(market_value) END                   AS market_value,
    CASE WHEN COUNT(*) FILTER (WHERE current_price IS NULL) = 0
         THEN SUM(unrealised_pnl) END                 AS unrealised_pnl
FROM holding_valuation
GROUP BY portfolio_id, portfolio_name
ORDER BY unrealised_pnl DESC NULLS LAST, portfolio_id;

-- 2. Cumulative revenue and quarter-over-quarter growth per company
--    (window functions: SUM ... OVER and LAG).
SELECT
    c.company_name,
    f.quarter_end_date,
    f.revenue,
    SUM(f.revenue) OVER w AS cumulative_revenue,
    ROUND(100 * (f.revenue / NULLIF(LAG(f.revenue) OVER w, 0) - 1), 2) AS qoq_growth_pct
FROM financial_result AS f
JOIN company AS c ON c.company_id = f.company_id
WINDOW w AS (PARTITION BY f.company_id ORDER BY f.quarter_end_date)
ORDER BY c.company_name, f.quarter_end_date;

-- 3. Assets under advice per advisor: the market value of every holding
--    owned by the advisor's clients.
SELECT
    a.advisor_id,
    u.first_name || ' ' || u.last_name AS advisor,
    COUNT(DISTINCT a.client_id)        AS clients,
    SUM(hv.market_value)               AS assets_under_advice
FROM advisory_assignment AS a
JOIN app_user AS u ON u.user_id = a.advisor_id
LEFT JOIN holding_valuation AS hv ON hv.user_id = a.client_id
GROUP BY a.advisor_id, advisor
ORDER BY assets_under_advice DESC NULLS LAST;

-- 4. Watchlist users who have never placed an order from any of their
--    accounts (anti-join with NOT EXISTS).
SELECT w.user_id, COUNT(*) AS watchlist_count
FROM watchlist AS w
WHERE NOT EXISTS (
    SELECT 1
    FROM account AS acc
    JOIN trade_order AS t ON t.account_id = acc.account_id
    WHERE acc.user_id = w.user_id
)
GROUP BY w.user_id
ORDER BY watchlist_count DESC, w.user_id;

-- 5. Each account's balance reconciled against its ledger: the opening
--    balance implied by the current balance minus the net of all entries.
SELECT
    acc.account_id,
    acc.balance AS current_balance,
    COALESCE(SUM(CASE t.txn_type WHEN 'Deposit' THEN t.amount ELSE -t.amount END), 0) AS net_ledger_movement,
    acc.balance - COALESCE(SUM(CASE t.txn_type WHEN 'Deposit' THEN t.amount ELSE -t.amount END), 0)
        AS opening_balance
FROM account AS acc
LEFT JOIN cash_transaction AS t ON t.account_id = acc.account_id
GROUP BY acc.account_id, acc.balance
ORDER BY acc.account_id;
