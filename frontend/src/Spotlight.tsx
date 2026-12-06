import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Search, X } from "lucide-react";
import { navigate } from "./lib/router";
import { ScreeningBadge } from "./components/ui/StatusBadge";

type SearchItem = {
  case_id: string;
  "LGU NAME": string;
  PROVINCE: string;
  REGION: string;
  "LGU TYPE": string;
  Result: string;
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
  if (fromUrl >= 2019 && fromUrl <= 2025) return fromUrl;
  try {
    const saved = Number(sessionStorage.getItem("suri:year"));
    if (saved >= 2019 && saved <= 2025) return saved;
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
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === "function" ? next(open) : next;
    if (onOpenChange) onOpenChange(resolved);
    if (controlledOpen === undefined) setInternalOpen(resolved);
  };

  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [active, setActive] = useState(0);
  const [year, setYear] = useState<number>(activeYear);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inInput =
        target != null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setYear(activeYear());
        setOpen((prev) => !prev);
      } else if (!inInput && event.key === "/" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setYear(activeYear());
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    setYear(activeYear());
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    fetch(`/api/search?q=${encodeURIComponent(query)}&year=${year}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw Error();
        return (await res.json()) as { year: number; items: SearchItem[] };
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setItems(data.items);
          setActive(0);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [open, query, year]);

  function openCase(item: SearchItem) {
    setOpen(false);
    navigate("/brief?id=" + encodeURIComponent(item.case_id));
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
    } else if (event.key === "Enter" && items[active]) {
      event.preventDefault();
      openCase(items[active]);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setYear(activeYear());
        else setQuery("");
        setOpen(next);
      }}
    >
      {!hideTrigger && (
        <Dialog.Trigger asChild>
          <button
            type="button"
            className="spotlight-trigger brief-no-print"
            aria-label="Quick jump to LGU brief"
          >
            <span className="spotlight-trigger-inner">
              <Search size={14} aria-hidden="true" />
              <span className="spotlight-trigger-text">Search LGU…</span>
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
            inputRef.current?.focus();
          }}
        >
          <div className="spotlight-head">
            <Search size={17} aria-hidden="true" className="spotlight-icon" />
            <Dialog.Title className="sr-only">
              Jump to an LGU fiscal brief
            </Dialog.Title>
            <input
              ref={inputRef}
              type="search"
              className="spotlight-input"
              aria-label="Search LGUs, provinces, or regions"
              placeholder={`Jump to LGU brief in FY${year - 1}–FY${year}…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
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
                : `Highest FY${year} program gaps meeting review rule`}
            </span>
            <span>{items.length} shown</span>
          </div>
          <div
            className="spotlight-results"
            role="listbox"
            aria-label="Matching LGUs"
          >
            {error ? (
              <p className="spotlight-empty" role="alert">
                Could not search LGU filings right now.
              </p>
            ) : loading && items.length === 0 ? (
              <p className="spotlight-empty" role="status">
                Searching filings…
              </p>
            ) : items.length === 0 ? (
              <p className="spotlight-empty">
                No LGUs in FY{year - 1}–FY{year} match “{query.trim()}”.
              </p>
            ) : (
              items.map((item, idx) => {
                const isSelected = idx === active;
                return (
                  <a
                    key={item.case_id}
                    href={"/brief?id=" + encodeURIComponent(item.case_id)}
                    role="option"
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
                      <strong>
                        {item["LGU NAME"]}{" "}
                        <ArrowUpRight size={13} aria-hidden="true" />
                      </strong>
                      <span>
                        {item.PROVINCE} · {item.REGION} · {item["LGU TYPE"]}
                      </span>
                    </div>
                    <div className="spotlight-item-meta">
                      <ScreeningBadge result={item.Result} />
                      <span className="spotlight-gap">
                        {item["Program gap (PHP)"] == null
                          ? "Gap N/A"
                          : pesos.format(item["Program gap (PHP)"])}
                      </span>
                    </div>
                  </a>
                );
              })
            )}
          </div>
          <div className="spotlight-foot">
            <span>
              <kbd>↑</kbd> <kbd>↓</kbd> navigate
            </span>
            <span>
              <kbd>↵</kbd> open fiscal brief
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
