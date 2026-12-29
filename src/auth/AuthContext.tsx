import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, TOKEN_KEY } from "../api";
import { FORBIDDEN_EVENT, UNAUTHORIZED_EVENT } from "../api/client";
import type { User } from "../api/types";
import { can as canPermission, canAny as canAnyPermission } from "./permissions";

interface AuthState {
  user: User | null;
  loading: boolean;
  isSuperuser: boolean;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  can: (key: string) => boolean;
  canAny: (keys: readonly string[]) => boolean;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshingRef = useRef(false);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    api.auth
      .me()
      .then(setUser)
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handler = () => setUser(null);
    window.addEventListener(UNAUTHORIZED_EVENT, handler);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handler);
  }, []);

  const refreshUser = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      setUser(await api.auth.me());
    } catch {
      // 401 is handled by the response interceptor.
    } finally {
      refreshingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const handler = () => {
      void refreshUser();
    };
    window.addEventListener(FORBIDDEN_EVENT, handler);
    return () => window.removeEventListener(FORBIDDEN_EVENT, handler);
  }, [refreshUser]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.auth.login(username, password);
    localStorage.setItem(TOKEN_KEY, result.access_token);
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  const can = useCallback((key: string) => canPermission(user, key), [user]);
  const canAny = useCallback(
    (keys: readonly string[]) => canAnyPermission(user, keys),
    [user],
  );
  const isSuperuser = Boolean(user?.is_superuser);

  const value = useMemo(
    () => ({ user, loading, isSuperuser, login, logout, refreshUser, can, canAny }),
    [user, loading, isSuperuser, login, logout, refreshUser, can, canAny],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}