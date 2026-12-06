type BadgeValue = string | number | null | undefined;

export function screeningBadgeClass(
  result: BadgeValue,
  flags?: BadgeValue,
): string {
  if (result === "Meets review rule") return "badge badge-warn";
  if (result === "Does not meet review rule") {
    return String(flags || "").includes("Over-expenditure")
      ? "badge badge-neutral"
      : "badge badge-ok";
  }
  return "badge badge-neutral";
}

export function reviewStatusBadgeClass(status: BadgeValue): string {
  if (status === "Closed") return "badge badge-ok";
  if (status === "Evidence requested" || status === "Follow-up assigned") {
    return "badge badge-info";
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

export function ReviewStatusBadge({ status }: { status: BadgeValue }) {
  return (
    <span className={reviewStatusBadgeClass(status)}>
      {status ?? "Awaiting review"}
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
