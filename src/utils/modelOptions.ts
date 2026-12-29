import type { LlmProvider } from "../api/types";

export function selectableProviders(
  providers: LlmProvider[],
  predicate: (provider: LlmProvider) => boolean,
  selected: string | string[] = [],
): LlmProvider[] {
  const selectedKeys = new Set(
    typeof selected === "string" ? (selected ? [selected] : []) : selected,
  );
  return providers.filter(
    (provider) =>
      (predicate(provider) && provider.is_active) ||
      selectedKeys.has(provider.provider_key),
  );
}

export function providerOptionLabel(provider: LlmProvider, base = provider.provider_key): string {
  return provider.is_active ? base : `${base}（已停用）`;
}
