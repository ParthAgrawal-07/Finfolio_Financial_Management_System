/**
 * Data hooks for each screen. They call the API gateway and convert the
 * decimal strings it returns into numbers for charts and display. Nothing
 * here is mocked: run the backend (see the README) to see data.
 */
import { useCallback, useEffect, useState } from "react";
import { ApiError, apiRequest, apiRequestWithHeaders } from "../api/client";
import type {
  AccountDto,
  AdvisorClientDto,
  FixedDepositDto,
  Page,
  PortfolioDto,
  RevenueRowDto,
  SecurityDto,
  TransactionDto,
} from "../api/types";
import { toNumber } from "../lib/format";
import { useAsync } from "./useAsync";

export { formatCurrency } from "../lib/format";

// ─── View models ──────────────────────────────────────────────
export interface Holding {
  security_id: string;
  ticker_symbol: string;
  security_name: string;
  portfolio_name: string;
  sector: string;
  quantity_owned: number;
  average_buy_price: number;
  current_price: number | null;
  market_value: number | null;
  unrealised_pnl: number | null;
  pnl_percentage: number | null;
}

export interface PortfolioData {
  user_id: string;
  total_unrealised_pnl: number;
  total_market_value: number;
  total_cost_basis: number;
  unpriced_holdings: number;
  holdings: Holding[];
  cached: boolean;
}

export interface RevenueDataPoint {
  company_name: string;
  quarter_end_date: string;
  revenue: number;
  net_profit: number;
  running_revenue_total: number;
  qoq_revenue_growth_pct: number | null;
}

export interface Transaction {
  transaction_id: string;
  txn_type: "Deposit" | "Withdrawal";
  amount: number;
  timestamp: string;
  account_id: string;
  account_type: string;
  description: string | null;
}

export interface Account {
  account_id: string;
  account_type: string;
  balance: number;
  opened_on: string;
}

export interface FixedDeposit {
  fd_id: string;
  amount: number;
  interest_rate: number;
  start_date: string;
  maturity_date: string;
  maturity_value: number;
  status: "Active" | "Matured" | "Closed";
}

export interface MarketStock {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number | null;
  change: number | null;
  change_pct: number | null;
  volume: number | null;
  trade_date: string | null;
  consensus_rating: string | null;
  average_target_price: number | null;
}

export interface AdvisorClient {
  user_id: string;
  name: string;
  assigned_on: string;
  assets_under_advice: number;
  holdings_count: number;
}

const money = (value: string | null) => toNumber(value) ?? 0;

// ─── Hooks ────────────────────────────────────────────────────
export function usePortfolioData(userId: string) {
  return useAsync<PortfolioData | null>(async (signal) => {
    const { body, headers } = await apiRequestWithHeaders<{ data: PortfolioDto }>(
      `/users/${encodeURIComponent(userId)}/portfolio`,
      { signal },
    );
    const p = body.data;
    return {
      user_id: p.user_id,
      total_unrealised_pnl: money(p.summary.unrealised_pnl),
      total_market_value: money(p.summary.market_value),
      total_cost_basis: money(p.summary.cost_basis),
      unpriced_holdings: p.summary.unpriced_holdings,
      cached: headers.get("X-Cache") === "HIT",
      holdings: p.holdings.map((h) => ({
        security_id: h.security_id,
        ticker_symbol: h.ticker_symbol,
        security_name: h.security_name,
        portfolio_name: h.portfolio_name,
        sector: h.sector,
        quantity_owned: h.quantity_owned,
        average_buy_price: money(h.average_buy_price),
        current_price: toNumber(h.current_price),
        market_value: toNumber(h.market_value),
        unrealised_pnl: toNumber(h.unrealised_pnl),
        pnl_percentage: toNumber(h.pnl_percentage),
      })),
    };
  }, [userId], null);
}

