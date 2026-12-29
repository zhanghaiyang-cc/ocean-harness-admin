import type { ReactNode } from "react";
import { Spin } from "antd";
import { Navigate } from "react-router-dom";
import { useAuth } from "./AuthContext";

export function RequirePermission({
  anyOf,
  superuserOnly = false,
  children,
}: {
  anyOf?: readonly string[];
  superuserOnly?: boolean;
  children: ReactNode;
}) {
  const { user, loading, canAny, isSuperuser } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: "60vh", display: "grid", placeItems: "center" }}>
        <Spin />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  const allowed = superuserOnly
    ? isSuperuser
    : !anyOf || anyOf.length === 0 || canAny(anyOf);
  if (!allowed) return <Navigate to="/403" replace />;
  return <>{children}</>;
}