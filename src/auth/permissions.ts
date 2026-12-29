import type { User } from "../api/types";

export const P = {
  DASHBOARD_VIEW: "dashboard:view",
  USAGE_VIEW: "usage:view",
  USAGE_MANAGE: "usage:manage",
  AGENT_VIEW: "agent:view",
  AGENT_MANAGE: "agent:manage",
  CHAT_DEBUG: "chat:debug",
  SESSION_VIEW: "session:view",
  SESSION_MANAGE: "session:manage",
  TRACE_VIEW: "trace:view",
  MCP_VIEW: "mcp:view",
  MCP_MANAGE: "mcp:manage",
  PLUGIN_VIEW: "plugin:view",
  PLUGIN_MANAGE: "plugin:manage",
  MODEL_VIEW: "model:view",
  MODEL_MANAGE: "model:manage",
  MODEL_ASSIGN: "model:assign",
  KNOWLEDGE_VIEW: "knowledge:view",
  KNOWLEDGE_MANAGE: "knowledge:manage",
  SKILL_VIEW: "skill:view",
  SKILL_MANAGE: "skill:manage",
  APP_VIEW: "app:view",
  APP_MANAGE: "app:manage",
  ENDUSER_VIEW: "enduser:view",
  ENDUSER_MANAGE: "enduser:manage",
  VAULT_REVEAL: "vault:reveal",
  TOOLKIT_VIEW: "toolkit:view",
  TOOLKIT_MANAGE: "toolkit:manage",
  TERMINAL_VIEW: "terminal:view",
  TERMINAL_MANAGE: "terminal:manage",
  AUDIT_VIEW: "audit:view",
  IPBAN_VIEW: "ipban:view",
  IPBAN_MANAGE: "ipban:manage",
  REQUESTLOG_VIEW: "requestlog:view",
  DEVICE_VIEW: "device:view",
  DEVICE_MANAGE: "device:manage",
} as const;

export type PermissionKey = (typeof P)[keyof typeof P];

export function can(user: User | null, key: string): boolean {
  if (!user) return false;
  if (user.is_superuser) return true;
  return user.permissions.includes(key);
}

export function canAny(user: User | null, keys: readonly string[]): boolean {
  if (!user) return false;
  if (user.is_superuser) return true;
  return keys.some((key) => user.permissions.includes(key));
}

export interface MenuPermission {
  anyOf?: readonly string[];
  superuserOnly?: boolean;
}

export function canAccessMenu(user: User | null, item: MenuPermission): boolean {
  if (!user) return false;
  if (item.superuserOnly) return user.is_superuser;
  if (!item.anyOf || item.anyOf.length === 0) return true;
  return canAny(user, item.anyOf);
}