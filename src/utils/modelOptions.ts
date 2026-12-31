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

export function supportsRelay(type: LlmProvider["model_type"]): boolean {
  return type === "task" || type === "embedding";
}

export function relayEnabled(provider: LlmProvider): boolean {
  return supportsRelay(provider.model_type) && provider.relay_enabled;
}

export function relayOptionLabel(provider: LlmProvider): string {
  const suffix = provider.model_type === "embedding" ? " · 向量" : "";
  return providerOptionLabel(provider, provider.provider_key + suffix);
}