export function useRevenueData() {
  return useAsync<RevenueDataPoint[]>(async (signal) => {
    const body = await apiRequest<{ data: RevenueRowDto[] }>("/analytics/revenue-running-total", { signal });
    return body.data.map((r) => ({
      company_name: r.company_name,
      quarter_end_date: r.quarter_end_date,
      revenue: money(r.revenue),
      net_profit: money(r.net_profit),
      running_revenue_total: money(r.running_revenue_total),
      qoq_revenue_growth_pct: toNumber(r.qoq_revenue_growth_pct),
    }));
  }, [], []);
}

export function useAccounts(userId: string) {
  return useAsync<Account[]>(async (signal) => {
    const body = await apiRequest<{ data: AccountDto[] }>(`/users/${encodeURIComponent(userId)}/accounts`, { signal });
    return body.data.map((a) => ({ ...a, balance: money(a.balance) }));
  }, [userId], []);
}

export function useFixedDeposits(userId: string) {
  return useAsync<FixedDeposit[]>(async (signal) => {
    const body = await apiRequest<{ data: FixedDepositDto[] }>(
      `/users/${encodeURIComponent(userId)}/fixed-deposits`,
      { signal },
    );
    return body.data.map((f) => ({
      fd_id: f.fd_id,
      amount: money(f.principal),
      interest_rate: money(f.interest_rate),
      start_date: f.start_date,
      maturity_date: f.maturity_date,
      maturity_value: money(f.maturity_value),
      status: f.status,
    }));
  }, [userId], []);
}

export function useMarketData() {
  return useAsync<MarketStock[]>(async (signal) => {
    const body = await apiRequest<{ data: SecurityDto[] }>("/market/securities", { signal });
    return body.data.map((s) => ({
      ticker: s.ticker_symbol,
      name: s.name,
      exchange: s.exchange,
      sector: s.sector,
      price: toNumber(s.close_price),
      change: toNumber(s.change),
      change_pct: toNumber(s.change_percentage),
      volume: s.volume,
      trade_date: s.trade_date,
      consensus_rating: s.consensus_rating,
      average_target_price: toNumber(s.average_target_price),
    }));
  }, [], []);
}

export function useAdvisorClients(enabled: boolean) {
  return useAsync<AdvisorClient[]>(async (signal) => {
    if (!enabled) return [];
    const body = await apiRequest<{ data: AdvisorClientDto[] }>("/advisors/me/clients", { signal });
    return body.data.map((c) => ({
      user_id: c.user_id,
      name: `${c.first_name} ${c.last_name}`,
      assigned_on: c.assigned_on,
      assets_under_advice: money(c.assets_under_advice),
      holdings_count: c.holdings_count,
    }));
  }, [enabled], []);
}

const toTransaction = (t: TransactionDto): Transaction => ({
  transaction_id: t.transaction_id,
  txn_type: t.txn_type,
  amount: money(t.amount),
  timestamp: t.created_at,
  account_id: t.account_id,
  account_type: t.account_type,
  description: t.description,
});

/** Cursor-paginated transaction history: the first page loads on mount, loadMore() appends the next. */
export function useTransactions(userId: string, pageSize = 25) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const fetchPage = useCallback(
    (after: string | null, signal?: AbortSignal) => {
      const query = new URLSearchParams({ limit: String(pageSize) });
      if (after) query.set("cursor", after);
      return apiRequest<Page<TransactionDto>>(
        `/users/${encodeURIComponent(userId)}/transactions?${query.toString()}`,
        { signal },
      );
    },
    [userId, pageSize],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchPage(null, controller.signal)
      .then((page) => {
        setItems(page.data.map(toTransaction));
        setCursor(page.page.next_cursor);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof ApiError ? err : null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(cursor);
      setItems((prev) => [...prev, ...page.data.map(toTransaction)]);
      setCursor(page.page.next_cursor);
    } catch (err) {
      setError(err instanceof ApiError ? err : null);
    } finally {
      setLoadingMore(false);
    }
  }, [cursor, loadingMore, fetchPage]);

  return { data: items, loading, loadingMore, error, hasMore: cursor !== null, loadMore };
}
