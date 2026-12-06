import type { ReactNode } from "react";

interface Metric {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
}

export function MetricStrip({ metrics, label }: { metrics: Metric[]; label: string }) {
  return (
    <dl className="metric-strip" aria-label={label}>
      {metrics.map((metric) => (
        <div key={metric.label}>
          <dt>{metric.label}</dt>
          <dd><strong>{metric.value}</strong></dd>
          {metric.detail && <dd className="metric-strip-detail">{metric.detail}</dd>}
        </div>
      ))}
    </dl>
  );
}
