import { useEffect, useState, useSyncExternalStore } from "react";
import { CheckCircle2, Info, AlertTriangle, X } from "lucide-react";

export type ToastTone = "default" | "ok" | "warn";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
  action?: ToastAction;
  durationMs?: number;
}

interface ToastState extends ToastOptions {
  id: number;
}

let currentToast: ToastState | null = null;
let nextId = 1;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export const actionToast = {
  show(options: ToastOptions) {
    currentToast = { ...options, id: nextId++ };
    emit();
  },
  dismiss(id?: number) {
    if (id !== undefined && currentToast?.id !== id) return;
    if (currentToast === null) return;
    currentToast = null;
    emit();
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return currentToast;
}

export function ActionToastViewport() {
  const toast = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        actionToast.dismiss(toast.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toast]);

  useEffect(() => {
    if (!toast || paused) return;
    const delay = toast.durationMs ?? 3200;
    const timer = window.setTimeout(() => actionToast.dismiss(toast.id), delay);
    return () => window.clearTimeout(timer);
  }, [toast, paused]);

  if (!toast) return null;

  const ToneIcon =
    toast.tone === "ok"
      ? CheckCircle2
      : toast.tone === "warn"
        ? AlertTriangle
        : Info;

  return (
    <div
      key={toast.id}
      className={`action-toast action-toast-${toast.tone ?? "default"} brief-no-print`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <ToneIcon className="action-toast-icon" size={15} aria-hidden="true" />
      <span className="action-toast-message">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="action-toast-btn"
          onClick={() => {
            const action = toast.action;
            actionToast.dismiss(toast.id);
            action?.onClick();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        className="action-toast-close"
        aria-label="Dismiss notification"
        onClick={() => actionToast.dismiss(toast.id)}
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
