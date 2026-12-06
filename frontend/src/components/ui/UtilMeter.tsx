export function UtilMeter({
  pct,
  cutoff = 50,
}: {
  pct: number | null | undefined;
  cutoff?: number;
}) {
  if (pct == null || Number.isNaN(Number(pct))) return null;
  const num = Number(pct);
  const clamped = Math.min(100, Math.max(0, num));
  const below = num < cutoff;
  return (
    <div className="util-meter" aria-hidden="true">
      <div
        className={
          below
            ? "util-meter-fill util-meter-warn"
            : "util-meter-fill util-meter-ok"
        }
        style={{ width: `${clamped}%` }}
      />
      <div className="util-meter-cutoff" style={{ left: `${cutoff}%` }} />
    </div>
  );
}
