import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useQuery } from "@tanstack/react-query";
import L from "leaflet";
import { Waves } from "lucide-react";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { Button } from "./components/ui/button";
import { CaseActions } from "./components/ui/CaseActions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./components/ui/Collapsible";
import { EvidenceDrawer } from "./components/ui/EvidenceDrawer";
import { SegmentedControl } from "./components/ui/SegmentedControl";
import { EmptyState, ErrorState, LoadingState } from "./components/ui/StatePanel";
import { displayScreeningResult, ScreeningBadge } from "./components/ui/StatusBadge";
import { SourceCitationPill } from "./components/ui/SourceCitationPill";
import { UtilMeter } from "./components/ui/UtilMeter";
import { fetchJson, queryClient, queryKeys } from "./lib/api";
import { formatCompactPhp, formatInt, formatPct, formatPerResident, formatPhp, formatPopulation } from "./lib/format";
import { lastAgendaHref } from "./lib/router";
import type { ExploreMapProperties, ExploreMapResponse } from "./lib/types";
import { createFiscalMap, mapAmountColors, mapBoundaryAttribution, mapBoundaryStyle } from "./lib/mapPresentation";

const fiscalLayers = {
  screening: "Screening status",
  program_gap_php: "Reported program gap (PHP)",
  gap_ari_pct: "Gap / ARI (%)",
  gap_per_resident_php: "Gap per resident (PHP)",
  population: "2024 population",
} as const;
const hazardLayers = {
  hazard_flood_high_med_pct: "100-year flood (high + medium)",
  hazard_flood_high_pct: "100-year flood (high)",
  hazard_storm_surge_pct: "Storm surge (Advisory 4)",
} as const;
const mapLayers = { ...fiscalLayers, ...hazardLayers };
type MapLayer = keyof typeof mapLayers;
const defaultHazardLayer = "hazard_flood_high_med_pct";
const tiers = ["Province", "City", "Municipality"];
const screeningColors: Record<string, string> = {
  "Meets review rule": "#bd7620",
  "Does not meet review rule": "#789588",
  "Unable to assess": "#B7C1CE",
};
const valueColors = mapAmountColors;
const hazardBands = [
  { minimum: 25, label: "25% and above", color: "#991b1b" },
  { minimum: 10, label: "10–<25%", color: "#dc5324" },
  { minimum: 3, label: "3–<10%", color: "#f59e0b" },
  { minimum: 0, label: ">0–<3%", color: "#fbd878" },
];
const noExposure = { label: "0%", color: "#fff7e3" };
const isHazardLayer = (layer: MapLayer): layer is keyof typeof hazardLayers => Object.hasOwn(hazardLayers, layer);
const missingColor = "#B7C1CE";
const noFeatures: ExploreMapResponse["features"] = [];

function status(item: Pick<ExploreMapProperties, "result" | "scenario_meets">, isScenario: boolean) {
  if (!isScenario || item.scenario_meets == null) return item.result;
  return item.scenario_meets ? "Meets review rule" : "Does not meet review rule";
}

function valueLabel(layer: MapLayer, value: number) {
  switch (layer) {
    case "program_gap_php": return formatCompactPhp(value);
    case "gap_ari_pct":
    case "hazard_flood_high_med_pct":
    case "hazard_flood_high_pct":
    case "hazard_storm_surge_pct":
      return formatPct(value, 2);
    case "gap_per_resident_php": return formatPhp(value);
    default: return formatInt(value);
  }
}

function mapReading(item: ExploreMapProperties, layer: Exclude<MapLayer, "screening">) {
  if (layer === "population") return formatPopulation(item.population, item.population_year);
  if (layer === "program_gap_php") return formatPhp(item.program_gap_php);
  if (layer === "gap_per_resident_php") return formatPerResident(item.gap_per_resident_php);
  return formatPct(item[layer], 2, isHazardLayer(layer) ? "No data" : "Unavailable");
}

