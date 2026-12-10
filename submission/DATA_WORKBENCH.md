# Optional Local Data Workbench

## Scope

Implements `submission/SCORE_PLAN.md` Task 2 only. This is a local market-research CLI, not a production bulk-upload UI, deployed lakehouse, or active schedule. Production code, requirements, datasets, prices, portal selections, and other agents' work remain untouched. No checklist points are claimed.

## Implementation Plan

- Write and run failing stdlib unit tests for normalization, rejection, and a temporary Delta/DuckDB round-trip.
- Create the isolated Python environment and optional dependency cache on E:, never modify the shared backend environment.
- Implement strict CSV intake with original source dates, a new Delta archive, and DuckDB read-back of Delta's committed Parquet file list.
- Attempt the public market GET. Disclose API-served dataset fallback or a client-side fallback to the existing shipped dated dataset.
- Generate genuine Plotly and Altair/Vega-Lite charts from read-back data, with readable price/date tables.
- Execute actual local Prefect and Dagster validation/snapshot workflows against the acquired CSV, each with its own new Delta archive.
- Record versions, commands, source dates, counts, Delta versions, equality, workflow states/events, failures, and visual-QA limitations.

## Verification

Actual run evidence: `evidence/data/csv-snapshot-03/manifest.json` and `workflows.json`. Input had 22 DAM-labelled rows dated 2026-11-20; Delta version 0 and DuckDB read-back both held 22 rows, with exact round-trip equality. Prefect reported Completed and Dagster succeeded, each writing its own matching archive. These are local runs, with no active schedule. Synthetic unit fixtures are confined to temporary directories and are not real price evidence.

Fresh validation: 15 workbench tests passed. Plotly and Vega-Lite desktop Firefox screenshots were inspected; both displayed the actual dated points and provenance. Mobile visual QA remains pending. Optional dependencies are isolated in `requirements-data-workbench.txt`, not production requirements.
