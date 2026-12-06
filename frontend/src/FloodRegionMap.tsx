import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { ArrowRight, X } from "lucide-react";
import { Button } from "./components/ui/button";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { ErrorState, LoadingState } from "./components/ui/StatePanel";
import { fetchJson, queryClient } from "./lib/api";
import { formatCompactPhp, formatInt, formatPct, formatPhp } from "./lib/format";
import { createFiscalMap, mapAmountColors, mapBoundaryAttribution, mapBoundaryStyle } from "./lib/mapPresentation";

type WorkTypeStat = { name: string; contracts: number; cost: number };
type OfficeStat = { name: string; contracts: number; cost: number; flagged: number };
type SectorStat = { name: string; budget_php: number; contracts: number; share_pct: number };
type DpwhContext = {
  total_budget_php: number;
  total_contracts: number;
  completed_count: number;
  ongoing_count: number;
  terminated_count: number;
  completion_rate_pct: number;
  flood_share_of_dpwh_pct: number;
  sectors: SectorStat[];
};

export interface RegionSummary {
  region: string;
  label: string;
  total_contracts: number;
  total_cost: number;
  total_abc: number;
  flagged_any: number;
  schedule_flagged: number;
  price_flagged: number;
  flagged_cost: number;
  share_of_national_pct: number;
  flood_share_of_dpwh_pct: number;
  dpwh_context: DpwhContext | null;
  top_work_types: WorkTypeStat[];
  top_offices: OfficeStat[];
}

interface RegionsMapResponse {
  threshold_days: number;
  national_summary: {
    total_contracts: number;
    total_cost: number;
    total_abc: number;
    flagged_any: number;
    flagged_cost: number;
    schedule_flagged: number;
    price_flagged: number;
    dpwh_context: DpwhContext | null;
    top_work_types: WorkTypeStat[];
  };
  regions: RegionSummary[];
  options: { years: number[]; work_types: string[] };
  geojson: FeatureCollection<Geometry, RegionSummary>;
}

type MapMetric = "total_cost" | "total_abc" | "flagged_any" | "flagged_cost" | "flood_share_of_dpwh_pct";

const metricLabels: Record<MapMetric, string> = {
  total_cost: "Allocated funds (Contract cost)",
  total_abc: "Approved budget (ABC)",
  flagged_any: "Flagged contracts",
  flagged_cost: "Flagged project value",
  flood_share_of_dpwh_pct: "Flood control share of DPWH budget (%)",
};

const sectorColors: Record<string, string> = {
  "Flood Control & Drainage": "#18181b",
  "Roads": "#52525b",
  "Buildings & Facilities": "#a1a1aa",
  "Bridges": "#d4d4d8",
  "Water Provision & Storage": "#e4e4e7",
  "Other Infrastructure": "#f4f4f5",
};

const bandColors = mapAmountColors;
const emptyColor = "#f4f4f5";

function formatMetricValue(metric: MapMetric, value: number) {
  if (metric === "flagged_any") return `${formatInt(value)} contracts`;
  if (metric === "flood_share_of_dpwh_pct") return formatPct(value, 1);
  return formatCompactPhp(value);
}

