import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth/AuthContext";

const TOKEN_RE = /<(IDCARD|PHONENUM):([0-9A-HJKMNP-TV-Z]{26})>/g;
const BATCH = 20;

export function collectVaultIds(text: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const match of (text || "").matchAll(TOKEN_RE)) {
    const id = match[2];
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

function chunks(ids: string[]): string[][] {
  const result: string[][] = [];
  for (let index = 0; index < ids.length; index += BATCH) {
    result.push(ids.slice(index, index + BATCH));
  }
  return result;
}

/**
 * 后台展示约定：超级管理员直接显示明文，普通管理员显示 oh_vault.mask。
 * 任何请求失败都回退到原始 token，便于排查。
 */
export function useVaultDisplay(text: string) {
  const { isSuperuser } = useAuth();
  const [resolved, setResolved] = useState<Record<string, string>>({});
  const ids = useMemo(() => collectVaultIds(text || ""), [text]);
  const idKey = ids.join(",");

  useEffect(() => {
    if (!ids.length) return;
    let alive = true;
    void (async () => {
      const next: Record<string, string> = {};
      for (const part of chunks(ids)) {
        try {
          if (isSuperuser) {
            const { items } = await api.vault.reveal(part);
            items.forEach((item) => {
              const value = item.revealed ? item.value : null;
              if (value) next[item.vault_id] = value;
              else if (item.mask) next[item.vault_id] = item.mask;
            });
          } else {
            const { items } = await api.vault.masks(part);
            items.forEach((item) => {
              if (item.mask) next[item.vault_id] = item.mask;
            });
          }
        } catch {
          // 失败保留原始 token
        }
      }
      if (alive) setResolved(next);
    })();
    return () => {
      alive = false;
    };
  }, [idKey, isSuperuser]);

  const display = useMemo(
    () =>
      (text || "").replace(
        TOKEN_RE,
        (match, _sort, id) => resolved[id] ?? match,
      ),
    [text, resolved],
  );

  return { display, hasTokens: ids.length > 0 };
}

export function VaultText({ text, className }: { text: string; className?: string }) {
  const { display } = useVaultDisplay(text);
  return <span className={className}>{display}</span>;
}