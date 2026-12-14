/** Wire types: exactly what the gateway returns. Money is a decimal string. */

export type Decimal = string;
export type Role = "Client" | "Advisor";

export interface UserProfile {
  user_id: string;
  first_name: string;
  last_name: string;
  role: Role;
  email: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  user: UserProfile;
}

export interface HoldingDto {
  portfolio_id: string;
  portfolio_name: string;
  security_id: string;
  ticker_symbol: string;
  security_name: string;
  sector: string;
  quantity_owned: number;
  average_buy_price: Decimal;
  current_price: Decimal | null;
  price_date: string | null;
  cost_basis: Decimal;
  market_value: Decimal | null;
  unrealised_pnl: Decimal | null;
  pnl_percentage: Decimal | null;
}

export interface PortfolioDto {
  user_id: string;
  as_of: string;
  summary: {
    holdings_count: number;
    unpriced_holdings: number;
    cost_basis: Decimal;
    market_value: Decimal | null;
    unrealised_pnl: Decimal | null;
    unrealised_pnl_percentage: Decimal | null;
  };
  holdings: HoldingDto[];
}

export interface AccountDto {
  account_id: string;
  account_type: "Trading" | "Savings" | "Investment";
  balance: Decimal;
  opened_on: string;
}

export interface FixedDepositDto {
  fd_id: string;
  principal: Decimal;
  interest_rate: Decimal;
  start_date: string;
  maturity_date: string;
  status: "Active" | "Matured" | "Closed";
  maturity_value: Decimal;
}

export interface TransactionDto {
  transaction_id: string;
  account_id: string;
  account_type: string;
  fd_id: string | null;
  txn_type: "Deposit" | "Withdrawal";
  amount: Decimal;
  description: string | null;
  created_at: string;
}

export interface Page<T> {
  data: T[];
  page: { limit: number; next_cursor: string | null };
}

export interface SecurityDto {
  security_id: string;
  ticker_symbol: string;
  name: string;
  exchange: string;
  sector: string;
  trade_date: string | null;
  close_price: Decimal | null;
  change: Decimal | null;
  change_percentage: Decimal | null;
  volume: number | null;
  consensus_rating: string | null;
  average_target_price: Decimal | null;
}

export interface RevenueRowDto {
  company_id: string;
  company_name: string;
  quarter_end_date: string;
  revenue: Decimal;
  net_profit: Decimal;
  running_revenue_total: Decimal;
  qoq_revenue_growth_pct: Decimal | null;
}

export interface AdvisorClientDto {
  user_id: string;
  first_name: string;
  last_name: string;
  assigned_on: string;
  assets_under_advice: Decimal;
  holdings_count: number;
}
