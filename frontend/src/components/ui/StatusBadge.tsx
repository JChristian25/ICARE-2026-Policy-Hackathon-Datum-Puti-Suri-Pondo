import type { ReactNode } from "react";

type BadgeValue = string | number | null | undefined;

export function AuthorityTag({ children }: { children: ReactNode }) {
  return <span className="authority-pill">{children}</span>;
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
