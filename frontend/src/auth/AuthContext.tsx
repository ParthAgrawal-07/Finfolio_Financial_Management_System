/**
 * Session state. The JWT lives in sessionStorage (cleared when the tab
 * closes) and is validated against /auth/me on load, so a stale or forged
 * token never shows a logged-in screen.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { apiRequest, setUnauthorizedHandler, tokenStore } from "../api/client";
import type { LoginResponse, UserProfile } from "../api/types";

interface AuthState {
  user: UserProfile | null;
  restoring: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [restoring, setRestoring] = useState(() => tokenStore.get() !== null);

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  useEffect(() => {
    if (!tokenStore.get()) return;
    apiRequest<{ data: UserProfile }>("/auth/me")
      .then(({ data }) => setUser(data))
      .catch(() => tokenStore.clear())
      .finally(() => setRestoring(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const result = await apiRequest<LoginResponse>("/auth/login", { method: "POST", body: { email, password } });
    tokenStore.set(result.access_token);
    setUser(result.user);
  }, []);

  const value = useMemo(() => ({ user, restoring, login, logout }), [user, restoring, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

export function displayName(user: Pick<UserProfile, "first_name" | "last_name">): string {
  return `${user.first_name} ${user.last_name}`;
}
