import { useEffect, useId, useRef, useState } from "react";
import gsap from "gsap";
import {
  startDatasetPreload,
  subscribePreload,
  type PreloadProgress,
} from "../lib/preload";
import "./preloader.css";

interface PreloaderProps {
  onRevealStart?: () => void;
  onComplete: () => void;
}

const VIEWBOX_W = 960;
const VIEWBOX_H = 150;
const FILL_TOP_Y = 26;
const FILL_BOTTOM_Y = 120;
const MIN_FILL_MS = 320;
const MAX_PRELOAD_MS = 1600;

function buildWavePath(
  progress01: number,
  phase: number,
  maxAmplitude: number,
  phaseShift = 0,
): string {
  const clamped = Math.max(0, Math.min(1, progress01));
  if (clamped >= 0.999) {
    return `M 0 0 L ${VIEWBOX_W} 0 L ${VIEWBOX_W} ${VIEWBOX_H} L 0 ${VIEWBOX_H} Z`;
  }
  const baseY = FILL_BOTTOM_Y - clamped * (FILL_BOTTOM_Y - FILL_TOP_Y);
  // Dampen wave amplitude at 0% and 100% so empty and full states sit cleanly flush.
  const envelope = Math.sin(clamped * Math.PI);
  const amp = maxAmplitude * envelope;

  let path = `M 0 ${VIEWBOX_H} L 0 ${baseY.toFixed(2)}`;
  for (let x = 0; x <= VIEWBOX_W; x += 24) {
    const wave =
      Math.sin(0.013 * x + phase + phaseShift) *
      Math.cos(0.007 * x - (phase + phaseShift) * 0.65);
    const y = baseY - wave * amp;
    path += ` L ${x} ${y.toFixed(2)}`;
  }
  path += ` L ${VIEWBOX_W} ${VIEWBOX_H} Z`;
  return path;
}

