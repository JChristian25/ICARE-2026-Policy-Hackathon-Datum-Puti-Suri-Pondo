import type { ReactNode } from "react";

type BadgeValue = string | number | null | undefined;

export function AuthorityTag({ children, authority = "local" }: {
  children: ReactNode;
  authority?: "local" | "national";
}) {
  const national = authority === "national" ||
    (typeof children === "string" && children.startsWith("National DPWH"));
  return <span className={national ? "authority-pill authority-national" : "authority-pill"}>{children}</span>;
}

export function UnavailableTag({
  children = "Evidence unavailable",
}: { children?: ReactNode }) {
  return <span className="unavailable-chip">{children}</span>;
}

export function screeningBadgeClass(
  result: BadgeValue,
  flags?: BadgeValue,
): string {
  if (result === "Meets review rule") return "badge badge-warn";
  if (result === "Does not meet review rule") {
    return String(flags ?? "").includes("Over-expenditure")
      ? "badge badge-neutral"
      : "badge badge-ok";
  }
  return "badge badge-neutral";
}

export function complianceBadgeClass(status: BadgeValue): string {
  if (status === "Compliant") return "badge badge-ok";
  if (status === "Confirmed non-compliance") return "badge badge-danger";
  return "badge badge-neutral";
}

export function ScreeningBadge({
  result,
  flags,
}: {
  result: BadgeValue;
  flags?: BadgeValue;
}) {
  return (
    <span className={screeningBadgeClass(result, flags)}>
      {result ?? "N/A"}
    </span>
  );
}

export function ComplianceBadge({ status }: { status: BadgeValue }) {
  return (
    <span className={complianceBadgeClass(status)}>
      {status ?? "Insufficient evidence"}
    </span>
  );
}

const matchLabels = {
  verified_direct: "Verified direct match",
  related_context: "Related context",
  ambiguous_or_general: "Ambiguous or general",
};

export function MatchStrengthBadge({ strength }: { strength?: keyof typeof matchLabels | null }) {
  if (!strength) return <UnavailableTag>Match unavailable</UnavailableTag>;
  return (
    <span className={strength === "verified_direct" ? "badge badge-info" : "badge badge-neutral"}>
      {matchLabels[strength]}
    </span>
  );
}
