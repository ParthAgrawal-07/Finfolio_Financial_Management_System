/**
 * ClientsPage — an advisor's book of clients with assets under advice.
 * Only advisors reach this page; the API returns 403 to anyone else.
 */
import { ChevronRight, Users } from "lucide-react";
import { formatCurrency, useAdvisorClients } from "../../hooks/useFinFolioData";
import { ErrorNotice } from "../ErrorNotice";

export function ClientsPage({ onOpen }: { onOpen: (client: { userId: string; name: string }) => void }) {
  const { data: clients, loading, error } = useAdvisorClients(true);
  const total = clients.reduce((sum, c) => sum + c.assets_under_advice, 0);

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div>
        <h1 className="text-2xl font-bold text-white tracking-tight">My Clients</h1>
        <p className="text-slate-400 text-sm mt-1">Clients assigned to you, ranked by assets under advice</p>
      </div>

      <ErrorNotice error={error} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="stat-card">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Clients</span>
          <p className="text-2xl font-bold font-mono text-white mt-2">{loading ? "…" : clients.length}</p>
        </div>
        <div className="stat-card">
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Assets Under Advice</span>
          <p className="text-2xl font-bold font-mono text-accent-cyan mt-2">{loading ? "…" : formatCurrency(total)}</p>
        </div>
      </div>

      <div className="glass-card p-6">
        {loading ? (
          <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="skeleton h-14 w-full rounded-xl" />)}</div>
        ) : clients.length === 0 ? (
          <p className="text-center text-slate-500 py-10 flex flex-col items-center gap-2"><Users size={20} />No clients assigned yet.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {clients.map((c) => (
              <li key={c.user_id}>
                <button
                  onClick={() => onOpen({ userId: c.user_id, name: c.name })}
                  className="w-full flex items-center justify-between gap-4 py-4 px-2 rounded-xl hover:bg-white/5 transition-colors text-left"
                >
                  <div>
                    <p className="text-white font-medium">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.user_id} · client since {c.assigned_on} · {c.holdings_count} holdings</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-200">{formatCurrency(c.assets_under_advice)}</span>
                    <ChevronRight size={16} className="text-slate-500" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
