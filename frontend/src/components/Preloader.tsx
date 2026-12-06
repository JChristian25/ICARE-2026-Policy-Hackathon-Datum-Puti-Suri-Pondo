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
const MIN_FILL_MS = 1000;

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

    // Lock digit width to "100" so the percentage counter never jitters.
    digits.textContent = "100";
    gsap.set(digits, { width: digits.offsetWidth });
    digits.textContent = "0";

    const mountTime = performance.now();
    const progressState = { value: 0 };
    let wavePhase = 0;
    let exitStarted = false;
    let settleTimer: number | null = null;

    const mm = gsap.matchMedia();

    mm.add(
      {
        isDesktop: "(min-width: 1025px)",
        isMobile: "(max-width: 1024px)",
        reduceMotion: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { isDesktop, reduceMotion } = context.conditions ?? {
          isDesktop: true,
          isMobile: false,
          reduceMotion: false,
        };
        const waveAmp = reduceMotion ? 0 : isDesktop ? 16 : 11;

        const renderProgress = (pct: number) => {
          const ratio = Math.max(0, Math.min(1, pct / 100));
          const rounded = Math.round(pct);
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
            duration: 0.4,
            stagger: 0.06,
            ease: "power2.out",
          });
        }

        const runExitTimeline = () => {
          if (exitStarted) return;
          exitStarted = true;
          renderProgress(100);
          gsap.set(root, { pointerEvents: "none" });
          document.documentElement.style.overflow = prevOverflow;
          onRevealStartRef.current?.();

          if (reduceMotion) {
            gsap.to(root, {
              autoAlpha: 0,
              duration: 0.15,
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
            duration: 0.2,
            ease: "power2.out",
          })
            .to(
              mark,
              {
                scale: isDesktop ? 2.35 : 1.7,
                autoAlpha: 0,
                duration: 0.56,
                ease: "power2.in",
              },
              "<0.05",
            )
            .to(
              root,
              {
                autoAlpha: 0,
                duration: 0.34,
                ease: "power1.out",
              },
              "<55%",
            );
        };

        const syncToPreload = (snapshot: PreloadProgress) => {
          setStatusLabel(snapshot.label);
          if (exitStarted) return;

          if (!snapshot.done) {
            const target = Math.max(8, Math.round(snapshot.ratio * 92));
            gsap.to(progressState, {
              value: target,
              duration: reduceMotion ? 0.1 : 0.4,
              ease: "power1.out",
              overwrite: "auto",
              onUpdate: () => renderProgress(progressState.value),
            });
            return;
          }

          const elapsed = performance.now() - mountTime;
          const waitMs = reduceMotion ? 0 : Math.max(0, MIN_FILL_MS - elapsed);

          const finishFill = () => {
            if (exitStarted) return;
            const remaining = Math.max(0, 100 - progressState.value);
            const fillDuration = reduceMotion
              ? 0.05
              : Math.max(0.28, remaining * 0.01);

            gsap.to(progressState, {
              value: 100,
              duration: fillDuration,
              ease: "power1.out",
              overwrite: "auto",
              onUpdate: () => renderProgress(progressState.value),
              onComplete: runExitTimeline,
            });
          };

          if (waitMs > 0) {
            settleTimer = window.setTimeout(finishFill, waitMs);
          } else {
            finishFill();
          }
        };

        startDatasetPreload();
        const unsubscribe = subscribePreload(syncToPreload);

        return () => {
          unsubscribe();
          gsap.ticker.remove(tickWave);
          if (settleTimer !== null) {
            window.clearTimeout(settleTimer);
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
            <span className="tatag-preloader-counter">
              loading… <span ref={digitsRef} className="tatag-preloader-digits">0</span>%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
