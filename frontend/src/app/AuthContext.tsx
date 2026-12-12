import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, getToken, setToken } from "../lib/api";
import type { AppConfig, Me } from "../lib/types";

interface AuthState {
  user: Me | null; config: AppConfig | null; loading: boolean;
  login(email: string, password: string): Promise<Me>;
  registerDoctor(data: { display_name: string; email: string; password: string; invite_code: string }): Promise<Me>;
  logout(): void;
  refresh(): Promise<void>;
  setUser(u: Me): void;
}
const Ctx = createContext<AuthState>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); return; }
    try { setUser((await api<{ user: Me }>("/me")).user); } catch { setUser(null); }
  }, []);

  useEffect(() => {
    Promise.all([refresh(), api<AppConfig>("/config").then(setConfig).catch(() => null)]).finally(() => setLoading(false));
    const onLogout = () => setUser(null);
    const onProgress = () => { refresh(); };
    window.addEventListener("reconnect:logout", onLogout);
    window.addEventListener("reconnect:progress", onProgress);
    return () => {
      window.removeEventListener("reconnect:logout", onLogout);
      window.removeEventListener("reconnect:progress", onProgress);
    };
  }, [refresh]);

  const login = async (email: string, password: string) => {
    const r = await api<{ token: string; user: Me }>("/auth/login", { body: { email, password } });
    setToken(r.token); setUser(r.user);
    return r.user;
  };
  const registerDoctor = async (data: { display_name: string; email: string; password: string; invite_code: string }) => {
    const r = await api<{ token: string; user: Me }>("/auth/register", { body: data });
    setToken(r.token); setUser(r.user);
    return r.user;
  };
  const logout = () => { setToken(null); setUser(null); };

  return <Ctx.Provider value={{ user, config, loading, login, registerDoctor, logout, refresh, setUser }}>{children}</Ctx.Provider>;
}
