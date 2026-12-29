import type { ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";

export function Can({
  anyOf,
  superuserOnly = false,
  fallback = null,
  children,
}: {
  anyOf?: readonly string[];
  superuserOnly?: boolean;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { canAny, isSuperuser } = useAuth();
  const allowed = superuserOnly
    ? isSuperuser
    : !anyOf || anyOf.length === 0 || canAny(anyOf);
  return <>{allowed ? children : fallback}</>;
}