"""Optional, local-only CSV -> Delta Lake -> DuckDB market evidence CLI."""

import argparse
from collections import Counter
import csv
from datetime import date, datetime, timezone
import hashlib
from html import escape
from importlib.metadata import distributions, version
import json
import math
import os
from pathlib import Path
import platform
import re
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[2]
TEMP_ROOT = Path("E:/Temp_User/opencode")
EVIDENCE_ROOT = ROOT / "submission/evidence/data"
SHIPPED_DATASET = ROOT / "KrishiBondhuWeb/src/data/market-prices.json"
MARKET_URL = "https://hodoly163-krishibondhu-api.hf.space/market-prices"
COLUMNS = ("crop", "price", "date", "market", "unit", "source")
PACKAGES = ("deltalake", "pyarrow", "duckdb", "plotly", "altair", "prefect", "dagster", "requests", "fastapi")


def normalize_rows(rows, default_source="csv", first_row=1):
    normalized = []
    for number, row in enumerate(rows, first_row):
        if not isinstance(row, dict):
            raise ValueError(f"row {number}: expected a price record")
        crop = str(row.get("crop") or "").strip()
        if not crop:
            raise ValueError(f"row {number}: missing crop")
        try:
            if isinstance(row.get("price"), bool):
                raise ValueError()
            price = float(row.get("price"))
        except (TypeError, ValueError):
            raise ValueError(f"row {number}: nonnumeric price") from None
        if not math.isfinite(price):
            raise ValueError(f"row {number}: nonfinite price")
        source_date = str(row.get("date") or "").strip()
        try:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", source_date):
                raise ValueError()
            date.fromisoformat(source_date)
        except ValueError:
            raise ValueError(f"row {number}: invalid date; expected YYYY-MM-DD") from None
        normalized.append({
            "crop": crop, "price": price, "date": source_date,
            "market": str(row.get("market") or "").strip(),
            "unit": str(row.get("unit") or "").strip(),
            "source": str(row.get("source") or default_source).strip(),
        })
    if not normalized:
        raise ValueError("empty price input")
    return normalized


def read_csv(path):
    with Path(path).open(encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        headers = [name.strip() for name in (reader.fieldnames or [])]
        if not headers:
            raise ValueError("empty CSV")
        if len(headers) != len(set(headers)) or not {"crop", "price", "date"}.issubset(headers):
            raise ValueError("CSV needs unique crop, price, date headers")
        reader.fieldnames = headers
        rows = []
        for number, row in enumerate(reader, 2):
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"row {number}: CSV column count mismatch")
            rows.append(row)
        return normalize_rows(rows, first_row=2)


