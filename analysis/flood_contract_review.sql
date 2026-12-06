-- Run from the repository root with DuckDB. One row per contract in the 2021–2024 pilot.
WITH flood AS (
    SELECT *, count(*) OVER (PARTITION BY contract_id) AS source_rows
    FROM read_parquet('data/BetterGov/Flood_Control/bettergov_flood_control_projects.parquet')
), unique_dpwh AS (
    SELECT contract_id, status
    FROM read_parquet('data/BetterGov/DPWH_Projects/dpwh_contracts_2016_2026.parquet')
    QUALIFY count(*) OVER (PARTITION BY contract_id) = 1
), components AS (
    SELECT f.contract_id, f.fiscal_year, f.region, f.implementing_office, f.typeof_work,
           f.global_id, f.source_rows, f.abc, f.contract_cost, d.status,
           try_strptime(f.start_date, '%m/%d/%Y')::DATE AS started,
           try_cast(f.completion_date_original AS DATE) AS target,
           try_cast(f.completion_date_actual AS DATE) AS finished,
           try_cast(f.edit_date AS DATE) AS snapshot_date
    FROM flood f
    LEFT JOIN unique_dpwh d
        USING (contract_id)
    WHERE f.fiscal_year BETWEEN 2021 AND 2024
), measurements AS (
    SELECT *,
           CASE WHEN status = 'Completed' AND started <= target
                     AND finished BETWEEN started AND snapshot_date
                THEN finished - target END AS variance_days,
           CASE WHEN status IS NOT NULL AND source_rows = 1 AND abc > 0 AND contract_cost > 0
                THEN contract_cost / abc END AS award_ratio
    FROM components
), peer_groups AS (
    SELECT typeof_work, count(award_ratio) AS peer_contracts,
           quantile_cont(award_ratio, 0.25) AS q1, quantile_cont(award_ratio, 0.75) AS q3
    FROM measurements
    WHERE award_ratio IS NOT NULL
    GROUP BY typeof_work
), screened AS (
    SELECT m.*, p.peer_contracts,
           CASE WHEN p.peer_contracts >= 30 AND p.q3 > p.q1
                THEN p.q3 + 1.5 * (p.q3 - p.q1) END AS upper_fence
    FROM measurements m LEFT JOIN peer_groups p USING (typeof_work)
)
SELECT contract_id, string_agg(DISTINCT implementing_office, ' / ' ORDER BY implementing_office) AS offices,
       min(fiscal_year) AS first_pilot_year, max(fiscal_year) AS last_pilot_year,
       count(*) AS pilot_source_rows, count(variance_days) AS usable_schedule_rows,
       CASE WHEN count(contract_cost) = count(*) THEN round(sum(contract_cost), 2) END AS contract_cost,
       max(variance_days) AS max_variance_days,
       first(global_id ORDER BY variance_days DESC NULLS LAST, global_id)
           FILTER (WHERE variance_days IS NOT NULL) AS schedule_source_id,
       max(variance_days) > 90 AS schedule_review,
       max(award_ratio) AS award_to_abc, max(upper_fence) FILTER (WHERE award_ratio IS NOT NULL) AS peer_fence,
       max(peer_contracts) FILTER (WHERE award_ratio IS NOT NULL) AS price_peer_count,
       bool_or(award_ratio >= upper_fence) AS price_review
FROM screened
GROUP BY contract_id
ORDER BY contract_id
