import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { createFiscalMap, mapAmountColors, mapBoundaryAttribution, mapBoundaryStyle } from "./lib/mapPresentation";

export type FiscalRecord = {
  centavos: number;
  date: string;
  as_of?: string;
  reference: string;
};
export type Metric = "allotment" | "release" | "receipt" | "compliance";
export type MapRow = {
  name: string;
  kind?: MapKind;
  allotment: number;
  release: FiscalRecord | null;
  receipt: FiscalRecord | null;
  status: string;
  reconciliation: string;
};
export type MapData = FeatureCollection<Geometry, MapRow & { page: number }> & { needs_locality: boolean; needs_kind: boolean };

export const pesos = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", maximumFractionDigits: 2, minimumFractionDigits: 0,
});
export const statusColors: Record<string, string> = {
  "Compliant": "#3d6b58",
  "Confirmed non-compliance": "#8f3d3d",
  "Insufficient evidence": "#94a3b8",
};
const amountBands = {
  Province: [2e9, 3e9, 5e9],
  City: [1e9, 1.5e9, 2e9],
  Municipality: [150e6, 250e6, 350e6],
  Barangay: [3e6, 4e6, 6e6],
};
export type MapKind = keyof typeof amountBands;
export type MapScopeKind = MapKind | "All LGU types";
const bandColors = mapAmountColors;
const zeroColor = "#f4f4f5";
const unavailableColor = "#e4e4e7";
const compactPesos = new Intl.NumberFormat("en-PH", {
  style: "currency", currency: "PHP", notation: "compact", maximumFractionDigits: 1,
});

export function mapLegend(kind: MapScopeKind, metric: Metric): [string, string][] {
  if (metric === "compliance") {
    return Object.entries(statusColors).map(([label, color]) => [color, label]);
  }
  if (kind === "All LGU types") {
    return [
      [zeroColor, "₱0"],
      [bandColors[0], "Lower (tier-relative)"],
      [bandColors[1], "Moderate"],
      [bandColors[2], "High"],
      [bandColors[3], "Highest (tier-relative)"],
      [unavailableColor, "Unavailable"],
    ];
  }
  const [low, middle, high] = amountBands[kind].map((amount) => compactPesos.format(amount));
  return [
    [zeroColor, "₱0"],
    [bandColors[0], `Over ₱0 to under ${low}`],
    [bandColors[1], `${low} to under ${middle}`],
    [bandColors[2], `${middle} to under ${high}`],
    [bandColors[3], `${high} and up`],
    [unavailableColor, "Unavailable"],
  ];
}

function metricAmount(row: MapRow, metric: Exclude<Metric, "compliance">) {
  if (metric === "allotment") return row.allotment;
  const record = row[metric];
  return record ? record.centavos / 100 : null;
}

function color(row: MapRow, kind: MapScopeKind, metric: Metric) {
  if (metric === "compliance") return statusColors[row.status] ?? unavailableColor;
  const amount = metricAmount(row, metric);
  if (amount == null) return unavailableColor;
  if (amount === 0) return zeroColor;
  const effectiveKind: MapKind = row.kind ?? (kind === "All LGU types" ? "Province" : kind);
  const index = amountBands[effectiveKind].findIndex((upper) => amount < upper);
  return bandColors[index === -1 ? bandColors.length - 1 : index];
}

function tooltipText(row: MapRow, metric: Metric) {
  const prefix = row.kind ? `${row.name} (${row.kind})` : row.name;
  if (metric === "compliance") return `${prefix} · Compliance status: ${row.status}`;
  const labels = { allotment: "Allotment", release: "Release", receipt: "Confirmed receipt" };
  const amount = metricAmount(row, metric);
  return `${prefix} · ${labels[metric]}: ${amount == null ? "Unavailable" : pesos.format(amount)}`;
}

function layerStyle(row: MapRow, kind: MapScopeKind, metric: Metric, selected: boolean): L.PathOptions {
  return {
    ...mapBoundaryStyle(selected),
    fillColor: color(row, kind, metric),
  };
}

export default function BudgetMap({ data, kind, metric, selected, onSelect }: {
  data: MapData;
  kind: MapScopeKind;
  metric: Metric;
  selected: string;
  onSelect: (id: string, page: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.GeoJSON | null>(null);
  const select = useRef(onSelect);

  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const instance = createFiscalMap(container.current, 0.25);
    instance.attributionControl.addAttribution(
      `Allotments: <a href="https://compass.gov.ph">DBM COMPASS</a> / <a href="https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf">LBM No. 92-B</a> · Boundaries © ${mapBoundaryAttribution}`,
    );
    map.current = instance;
    const observer = new ResizeObserver(() => instance.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const shapes = L.geoJSON(data, {
      onEachFeature: (feature, shape) => {
        const row = feature.properties as MapRow & { page: number };
        shape.bindTooltip(document.createElement("span"));
        shape.on("click", () => select.current(String(feature.id), row.page));
      },
    }).addTo(instance);
    layer.current = shapes;
    const bounds = shapes.getBounds();
    if (bounds.isValid()) instance.fitBounds(bounds, { padding: [16, 16], maxZoom: 13, animate: false });
    return () => {
      shapes.remove();
      layer.current = null;
    };
  }, [data]);

  useEffect(() => {
    layer.current?.setStyle((feature) => layerStyle(
      feature?.properties as MapRow, kind, metric, String(feature?.id) === selected,
    ));
  }, [data, kind, metric, selected]);

  useEffect(() => {
    layer.current?.eachLayer((shape) => {
      const { feature } = shape as L.Layer & { feature: Feature<Geometry, MapRow> };
      const content = shape.getTooltip()?.getContent();
      if (content instanceof HTMLElement) {
        content.textContent = tooltipText(feature.properties, metric);
      }
    });
  }, [data, metric]);

  return <div className="budget-map fiscal-map" ref={container} role="region" aria-label="LGU boundaries map" />;
}
