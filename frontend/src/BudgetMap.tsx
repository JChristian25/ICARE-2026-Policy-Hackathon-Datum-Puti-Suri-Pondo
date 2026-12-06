import { useEffect, useRef } from "react";
import L from "leaflet";
import type { FeatureCollection, Geometry } from "geojson";
import "leaflet/dist/leaflet.css";

export type FiscalRecord = { centavos: number; date: string; reference: string };
export type Metric = "allotment" | "release" | "receipt" | "status";
export type MapRow = {
  name: string;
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
  "Compliant": "#16805e",
  "Confirmed non-compliance": "#ac3533",
  "Insufficient evidence": "#8796a8",
};
export const amountColors = [
  ["#aac9e2", "Under ₱10M"],
  ["#6a9ec7", "₱10M–₱99.9M"],
  ["#3570a8", "₱100M–₱999.9M"],
  ["#173d70", "₱1B and up"],
  ["#b7bdc6", "No record"],
] as const;

function color(row: MapRow, metric: Metric) {
  if (metric === "status") return statusColors[row.status];
  const amount = metric === "allotment" ? row.allotment : row[metric]?.centavos;
  if (amount === undefined) return amountColors[4][0];
  const value = metric === "allotment" ? amount : amount / 100;
  return amountColors[value < 1e7 ? 0 : value < 1e8 ? 1 : value < 1e9 ? 2 : 3][0];
}

function layerStyle(row: MapRow, metric: Metric, selected: boolean): L.PathOptions {
  return {
    color: selected ? "#d17a18" : "#f5f9fc", weight: selected ? 3 : 1,
    fillColor: color(row, metric), fillOpacity: selected ? 1 : 0.86,
  };
}

export default function BudgetMap({ data, metric, selected, onSelect }: {
  data: MapData;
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
    const instance = L.map(container.current, { zoomSnap: 0.25, scrollWheelZoom: false })
      .setView([12.4, 122], 5);
    instance.attributionControl.addAttribution(
      'Allotments: <a href="https://compass.gov.ph">DBM COMPASS</a> / <a href="https://www.dbm.gov.ph/wp-content/uploads/Issuances/2025/Local-Budget-Memorandum/LOCAL-BUDGET-MEMORANDUM-NO-92B.pdf">LBM No. 92-B</a> · Boundaries © NAMRIA & PSA via <a href="https://data.humdata.org/dataset/cod-ab-phl">OCHA HDX</a> (<a href="https://creativecommons.org/licenses/by/3.0/igo/">CC BY 3.0 IGO</a>) &amp; <a href="https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1">J. Faeldon (MIT)</a>',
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
        const tooltip = document.createElement("span");
        tooltip.textContent = `${row.name} · ${pesos.format(row.allotment)} allotted · ${row.status}`;
        shape.bindTooltip(tooltip);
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
      feature?.properties as MapRow, metric, String(feature?.id) === selected,
    ));
  }, [data, metric, selected]);

  return <div className="budget-map" ref={container} role="region" aria-label="LGU boundaries map" />;
}
