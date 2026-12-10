import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "./api";

export type AgencyCategory =
  | "executive"
  | "constitutional"
  | "legislative_judicial"
  | "sucs"
  | "funds_goccs";

export type AgencyRecipient = {
  id: string;
  name: string;
  acronym: string | null;
  department: string;
  department_code: string;
  parent_id: string | null;
  agency_code: string | null;
  kind: "department" | "agency" | "fund";
  category: AgencyCategory;
  previous_names: string[];
  years: number[];
  latest_year: number | null;
  latest_appropriation_centavos: number;
  child_count: number;
  has_actuals: boolean;
};

export function useAgencyDirectory(enabled = true) {
  return useQuery({
    queryKey: ["agency-budget-directory"],
    queryFn: ({ signal }) => fetchJson<{ recipients: AgencyRecipient[] }>("/api/budget-flow/agencies", signal),
    enabled,
  });
}