function makeLegend(features: ExploreMapResponse["features"], layer: MapLayer, threshold: number, isScenario: boolean) {
  if (layer === "screening") {
    return {
      entries: Object.entries(screeningColors).map(([label, color]) => ({
        label: displayScreeningResult(label, threshold),
        color,
      })),
      fill: (item: ExploreMapProperties) => screeningColors[status(item, isScenario)] ?? missingColor,
    };
  }

  if (isHazardLayer(layer)) {
    return {
      entries: [noExposure, ...hazardBands.slice().reverse(), { color: missingColor, label: "No data" }],
      fill: (item: ExploreMapProperties) => {
        const value = item[layer];
        if (value == null || !Number.isFinite(value)) return missingColor;
        if (value === 0) return noExposure.color;
        return hazardBands.find(({ minimum }) => value >= minimum)?.color ?? missingColor;
      },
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

export default function ExploreMap({ year, threshold, scope, cohort, search, filters, onList, onTier, onMetric, restoreId, clearRestore }: {
  year: number;
  threshold: number;
  scope: URLSearchParams;
  cohort: string;
  search: string;
  filters: ReactNode;
  onList?: () => void;
  onTier: (tier: string) => void;
  onMetric: (metric: MapLayer) => void;
  restoreId: string | null;
  clearRestore: () => void;
}) {
  const requestedMetric = scope.get("map_metric");
  const layer = requestedMetric && Object.hasOwn(mapLayers, requestedMetric) ? requestedMetric as MapLayer : "screening";
  const hazards = isHazardLayer(layer);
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
  const singleYear = scope.get("years_required") === "1";
  const isScenario = singleYear || threshold !== 50;
  const needle = search.trim().toLowerCase();

  const params = new URLSearchParams({ year: String(year), lgu_type: tier });
  if (region) params.set("region", region);
  if (province) params.set("province", province);
  if (threshold !== 50) params.set("threshold", String(threshold));
  if (singleYear) params.set("years_required", "1");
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
      if (singleYear && data.years_required !== 1) {
        throw new Error("Geographic results for the single-year screen are unavailable.");
      }
      return data;
    },
  }, queryClient);
  const { features, unmapped } = useMemo(() => {
    if (!query.data) {
      return { features: noFeatures, unmapped: [] };
    }
    const matches = (item: Pick<ExploreMapProperties, "case_id" | "region" | "province" | "name" | "result" | "scenario_meets" | "decline">) => {
      if ((region && item.region !== region) || (province && item.province !== province)) return false;
      if (needle && ![item.name, item.province].some((value) => value.toLowerCase().includes(needle))) return false;
      if (cohort === "Fell below 50%") return Boolean(item.decline);
      const result = status(item, isScenario);
      if (cohort === "Assessable") return result !== "Unable to assess";
      return cohort === "All results" || result === cohort;
    };
    return {
      features: query.data.features.filter(({ properties }) => matches(properties)),
      unmapped: query.data.unmapped_lgus.filter(matches),
    };
  }, [query.data, region, province, needle, cohort, isScenario]);

  const legend = useMemo(() => makeLegend(features, layer, threshold, isScenario), [features, layer, threshold, isScenario]);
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

  const waiting = query.isPending;
  const error = query.error ?? null;
  const isMobileMap = useMediaQuery("(max-width: 760px)");
  const utilizationLabel = singleYear ? `FY${year} utilization` : "2-year utilization";
  const utilizationValue = selected && (singleYear
    ? formatPct(selected.latest_pct)
    : `${formatPct(selected.earlier_pct)} → ${formatPct(selected.latest_pct)}`);
  const inspectorBody = selected ? (
    <>
      {!isMobileMap && <h3>{selected.name}</h3>}
      {!isMobileMap && (
        <p className="explore-note">{[selected.province, selected.region, selected.lgu_type].filter((part) => part !== selected.name).join(" · ")}</p>
      )}
      <dl className="explore-map-reading">
        <dt>{layer === "screening" ? utilizationLabel : mapLayers[layer]}</dt>
        <dd>{layer === "screening"
          ? utilizationValue
          : mapReading(selected, layer)}</dd>
      </dl>
      {layer === "screening" && <UtilMeter pct={selected.latest_pct} cutoff={threshold} />}
      {layer === "screening" && <ScreeningBadge result={status(selected, singleYear)} />}
      {layer === "screening" && isScenario && selected.scenario_meets != null && (
        <p className="explore-note">{selected.scenario_meets ? `Needs review (<${threshold}%)` : `At/above ${threshold}% cutoff`}</p>
      )}
      <CaseActions id={selected.case_id} name={selected.name} showCompare restoreFocus caseLinkRef={(node) => { selectedLink.current = node; }} />
      <details className="explore-map-details" key={selected.case_id}>
        <summary>Details</summary>
        <dl>
          {layer !== "screening" && <div><dt>{utilizationLabel}</dt><dd>{utilizationValue}</dd></div>}
          {layer !== "screening" && <div><dt>Screening status</dt><dd>{displayScreeningResult(status(selected, isScenario), threshold)}</dd></div>}
          {Object.entries(mapLayers).filter(([key]) => key !== layer && key !== "screening").map(([key, label]) => (
            <div key={key}><dt>{label}</dt><dd>{mapReading(selected, key as Exclude<MapLayer, "screening">)}</dd></div>
          ))}
          {selected.psgc && <div><dt>PSGC</dt><dd>{selected.psgc}</dd></div>}
        </dl>
      </details>
    </>
  ) : null;

  return (
    <section className="explore-map-section" aria-labelledby="explore-map-title">
      <div className="explore-results-heading">
        <h2 id="explore-map-title">LGU map</h2>
        {onList ? (
          <Button variant="outline" size="sm" className="brief-no-print" onClick={onList}>Return to ranked list</Button>
        ) : (
          <Button asChild variant="outline" size="sm" className="brief-no-print">
            <a href={lastAgendaHref()}>Open Priority Explorer</a>
          </Button>
        )}
      </div>
      <div className="explore-map-controls brief-no-print">
        <SegmentedControl activeKey={hazards ? "hazards" : "fiscal"} role="group" aria-label="LGU map view">
          <button type="button" aria-pressed={!hazards} onClick={() => { if (hazards) onMetric("screening"); }}>Fiscal screening</button>
          <button type="button" aria-pressed={hazards} onClick={() => { if (!hazards) onMetric(defaultHazardLayer); }}>
            <Waves size={16} aria-hidden="true" /> NOAH hazards
          </button>
        </SegmentedControl>
        <label className="field explore-map-metric">
          Map shows
          <select value={layer} onChange={(event) => onMetric(event.target.value as MapLayer)}>
            {Object.entries(hazards ? hazardLayers : fiscalLayers)
              .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          LGU tier
          <select value={tier} onChange={(event) => { setSelectedId(null); onTier(event.target.value); }}>
            {tiers.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        {filters}
      </div>
      {waiting && <LoadingState compact label="Loading jurisdiction boundaries…" />}
      {error && <ErrorState message={error.message} onRetry={() => { void query.refetch(); }} />}
      {!waiting && !error && features.length === 0 && <EmptyState message="This cohort has no mapped jurisdictions at the current LGU tier." />}
      <div className="explore-map-grid" hidden={waiting || Boolean(error) || features.length === 0}>
        <div className="surface explore-map-panel">
          <div className="explore-map-legend" aria-label={`Legend for ${mapLayers[layer]}`}>
            <strong>{hazards
              ? query.data?.layer_meta?.hazard_status === "unavailable" ? "NOAH map data unavailable" : "Modeled exposure · % of LGU area"
              : mapLayers[layer]}</strong>
            <ul>
              {legend.entries.map(({ label, color }) => (
                <li key={label}><i style={{ background: color }} aria-hidden="true" />{label}</li>
              ))}
            </ul>
            {hazards && query.data?.layer_meta?.hazard_status !== "unavailable" && (
              <p className="explore-legend-note">Modeled UP NOAH flood/surge footprint overlaid on boundaries — compare hazard exposure with local fiscal execution.</p>
            )}
          </div>
          <div ref={mapHost} className="explore-map fiscal-map" tabIndex={0} role="region" aria-label="Interactive LGU boundary map" />
        </div>
        {!isMobileMap && (
          <aside className="surface explore-map-inspector" aria-label="Selected jurisdiction">
            {inspectorBody ?? <p className="explore-note">Select an LGU on the map.</p>}
          </aside>
        )}
      </div>
      <EvidenceDrawer
        open={Boolean(isMobileMap && selected)}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected?.name ?? "Selected jurisdiction"}
        subtitle={selected ? [selected.province, selected.region, selected.lgu_type].filter((part) => part !== selected.name).join(" · ") : undefined}
        maxWidth="540px"
      >
        {inspectorBody}
      </EvidenceDrawer>
      {query.data && !waiting && !error && (
        <>
          <p className="explore-note" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <span>{formatInt(features.length)} mapped · {formatInt(unmapped.length)} without boundaries.</span>
            {(query.data.layer_meta || layer === "population") && (
              <SourceCitationPill
                label={isHazardLayer(layer) && query.data.layer_meta?.hazard_source ? "Sources: Boundaries & UP NOAH" : "Sources: Boundaries & PSA"}
                content={
                  [
                    query.data.layer_meta && `Boundaries: ${query.data.layer_meta.source} (${query.data.layer_meta.reference_year}).`,
                    layer === "population" && "Population: 2024 PSA.",
                    query.data.layer_meta?.hazard_status === "available" && `Hazards: ${query.data.layer_meta.hazard_source ?? "UP NOAH / BetterGov.PH"} — ${query.data.layer_meta.hazard_note}`,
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
