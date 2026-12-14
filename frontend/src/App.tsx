/**
 * App shell: session gate, layout and page switching.
 *
 * Clients see their own data. Advisors start on their client list and can
 * open any assigned client's pages read-only; the API enforces the same rule,
 * so the UI is a convenience, not the security boundary.
 */
import { useCallback, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { Dashboard } from "./components/Dashboard";
import { LoginPage } from "./components/pages/LoginPage";
import { PortfolioPage } from "./components/pages/PortfolioPage";
import { AnalyticsPage } from "./components/pages/AnalyticsPage";
import { TransactionsPage } from "./components/pages/TransactionsPage";
import { MarketsPage } from "./components/pages/MarketsPage";
import { AccountsPage } from "./components/pages/AccountsPage";
import { ClientsPage } from "./components/pages/ClientsPage";
import { displayName, useAuth } from "./auth/AuthContext";

const PERSONAL_PAGES = new Set(["dashboard", "portfolio", "transactions", "accounts"]);

interface ViewedClient { userId: string; name: string }

export default function App() {
  const { user, restoring, logout } = useAuth();
  const isAdvisor = user?.role === "Advisor";
  const [activeNav, setActiveNav] = useState<string | null>(null);
  const [client, setClient] = useState<ViewedClient | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);
  const handleLogout = useCallback(() => {
    setClient(null);
    setActiveNav(null);
    logout();
  }, [logout]);

  if (restoring) {
    return <div className="min-h-screen bg-surface-950 flex items-center justify-center text-slate-500 text-sm">Restoring your session…</div>;
  }
  if (!user) return <LoginPage />;

  const page = activeNav ?? (isAdvisor ? "clients" : "dashboard");
  // Whose data the personal pages show: yourself, or the client an advisor opened.
  const subjectId = isAdvisor ? client?.userId : user.user_id;

  const openClient = (c: ViewedClient) => {
    setClient(c);
    setActiveNav("portfolio");
  };

  let content: React.ReactNode;
  if (page === "clients" && isAdvisor) content = <ClientsPage onOpen={openClient} />;
  else if (page === "analytics") content = <AnalyticsPage />;
  else if (page === "markets") content = <MarketsPage />;
  else if (PERSONAL_PAGES.has(page) && !subjectId) {
    content = (
      <div className="glass-card p-10 text-center text-slate-400">
        Pick a client on the <button className="text-brand-400 underline" onClick={() => setActiveNav("clients")}>Clients</button> page to see their {page}.
      </div>
    );
  } else if (subjectId) {
    content =
      page === "portfolio" ? <PortfolioPage userId={subjectId} /> :
      page === "transactions" ? <TransactionsPage userId={subjectId} /> :
      page === "accounts" ? <AccountsPage userId={subjectId} /> :
      <Dashboard userId={subjectId} />;
  }

  return (
    <div className="flex min-h-screen bg-surface-950">
      <Sidebar
        activeItem={page}
        onNavigate={setActiveNav}
        user={{ name: displayName(user), email: user.email, role: user.role }}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col" style={{ marginLeft: "var(--sidebar-width)" }}>
        <Header onRefresh={handleRefresh} user={{ name: displayName(user) }} />

        <div className="flex-1 p-6 overflow-auto" style={{ paddingTop: "calc(var(--header-height) + 24px)" }}>
          {isAdvisor && client && PERSONAL_PAGES.has(page) && (
            <div className="mb-4 flex items-center justify-between rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2.5 text-sm">
              <span className="text-brand-200">Viewing <strong>{client.name}</strong> ({client.userId}) as their advisor · read-only</span>
              <button className="text-brand-300 hover:text-white" onClick={() => { setClient(null); setActiveNav("clients"); }}>
                Back to clients
              </button>
            </div>
          )}
          <div key={`${page}-${subjectId ?? "none"}-${refreshKey}`}>{content}</div>
        </div>
      </div>
    </div>
  );
}
