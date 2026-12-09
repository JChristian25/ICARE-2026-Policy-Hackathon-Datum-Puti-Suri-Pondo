"""Extract selected civil-works award notices from the local PhilGEPS bulk archive."""

import argparse
from pathlib import Path
from tempfile import TemporaryDirectory

import duckdb


ROOT = Path(__file__).resolve().parents[1]
QUERY = """
WITH cleaned AS (
    SELECT *, lower(title) AS title_key,
           lower(concat_ws(' ', agency, procuring_office)) AS buyer,
           try_cast(award_date AS DATE) AS decision_date,
           try_cast(amount_php AS DOUBLE) AS award_php
    FROM read_csv_auto(?, all_varchar = true)
    WHERE lower(award_status) = 'active' AND nullif(trim(award_id), '') IS NOT NULL
      AND nullif(trim(procuring_office), '') IS NOT NULL
), classified AS (
    SELECT *,
        CASE
            WHEN regexp_matches(buyer, 'supreme court|court of appeals|office of the court administrator|judiciary') THEN 'Judiciary'
            WHEN regexp_matches(buyer, '(^| )deped\\b|department of education') THEN 'DepEd'
            WHEN regexp_matches(buyer, '(^| )dotr\\b|department of transportation|light rail transit authority|philippine national railways') THEN 'DOTr / rail agencies'
            WHEN regexp_matches(buyer, '(^| )doh\\b|department of health|medical center|hospital') THEN 'DOH / health facilities'
            WHEN regexp_matches(buyer, '^municipality-of-|^city-of-|^province-of-|^barangay|^provincial-government-of-') THEN 'LGUs'
        END AS agency_group,
        CASE
            WHEN regexp_matches(title_key, '\\b(halls? of justice|courthouse|court building)\\b') THEN 'Justice facilities'
            WHEN regexp_matches(title_key, '\\b(school buildings?|classrooms?|class rooms?)\\b') THEN 'Schools & classrooms'
            WHEN regexp_matches(title_key, '\\b(barangay halls?|covered courts?|basketball courts?|municipal halls?|city halls?)\\b') THEN 'Local civic facilities'
            WHEN regexp_matches(title_key, '\\b(railway|metro manila subway|lrt|mrt)\\b') THEN 'Railways'
            WHEN regexp_matches(title_key, '\\b(hospital|health cent(er|re)|health stations?|rural health unit|medical cent(er|re))\\b') THEN 'Health facilities'
        END AS sector
    FROM cleaned
    WHERE decision_date >= DATE '2020-01-01' AND award_php > 0 AND isfinite(award_php)
      AND NOT regexp_matches(buyer, 'department of public works|\\bdpwh\\b')
      AND regexp_matches(title_key, 'construct|civil works|rehabilitat|repair|renovat|improv|upgrad|complet')
      AND (
          regexp_matches(lower(concat_ws(' ', business_category, category)), 'construction|civil works|infrastructure')
          OR regexp_matches(title_key, '\\b(construction|civil works|rehabilitation|renovation|repair|completion)\\b')
      )
      AND NOT regexp_matches(title_key, '\\b(consultancy|consulting services|detailed engineering|job order|janitorial|pest control|printer|vehicle)\\b')
      AND NOT regexp_matches(title_key, '^\\s*(supply and delivery|purchase|procurement) of (construction materials|hardware supplies|materials|supplies|equipment|paints?)\\b')
)
SELECT 'philgeps:' || award_id AS id,
       trim(title) AS title,
       sector, agency_group AS agency,
       trim(procuring_office) AS office,
       nullif(trim(area_of_delivery), '') AS location,
       year(decision_date)::INTEGER AS year,
       decision_date::VARCHAR AS record_date,
       coalesce(nullif(trim(contract_no), ''), nullif(trim(reference_id), '')) AS reference,
       award_php AS amount_php,
       CASE WHEN starts_with(source_url, 'https://') THEN source_url
            ELSE 'https://lovethephilippines.com/data' END AS source_url
FROM classified
WHERE (agency_group = 'LGUs' AND sector IN ('Schools & classrooms', 'Local civic facilities', 'Health facilities'))
   OR (agency_group = 'DepEd' AND sector = 'Schools & classrooms')
   OR (agency_group = 'Judiciary' AND sector = 'Justice facilities')
   OR (agency_group = 'DOTr / rail agencies' AND sector = 'Railways')
   OR (agency_group = 'DOH / health facilities' AND sector = 'Health facilities')
QUALIFY row_number() OVER (PARTITION BY award_id ORDER BY decision_date, title, buyer, source_url) = 1
ORDER BY year DESC, id
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path, help="Local agency_awards.csv.gz archive")
    parser.add_argument(
        "--output", type=Path, default=ROOT / "data/infrastructure/philgeps_works_awards.parquet",
    )
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with duckdb.connect() as db, TemporaryDirectory(dir=args.output.parent) as directory:
        staged = Path(directory) / args.output.name
        db.execute(f"COPY ({QUERY}) TO ? (FORMAT PARQUET, COMPRESSION ZSTD)", [str(args.archive), str(staged)])
        print(db.execute(
            "SELECT sector, agency, count(*) FROM read_parquet(?) GROUP BY 1, 2 ORDER BY 1, 2",
            [str(staged)],
        ).fetchall())
        staged.replace(args.output)


if __name__ == "__main__":
    main()