function buildLegend(regions: RegionSummary[], metric: MapMetric) {
  const values = regions.map((r) => r[metric]).filter((v) => v > 0);
  if (!values.length) {
    return {
      entries: [{ color: emptyColor, label: "No contracts" }],
      colorFor: () => emptyColor,
    };
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const cuts = min === max ? [] : [1, 2, 3].map((i) => min + ((max - min) * i) / 4);
  const entries = cuts.length
    ? bandColors.map((color, idx) => ({
        color,
        label:
          idx === 0
            ? `Under ${formatMetricValue(metric, cuts[0])}`
            : idx === cuts.length
              ? `${formatMetricValue(metric, cuts[idx - 1])}+`
              : `${formatMetricValue(metric, cuts[idx - 1])} – ${formatMetricValue(metric, cuts[idx])}`,
      }))
    : [{ color: bandColors[3], label: formatMetricValue(metric, max) }];
  return {
    entries: [{ color: emptyColor, label: "₱0 / None" }, ...entries],
    colorFor: (row: RegionSummary) => {
      const val = row[metric];
      if (!val || val <= 0) return emptyColor;
      if (!cuts.length) return bandColors[3];
      return bandColors[cuts.filter((c) => val >= c).length];
    },
  };
}

function tooltipHtml(row: RegionSummary) {
  const div = document.createElement("div");
  div.className = "flood-map-tooltip";

  const title = document.createElement("strong");
  title.textContent = row.label;
  div.appendChild(title);

  const alloc = document.createElement("div");
  alloc.className = "flood-map-tooltip-row";
  alloc.textContent = `Allocated funds: ${formatCompactPhp(row.total_cost)} (${formatPct(row.share_of_national_pct, 1)} share)`;
  div.appendChild(alloc);

  const budget = document.createElement("div");
  budget.className = "flood-map-tooltip-row";
  budget.textContent = `Approved budget (ABC): ${formatCompactPhp(row.total_abc)}`;
  div.appendChild(budget);

  const counts = document.createElement("div");
  counts.className = "flood-map-tooltip-row";
  counts.textContent = `${formatInt(row.total_contracts)} flood projects · ${formatInt(row.flagged_any)} flagged`;
  div.appendChild(counts);

  if (row.dpwh_context) {
    const dpwh = document.createElement("div");
    dpwh.className = "flood-map-tooltip-row";
    dpwh.textContent = `DPWH mix: ${formatPct(row.dpwh_context.flood_share_of_dpwh_pct, 1)} flood control · ${formatPct(row.dpwh_context.completion_rate_pct, 1)} completed`;
    div.appendChild(dpwh);
  }

  return div;
}

function DpwhSectorContext({ dpwh, scopeLabel }: { dpwh: DpwhContext; scopeLabel: string }) {
  return (
    <div className="flood-dpwh-context">
      <div className="flood-dpwh-head">
        <h4>All-sector DPWH budget mix ({scopeLabel})</h4>
        <span>{formatCompactPhp(dpwh.total_budget_php)} · {formatInt(dpwh.total_contracts)} contracts</span>
      </div>

      <div
        className="flood-sector-stacked"
        role="img"
        aria-label={`DPWH sector budget mix for ${scopeLabel}: ${dpwh.sectors.map((s) => `${s.name} ${s.share_pct}%`).join(", ")}`}
      >
        {dpwh.sectors.map((sec) => (
          <span
            key={sec.name}
            title={`${sec.name}: ${formatCompactPhp(sec.budget_php)} (${formatPct(sec.share_pct, 1)})`}
            style={{
              width: `${Math.max(sec.share_pct, 0.5)}%`,
              backgroundColor: sectorColors[sec.name] ?? "#d4d4d8",
            }}
          />
        ))}
      </div>

      <ul className="flood-sector-list">
        {dpwh.sectors.map((sec) => (
          <li key={sec.name}>
            <span className="flood-sector-name">
              <i style={{ backgroundColor: sectorColors[sec.name] ?? "#d4d4d8" }} aria-hidden="true" />
              {sec.name}
            </span>
            <strong>
              {formatCompactPhp(sec.budget_php)} ({formatPct(sec.share_pct, 1)}) · {formatInt(sec.contracts)}
            </strong>
          </li>
        ))}
      </ul>

      <div className="flood-dpwh-execution">
        <div className="flood-dpwh-exec-head">
          <span>All-sector DPWH completion rate</span>
          <strong>{formatPct(dpwh.completion_rate_pct, 1)}</strong>
        </div>
        <progress
          className="flood-dpwh-progress"
          value={dpwh.completion_rate_pct}
          max={100}
          aria-label={`DPWH completion rate for ${scopeLabel}: ${dpwh.completion_rate_pct}%`}
        />
        <div className="flood-dpwh-exec-counts">
          <span>{formatInt(dpwh.completed_count)} completed</span>
          <span>{formatInt(dpwh.ongoing_count)} on-going</span>
          <span>{formatInt(dpwh.terminated_count)} terminated</span>
        </div>
      </div>
    </div>
  );
}

export default function FloodRegionMap({
  threshold,
  onInspectRegion,
}: {
  threshold: string;
  onInspectRegion: (region: string) => void;
}) {
  const [year, setYear] = useState("");
  const [workType, setWorkType] = useState("");
  const [metric, setMetric] = useState<MapMetric>("total_cost");
  const [hoveredRegion, setHoveredRegion] = useState<string | null>(null);
  const [pinnedRegion, setPinnedRegion] = useState<string | null>(null);

  const mapHost = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);

  const params = new URLSearchParams({ threshold_days: threshold });
  if (year) params.set("year", year);
  if (workType) params.set("typeof_work", workType);

  const query = useQuery(
    {
      queryKey: ["flood-regions-map", params.toString()],
      queryFn: ({ signal }) =>
        fetchJson<RegionsMapResponse>(`/api/flood-contracts/regions-map?${params}`, signal),
    },
    queryClient,
  );

  const data = query.data;
  const activeRegionId = hoveredRegion ?? pinnedRegion;
  const activeRegion = useMemo(
    () => data?.regions.find((r) => r.region === activeRegionId) ?? null,
    [data, activeRegionId],
  );
  const legend = useMemo(
    () => buildLegend(data?.regions ?? [], metric),
    [data, metric],
  );

  const hasData = Boolean(data);

  useEffect(() => {
    if (!hasData || !mapHost.current || mapRef.current) return;
    const map = createFiscalMap(mapHost.current, 0.25, 5.25);
    map.attributionControl.setPrefix(false).addAttribution(`Land outline © ${mapBoundaryAttribution}`);
    mapRef.current = map;
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(mapHost.current);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, [hasData]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !data?.geojson.features.length) return;
    const layer = L.geoJSON(data.geojson, {
      onEachFeature: (feature, shape) => {
        const props = feature.properties as RegionSummary;
        shape.bindTooltip(tooltipHtml(props), { sticky: true, direction: "top", opacity: 0.98 });
        shape.on("mouseover", () => setHoveredRegion(props.region));
        shape.on("mouseout", () => setHoveredRegion((curr) => (curr === props.region ? null : curr)));
        shape.on("click", () =>
          setPinnedRegion((curr) => (curr === props.region ? null : props.region)),
        );
      },
    }).addTo(map);
    geoLayerRef.current = layer;
    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [14, 14], animate: false });
    return () => {
      layer.remove();
      geoLayerRef.current = null;
    };
  }, [data, hasData]);

  useEffect(() => {
    const layer = geoLayerRef.current;
    if (!layer) return;
    layer.setStyle((feature) => {
      const props = (feature as Feature<Geometry, RegionSummary> | undefined)?.properties;
      if (!props) return {};
      const isActive = props.region === activeRegionId;
      return {
        ...mapBoundaryStyle(isActive),
        fillColor: legend.colorFor(props),
      };
    });
    layer.eachLayer((sublayer) => {
      const f = (sublayer as L.Layer & { feature?: Feature<Geometry, RegionSummary> }).feature;
      if (f?.properties.region === activeRegionId && "bringToFront" in sublayer) {
        (sublayer as L.Path).bringToFront();
      }
    });
  }, [data, legend, activeRegionId]);

  const maxRegionCost = Math.max(1, ...(data?.regions.map((r) => r.total_cost) ?? [1]));
  const maxWorkTypeCost = Math.max(
    1,
    ...(data?.national_summary.top_work_types.map((w) => w.cost) ?? [1]),
  );

  return (
    <div className="flood-map-workspace">
      <div className="flood-map-filters">
        <label className="field">
          Fiscal year
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">All years (FY2021–FY2024)</option>
            {(data?.options.years ?? [2021, 2022, 2023, 2024]).map((y) => (
              <option key={y} value={String(y)}>
                FY{y}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Work type
          <select value={workType} onChange={(e) => setWorkType(e.target.value)}>
            <option value="">All flood control work types</option>
            {(data?.options.work_types ?? []).map((wt) => (
              <option key={wt} value={wt}>
                {wt}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Map shading
          <select value={metric} onChange={(e) => setMetric(e.target.value as MapMetric)}>
            {Object.entries(metricLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {query.isPending && <LoadingState label="Loading regional flood control allocation map…" />}
      {query.isError && (
        <ErrorState
          message={query.error instanceof Error ? query.error.message : "Could not load regional map."}
          onRetry={() => void query.refetch()}
        />
      )}

      {data && (
        <div className="flood-map-grid">
          <section className="surface flood-map-panel" aria-label="Regional flood control map">
            <div className="flood-map-panel-head">
              <div>
                <h2>Regional fund allocation</h2>
                <p>Hover any region to inspect its allocated funds. Click to pin or clear.</p>
              </div>
              {pinnedRegion && (
                <Button size="xs" variant="outline" onClick={() => setPinnedRegion(null)}>
                  <X size={13} aria-hidden="true" /> Unpin {pinnedRegion}
                </Button>
              )}
            </div>
            <ul className="flood-map-legend" aria-label="Map color scale">
              {legend.entries.map((entry) => (
                <li key={entry.label}>
                  <i style={{ backgroundColor: entry.color }} />
                  <span>{entry.label}</span>
                </li>
              ))}
            </ul>
            <div
              className="flood-region-leaflet fiscal-map"
              ref={mapHost}
              role="region"
              aria-label="Philippine regional flood control allocation map"
            />
            <div className="flood-map-foot">
              <SourceCitationPill
                label="Sources: NAMRIA/PSA & BetterGov DPWH"
                content="Boundaries grouped to 16 DPWH regions from NAMRIA/PSA · Contract amounts from BetterGov DPWH extracts (FY2021–FY2024)."
              />
            </div>
          </section>

          <div className="flood-overview-column">
            {activeRegion ? (
              <section className="surface flood-region-detail" aria-label="Selected region summary">
                <div className="flood-region-detail-head">
                  <div>
                    <h3>{activeRegion.label}</h3>
                    <p className="flood-region-sub">
                      {pinnedRegion === activeRegion.region ? "Pinned region" : "Hovered region"} · Click map to {pinnedRegion === activeRegion.region ? "unpin" : "pin"}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => onInspectRegion(activeRegion.region)}>
                    Inspect contracts <ArrowRight size={14} aria-hidden="true" />
                  </Button>
                </div>

                <dl className="flood-region-kpis">
                  <div>
                    <dt>Allocated funds (Contract cost)</dt>
                    <dd>{formatCompactPhp(activeRegion.total_cost)}</dd>
                    <small>{formatPhp(activeRegion.total_cost)} · {formatPct(activeRegion.share_of_national_pct, 1)} of national</small>
                  </div>
                  <div>
                    <dt>Approved budget (ABC)</dt>
                    <dd>{formatCompactPhp(activeRegion.total_abc)}</dd>
                    <small>{formatInt(activeRegion.total_contracts)} flood control projects</small>
                  </div>
                  <div>
                    <dt>Flagged for review</dt>
                    <dd>{formatInt(activeRegion.flagged_any)}</dd>
                    <small>
                      {formatInt(activeRegion.schedule_flagged)} delayed (&gt;{threshold}d) · {formatInt(activeRegion.price_flagged)} price outlier
                    </small>
                  </div>
                  <div>
                    <dt>Flagged contract value</dt>
                    <dd>{formatCompactPhp(activeRegion.flagged_cost)}</dd>
                    <small>Combined value of flagged projects</small>
                  </div>
                </dl>

                {activeRegion.dpwh_context && (
                  <DpwhSectorContext dpwh={activeRegion.dpwh_context} scopeLabel={activeRegion.region} />
                )}

                {activeRegion.top_work_types.length > 0 && (
                  <div className="flood-region-sublist">
                    <h4>Top work types in {activeRegion.region}</h4>
                    <ul>
                      {activeRegion.top_work_types.map((wt) => (
                        <li key={wt.name}>
                          <span>{wt.name}</span>
                          <strong>{formatCompactPhp(wt.cost)} · {formatInt(wt.contracts)}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeRegion.top_offices.length > 0 && (
                  <div className="flood-region-sublist">
                    <h4>Top implementing offices</h4>
                    <ul>
                      {activeRegion.top_offices.map((off) => (
                        <li key={off.name}>
                          <span>{off.name}</span>
                          <strong>{formatCompactPhp(off.cost)} · {formatInt(off.contracts)} ({formatInt(off.flagged)} flagged)</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            ) : (
              <section className="surface flood-region-detail" aria-label="National flood control overview">
                <div className="flood-region-detail-head">
                  <div>
                    <h3>National flood control overview</h3>
                    <p className="flood-region-sub">Hover a region on the map or list to inspect its allocation</p>
                  </div>
                  <span className="flood-region-scope-chip">
                    {year ? `FY${year}` : "FY2021–FY2024"} · {data.regions.length} regions
                  </span>
                </div>

                <dl className="flood-region-kpis">
                  <div>
                    <dt>Total allocated funds</dt>
                    <dd>{formatCompactPhp(data.national_summary.total_cost)}</dd>
                    <small>{formatPhp(data.national_summary.total_cost)}</small>
                  </div>
                  <div>
                    <dt>Approved budget (ABC)</dt>
                    <dd>{formatCompactPhp(data.national_summary.total_abc)}</dd>
                    <small>{formatInt(data.national_summary.total_contracts)} total projects</small>
                  </div>
                  <div>
                    <dt>Flagged contracts</dt>
                    <dd>{formatInt(data.national_summary.flagged_any)}</dd>
                    <small>
                      {formatInt(data.national_summary.schedule_flagged)} delayed (&gt;{threshold}d) · {formatInt(data.national_summary.price_flagged)} price outlier
                    </small>
                  </div>
                  <div>
                    <dt>Flagged project value</dt>
                    <dd>{formatCompactPhp(data.national_summary.flagged_cost)}</dd>
                    <small>Hover a region on the map to isolate</small>
                  </div>
                </dl>

                {data.national_summary.dpwh_context && (
                  <DpwhSectorContext
                    dpwh={data.national_summary.dpwh_context}
                    scopeLabel={year ? `FY${year}` : "FY2021–FY2024"}
                  />
                )}

                {data.national_summary.top_work_types.length > 0 && (
                  <div className="flood-region-bars">
                    <h4>Allocation by flood control work type</h4>
                    <ul>
                      {data.national_summary.top_work_types.map((wt) => (
                        <li key={wt.name}>
                          <div className="flood-bar-meta">
                            <span>{wt.name}</span>
                            <strong>{formatCompactPhp(wt.cost)} ({formatInt(wt.contracts)})</strong>
                          </div>
                          <div className="flood-bar-track" aria-hidden="true">
                            <span style={{ width: `${(wt.cost / maxWorkTypeCost) * 100}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            <section className="surface flood-region-ranking" aria-label="Allocation by region">
              <div className="flood-region-ranking-head">
                <h3>Regional breakdown</h3>
                <span>Sorted by allocated funds</span>
              </div>
              <ol className="flood-region-list">
                {data.regions.map((reg) => {
                  const isActive = reg.region === activeRegionId;
                  return (
                    <li
                      key={reg.region}
                      className={isActive ? "is-active" : undefined}
                      onMouseEnter={() => setHoveredRegion(reg.region)}
                      onMouseLeave={() => setHoveredRegion((c) => (c === reg.region ? null : c))}
                    >
                      <button
                        type="button"
                        onClick={() => onInspectRegion(reg.region)}
                        aria-label={`Inspect ${reg.label} (${formatCompactPhp(reg.total_cost)})`}
                      >
                        <div className="flood-bar-meta">
                          <span className="flood-reg-name">{reg.region}</span>
                          <strong>
                            {formatCompactPhp(reg.total_cost)} · {formatInt(reg.total_contracts)} projects
                          </strong>
                        </div>
                        <div className="flood-bar-track" aria-hidden="true">
                          <span style={{ width: `${(reg.total_cost / maxRegionCost) * 100}%` }} />
                        </div>
                        <small>
                          {formatPct(reg.share_of_national_pct, 1)} of national · {formatInt(reg.flagged_any)} flagged
                        </small>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
