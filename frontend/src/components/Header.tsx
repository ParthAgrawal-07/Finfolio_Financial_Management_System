/**
 * Header — greeting, today's date and a refresh button that re-fetches the current page.
 */
import { RefreshCw } from "lucide-react";

interface HeaderProps {
  onRefresh: () => void;
  user: { name: string };
}

export function Header({ onRefresh, user }: HeaderProps) {
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";

  return (
    <header
      className="fixed right-0 top-0 z-40 flex items-center justify-between px-8 py-0 border-b border-white/8 bg-surface-950/80 backdrop-blur-xl"
      style={{ left: "var(--sidebar-width)", height: "var(--header-height)" }}
    >
      <div>
        <h1 className="text-white font-semibold text-base">
          {greeting}, <span className="text-brand-400">{user.name.split(" ")[0]}</span>
        </h1>
        <p className="text-slate-500 text-xs">
          {now.toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      <button id="header-refresh-btn" onClick={onRefresh} className="btn-ghost flex items-center gap-2" title="Refresh data">
        <RefreshCw size={16} />
        <span className="hidden sm:inline text-sm">Refresh</span>
      </button>
    </header>
  );
}
