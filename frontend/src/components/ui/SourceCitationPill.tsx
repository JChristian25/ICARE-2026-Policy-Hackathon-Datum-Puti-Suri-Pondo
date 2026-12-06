import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Tooltip } from "./Tooltip";

export function SourceCitationPill({
  label = "Sources & notes",
  content,
}: {
  label?: string;
  content: ReactNode;
}) {
  return (
    <Tooltip content={content}>
      <button
        type="button"
        className="citation-pill brief-no-print"
        aria-label={label}
      >
        <Info size={12} aria-hidden="true" />
        <span>{label}</span>
      </button>
    </Tooltip>
  );
}
