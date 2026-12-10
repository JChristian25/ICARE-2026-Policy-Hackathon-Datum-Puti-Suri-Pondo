import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import gsap from "gsap";
import { Button } from "../components/ui/button";
import "./branch-playback.css";

export const evidenceDate = new Intl.DateTimeFormat("en-PH", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});

export type BranchStop = {
  id: string;
  label: string;
  kind: string;
  variant?: "year" | "release" | "project";
};

export function BranchPlayback<Stop extends BranchStop>({
  stops,
  initialId,
  activeId: controlledId,
  onActiveChange,
  children,
}: {
  stops: Stop[];
  initialId: string;
  activeId?: string;
  onActiveChange?: (id: string) => void;
  children: (stop: Stop, playing: boolean) => ReactNode;
}) {
  const [uncontrolledId, setUncontrolledId] = useState(initialId);
  const [playing, setPlaying] = useState(false);
  const activeId = controlledId ?? uncontrolledId;
  const index = Math.max(stops.findIndex((stop) => stop.id === activeId), 0);
  const current = stops[index];
  const next = stops[index + 1];
  const heading = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLOListElement>(null);

  function setStopId(nextId: string) {
    if (controlledId === undefined) setUncontrolledId(nextId);
    onActiveChange?.(nextId);
  }

  useEffect(() => {
    if (!playing || !next) return;
    const timer = window.setTimeout(() => {
      setStopId(next.id);
      if (index === stops.length - 2) setPlaying(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [playing, next?.id, index, stops.length]);

  useEffect(() => {
    const rail = railRef.current;
    if (!rail || !current) return;
    const activeButton = rail.querySelector<HTMLButtonElement>(`button[data-stop-id="${CSS.escape(current.id)}"]`);
    if (!activeButton) return;
    const targetLeft = activeButton.offsetLeft - rail.clientWidth / 2 + activeButton.offsetWidth / 2;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollTo({ left: Math.max(0, targetLeft), behavior: reduced ? "auto" : "smooth" });
  }, [current?.id]);

  useEffect(() => {
    if (!heading.current) return;
    const target = heading.current;
    const motion = gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from(target, { opacity: 0.55, y: 5, duration: 0.24, clearProps: "opacity,transform" });
    });
    return () => motion.revert();
  }, [current?.id]);

  function seek(position: number) {
    setPlaying(false);
    setStopId(stops[position].id);
  }

  if (!current) return null;

  return (
    <section className="surface replay-panel branch-playback" aria-label="Branching budget timeline">
      <div className="branch-heading">
        <div>
          <h3>Branching budget timeline</h3>
          <p className="muted branch-position-note">
            Stop {index + 1} of {stops.length} · {current.label} ({current.kind})
          </p>
        </div>
        <div className="replay-actions" role="group" aria-label="Branch timeline playback">
          <Button type="button" variant="outline" size="icon" aria-label="Previous branch stop"
            disabled={index === 0} onClick={() => seek(index - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button type="button" variant="outline" disabled={stops.length < 2} onClick={() => {
            if (!playing && !next) setStopId(stops[0].id);
            setPlaying(!playing);
          }}>
            {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            {playing ? "Pause timeline" : "Play timeline"}
          </Button>
          <Button type="button" variant="outline" size="icon" aria-label="Next branch stop"
            disabled={!next} onClick={() => seek(index + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="branch-rail-wrap">
        <ol ref={railRef} className="branch-stops" aria-label="Fiscal years and documented dates">
          {stops.map((stop, position) => (
            <li key={stop.id} data-variant={stop.variant ?? "year"}>
              <button
                type="button"
                data-stop-id={stop.id}
                aria-pressed={position === index}
                onClick={() => seek(position)}
              >
                <span className="branch-node-dot" aria-hidden="true" />
                <strong>{stop.label}</strong>
                <small>{stop.kind}</small>
              </button>
            </li>
          ))}
        </ol>
        <label className="branch-slider">
          <span className="sr-only">Branch timeline position</span>
          <input
            type="range"
            min={0}
            max={Math.max(stops.length - 1, 0)}
            value={index}
            aria-valuetext={`${current.label} · ${current.kind}`}
            onChange={(event) => seek(event.currentTarget.valueAsNumber)}
          />
        </label>
      </div>

      <div className="branch-evidence">
        <div ref={heading} className="branch-stage-header" aria-live={playing ? "off" : "polite"}>
          <h4>{current.label} · {current.kind}</h4>
        </div>
        {children(current, playing)}
      </div>
    </section>
  );
}
