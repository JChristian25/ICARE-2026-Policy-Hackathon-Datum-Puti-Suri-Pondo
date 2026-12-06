import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { Button } from "./components/ui/button";
import { CaseActions } from "./components/ui/CaseActions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/ui/Collapsible";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { ScreeningBadge } from "./components/ui/StatusBadge";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { UtilMeter } from "./components/ui/UtilMeter";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatInt, formatPct, formatPerResident, formatPhp, formatPopulation } from "./lib/format";
import type { ExploreMapProperties, ExploreMapResponse, ExploreResponse } from "./lib/types";
import { createFiscalMap, mapAmountColors, mapBoundaryAttribution, mapBoundaryStyle } from "./lib/mapPresentation";

const mapLayers = {
  screening: "Screening status",
  program_gap_php: "Program gap (PHP)",
  gap_ari_pct: "Gap / ARI (%)",
  gap_per_resident_php: "Gap per resident (PHP)",
  population: "2024 population",
} as const;
type MapLayer = keyof typeof mapLayers;
const tiers = ["Province", "City", "Municipality"];
const screeningColors: Record<string, string> = {
  "Meets review rule": "#bd7620",
  "Does not meet review rule": "#789588",
  "Unable to assess": "#B7C1CE",
};
const valueColors = mapAmountColors;
const missingColor = "#B7C1CE";
const noFeatures: ExploreMapResponse["features"] = [];

function status(item: Pick<ExploreMapProperties, "result" | "scenario_meets">, threshold: number) {
  if (threshold === 50 || item.scenario_meets == null) return item.result;
  return item.scenario_meets ? "Meets review rule" : "Does not meet review rule";
}

function valueLabel(layer: MapLayer, value: number) {
  switch (layer) {
    case "program_gap_php": return formatCompactPhp(value);
    case "gap_ari_pct": return formatPct(value, 2);
    case "gap_per_resident_php": return formatPhp(value);
    default: return formatInt(value);
  }
}

function makeLegend(features: ExploreMapResponse["features"], layer: MapLayer, threshold: number) {
  if (layer === "screening") {
    return {
      entries: Object.entries(screeningColors).map(([label, color]) => ({
        label: threshold === 50 ? label : label.replace("review rule", "scenario rule"),
        color,
      })),
      fill: (item: ExploreMapProperties) => screeningColors[status(item, threshold)] ?? missingColor,
    };
  }

  const values = features.flatMap(({ properties }) => {
    const value = properties[layer];
    return value == null || !Number.isFinite(value) ? [] : [value];
  });
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const cuts = minimum === maximum || !values.length ? [] :
    [1, 2, 3].map((index) => minimum + (maximum - minimum) * index / 4);
  const entries = cuts.length ? valueColors.map((color, index) => ({
    color,
    label: index === 0 ? `Under ${valueLabel(layer, cuts[0])}`
      : index === cuts.length ? `${valueLabel(layer, cuts[index - 1])} and above`
        : `${valueLabel(layer, cuts[index - 1])} to under ${valueLabel(layer, cuts[index])}`,
  })) : values.length ? [{ color: valueColors[0], label: valueLabel(layer, minimum) }] : [];
  entries.push({ color: missingColor, label: "Unavailable" });

  return {
    entries,
    fill: (item: ExploreMapProperties) => {
      const value = item[layer];
      return value == null || !Number.isFinite(value) ? missingColor
        : valueColors[cuts.filter((cut) => value >= cut).length];
    },
  };
}

async function cohortIds(params: string, signal: AbortSignal) {
  const first = await fetchJson<ExploreResponse>("/api/agenda?" + params, signal);
  const count = Math.ceil((first.matched_rows ?? first.total) / first.page_size);
  const rest = await Promise.all(Array.from({ length: Math.max(0, count - 1) }, (_, index) =>
    fetchJson<ExploreResponse>(`/api/agenda?${params}&page=${index + 2}`, signal)));
  return new Set([first, ...rest].flatMap((page) => page.rows.map((row) => row.case_id)));
}

