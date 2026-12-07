import data from "./snapshots.json";
import type { ReplaySnapshot } from "./comparisons";

const reportDate = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export const ntaWorkbook = data.workbook.url;
export const lguDirectory = data.lgus;
export const agencyDirectory = data.agencies;
export type ReplayEntity = (typeof lguDirectory)[number] | (typeof agencyDirectory)[number];

export function entityLocation(entity: ReplayEntity): string {
  return "location" in entity ? `${entity.kind} · ${entity.location}` : entity.id;
}

export function snapshotsFor(entity: ReplayEntity): ReplaySnapshot[] {
  if ("sheet" in entity) {
    return data.nta.map(({ id, status, total, label, url }, index) => ({
      id,
      label: `FY${id}`,
      status: `${status} NTA`,
      amount: entity.amounts[index] ?? null,
      denominator: total,
      source: { label: `DBM ${label}`, url },
      recordUrl: ntaWorkbook,
      locator: `COMPASS · ${entity.sheet}, row ${entity.row}, FY ${id}`,
    }));
  }

  return data.releases.map(({ id, label, url }, index) => ({
    id,
    label: reportDate.format(new Date(id)),
    status: "Cumulative allotment releases",
    amount: entity.amounts[index] ?? null,
    denominator: entity.adjusted[index],
    source: { label, url },
    locator: `Annex A-1 · ${entity.id}`,
  }));
}