export function Preloader({ onRevealStart, onComplete }: PreloaderProps) {
  const rawId = useId();
  const clipId = `tatag-wordmark-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const rootRef = useRef<HTMLDivElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const telemetryWrapRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLProgressElement>(null);
  const digitsRef = useRef<HTMLSpanElement>(null);
  const waveBackRef = useRef<SVGPathElement>(null);
  const waveFrontRef = useRef<SVGPathElement>(null);

  const onRevealStartRef = useRef(onRevealStart);
  const onCompleteRef = useRef(onComplete);
  const skipRef = useRef<() => void>(() => undefined);
  onRevealStartRef.current = onRevealStart;
  onCompleteRef.current = onComplete;

  const [statusLabel, setStatusLabel] = useState("Initializing TATAG-PONDO datasets…");

  useEffect(() => {
    const root = rootRef.current;
    const eyebrow = eyebrowRef.current;
    const mark = markRef.current;
    const telemetryWrap = telemetryWrapRef.current;
    const progressBar = progressBarRef.current;
    const digits = digitsRef.current;
    const waveBack = waveBackRef.current;
    const waveFront = waveFrontRef.current;

    if (
      !root ||
      !eyebrow ||
      !mark ||
      !telemetryWrap ||
      !progressBar ||
      !digits ||
      !waveBack ||
      !waveFront
    ) {
      return;
    }

    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";

    const mountTime = performance.now();
    const progressState = { value: 0 };
    let wavePhase = 0;
    let exitStarted = false;
    let settleTimer: number | null = null;
    let maxTimer: number | null = null;

    const mm = gsap.matchMedia();

    mm.add(
      {
        motion: "(prefers-reduced-motion: no-preference)",
        reduceMotion: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);
        const isDesktopViewport = () => window.innerWidth >= 1025;
        const currentWaveAmp = () =>
          reduceMotion ? 0 : isDesktopViewport() ? 16 : 11;

        const renderProgress = (pct: number) => {
          const ratio = Math.max(0, Math.min(1, pct / 100));
          const rounded = Math.round(pct);
          const waveAmp = currentWaveAmp();
          digits.textContent = String(rounded);
          progressBar.value = rounded;
          waveFront.setAttribute("d", buildWavePath(ratio, wavePhase, waveAmp, 0));
          if (!reduceMotion) {
            waveBack.setAttribute(
              "d",
              buildWavePath(ratio, wavePhase, waveAmp * 1.15, 1.35),
            );
          } else {
            waveBack.setAttribute("d", "");
          }
        };

        renderProgress(0);

        const tickWave = () => {
          if (exitStarted || reduceMotion) return;
          wavePhase += 0.055;
          renderProgress(progressState.value);
        };

        gsap.ticker.add(tickWave);

        if (!reduceMotion) {
          gsap.from([eyebrow, mark, telemetryWrap], {
            autoAlpha: 0,
            y: 12,
            duration: 0.36,
            stagger: 0.05,
            ease: "power2.out",
          });
        }

        const runExitTimeline = () => {
          if (exitStarted) return;
          exitStarted = true;
          if (settleTimer !== null) {
            window.clearTimeout(settleTimer);
            settleTimer = null;
          }
          if (maxTimer !== null) {
            window.clearTimeout(maxTimer);
            maxTimer = null;
          }
          gsap.killTweensOf(progressState);
          renderProgress(100);
          gsap.set(root, { pointerEvents: "none" });
          document.documentElement.style.overflow = prevOverflow;
          onRevealStartRef.current?.();

          if (reduceMotion) {
            gsap.to(root, {
              autoAlpha: 0,
              duration: 0.12,
              ease: "none",
              onComplete: () => onCompleteRef.current(),
            });
            return;
          }

          const tl = gsap.timeline({
            onComplete: () => onCompleteRef.current(),
          });

          tl.to([eyebrow, telemetryWrap], {
            autoAlpha: 0,
            y: 6,
            duration: 0.18,
            ease: "power2.out",
          })
            .to(
              mark,
              {
                scale: isDesktopViewport() ? 2.15 : 1.65,
                autoAlpha: 0,
                duration: 0.44,
                ease: "power2.in",
              },
              "<0.04",
            )
            .to(
              root,
              {
                autoAlpha: 0,
                duration: 0.28,
                ease: "power1.out",
              },
              "<55%",
            );
        };

        skipRef.current = runExitTimeline;

        const handleKeyDown = (event: KeyboardEvent) => {
          if (event.key === "Escape") {
            event.preventDefault();
            runExitTimeline();
          }
        };
        window.addEventListener("keydown", handleKeyDown);

        const finishFill = () => {
          if (exitStarted) return;
          const remaining = Math.max(0, 100 - progressState.value);
          const fillDuration = reduceMotion
            ? 0.05
            : Math.min(0.32, Math.max(0.18, remaining * 0.008));

          gsap.to(progressState, {
            value: 100,
            duration: fillDuration,
            ease: "power1.out",
            overwrite: "auto",
            onUpdate: () => renderProgress(progressState.value),
            onComplete: runExitTimeline,
          });
        };

        maxTimer = window.setTimeout(runExitTimeline, MAX_PRELOAD_MS);

        const syncToPreload = (snapshot: PreloadProgress) => {
          setStatusLabel(snapshot.label);
          if (exitStarted) return;

          if (!snapshot.essentialDone && !snapshot.done) {
            const target = Math.max(12, Math.round(snapshot.essentialRatio * 92));
            gsap.to(progressState, {
              value: target,
              duration: reduceMotion ? 0.08 : 0.28,
              ease: "power1.out",
              overwrite: "auto",
              onUpdate: () => renderProgress(progressState.value),
            });
            return;
          }

          const elapsed = performance.now() - mountTime;
          const waitMs = reduceMotion ? 0 : Math.max(0, MIN_FILL_MS - elapsed);

          if (waitMs > 0) {
            if (settleTimer === null) {
              settleTimer = window.setTimeout(finishFill, waitMs);
            }
          } else {
            finishFill();
          }
        };

        startDatasetPreload();
        const unsubscribe = subscribePreload(syncToPreload);

        return () => {
          unsubscribe();
          window.removeEventListener("keydown", handleKeyDown);
          gsap.ticker.remove(tickWave);
          if (settleTimer !== null) {
            window.clearTimeout(settleTimer);
            settleTimer = null;
          }
          if (maxTimer !== null) {
            window.clearTimeout(maxTimer);
            maxTimer = null;
          }
        };
      },
      root,
    );

    return () => {
      mm.revert();
      document.documentElement.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="tatag-preloader"
      role="dialog"
      aria-modal="true"
      aria-label="Loading TATAG-PONDO workspace and datasets"
    >
      <div className="tatag-preloader-stage">
        <div ref={eyebrowRef} className="tatag-preloader-eyebrow">
          <span>TATAG-PONDO · Team Datum Puti</span>
          <span>Local Disaster Fund Policy Support</span>
        </div>

        <div ref={markRef} className="tatag-preloader-mark-wrap">
          <svg
            className="tatag-preloader-svg"
            viewBox={`0 0 ${VIEWBOX_W} ${VIEWBOX_H}`}
            role="img"
            aria-label="TATAG-PONDO"
          >
            <defs>
              <clipPath id={clipId}>
                <text
                  x="50%"
                  y="116"
                  textAnchor="middle"
                  className="tatag-preloader-wordmark"
                >
                  TATAG-PONDO
                </text>
              </clipPath>
            </defs>

            {/* Unfilled blueprint silhouette */}
            <text
              x="50%"
              y="116"
              textAnchor="middle"
              className="tatag-preloader-wordmark"
              fill="rgba(255, 255, 255, 0.18)"
            >
              TATAG-PONDO
            </text>

            {/* Clipped liquid-fill layers */}
            <g clipPath={`url(#${clipId})`}>
              <path
                ref={waveBackRef}
                fill="rgba(147, 197, 253, 0.36)"
                d=""
              />
              <path ref={waveFrontRef} fill="#ffffff" d="" />
            </g>
          </svg>
        </div>

        <div ref={telemetryWrapRef} className="tatag-preloader-telemetry-wrap">
          <progress
            ref={progressBarRef}
            className="tatag-preloader-progress"
            max={100}
            value={0}
            aria-label="Dataset preload progress"
          />
          <div className="tatag-preloader-telemetry">
            <p className="tatag-preloader-status" role="status" aria-live="polite">
              {statusLabel}
            </p>
            <div className="tatag-preloader-actions">
              <span className="tatag-preloader-counter">
                loading… <span ref={digitsRef} className="tatag-preloader-digits">0</span>%
              </span>
              <button
                type="button"
                className="tatag-preloader-skip"
                aria-label="Skip intro loader"
                onClick={() => skipRef.current()}
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
