import type { ReactNode } from "react";
import { AlertCircle, SearchX } from "lucide-react";

export function LoadingState({
  label = "Loading…",
  compact = false,
}: { label?: string; compact?: boolean }) {
  if (compact) return <p className="muted state-loading-compact" role="status">{label}</p>;
  return (
    <div className="loading-shell" role="status">
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-row" />
      <p className="muted">{label}</p>
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  extra,
}: {
  message: string;
  onRetry?: () => void;
  extra?: ReactNode;
}) {
  return (
    <div className="surface state-panel state-error" role="alert">
      <div className="state-message-row">
        <AlertCircle size={18} aria-hidden="true" />
        <p>{message}</p>
      </div>
      <div className="state-actions">
        {onRetry && (
          <button type="button" className="btn" onClick={onRetry}>
            Retry
          </button>
        )}
        {extra}
      </div>
    </div>
  );
}

export function EmptyState({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="surface state-panel">
      <div className="state-message-row">
        <SearchX size={18} aria-hidden="true" className="muted" />
        <p className="muted">{message}</p>
      </div>
      {action && <div className="state-actions">{action}</div>}
    </div>
  );
}
