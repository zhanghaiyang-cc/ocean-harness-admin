import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

export function formatTime(
  value: string | null | undefined,
  pattern = "YYYY-MM-DD HH:mm:ss",
): string {
  if (!value) return "-";
  return dayjs.utc(value).local().format(pattern);
}

export function formatTokens(value: number | null | undefined): string {
  const amount = Number(value || 0);
  const abs = Math.abs(amount);
  if (abs >= 999_500_000) {
    return `${compact(amount / 1_000_000_000)}B`;
  }
  if (abs >= 999_500) {
    return `${compact(amount / 1_000_000)}M`;
  }
  if (abs >= 1_000) {
    return `${compact(amount / 1_000)}k`;
  }
  return amount.toLocaleString("zh-CN");
}

function compact(value: number): string {
  return Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(1).replace(/\.0$/, "");
}

export function formatCurrency(
  value: number | null | undefined,
  currency = "CNY",
): string {
  const amount = Number(value || 0);
  const symbol =
    currency === "CNY" ? "¥" : currency === "USD" ? "$" : `${currency} `;
  return `${symbol}${amount.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatMoney(value: number | null | undefined): string {
  return formatCurrency(value, "CNY");
}

export function formatBudgetAmount(metric: string | undefined, value: number): string {
  return metric === "tokens" ? formatTokens(value) : formatMoney(value);
}
