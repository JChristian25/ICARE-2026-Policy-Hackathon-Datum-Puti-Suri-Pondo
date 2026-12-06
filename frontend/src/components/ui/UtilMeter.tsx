export function UtilMeter({
  pct,
  cutoff = 50,
  showCutoffLabel = false,
}: {
  pct: number | null | undefined;
  cutoff?: number;
  showCutoffLabel?: boolean;
}) {
  if (pct == null || !Number.isFinite(Number(pct))) return null;
  const num = Number(pct);
  const clamped = Math.min(100, Math.max(0, num));
  const clampedCutoff = Math.min(100, Math.max(0, cutoff));
  const tone = num > 100 ? "neutral" : num < cutoff ? "warn" : "ok";
  return (
    <>
      <div className="util-meter" aria-hidden="true">
        <div
          className={`util-meter-fill util-meter-${tone}`}
          data-tone={tone}
          style={{ width: `${clamped}%` }}
        />
        <div className="util-meter-cutoff" style={{ left: `${clampedCutoff}%` }} />
      </div>
      {showCutoffLabel && <span className="util-meter-label">{cutoff}% cutoff</span>}
    </>
  );
}