def write_csv(path, rows):
    with Path(path).open("x", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


def snapshot_csv(csv_path, archive_path):
    import duckdb
    import pyarrow as pa
    from deltalake import DeltaTable, write_deltalake

    # Validate the entire batch before creating or changing any archive.
    rows = read_csv(csv_path)
    archive = Path(archive_path).resolve()
    if archive.exists():
        raise FileExistsError("Refusing to overwrite an existing Delta archive")
    schema = pa.schema([
        ("crop", pa.string()), ("price", pa.float64()), ("date", pa.date32()),
        ("market", pa.string()), ("unit", pa.string()), ("source", pa.string()),
    ])
    table = pa.Table.from_pylist([
        {**row, "date": date.fromisoformat(row["date"])} for row in rows
    ], schema=schema)
    write_deltalake(str(archive), table, mode="error")
    delta = DeltaTable(str(archive))
    # Delta resolves the committed files; DuckDB reads those files, not the input CSV.
    files = sorted(delta.file_uris())
    with duckdb.connect(":memory:") as connection:
        values = connection.execute(
            "SELECT crop, price, strftime(date, '%Y-%m-%d') AS date, market, unit, source "
            "FROM read_parquet(?) ORDER BY crop, price, date, market, unit, source",
            [files],
        ).fetchall()
    readback = [dict(zip(COLUMNS, row)) for row in values]
    expected = sorted(rows, key=lambda row: tuple(row[column] for column in COLUMNS))
    if readback != expected:
        raise RuntimeError("Delta/DuckDB read-back does not equal the validated input")
    return {
        "archive_path": str(archive), "row_count": len(rows),
        "duckdb_row_count": len(readback), "delta_version": delta.version(),
        "read_back_equal": True, "readback": readback,
        "committed_parquet_files": files,
        "read_method": "DeltaTable.file_uris -> DuckDB read_parquet; in-memory DuckDB",
    }


def acquire_prices(fallback_path=SHIPPED_DATASET):
    import requests

    acquisition = {
        "requested_url": MARKET_URL, "method": "GET",
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
        "http_status": None, "fallback": None, "api_failure": None,
    }
    try:
        response = requests.get(MARKET_URL, timeout=45)
        acquisition["http_status"] = response.status_code
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict) or not isinstance(payload.get("rows"), list):
            raise ValueError("invalid market response shape")
        rows = normalize_rows(payload["rows"], default_source="api_unspecified")
        acquisition.update(
            transport="api", api_updated_at=payload.get("updated_at"),
            api_sources=payload.get("sources", []),
        )
        if any(row["source"] == "dataset" for row in rows):
            acquisition["fallback"] = "api_reported_dataset"
    except (requests.RequestException, ValueError, TypeError) as error:
        # Never log proxy credentials, response bodies, or arbitrary exception strings.
        acquisition["api_failure"] = {
            "type": type(error).__name__, "http_status": acquisition["http_status"],
            "reason": "GET, JSON parsing, or price validation failed; using dated dataset",
        }
        path = Path(fallback_path).resolve()
        rows = normalize_rows(json.loads(path.read_text(encoding="utf-8")), default_source="dataset")
        acquisition.update(
            transport="local_dataset", fallback="shipped_dataset",
            dataset_path=str(path), dataset_sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
        )
    return rows, acquisition


