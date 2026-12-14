-- =============================================================================
-- FinFolio schema (v2)
--
-- Evolved from the IT214 coursework model in docs/coursework/. The entities are
-- the same; what changed is how much of the business rules the database itself
-- enforces. See docs/DATABASE.md for every change and the reason behind it.
--
-- Conventions
--   * snake_case, unquoted identifiers (no reserved words such as "User").
--   * Type-prefixed text keys ('U001', 'ACC01', 'TXN-<uuid>') so IDs are
--     readable in logs and support tickets and cannot be mixed up across tables.
--   * Money is NUMERIC, never floating point. Timestamps are TIMESTAMPTZ.
--   * Categorical columns use named domains, so a rule is written once and
--     reused by every column that shares it.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Domains
-- -----------------------------------------------------------------------------
CREATE DOMAIN money_amount    AS NUMERIC(15, 2) CHECK (VALUE >= 0);
CREATE DOMAIN positive_money  AS NUMERIC(15, 2) CHECK (VALUE > 0);
CREATE DOMAIN price           AS NUMERIC(15, 2) CHECK (VALUE > 0);
CREATE DOMAIN percentage_rate AS NUMERIC(5, 2)  CHECK (VALUE >= 0 AND VALUE <= 100);

CREATE DOMAIN user_role        AS TEXT CHECK (VALUE IN ('Client', 'Advisor'));
CREATE DOMAIN account_type     AS TEXT CHECK (VALUE IN ('Trading', 'Savings', 'Investment'));
CREATE DOMAIN cash_txn_type    AS TEXT CHECK (VALUE IN ('Deposit', 'Withdrawal'));
CREATE DOMAIN deposit_status   AS TEXT CHECK (VALUE IN ('Active', 'Matured', 'Closed'));
CREATE DOMAIN loan_status      AS TEXT CHECK (VALUE IN ('Active', 'Closed', 'Defaulted'));
CREATE DOMAIN order_side       AS TEXT CHECK (VALUE IN ('Buy', 'Sell'));
CREATE DOMAIN order_type       AS TEXT CHECK (VALUE IN ('Market', 'Limit'));
CREATE DOMAIN order_status     AS TEXT CHECK (VALUE IN ('Pending', 'PartiallyFilled', 'Executed', 'Cancelled'));
CREATE DOMAIN security_type    AS TEXT CHECK (VALUE IN ('Stock', 'Bond', 'ETF', 'MutualFund'));
CREATE DOMAIN exchange_code    AS TEXT CHECK (VALUE IN ('NSE', 'BSE'));
CREATE DOMAIN analyst_rating   AS TEXT CHECK (VALUE IN ('Buy', 'Hold', 'Sell'));

-- -----------------------------------------------------------------------------
-- People
-- -----------------------------------------------------------------------------
CREATE TABLE app_user (
    user_id       TEXT        PRIMARY KEY,
    first_name    TEXT        NOT NULL,
    last_name     TEXT        NOT NULL,
    role          user_role   NOT NULL,
    -- bcrypt hash; the coursework model stored plaintext passwords.
    password_hash TEXT        NOT NULL CHECK (password_hash LIKE '$2%'),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Target for composite foreign keys that pin a user's role (see below).
    UNIQUE (user_id, role)
);

