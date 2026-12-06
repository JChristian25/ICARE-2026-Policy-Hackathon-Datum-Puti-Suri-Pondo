const intFmt = new Intl.NumberFormat("en-PH");
const pluralRules = new Intl.PluralRules("en");

const phpExactFmt = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const phpCompactFmt = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});

export function formatInt(value: number | null | undefined, fallback = "Unavailable"): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return intFmt.format(Math.round(value));
}

export function formatPopulation(value: number | null | undefined, year?: number | null): string {
  if (value == null || !Number.isFinite(value)) return "Unavailable";
  const count = intFmt.format(Math.round(value));
  return year ? `${count} (${year} PSA)` : count;
}

export function formatPhp(value: number | null | undefined, fallback = "Unavailable"): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return phpExactFmt.format(value);
}

export function formatCompactPhp(value: number | null | undefined, fallback = "Unavailable"): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return phpCompactFmt.format(value);
}

export function formatPerResident(value: number | null | undefined, fallback = "Unavailable"): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return `${phpExactFmt.format(value)} / resident`;
}

export function formatPct(value: number | null | undefined, decimals = 1, fallback = "Unavailable"): string {
  if (value == null || !Number.isFinite(value)) return fallback;
  return `${value.toFixed(decimals)}%`;
}

export function unavailableText(reason?: string | null): string {
  return reason && reason.trim() ? reason : "Unavailable";
}

export function plural(count: number | null | undefined, one: string, other = `${one}s`): string {
  return pluralRules.select(Math.abs(count ?? 0)) === "one" ? one : other;
}

export function formatCountLabel(
  count: number | null | undefined,
  one: string,
  other = `${one}s`,
  fallback = "Unavailable",
): string {
  if (count == null || !Number.isFinite(count)) return fallback;
  return `${formatInt(count)} ${plural(count, one, other)}`;
}