def generate_charts(rows, output, acquisition):
    import altair as alt
    import plotly.graph_objects as go
    from plotly.offline import get_plotlyjs

    output = Path(output)
    dates = sorted({row["date"] for row in rows})
    palette = ["#16A34A", "#1D3327", "#8A5A24", "#497A93", "#7D5277", "#536D30"]
    height = max(420, len({row["crop"] for row in rows}) * 32)
    figure = go.Figure()
    for index, source_date in enumerate(dates):
        dated = [row for row in rows if row["date"] == source_date]
        figure.add_trace(go.Scatter(
            x=[row["price"] for row in dated], y=[row["crop"] for row in dated],
            mode="markers", name=source_date,
            marker={"color": palette[index % len(palette)], "size": 10, "opacity": 0.8},
            customdata=[[row["date"], row["market"], row["unit"], row["source"]] for row in dated],
            hovertemplate=("%{y}: %{x} BDT / %{customdata[2]}<br>Source date: %{customdata[0]}"
                           "<br>Market: %{customdata[1]}<br>Source: %{customdata[3]}<extra></extra>"),
        ))
    figure.update_layout(
        template="none", height=height, paper_bgcolor="#FFFFFF", plot_bgcolor="#FFFFFF",
        font={"family": "Inter, sans-serif", "size": 14, "color": "#1D3327"},
        margin={"l": 110, "r": 20, "t": 24, "b": 90},
        xaxis={"title": "Price (BDT per recorded unit)", "gridcolor": "#E2E8DE", "zeroline": False},
        yaxis={"title": None, "categoryorder": "category descending"},
        legend={"title": {"text": "Source date"}, "orientation": "h", "y": -0.15},
    )
    plotly_json = figure.to_json(pretty=True)
    (output / "plotly-prices.json").write_text(plotly_json, encoding="utf-8")
    (output / "plotly.min.js").write_text(get_plotlyjs(), encoding="utf-8")
    chart = alt.Chart(alt.Data(values=rows)).mark_circle(size=80, opacity=0.8).encode(
        x=alt.X("price:Q", title="Price (BDT per recorded unit)", scale=alt.Scale(zero=False)),
        y=alt.Y("crop:N", title=None, sort="ascending"),
        color=alt.Color("date:N", title="Source date", scale=alt.Scale(range=palette),
                        legend=alt.Legend(orient="bottom")),
        tooltip=[alt.Tooltip("crop:N"), alt.Tooltip("price:Q"), alt.Tooltip("date:N", title="Source date"),
                 alt.Tooltip("market:N"), alt.Tooltip("unit:N"), alt.Tooltip("source:N")],
    ).properties(width="container", height=height - 100).configure(
        background="#FFFFFF", font="Inter", view={"stroke": None},
        axis={"labelColor": "#1D3327", "titleColor": "#1D3327", "gridColor": "#E2E8DE", "labelFontSize": 13},
        legend={"labelColor": "#1D3327", "titleColor": "#1D3327", "labelFontSize": 13},
    )
    vega_json = json.dumps(chart.to_dict(), indent=2)
    (output / "vega-lite-prices.vl.json").write_text(vega_json, encoding="utf-8")
    table_rows = "".join(
        "<tr>" + "".join(f"<td>{escape(str(row[column]))}</td>" for column in COLUMNS) + "</tr>"
        for row in rows
    )
    provenance = escape(f"Source: {acquisition['transport']}. Fallback: {acquisition.get('fallback') or 'none'}.")
    for tool, filename, scripts, script in [
        ("Plotly", "plotly-prices.html", '<script src="./plotly.min.js"></script>',
         "const figure=" + plotly_json.replace("<", "\\u003c") + ";"
         'Plotly.newPlot("chart",figure.data,figure.layout,{responsive:true,displayModeBar:false});'),
        ("Vega-Lite", "vega-lite-prices.html",
         '<script src="https://cdn.jsdelivr.net/npm/vega@5.30.0"></script>'
         '<script src="https://cdn.jsdelivr.net/npm/vega-lite@5.20.1"></script>'
         '<script src="https://cdn.jsdelivr.net/npm/vega-embed@6.26.0"></script>',
         'vegaEmbed("#chart",' + vega_json.replace("<", "\\u003c") + ',{actions:false,renderer:"svg"})'
         '.catch(error=>{document.getElementById("chart").textContent="Chart load failed: "+error.message;});'),
    ]:
        html = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>KrishiBondhu Market Field Notes | {tool}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600&display=swap">