export default function ExploreMap({ year, threshold, scope, cohort, search, onList, onTier, restoreId, clearRestore }: {
  year: number;
  threshold: number;
  scope: URLSearchParams;
  cohort: string;
  search: string;
  onList?: () => void;
  onTier: (tier: string) => void;
  restoreId: string | null;
  clearRestore: () => void;
}) {
  const [layer, setLayer] = useState<MapLayer>("screening");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [unmappedOpen, setUnmappedOpen] = useState(false);
  const selectedLink = useRef<HTMLAnchorElement>(null);
  const unmappedLink = useRef<HTMLAnchorElement>(null);
  const mapHost = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map>(null);
  const boundaryLayer = useRef<L.GeoJSON<ExploreMapProperties>>(null);
  const scopeTier = scope.get("lgu_type") ?? "Province";
  const tier = tiers.find((value) => value.toLowerCase() === scopeTier.toLowerCase()) ?? "Province";
  const region = scope.get("region");
  const province = scope.get("province");
  const needle = search.trim().toLowerCase();

  const params = new URLSearchParams({ year: String(year), lgu_type: tier });
  if (region) params.set("region", region);
  if (province) params.set("province", province);
  if (threshold !== 50) params.set("threshold", String(threshold));
  const query = useQuery({
    queryKey: queryKeys.exploreMap(params.toString()),
    queryFn: async ({ signal }) => {
      const data = await fetchJson<ExploreMapResponse>("/api/explore/map?" + params, signal);
      if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
        throw new Error("The geographic API did not return a boundary collection.");
      }
      if (threshold !== 50 && data.threshold !== threshold) {
        throw new Error("Geographic results for this exploratory cutoff are unavailable.");
      }
      return data;
    },
  }, queryClient);
  const filteredCohort = cohort === "Fell below 50%" ||
    (threshold !== 50 && (cohort === "Meets review rule" || cohort === "Does not meet review rule") &&
      Boolean(query.data?.unmapped_lgus.length));
  const cohortParams = new URLSearchParams(params);
  if (cohort === "Fell below 50%") cohortParams.set("decline", "1");
  else cohortParams.set("result", cohort);
  if (needle) cohortParams.set("q", search.trim());
  cohortParams.set("page_size", "100");
  const membership = useQuery({
    queryKey: ["explore-map-cohort", cohortParams.toString()],
    queryFn: ({ signal }) => cohortIds(cohortParams.toString(), signal),
    enabled: filteredCohort,
  }, queryClient);
  const { features, unmapped } = useMemo(() => {
    if (!query.data || (filteredCohort && !membership.data)) {
      return { features: noFeatures, unmapped: [] };
    }
    const matches = (item: Pick<ExploreMapProperties, "case_id" | "region" | "province" | "name" | "result" | "scenario_meets">) => {
      if ((region && item.region !== region) || (province && item.province !== province)) return false;
      if (needle && ![item.name, item.province].some((value) => value.toLowerCase().includes(needle))) return false;
      if (filteredCohort) return Boolean(membership.data?.has(item.case_id));
      const result = status(item, threshold);
      if (cohort === "Assessable") return result !== "Unable to assess";
      return cohort === "All results" || result === cohort;
    };
    return {
      features: query.data.features.filter(({ properties }) => matches(properties)),
      unmapped: query.data.unmapped_lgus.filter(matches),
    };
  }, [query.data, region, province, needle, cohort, filteredCohort, membership.data, threshold]);

  const legend = useMemo(() => makeLegend(features, layer, threshold), [features, layer, threshold]);
  const selected = features.find(({ properties }) => properties.case_id === (selectedId ?? restoreId))?.properties;
  const restoreUnmapped = Boolean(restoreId && unmapped.some((item) => item.case_id === restoreId));

  useEffect(() => {
    if (!mapHost.current) return;
    const map = createFiscalMap(mapHost.current, 0.5);
    map.attributionControl.setPrefix(false).addAttribution(`Land outline © ${mapBoundaryAttribution}`);
    mapRef.current = map;
    const host = mapHost.current;
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(host);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const collection: FeatureCollection<Geometry, ExploreMapProperties> = { type: "FeatureCollection", features };
    const geo = L.geoJSON<ExploreMapProperties>(collection, {
      onEachFeature(feature: Feature<Geometry, ExploreMapProperties>, path) {
        const item = feature.properties;
        const select = () => setSelectedId(item.case_id);
        path.on("click", select);
        const label = document.createElement("span");
        label.textContent = item.name;
        path.bindTooltip(label, { sticky: true });
        path.on("add", () => {
          if (!(path instanceof L.Path)) return;
          const element = path.getElement();
          element?.setAttribute("tabindex", "0");
          element?.setAttribute("role", "button");
          element?.setAttribute("aria-label", `Inspect ${item.name}, ${item.province}`);
          element?.addEventListener("keydown", (event) => {
            const key = (event as KeyboardEvent).key;
            if (key === "Enter" || key === " ") {
              event.preventDefault();
              select();
            }
          });
        });
      },
    }).addTo(map);
    boundaryLayer.current = geo;
    const bounds = geo.getBounds();
    if (bounds.isValid()) {
      map.invalidateSize({ pan: false });
      map.fitBounds(bounds, { padding: [20, 20], maxZoom: 10, animate: false });
    }
    return () => {
      geo.remove();
      boundaryLayer.current = null;
    };
  }, [features]);

  useEffect(() => {
    boundaryLayer.current?.setStyle((feature) => {
      const active = feature?.properties.case_id === selected?.case_id;
      return {
        ...mapBoundaryStyle(active),
        fillColor: feature ? legend.fill(feature.properties) : missingColor,
      };
    });
  }, [legend, selected?.case_id]);

  useEffect(() => {
    if (!restoreId) return;
    const link = restoreUnmapped ? unmappedLink.current :
      selected?.case_id === restoreId ? selectedLink.current : null;
    if (!link) return;
    if (restoreUnmapped) setUnmappedOpen(true);
    else setSelectedId(restoreId);
    clearRestore();
    link.scrollIntoView({ block: "nearest" });
    link.focus({ preventScroll: true });
  }, [restoreId, selected?.case_id, restoreUnmapped, clearRestore]);

  const waiting = query.isPending || (filteredCohort && membership.isPending);
  const error = query.error ?? (filteredCohort ? membership.error : null);
  return (
    <section className="explore-map-section" aria-labelledby="explore-map-title">
      <div className="explore-results-heading">
        <h2 id="explore-map-title">Local Disaster Funds (LDRRMF) Map</h2>
        {onList ? (
          <Button variant="outline" size="sm" className="brief-no-print" onClick={onList}>Return to ranked list</Button>
        ) : (
          <Button asChild variant="outline" size="sm" className="brief-no-print">
            <a href="/explore">Open Priority Explorer</a>
          </Button>
        )}
      </div>
      <div className="explore-map-controls brief-no-print">
        <label className="field">
          Map shows
          <select value={layer} onChange={(event) => setLayer(event.target.value as MapLayer)}>
            {Object.entries(mapLayers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          LGU tier
          <select value={tier} onChange={(event) => { setSelectedId(null); onTier(event.target.value); }}>
            {tiers.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
      </div>
      {waiting && <LoadingState compact label="Loading jurisdiction boundaries…" />}
      {error && <ErrorState message={error.message} onRetry={() => { if (query.isError) void query.refetch(); else void membership.refetch(); }} />}
      {!waiting && !error && features.length === 0 && <EmptyState message="This cohort has no mapped jurisdictions at the current LGU tier." />}
      <div className="explore-map-grid" hidden={waiting || Boolean(error) || features.length === 0}>
        <div className="surface explore-map-panel">
          <div className="explore-map-legend" aria-label={`Legend for ${mapLayers[layer]}`}>
            <strong>{mapLayers[layer]}</strong>
            <ul>
              {legend.entries.map(({ label, color }) => (
                <li key={label}><i style={{ background: color }} aria-hidden="true" />{label}</li>
              ))}
            </ul>
          </div>
          <div ref={mapHost} className="explore-map fiscal-map" tabIndex={0} role="region" aria-label="Interactive LGU boundary map" />
        </div>
        <aside className="surface explore-map-inspector" aria-label="Selected jurisdiction">
          {selected ? (
            <>
              <h3>{selected.name}</h3>
              <p className="explore-note">{selected.province} · {selected.region} · {selected.lgu_type}</p>
              <ScreeningBadge result={selected.result} />
              {selected.psgc && <p className="explore-note">PSGC {selected.psgc}</p>}
              {threshold !== 50 && selected.scenario_meets != null && (
                <p className="explore-note">{selected.scenario_meets ? "Meets scenario rule" : "Outside scenario rule"}</p>
              )}
              <dl>
                <div><dt>2-year utilization</dt><dd>{formatPct(selected.earlier_pct)} → {formatPct(selected.latest_pct)}<UtilMeter pct={selected.latest_pct} cutoff={threshold} /></dd></div>
                <div><dt>Reported program gap</dt><dd>{formatPhp(selected.program_gap_php)}</dd></div>
                <div><dt>Gap / ARI</dt><dd>{formatPct(selected.gap_ari_pct, 2)}</dd></div>
                <div><dt>Gap per resident</dt><dd>{formatPerResident(selected.gap_per_resident_php)}</dd></div>
                <div><dt>Population</dt><dd>{formatPopulation(selected.population, selected.population_year)}</dd></div>
              </dl>
              <CaseActions id={selected.case_id} name={selected.name} showCompare restoreFocus caseLinkRef={(node) => { selectedLink.current = node; }} />
            </>
          ) : <p className="explore-note">Select a boundary to inspect its screening evidence.</p>}
        </aside>
      </div>
      {query.data && !waiting && !error && (
        <>
          <p className="explore-note" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <span>{formatInt(features.length)} mapped · {formatInt(unmapped.length)} without boundaries.</span>
            {(query.data.layer_meta || layer === "population") && (
              <SourceCitationPill
                label="Sources: Boundaries & PSA"
                content={
                  [
                    query.data.layer_meta && `Boundaries: ${query.data.layer_meta.source} (${query.data.layer_meta.reference_year}).`,
                    layer === "population" && "Population: 2024 PSA.",
                  ].filter(Boolean).join(" ")
                }
              />
            )}
          </p>
          {unmapped.length > 0 && (
            <Collapsible open={unmappedOpen || restoreUnmapped} onOpenChange={setUnmappedOpen}>
              <CollapsibleTrigger asChild><Button variant="outline" size="sm">LGUs without mapped boundaries ({formatInt(unmapped.length)})</Button></CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="explore-unmapped">
                  {unmapped.map((item) => (
                    <li key={item.case_id}>
                      <div><strong>{item.name}</strong><small>{item.province} · {item.region} · {item.lgu_type}</small></div>
                      <ScreeningBadge result={item.result} />
                      <CaseActions
                        id={item.case_id}
                        name={item.name}
                        showCompare
                        restoreFocus
                        caseLinkRef={item.case_id === restoreId ? (node) => { unmappedLink.current = node; } : undefined}
                      />
                    </li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
        </>
      )}
    </section>
  );
}
