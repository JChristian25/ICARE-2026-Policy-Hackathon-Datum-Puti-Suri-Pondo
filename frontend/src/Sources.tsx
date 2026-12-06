import DataMethods from "./DataMethods";

export function Sources() {
  return <DataMethods initialTab="filings" />;
}

export function Coverage() {
  return <DataMethods initialTab="coverage" />;
}