<style>
:root{{--bg-primary:#F3F5EF;--surface:#FFFFFF;--accent:#16A34A;--fg:#1D3327}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg-primary);color:var(--fg);font-family:Inter,sans-serif;line-height:1.6}}
main{{max-width:1120px;margin:auto;padding:clamp(20px,4vw,56px)}}header{{border-left:4px solid var(--accent);padding-left:20px;margin-bottom:28px}}
.eyebrow{{text-transform:uppercase;letter-spacing:.12em;font-size:12px;font-weight:600;color:#326746}}
h1{{font-family:"Space Grotesk",sans-serif;font-size:clamp(30px,4vw,48px);letter-spacing:-.04em;line-height:1.1;margin:12px 0}}
h2{{font-family:"Space Grotesk",sans-serif;font-size:22px;letter-spacing:-.03em;margin:0 0 8px}}p{{margin:8px 0}}
.metadata{{display:flex;flex-wrap:wrap;gap:12px 32px;margin:24px 0;font-size:14px;font-variant-numeric:tabular-nums}}
section{{padding:24px;background:var(--surface);border:1px solid #DCE4D7;margin-bottom:20px;min-width:0}}
#chart{{width:100%;min-height:{height}px}}.vega-embed{{width:100%}}.vega-embed svg{{max-width:100%;height:auto}}
.table-scroll{{max-height:560px;overflow:auto}}table{{width:100%;border-collapse:collapse;text-align:left;font-size:14px;font-variant-numeric:tabular-nums}}
th{{position:sticky;top:0;background:#EAF0E5;font-weight:600}}th,td{{padding:12px 14px;border-bottom:1px solid #E2E8DE;white-space:nowrap}}
td:nth-child(2){{text-align:right}}footer{{font-size:13px;color:#45604C}}a{{color:#126E33}}a:focus-visible{{outline:2px solid var(--accent);outline-offset:4px}}
@media(max-width:600px){{section{{padding:14px}}header{{padding-left:14px}}.metadata{{gap:8px 18px}}}}
</style></head><body><main>
<header><div class="eyebrow">KrishiBondhu / Local Research / {tool}</div><h1>Market Field Notes</h1>
<p>A source-dated price snapshot. Observation dates are not fetch dates.</p><p><strong>{provenance}</strong></p></header>
<div class="metadata"><span><strong>{len(rows)}</strong> recorded rows</span><span>Source dates: <strong>{dates[0]} to {dates[-1]}</strong></span>
<span><strong>{len(dates)}</strong> distinct dates</span></div>
<section><h2>Recorded Prices</h2><p>Each point is one archived row. Hover for its date, market, unit, and source.</p><div id="chart"></div></section>
<section><h2>Source Table</h2><p>Price is BDT per recorded unit. No averaging, interpolation, or date replacement.</p><div class="table-scroll" tabindex="0" aria-label="Scrollable source price table">
<table><thead><tr><th>Crop</th><th>Price (BDT)</th><th>Source Date</th><th>Market</th><th>Unit</th><th>Source</th></tr></thead><tbody>{table_rows}</tbody></table></div></section>
<footer>Local CLI evidence only. Not a production bulk-upload UI, active schedule, trend, or economic forecast.</footer>
</main>{scripts}<script>{script}</script></body></html>'''
        (output / filename).write_text(html, encoding="utf-8")


def configure_workflow_runtime(runtime):
    runtime = Path(runtime)
    prefect_home = runtime / "prefect"
    prefect_home.mkdir()
    dagster_home = runtime / "dagster"
    dagster_home.mkdir()
    (dagster_home / "dagster.yaml").write_text("telemetry:\n  enabled: false\n", encoding="utf-8")
    # Empty auth strings enable server auth; remove inherited settings instead.
    for name in ("PREFECT_API_URL", "PREFECT_API_KEY", "PREFECT_API_AUTH_STRING", "PREFECT_SERVER_API_AUTH_STRING"):
        os.environ.pop(name, None)
    os.environ.update({
        "PREFECT_HOME": str(prefect_home), "PREFECT_PROFILES_PATH": str(prefect_home / "profiles.toml"),
        # Prefect 3.4's nested defaults can ignore PREFECT_HOME, so pin every writable path.
        "PREFECT_SERVER_MEMO_STORE_PATH": str(prefect_home / "memo_store.toml"),
        "PREFECT_RESULTS_LOCAL_STORAGE_PATH": str(prefect_home / "storage"),
        "PREFECT_LOGGING_CONFIG_PATH": str(prefect_home / "logging.yml"),
        "PREFECT_SERVER_REGISTER_BLOCKS_ON_START": "false",
        "PREFECT_SERVER_ANALYTICS_ENABLED": "false", "PREFECT_LOGGING_TO_API_ENABLED": "false",
        "PREFECT_SERVER_DATABASE_CONNECTION_URL": f"sqlite+aiosqlite:///{prefect_home.as_posix()}/prefect.db",
        "DAGSTER_HOME": str(dagster_home),
    })


def run_workflows(csv_path, output):
    output = Path(output)
    runtime = Path(tempfile.mkdtemp(prefix="data-workbench-runtime-", dir=TEMP_ROOT))
    configure_workflow_runtime(runtime)
    results = {"runtime_directory": str(runtime)}
    try:
        from prefect import flow, get_run_logger, task
        from prefect.settings import (
            PREFECT_API_AUTH_STRING, PREFECT_API_KEY, PREFECT_API_URL,
            PREFECT_SERVER_API_AUTH_STRING, temporary_settings,
        )
        from prefect.server.api.server import SubprocessASGIServer
        from prefect.cache_policies import NO_CACHE

        @task(name="validate-source-dated-csv", persist_result=False, cache_policy=NO_CACHE)
        def validate_price_csv(path):
            rows = read_csv(path)
            get_run_logger().info("Validated %s source-dated rows", len(rows))
            return {"csv_path": path, "row_count": len(rows)}

        @task(name="snapshot-delta-duckdb", persist_result=False, cache_policy=NO_CACHE)
        def snapshot_prices(path, archive):
            snapshot = snapshot_csv(path, archive)
            snapshot.pop("readback")
            get_run_logger().info("Delta version %s; %s rows; DuckDB equality=%s",
                                  snapshot["delta_version"], snapshot["row_count"], snapshot["read_back_equal"])
            return snapshot

        @flow(name="krishibondhu-local-price-snapshot", persist_result=False)
        def price_snapshot_flow(path, archive):
            validated = validate_price_csv(path, return_state=True)
            validation = validated.result()
            saved = snapshot_prices(validation["csv_path"], archive, return_state=True)
            return {
                "validation_row_count": validation["row_count"], "snapshot": saved.result(),
                "validation_task": {"state": validated.name, "task_run_id": str(validated.state_details.task_run_id)},
                "snapshot_task": {"state": saved.name, "task_run_id": str(saved.state_details.task_run_id)},
            }

        server = SubprocessASGIServer()
        try:
            with temporary_settings({
                PREFECT_API_KEY: None, PREFECT_API_AUTH_STRING: None, PREFECT_SERVER_API_AUTH_STRING: None,
            }):
                server.start(timeout=90)
                with temporary_settings({PREFECT_API_URL: server.api_url}):
                    state = price_snapshot_flow(str(csv_path), str(output / "prefect-delta"), return_state=True)
                    results["prefect"] = {
                        "success": state.is_completed(), "state": state.name,
                        "flow_run_id": str(state.state_details.flow_run_id), "local_api_url": server.api_url,
                    }
                    if state.is_completed():
                        results["prefect"].update(state.result())
        finally:
            server.stop()
            results.setdefault("prefect", {})["temporary_server_stopped"] = not server.running
    except Exception as error:
        results.setdefault("prefect", {}).update(success=False, error_type=type(error).__name__)

    try:
        from dagster import DagsterInstance, job, op

        @op(config_schema={"csv_path": str})
        def validate_csv_op(context):
            path = context.op_config["csv_path"]
            rows = read_csv(path)
            context.add_output_metadata({"validated_rows": len(rows)})
            context.log.info("Validated %s source-dated rows", len(rows))
            return path

        @op(config_schema={"archive_path": str})
        def snapshot_op(context, validated_csv):
            snapshot = snapshot_csv(validated_csv, context.op_config["archive_path"])
            snapshot.pop("readback")
            context.add_output_metadata({
                "rows": snapshot["row_count"], "delta_version": snapshot["delta_version"],
                "duckdb_equal": snapshot["read_back_equal"],
            })
            context.log.info("Delta version %s; %s rows; DuckDB equality=%s",
                             snapshot["delta_version"], snapshot["row_count"], snapshot["read_back_equal"])
            return snapshot

        @job(name="krishibondhu_local_price_snapshot")
        def price_snapshot_job():
            snapshot_op(validate_csv_op())

        dagster_home = runtime / "dagster"
        with DagsterInstance.local_temp(str(dagster_home), overrides={"telemetry": {"enabled": False}}) as instance:
            result = price_snapshot_job.execute_in_process(instance=instance, raise_on_error=False, run_config={
                "ops": {
                    "validate_csv_op": {"config": {"csv_path": str(csv_path)}},
                    "snapshot_op": {"config": {"archive_path": str(output / "dagster-delta")}},
                },
            })
            results["dagster"] = {"success": result.success, "run_id": result.run_id}
            if result.success:
                results["dagster"]["snapshot"] = result.output_for_node("snapshot_op")
            events = [
                {"event_type": event.event_type_value, "step_key": event.step_key, "message": event.message}
                for event in result.all_events
            ]
            (output / "dagster-events.json").write_text(json.dumps(events, indent=2), encoding="utf-8")
    except Exception as error:
        results["dagster"] = {"success": False, "error_type": type(error).__name__}
    (output / "workflows.json").write_text(json.dumps(results, indent=2), encoding="utf-8")
    return results


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, help="Source-dated CSV instead of the public GET")
    parser.add_argument("--output-dir", type=Path, default=EVIDENCE_ROOT / datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ"))
    args = parser.parse_args(argv)
    output = args.output_dir.resolve()
    if not any(output.is_relative_to(root.resolve()) for root in (TEMP_ROOT, EVIDENCE_ROOT)):
        raise ValueError("Output must be under E:/Temp_User/opencode or submission/evidence/data")
    if output.exists():
        raise FileExistsError("Refusing to overwrite an existing output directory")
    os.environ.update(TEMP=str(TEMP_ROOT), TMP=str(TEMP_ROOT), PYTHONDONTWRITEBYTECODE="1")
    tempfile.tempdir = str(TEMP_ROOT)
    output.mkdir(parents=True)
    manifest = {
        "started_at_utc": datetime.now(timezone.utc).isoformat(),
        "command": [sys.executable, str(Path(__file__).resolve()), *(argv if argv is not None else sys.argv[1:])],
        "python": platform.python_version(), "platform": platform.platform(),
        "packages": {package: version(package) for package in PACKAGES},
        "local_cli_only": True, "active_schedule": False,
        "visual_qa": "Not performed here; Firefox inspection reserved for main agent. No browser opened.",
        "chart_assets": "Local Plotly bundle; Vega 5.30.0/Vega-Lite 5.20.1/Vega-Embed 6.26.0 and fonts use HTTPS CDNs",
    }
    try:
        if args.csv:
            rows = read_csv(args.csv)
            acquisition = {
                "transport": "local_csv", "csv_path": str(args.csv.resolve()), "fallback": None,
                "input_sha256": hashlib.sha256(args.csv.read_bytes()).hexdigest(),
                "provenance_note": "CSV source labels are supplied by its author, not independently verified",
            }
        else:
            rows, acquisition = acquire_prices()
        manifest.update(
            acquisition=acquisition, source_dates=sorted({row["date"] for row in rows}),
            source_date_counts=dict(sorted(Counter(row["date"] for row in rows).items())),
            row_source_counts=dict(sorted(Counter(row["source"] for row in rows).items())),
        )
        (output / "source.json").write_text(json.dumps({"acquisition": acquisition, "rows": rows}, indent=2), encoding="utf-8")
        csv_path = output / "prices.csv"
        write_csv(csv_path, rows)
        snapshot = snapshot_csv(csv_path, output / "delta")
        readback = snapshot.pop("readback")
        manifest["snapshot"] = snapshot
        manifest["prices_csv_sha256"] = hashlib.sha256(csv_path.read_bytes()).hexdigest()
        write_csv(output / "duckdb-readback.csv", readback)
        generate_charts(readback, output, acquisition)
        manifest["workflows"] = run_workflows(csv_path, output)
        manifest["success"] = all(manifest["workflows"][engine].get("success") for engine in ("prefect", "dagster"))
    except Exception as error:
        manifest.update(success=False, failure={"type": type(error).__name__})
    manifest["completed_at_utc"] = datetime.now(timezone.utc).isoformat()
    manifest["artifacts"] = sorted(str(path.relative_to(output)) for path in output.rglob("*") if path.is_file())
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    freeze = sorted(f"{dist.metadata['Name']}=={dist.version}" for dist in distributions())
    (output / "dependency-freeze.txt").write_text("\n".join(freeze) + "\n", encoding="utf-8")
    print(json.dumps(manifest, indent=2))
    return 0 if manifest["success"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
