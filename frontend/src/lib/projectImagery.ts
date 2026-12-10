import { fetchJson } from "./api";

export interface ProjectPhotoSummary {
  photo_count: number;
  latest_photo_timestamp: string | null;
}

export type Coordinates = { latitude: number; longitude: number };

const zoom = 17;
const metadataLayer = 23 - zoom;
const tileService = "https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile";
const metadataService = "https://metadata.maptiles.arcgis.com/arcgis/rest/services";
export const waybackEditions = [
  { release: 26083, edition: "2022-02-02", metadataLayerName: "World_Imagery_Metadata_2022_r01" },
  { release: 10842, edition: "2026-05-28", metadataLayerName: "World_Imagery_Metadata_2026_r05" },
] as const;
type WaybackEdition = (typeof waybackEditions)[number];

export interface Capture {
  date: string;
  provider: string | null;
}

interface MetadataResponse {
  features?: { attributes: { SRC_DATE2?: number | null; NICE_DESC?: string | null } }[];
}

export async function readCaptures({ latitude, longitude }: Coordinates, signal: AbortSignal) {
  const parameters = new URLSearchParams({
    f: "json",
    where: "1=1",
    outFields: "SRC_DATE2,NICE_DESC",
    geometry: `${longitude},${latitude}`,
    inSR: "4326",
    geometryType: "esriGeometryPoint",
    spatialRel: "esriSpatialRelIntersects",
    returnGeometry: "false",
  });
  const results = await Promise.allSettled(waybackEditions.map(async ({ metadataLayerName }) => {
    const url = `${metadataService}/${metadataLayerName}/MapServer/${metadataLayer}/query?${parameters}`;
    const data = await fetchJson<MetadataResponse>(url, signal);
    const capture = data.features?.[0]?.attributes;
    const timestamp = capture?.SRC_DATE2;
    return typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0
      ? { date: new Date(timestamp).toISOString().slice(0, 10), provider: capture?.NICE_DESC ?? null }
      : null;
  }));
  return results.map((result) => result.status === "fulfilled" ? result.value : null);
}

export function siteTiles({ latitude, longitude }: Coordinates, { release }: WaybackEdition) {
  // A 384 × 256 crop around the project point in the Web Mercator tile grid.
  const tileCount = 2 ** zoom;
  const left = (longitude + 180) / 360 * tileCount - 0.75;
  const top = (1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * tileCount - 0.5;
  const firstColumn = Math.floor(left);
  const firstRow = Math.floor(top);
  const tiles = [];
  for (let row = firstRow; row < Math.ceil(top + 1); row++) {
    for (let column = firstColumn; column < Math.ceil(left + 1.5); column++) {
      tiles.push({
        src: `${tileService}/${release}/${zoom}/${row}/${column}`,
        left: `${(column - left) / 1.5 * 100}%`,
        top: `${(row - top) * 100}%`,
      });
    }
  }
  return tiles;
}

export function waybackHref({ latitude, longitude }: Coordinates, { release }: WaybackEdition) {
  const center = encodeURIComponent(`${longitude},${latitude},${zoom}`);
  return `https://livingatlas.arcgis.com/wayback/#mapCenter=${center}&mode=explore&active=${release}`;
}
