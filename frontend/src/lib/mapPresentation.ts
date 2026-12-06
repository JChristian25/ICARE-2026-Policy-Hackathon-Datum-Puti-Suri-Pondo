import L from "leaflet";
import type { MultiPolygon } from "geojson";
import "leaflet/dist/leaflet.css";
import "../map.css";
import philippinesLand from "../assets/philippines-land.json";

export const mapAmountColors = ["#d9c6ad", "#b39172", "#805d45", "#473226"];

export function mapBoundaryStyle(selected: boolean): L.PathOptions {
  return {
    color: selected ? "#173b4e" : "#f8f4ec",
    fillOpacity: 1,
    weight: selected ? 2.6 : 0.85,
    lineJoin: "round",
  };
}

export const mapBoundaryAttribution =
  '<a href="https://data.humdata.org/dataset/cod-ab-phl">NAMRIA/PSA via OCHA HDX</a> (<a href="https://creativecommons.org/licenses/by/3.0/igo/">CC BY 3.0 IGO</a>) &amp; <a href="https://github.com/faeldon/philippines-json-maps/releases/tag/v1.1.1">J. Faeldon (MIT)</a>';

const seaLabels: [name: string, position: L.LatLngTuple][] = [
  ["Philippine Sea", [15.9, 126.1]],
  ["Sulu Sea", [8.8, 119.9]],
];

export function createFiscalMap(container: HTMLElement, zoomSnap: number, initialZoom = 5) {
  const map = L.map(container, {
    scrollWheelZoom: false,
    // Leaflet 1.9 can finish an animated zoom after a dataset switch removes its map.
    zoomAnimation: false,
    zoomSnap,
  }).setView([12.4, 122], initialZoom);
  const pane = map.createPane("map-context");
  pane.style.zIndex = "350";
  pane.setAttribute("aria-hidden", "true");

  // Dissolved and simplified from the bundled NTA province, city, and Pateros boundaries.
  L.geoJSON(philippinesLand as MultiPolygon, {
    pane: "map-context",
    interactive: false,
    style: { className: "map-land", fillOpacity: 1, weight: 0.85 },
  }).addTo(map);

  const labels = L.layerGroup(seaLabels.map(([name, position]) =>
    L.marker(position, {
      pane: "map-context",
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "map-sea-label",
        html: name,
        iconSize: [116, 18],
        iconAnchor: [58, 9],
      }),
    })
  ));
  const updateLabels = () => {
    if (map.getZoom() <= 7) labels.addTo(map);
    else labels.remove();
  };
  map.on("zoomend", updateLabels);
  updateLabels();

  L.control.scale({ imperial: false }).addTo(map);
  return map;
}
