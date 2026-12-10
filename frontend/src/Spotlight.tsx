import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Search, X } from "lucide-react";
import { caseHref, navigate } from "./lib/router";
import { formatPct } from "./lib/format";
import { useSlidingIndicator } from "./lib/useSlidingIndicator";
import { ScreeningBadge } from "./components/ui/StatusBadge";

type SearchItem = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  Result: string;
  "Statutory flags"?: string | null;
  "Earlier %": number | null;
  "Latest %": number | null;
  "Program gap (PHP)": number | null;
};

const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});

export function activeYear(): number {
  const fromUrl = Number(new URLSearchParams(window.location.search).get("year"));
  if (Number.isInteger(fromUrl) && fromUrl >= 2019 && fromUrl <= 2025) return fromUrl;
  try {
    const saved = Number(sessionStorage.getItem("suri:year"));
    if (Number.isInteger(saved) && saved >= 2019 && saved <= 2025) return saved;
  } catch {
    // Ignore storage unavailability.
  }
  return 2024;
}

export default function Spotlight({
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
}: {
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  hideTrigger?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  function setOpen(next: boolean) {
    if (next) {
      openerRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      capturedOnOpenRef.current = true;
      setYear(activeYear());
    } else {
      capturedOnOpenRef.current = false;
      setQuery("");
      setResult(null);
    }
    onOpenChange?.(next);
    if (controlledOpen === undefined) setInternalOpen(next);
  }

  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{
    year: number;
    query: string;
    items: SearchItem[];
    error?: boolean;
  } | null>(null);
  const [active, setActive] = useState(0);
  const [year, setYear] = useState<number>(activeYear);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement>(null);
  const openRef = useRef(open);
  const capturedOnOpenRef = useRef(false);
  useLayoutEffect(() => {
    openRef.current = open;
  }, [open]);
  const listboxRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = result?.year === year && result.query === query ? result : null;
  const items = current?.items ?? [];
  const loading = open && !current;
  const optionId = (index: number) => `${listId}-option-${index}`;
  const listboxIndicatorRef = useSlidingIndicator(
    listboxRef,
    ".spotlight-item-active",
    [open, active, items.length, query, loading],
    { duration: 0.14 },
  );

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target;
    const inInput = target instanceof HTMLElement &&
      (target.matches("input, textarea, select") || target.isContentEditable);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setOpen(!open);
    } else if (!open && !inInput && event.key === "/" && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      setOpen(true);
    }
  });

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`/api/search?q=${encodeURIComponent(query)}&year=${year}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        return (await res.json()) as { year: number; items: SearchItem[] };
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setResult({ year, query, items: data.items });
          setActive(0);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ year, query, items: [], error: true });
        }
      });
    return () => controller.abort();
  }, [open, query, year]);

  useEffect(() => {
    if (open && !loading) {
      document.getElementById(`${listId}-option-${active}`)?.scrollIntoView({ block: "nearest" });
    }
  }, [open, loading, listId, active]);

  function openCase(item: SearchItem) {
    setOpen(false);
    navigate(caseHref(item.case_id));
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((idx) => (items.length ? (idx + 1) % items.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((idx) =>
        items.length ? (idx - 1 + items.length) % items.length : 0,
      );
    } else if (event.key === "Enter" && !loading && items[active]) {
      event.preventDefault();
      openCase(items[active]);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={setOpen}
    >
      {!hideTrigger && (
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="spotlight-trigger brief-no-print"
            aria-label="Search LGUs"
          >
            <span className="spotlight-trigger-inner">
              <Search size={14} aria-hidden="true" />
              <span className="spotlight-trigger-text">Search LGUs</span>
            </span>
            <kbd aria-hidden="true">⌘K</kbd>
          </button>
        </Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="spotlight-overlay brief-no-print" />
        <Dialog.Content
          className="spotlight-dialog brief-no-print"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (!capturedOnOpenRef.current) {
              openerRef.current = document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
            }
            capturedOnOpenRef.current = false;
            setYear(activeYear());
            inputRef.current?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (openRef.current) return;
            const target = openerRef.current;
            openerRef.current = null;
            target?.focus();
          }}
        >
          <div className="spotlight-head">
            <Search size={17} aria-hidden="true" className="spotlight-icon" />
            <Dialog.Title className="sr-only">
              Find an LGU case
            </Dialog.Title>
            <input
              ref={inputRef}
              type="search"
              className="spotlight-input"
              role="combobox"
              aria-label="Search LGUs"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={items[active] ? optionId(active) : undefined}
              placeholder="Search by LGU name, province, or region…"
              value={query}
              onChange={(e) => {
                setResult(null);
                setQuery(e.target.value);
              }}
              onKeyDown={handleKeyDown}
            />
            <Dialog.Close className="spotlight-close" aria-label="Close search">
              <X size={15} />
            </Dialog.Close>
          </div>
          <div className="spotlight-sub">
            <span>
              {query.trim()
                ? `Matches in FY${year - 1}–FY${year}`
                : `Top FY${year} LGUs needing document review`}
            </span>
            <span>{items.length} shown</span>
          </div>
          <div className="spotlight-results">
            {current?.error ? (
              <p className="spotlight-empty" role="alert">
                Could not search LGU filings right now.
              </p>
            ) : loading ? (
              <p className="spotlight-empty" role="status">
                Searching filings…
              </p>
            ) : items.length === 0 ? (
              <div className="spotlight-empty-wrap">
                <p className="spotlight-empty">
                  No LGUs in FY{year - 1}–FY{year} match “{query.trim()}”.
                </p>
                {query.trim() && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      setResult(null);
                      setQuery("");
                      inputRef.current?.focus();
                    }}
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : null}
            <div
              ref={listboxRef}
              id={listId}
              className="has-sliding-indicator"
              role="listbox"
              aria-label="Matching LGUs"
              aria-busy={loading}
            >
              <span
                ref={listboxIndicatorRef}
                className="sliding-indicator spotlight-active-pill"
                aria-hidden="true"
                role="presentation"
              />
              {items.map((item, idx) => {
                const isSelected = idx === active;
                return (
                  <a
                    key={item.case_id}
                    href={caseHref(item.case_id)}
                    id={optionId(idx)}
                    role="option"
                    tabIndex={-1}
                    aria-selected={isSelected}
                    className={
                      isSelected
                        ? "spotlight-item spotlight-item-active"
                        : "spotlight-item"
                    }
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => setOpen(false)}
                  >
                    <div className="spotlight-item-main">
                      <strong title={item["LGU NAME"]}>
                        {item["LGU NAME"]}{" "}
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </strong>
                      <span title={`${item.PROVINCE} · ${item.REGION} · ${item["LGU TYPE"]}`}>
                        {item.PROVINCE} · {item.REGION} · {item["LGU TYPE"]}
                      </span>
                    </div>
                    <div className="spotlight-item-meta">
                      {(item["Earlier %"] != null || item["Latest %"] != null) && (
                        <span className="spotlight-util">
                          {formatPct(item["Earlier %"])} → {formatPct(item["Latest %"])}
                        </span>
                      )}
                      <ScreeningBadge result={item.Result} flags={item["Statutory flags"]} />
                      <span className="spotlight-gap">
                        {item["Program gap (PHP)"] == null
                          ? "Gap N/A"
                          : pesos.format(item["Program gap (PHP)"])}
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
          <div className="spotlight-foot">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> navigate
            </span>
            <span>
              <kbd>↵</kbd> open case
            </span>
            <span>
              <kbd>Esc</kbd> close
            </span>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
