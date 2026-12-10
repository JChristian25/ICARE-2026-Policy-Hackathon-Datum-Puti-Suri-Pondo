import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Maximize2, X } from "lucide-react";
import { Button } from "./components/ui/button";
import { formatInt } from "./lib/format";
import {
  readCaptures, siteTiles, waybackEditions, waybackHref,
  type Capture, type Coordinates, type ProjectPhotoSummary,
} from "./lib/projectImagery";
import "./project-imagery.css";

const photoSummarySource = "https://huggingface.co/datasets/bettergovph/dpwh-transparency-data/blob/9617fe6833de522e7151947b2ca7529a4e46273c/dpwh_transparency_data_all_details.parquet";
const captureDate = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeZone: "UTC" });
type SiteView = (typeof waybackEditions)[number];

interface ProjectImageryProps {
  contractId: string;
  latitude: number | null;
  longitude: number | null;
  startDate: string | null;
  actualDate: string | null;
  photos?: ProjectPhotoSummary | null;
}

function SiteImage({ coordinates, view, label, lazy = false }: {
  coordinates: Coordinates;
  view: SiteView;
  label: string;
  lazy?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <span className="project-image-unavailable" role="status">Satellite view could not load.</span>;
  }

  return (
    <span className="project-image-tiles" role="img" aria-label={`Project site: ${label.toLowerCase()}`}>
      {siteTiles(coordinates, view).map(({ src, left, top }) => (
        <img
          key={src}
          src={src}
          alt=""
          width={256}
          height={256}
          style={{ left, top }}
          loading={lazy ? "lazy" : "eager"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ))}
      <span className="project-image-location" aria-hidden="true" />
    </span>
  );
}

function CaptureDate({ capture, pending }: { capture: Capture | null; pending: boolean }) {
  if (!capture) return <>{pending ? "Looking up capture date…" : "Capture date unavailable"}</>;
  return <>Captured <time dateTime={capture.date}>{captureDate.format(new Date(capture.date))}</time></>;
}

function PhotoSummary({ photos }: { photos: ProjectPhotoSummary | null | undefined }) {
  if (!photos) return <p>DPWH photo metadata is unavailable for this contract.</p>;
  const count = photos.photo_count;
  const timestamp = photos.latest_photo_timestamp;
  return (
    <p>
      {count === 0 ? "The DPWH snapshot lists no project photos." : `DPWH lists ${formatInt(count)} project ${count === 1 ? "photo" : "photos"}.`}
      {timestamp && (
        <> Latest reported timestamp <time dateTime={timestamp}>{timestamp.replace("T", " ")}</time> (time zone unspecified).</>
      )}
      {" "}<a href={photoSummarySource}>BetterGov.PH snapshot</a>
    </p>
  );
}

function viewLabel(edition: string, capture: Capture | null, start: string | null, actual: string | null) {
  if (capture && actual && /^\d{4}-\d{2}-\d{2}$/.test(actual) && capture.date > actual) return "After recorded completion";
  if (capture && start && /^\d{4}-\d{2}-\d{2}$/.test(start) && capture.date < start) return "Before recorded start";
  return `Satellite archive · ${edition.slice(0, 4)} edition`;
}

export function ProjectImagery({ contractId, latitude, longitude, startDate, actualDate, photos }: ProjectImageryProps) {
  const headingId = useId();
  const dialogTitleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [selectedRelease, setSelectedRelease] = useState<number | null>(null);
  const coordinates = latitude != null && longitude != null &&
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) < 85 && Math.abs(longitude) < 180 && (latitude !== 0 || longitude !== 0)
    ? { latitude, longitude } : null;
  const captures = useQuery({
    queryKey: ["project-imagery-captures", latitude, longitude],
    queryFn: ({ signal }) => readCaptures(coordinates!, signal),
    enabled: coordinates !== null,
    staleTime: 60 * 60 * 1000,
  });
  const views = waybackEditions.map((view, index) => {
    const capture = captures.data?.[index] ?? null;
    return { view, capture, label: viewLabel(view.edition, capture, startDate, actualDate) };
  });
  const selected = views.find(({ view }) => view.release === selectedRelease);

  return (
    <section className="brief-evidence-section project-imagery brief-no-print" aria-labelledby={headingId}>
      <header className="project-imagery-heading">
        <div>
          <h2 id={headingId}>Project imagery</h2>
          <p>{coordinates
            ? "The marker shows the coordinates reported by DPWH."
            : "This contract has no usable DPWH coordinates for satellite imagery."}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href={`https://transparency.dpwh.gov.ph/?project=${encodeURIComponent(contractId)}`} target="_blank" rel="noreferrer">
            DPWH project record <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      </header>

      {coordinates && (
        <div className="project-imagery-grid">
          {views.map(({ view, capture, label }) => (
            <figure key={view.release} className="project-image-card">
              <figcaption className="project-image-caption">
                <strong>{label}</strong>
                <span><CaptureDate capture={capture} pending={captures.isPending} /></span>
              </figcaption>
              <button
                type="button"
                className="project-image-trigger"
                aria-label={`Enlarge satellite view from ${view.edition.slice(0, 4)} archive`}
                onClick={() => {
                  setSelectedRelease(view.release);
                  dialog.current?.showModal();
                }}
              >
                <SiteImage coordinates={coordinates} view={view} label={label} lazy />
                <span className="project-image-expand" aria-hidden="true"><Maximize2 size={16} /></span>
              </button>
            </figure>
          ))}
        </div>
      )}

      <footer className="project-imagery-sources">
        {coordinates && <p>Satellite imagery © Esri and contributors. <a href="https://livingatlas.arcgis.com/wayback/">World Imagery Wayback</a></p>}
        <PhotoSummary photos={photos} />
      </footer>

      <dialog
        ref={dialog}
        className="project-image-dialog brief-no-print"
        aria-labelledby={dialogTitleId}
        onClose={() => setSelectedRelease(null)}
      >
        <div className="project-image-dialog-header">
          <h3 id={dialogTitleId}>{selected?.label ?? "Satellite view"}</h3>
          <Button variant="ghost" size="icon" type="button" aria-label="Close satellite view" onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" />
          </Button>
        </div>
        {coordinates && selected && (
          <>
            <SiteImage key={selected.view.release} coordinates={coordinates} view={selected.view} label={selected.label} />
            <footer className="project-image-dialog-footer">
              <span>
                <CaptureDate capture={selected.capture} pending={captures.isPending} />
                {selected.capture?.provider && ` · ${selected.capture.provider}`}
              </span>
              <a href={waybackHref(coordinates, selected.view)} target="_blank" rel="noreferrer">
                Open in Esri Wayback <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </footer>
          </>
        )}
      </dialog>
    </section>
  );
}
