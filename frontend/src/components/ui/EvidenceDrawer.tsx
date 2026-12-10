import { useState, type CSSProperties, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, X } from "lucide-react";

export function CopyIdButton({
  value,
  label = "Copy ID",
}: {
  value: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return (
    <button
      type="button"
      className="copy-id-btn"
      onClick={() => void copy()}
      aria-label={copied ? `${label} copied` : label}
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      <span>{copied ? "Copied" : label}</span>
    </button>
  );
}

export function EvidenceDrawer({
  open,
  onOpenChange,
  title,
  subtitle,
  badge,
  children,
  footer,
  maxWidth = "540px",
  trigger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: string;
  trigger?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="evidence-drawer-overlay brief-no-print" />
        <Dialog.Content
          className="evidence-drawer brief-no-print"
          style={{ "--drawer-max": maxWidth } as CSSProperties}
          {...(subtitle ? {} : { "aria-describedby": undefined })}
        >
          <div className="evidence-drawer-handle" aria-hidden="true" />
          <header className="evidence-drawer-head">
            <div className="evidence-drawer-titles">
              {badge && <div className="evidence-drawer-badge">{badge}</div>}
              <Dialog.Title className="evidence-drawer-title">{title}</Dialog.Title>
              {subtitle && (
                <Dialog.Description className="evidence-drawer-sub">
                  {subtitle}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close className="spotlight-close" aria-label={`Close ${title}`}>
              <X size={16} aria-hidden="true" />
            </Dialog.Close>
          </header>
          <div className="evidence-drawer-body">{children}</div>
          {footer && <footer className="evidence-drawer-foot">{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