CREATE TABLE user_email (
    user_id TEXT NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    email   TEXT NOT NULL CHECK (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
    PRIMARY KEY (user_id, email)
);
-- An address identifies exactly one user (it is the login name).
CREATE UNIQUE INDEX user_email_lower_email_key ON user_email (lower(email));

CREATE TABLE user_phone (
    user_id      TEXT NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    phone_number TEXT NOT NULL CHECK (phone_number ~ '^\+?[0-9 -]{7,20}$'),
    PRIMARY KEY (user_id, phone_number)
);

-- An advisor advises a client. The composite foreign keys reference
-- app_user (user_id, role), so the database itself guarantees that the
-- advisor really is an Advisor and the client really is a Client.
CREATE TABLE advisory_assignment (
    advisor_id   TEXT      NOT NULL,
    advisor_role user_role NOT NULL DEFAULT 'Advisor' CHECK (advisor_role = 'Advisor'),
    client_id    TEXT      NOT NULL,
    client_role  user_role NOT NULL DEFAULT 'Client'  CHECK (client_role = 'Client'),
    assigned_on  DATE      NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (advisor_id, client_id),
    FOREIGN KEY (advisor_id, advisor_role) REFERENCES app_user (user_id, role) ON DELETE CASCADE,
    FOREIGN KEY (client_id,  client_role)  REFERENCES app_user (user_id, role) ON DELETE CASCADE
);
CREATE INDEX advisory_assignment_client_idx ON advisory_assignment (client_id);

-- A client can only review an advisor who actually advises them.
CREATE TABLE advisor_review (
    review_id   TEXT        PRIMARY KEY,
    advisor_id  TEXT        NOT NULL,
    client_id   TEXT        NOT NULL,
    rating      SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (advisor_id, client_id)
        REFERENCES advisory_assignment (advisor_id, client_id) ON DELETE CASCADE
);
CREATE INDEX advisor_review_advisor_idx ON advisor_review (advisor_id);

-- -----------------------------------------------------------------------------
-- Market reference data
-- -----------------------------------------------------------------------------
CREATE TABLE company (
    company_id   TEXT PRIMARY KEY,
    company_name TEXT NOT NULL UNIQUE,
    street       TEXT,
    city         TEXT,
    zip          TEXT
);

-- Multi-valued attribute. Exactly one sector per company is its primary
-- sector, which replaces the redundant Security.sector column.
CREATE TABLE company_sector (
    company_id TEXT    NOT NULL REFERENCES company (company_id) ON DELETE CASCADE,
    sector     TEXT    NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    PRIMARY KEY (company_id, sector)
);
CREATE UNIQUE INDEX company_sector_one_primary_key
    ON company_sector (company_id) WHERE is_primary;

CREATE TABLE security (
    security_id   TEXT          PRIMARY KEY,
    company_id    TEXT          REFERENCES company (company_id) ON DELETE SET NULL,
    ticker_symbol TEXT          NOT NULL,
    name          TEXT          NOT NULL,
    security_type security_type NOT NULL,
    exchange      exchange_code NOT NULL,
    UNIQUE (exchange, ticker_symbol)
);
CREATE INDEX security_company_idx ON security (company_id);

CREATE TABLE market_price (
    security_id TEXT  NOT NULL REFERENCES security (security_id) ON DELETE CASCADE,
    trade_date  DATE  NOT NULL,
    open_price  price NOT NULL,
    high_price  price NOT NULL,
    low_price   price NOT NULL,
    close_price price NOT NULL,
    volume      BIGINT NOT NULL CHECK (volume >= 0),
    PRIMARY KEY (security_id, trade_date),
    CONSTRAINT market_price_ohlc_consistent CHECK (
        low_price <= LEAST(open_price, close_price)
        AND high_price >= GREATEST(open_price, close_price)
    )
);

CREATE TABLE financial_result (
    company_id       TEXT           NOT NULL REFERENCES company (company_id) ON DELETE CASCADE,
    quarter_end_date DATE           NOT NULL,
    revenue          NUMERIC(18, 2) NOT NULL CHECK (revenue >= 0),
    net_profit       NUMERIC(18, 2) NOT NULL,  -- may be negative (a loss)
    eps              NUMERIC(10, 2) NOT NULL,
    PRIMARY KEY (company_id, quarter_end_date),
    CONSTRAINT financial_result_is_quarter_end CHECK (
        quarter_end_date = (date_trunc('quarter', quarter_end_date) + INTERVAL '3 months - 1 day')::DATE
    )
);

CREATE TABLE analyst (
    analyst_id   TEXT PRIMARY KEY,
    analyst_name TEXT NOT NULL,
    firm_name    TEXT NOT NULL
);

-- Replaces Publishes_Report + Calendar_Date: a date column needs no
-- one-column lookup table to be valid.
CREATE TABLE analyst_report (
    analyst_id   TEXT           NOT NULL REFERENCES analyst (analyst_id) ON DELETE CASCADE,
    security_id  TEXT           NOT NULL REFERENCES security (security_id) ON DELETE CASCADE,
    report_date  DATE           NOT NULL,
    rating       analyst_rating NOT NULL,
    target_price price          NOT NULL,
    PRIMARY KEY (analyst_id, security_id, report_date)
);
CREATE INDEX analyst_report_security_idx ON analyst_report (security_id, report_date DESC);

-- -----------------------------------------------------------------------------
-- Banking: accounts, the cash ledger, fixed deposits and loans
-- -----------------------------------------------------------------------------
CREATE TABLE account (
    account_id   TEXT         PRIMARY KEY,
    user_id      TEXT         NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    account_type account_type NOT NULL,
    -- Kept in step with cash_transaction by trigger; can never go negative.
    balance      NUMERIC(15, 2) NOT NULL DEFAULT 0
                 CONSTRAINT account_balance_non_negative CHECK (balance >= 0),
    opened_on    DATE         NOT NULL DEFAULT CURRENT_DATE
);
CREATE INDEX account_user_idx ON account (user_id);

CREATE TABLE fixed_deposit (
    fd_id         TEXT            PRIMARY KEY,
    user_id       TEXT            NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    principal     positive_money  NOT NULL,
    interest_rate percentage_rate NOT NULL,
    start_date    DATE            NOT NULL,
    maturity_date DATE            NOT NULL,
    status        deposit_status  NOT NULL,
    CHECK (maturity_date > start_date)
);
CREATE INDEX fixed_deposit_user_idx ON fixed_deposit (user_id);

-- Append-only cash ledger. Inserting a row moves the account balance (trigger
-- below); rows are never updated or deleted, corrections are new entries.
CREATE TABLE cash_transaction (
    transaction_id TEXT           PRIMARY KEY DEFAULT ('TXN-' || gen_random_uuid()),
    account_id     TEXT           NOT NULL REFERENCES account (account_id) ON DELETE RESTRICT,
    fd_id          TEXT           REFERENCES fixed_deposit (fd_id) ON DELETE RESTRICT,
    txn_type       cash_txn_type  NOT NULL,
    amount         positive_money NOT NULL,
    description    TEXT,
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX cash_transaction_account_created_idx
    ON cash_transaction (account_id, created_at DESC, transaction_id);

CREATE TABLE loan (
    loan_id       TEXT            PRIMARY KEY,
    user_id       TEXT            NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    principal     positive_money  NOT NULL,
    interest_rate percentage_rate NOT NULL,
    status        loan_status     NOT NULL
);
CREATE INDEX loan_user_idx ON loan (user_id);

-- -----------------------------------------------------------------------------
-- Investing: portfolios, orders and executions
-- -----------------------------------------------------------------------------
CREATE TABLE portfolio (
    portfolio_id   TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    portfolio_name TEXT NOT NULL,
    created_on     DATE NOT NULL DEFAULT CURRENT_DATE,
    UNIQUE (user_id, portfolio_name)
);
CREATE INDEX portfolio_user_idx ON portfolio (user_id);

-- Current position per (portfolio, security). A position snapshot, so
-- valuations do not have to replay every execution.
CREATE TABLE portfolio_holding (
    portfolio_id      TEXT          NOT NULL REFERENCES portfolio (portfolio_id) ON DELETE CASCADE,
    security_id       TEXT          NOT NULL REFERENCES security (security_id) ON DELETE RESTRICT,
    quantity_owned    INTEGER       NOT NULL CHECK (quantity_owned >= 0),
    average_buy_price NUMERIC(15, 2) NOT NULL CHECK (average_buy_price >= 0),
    PRIMARY KEY (portfolio_id, security_id)
);
CREATE INDEX portfolio_holding_security_idx ON portfolio_holding (security_id);

CREATE TABLE trade_order (
    order_id    TEXT         PRIMARY KEY,
    account_id  TEXT         NOT NULL REFERENCES account (account_id) ON DELETE RESTRICT,
    security_id TEXT         NOT NULL REFERENCES security (security_id) ON DELETE RESTRICT,
    side        order_side   NOT NULL,
    order_type  order_type   NOT NULL,
    quantity    INTEGER      NOT NULL CHECK (quantity > 0),
    limit_price price,
    status      order_status NOT NULL DEFAULT 'Pending',
    placed_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- A limit order needs a limit price; a market order must not have one.
    CONSTRAINT trade_order_limit_price_matches_type
        CHECK ((order_type = 'Limit') = (limit_price IS NOT NULL))
);
CREATE INDEX trade_order_account_idx ON trade_order (account_id);
CREATE INDEX trade_order_security_idx ON trade_order (security_id);

-- One order may fill in several executions (partial fills); the coursework
-- model allowed exactly one.
CREATE TABLE trade_execution (
    execution_id   TEXT        PRIMARY KEY,
    order_id       TEXT        NOT NULL REFERENCES trade_order (order_id) ON DELETE RESTRICT,
    executed_price price       NOT NULL,
    quantity       INTEGER     NOT NULL CHECK (quantity > 0),
    executed_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX trade_execution_order_idx ON trade_execution (order_id);

CREATE TABLE watchlist (
    user_id     TEXT NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    security_id TEXT NOT NULL REFERENCES security (security_id) ON DELETE CASCADE,
    added_on    DATE NOT NULL DEFAULT CURRENT_DATE,
    PRIMARY KEY (user_id, security_id)
);
CREATE INDEX watchlist_security_idx ON watchlist (security_id);

-- -----------------------------------------------------------------------------
-- API support: idempotent writes
-- -----------------------------------------------------------------------------
-- A client that retries POST /transactions with the same Idempotency-Key gets
-- the original response back instead of moving money twice.
CREATE TABLE idempotency_key (
    user_id         TEXT        NOT NULL REFERENCES app_user (user_id) ON DELETE CASCADE,
    idempotency_key TEXT        NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 128),
    request_hash    TEXT        NOT NULL,
    response_status SMALLINT,
    response_body   JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, idempotency_key)
);
CREATE INDEX idempotency_key_created_idx ON idempotency_key (created_at);

-- -----------------------------------------------------------------------------
-- Ledger rules, enforced in the database
-- -----------------------------------------------------------------------------
-- Every ledger insert moves the balance in the same transaction. The UPDATE
-- takes a row lock on the account, so concurrent withdrawals are serialized,
-- and the CHECK on account.balance rejects any that would overdraw it
-- (SQLSTATE 23514, constraint account_balance_non_negative).
CREATE FUNCTION apply_cash_transaction() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    UPDATE account
       SET balance = balance + CASE NEW.txn_type
                                   WHEN 'Deposit'    THEN NEW.amount
                                   WHEN 'Withdrawal' THEN -NEW.amount
                               END
     WHERE account_id = NEW.account_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER cash_transaction_apply
    AFTER INSERT ON cash_transaction
    FOR EACH ROW EXECUTE FUNCTION apply_cash_transaction();

CREATE FUNCTION reject_ledger_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'cash_transaction is append-only; record a reversing entry instead'
        USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER cash_transaction_append_only
    BEFORE UPDATE OR DELETE ON cash_transaction
    FOR EACH ROW EXECUTE FUNCTION reject_ledger_mutation();

-- -----------------------------------------------------------------------------
-- Read models shared by the API gateway and the analytics service
-- -----------------------------------------------------------------------------
-- Latest close per security plus the change against the previous session.
CREATE VIEW latest_market_price AS
SELECT security_id, trade_date, close_price, previous_close, volume
FROM (
    SELECT
        security_id,
        trade_date,
        close_price,
        volume,
        LAG(close_price) OVER w        AS previous_close,
        ROW_NUMBER()     OVER w_desc   AS recency
    FROM market_price
    WINDOW w      AS (PARTITION BY security_id ORDER BY trade_date),
           w_desc AS (PARTITION BY security_id ORDER BY trade_date DESC)
) ranked
WHERE recency = 1;

-- One row per holding, valued at the latest close. A holding with no quote
-- has NULL valuation fields rather than being silently valued at cost.
CREATE VIEW holding_valuation AS
SELECT
    p.user_id,
    p.portfolio_id,
    p.portfolio_name,
    s.security_id,
    s.ticker_symbol,
    s.name                                            AS security_name,
    COALESCE(cs.sector, 'Unclassified')               AS sector,
    h.quantity_owned,
    h.average_buy_price,
    lp.close_price                                    AS current_price,
    lp.trade_date                                     AS price_date,
    h.quantity_owned * h.average_buy_price            AS cost_basis,
    h.quantity_owned * lp.close_price                 AS market_value,
    h.quantity_owned * (lp.close_price - h.average_buy_price) AS unrealised_pnl,
    CASE WHEN h.average_buy_price > 0 THEN
        ROUND((lp.close_price - h.average_buy_price) / h.average_buy_price * 100, 2)
    END                                               AS pnl_percentage
FROM portfolio_holding h
JOIN portfolio p ON p.portfolio_id = h.portfolio_id
JOIN security  s ON s.security_id  = h.security_id
LEFT JOIN company_sector      cs ON cs.company_id = s.company_id AND cs.is_primary
LEFT JOIN latest_market_price lp ON lp.security_id = s.security_id
WHERE h.quantity_owned > 0;

COMMIT;
