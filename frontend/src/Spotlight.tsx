import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUpRight, Search, X } from "lucide-react";
import { navigate } from "./lib/router";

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
  "Review status": string;
};

const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  notation: "compact",
  maximumFractionDigits: 2,
});

function resultTone(result: string) {
  if (result === "Meets review rule") return "badge badge-warn";
  if (result === "Does not meet review rule") return "badge badge-ok";
  return "badge badge-neutral";
}

function statusTone(status: string) {
  if (status === "Closed") return "badge badge-ok";
  if (status === "Evidence requested" || status === "Follow-up assigned")
    return "badge badge-info";
  return "badge badge-neutral";
}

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

export default function Spotlight() {
  const [open, setOpen] = useState(false);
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
  }, []);

  useEffect(() => {
    if (!open) return;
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
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="spotlight-trigger brief-no-print"
          aria-label="Quick jump to LGU brief"
        >
          <Search size={15} aria-hidden="true" />
          <span className="spotlight-trigger-text">Search LGU or province…</span>
          <kbd aria-hidden="true">⌘K</kbd>
        </button>
      </Dialog.Trigger>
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
            <Search size={18} aria-hidden="true" className="spotlight-icon" />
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
              <X size={16} />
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
          <div className="spotlight-results" role="listbox" aria-label="Matching LGUs">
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
                        {item["LGU NAME"]} <ArrowUpRight size={13} aria-hidden="true" />
                      </strong>
                      <span>
                        {item.PROVINCE} · {item.REGION} · {item["LGU TYPE"]}
                      </span>
                    </div>
                    <div className="spotlight-item-meta">
                      <span className={resultTone(item.Result)}>{item.Result}</span>
                      {item.Result === "Meets review rule" && (
                        <span className={statusTone(item["Review status"])}>
                          {item["Review status"]}
                        </span>
                      )}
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
