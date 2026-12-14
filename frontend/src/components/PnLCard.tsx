/**
 * PnL cards: unrealised P&L, portfolio value and position count.
 * Every figure comes from the API; return is measured against cost basis.
 */
import { TrendingUp, TrendingDown, IndianRupee, Activity } from "lucide-react";
import { formatCurrency, type Holding } from "../hooks/useFinFolioData";
import { clsx } from "clsx";

interface PnLCardProps {
  totalPnL: number;
  totalMarketValue: number;
  totalCostBasis: number;
  unpricedHoldings: number;
  holdings: Holding[];
  cached: boolean;
  loading: boolean;
}

function SkeletonStat() {
  return (
    <div className="stat-card opacity-100">
      <div className="skeleton h-4 w-24 mb-2" />
      <div className="skeleton h-8 w-40" />
      <div className="skeleton h-3 w-28 mt-1" />
    </div>
  );
}

export function PnLCard({
  totalPnL,
  totalMarketValue,
  totalCostBasis,
  unpricedHoldings,
  holdings,
  cached,
  loading,
}: PnLCardProps) {
  if (loading) {
    return (
      <>
        <SkeletonStat />
        <SkeletonStat />
        <SkeletonStat />
      </>
    );
  }

  const isPositive = totalPnL >= 0;
  // Return is measured only against the cost of holdings that have a price.
  const pricedCost = holdings
    .filter((h) => h.current_price !== null)
    .reduce((sum, h) => sum + h.average_buy_price * h.quantity_owned, 0);
  const pnlPercent = pricedCost > 0 ? (totalPnL / pricedCost) * 100 : 0;
  const sectors = [...new Set(holdings.map((h) => h.sector))];

  return (
    <>
      {/* Total Unrealised PnL */}
      <div id="pnl-card-total" className={clsx("stat-card stagger-1", isPositive ? "border-accent-green/20" : "border-accent-red/20")}>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Unrealised P&amp;L</span>
          <span className={clsx("flex items-center justify-center w-8 h-8 rounded-xl", isPositive ? "bg-accent-green/15 text-accent-green" : "bg-accent-red/15 text-accent-red")}>
            {isPositive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
          </span>
        </div>
        <div>
          <p className={clsx("text-3xl font-bold tracking-tight font-mono", isPositive ? "text-accent-green" : "text-accent-red")}>
            {isPositive ? "+" : ""}{formatCurrency(totalPnL)}
          </p>
          <p className="text-slate-400 text-sm mt-1 flex items-center gap-1">
            <span className={clsx("font-semibold", isPositive ? "text-accent-green" : "text-accent-red")}>
              {isPositive ? "▲" : "▼"} {Math.abs(pnlPercent).toFixed(2)}%
            </span>
            <span>return on cost</span>
          </p>
        </div>
        {cached && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/15 text-brand-300 border border-brand-500/20 w-fit">
            ⚡ Served from Redis cache
          </span>
        )}
      </div>

      {/* Total Market Value */}
      <div id="pnl-card-market-value" className="stat-card stagger-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Portfolio Value</span>
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-brand-500/15 text-brand-400">
            <IndianRupee size={16} />
          </span>
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight font-mono text-white">{formatCurrency(totalMarketValue)}</p>
          <p className="text-slate-400 text-sm mt-1">At latest close · cost {formatCurrency(totalCostBasis, true)}</p>
        </div>
        {unpricedHoldings > 0 && (
          <span className="badge-neutral w-fit">{unpricedHoldings} holding{unpricedHoldings === 1 ? "" : "s"} without a price yet</span>
        )}
      </div>

      {/* Positions */}
      <div id="pnl-card-positions" className="stat-card stagger-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Positions</span>
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-accent-cyan/15 text-accent-cyan">
            <Activity size={16} />
          </span>
        </div>
        <div>
          <p className="text-3xl font-bold tracking-tight text-white">{holdings.length}</p>
          <p className="text-slate-400 text-sm mt-1">Across {sectors.length} sector{sectors.length === 1 ? "" : "s"}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {sectors.slice(0, 5).map((s) => <span key={s} className="badge-neutral">{s}</span>)}
        </div>
      </div>
    </>
  );
}
