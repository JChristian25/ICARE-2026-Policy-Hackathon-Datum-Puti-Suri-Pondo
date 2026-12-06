"""Local Suri-Pondo workspace. Run: streamlit run suri_pondo_app.py"""
from html import escape
import json
import os
from pathlib import Path
import sqlite3
from uuid import uuid4

import pandas as pd
import streamlit as st

from suri_pondo.panels import AMOUNTS, CLEAR, FILES, GROUPS, KEY, MEETS, UNABLE, Panels, ratio
from suri_pondo.reviews import Reviews, TYPES

st.set_page_config(page_title="Suri-Pondo · Disaster fund review", layout="wide",
                   initial_sidebar_state="auto")


@st.cache_resource
def load(files_signature):
    return Panels()


def csv_download(frame, title, filename, *, primary=False):
    st.download_button(title, frame.to_csv(index=False).encode("utf-8-sig"), filename,
                       mime="text/csv", on_click="ignore", icon=":material/download:",
                       type="primary" if primary else "secondary")


def metrics(items):
    for column, (title, value) in zip(st.columns(len(items)), items):
        column.metric(title, f"{value:,}", border=True)


def source_explorer(panels):
    st.title("Source filings")
    name = st.radio("Dataset", list(FILES), horizontal=True)
    data = panels.raw[name]
    years = sorted(data.fiscal_year.unique())
    cols = st.columns(3)
    year = cols[0].selectbox("Fiscal year", ["All years", *years])
    region = cols[1].selectbox("Region", ["All regions", *sorted(data.REGION.dropna().unique())])
    search = cols[2].text_input("Find LGU")
    records = data
    if year != "All years":
        records = records[records.fiscal_year == year]
    if region != "All regions":
        records = records[records.REGION == region]
    if search:
        records = records[records["LGU NAME"].str.contains(search, case=False, regex=False, na=False)]
    csv_download(records, f"Export {name} filings", f"{name}-filings.csv")
    st.caption(f"{len(records):,} of {len(data):,} source rows · {len(data.columns)} original columns · "
               f"{FILES[name].name}")
    st.dataframe(records, hide_index=True, height=480)
    if name == "ARI":
        st.caption("ARI amounts are nominal pesos under the data dictionary. Original unit labels are preserved. "
                   "IRA became NTA in FY2022. FY2025 ARI is preliminary.")


def coverage(panels):
    st.title("Panel coverage")
    st.caption("Counts include source rows without a complete LGU identity.")
    metrics([(f"{name} filings", len(frame)) for name, frame in panels.raw.items()]
            + [("Review periods", len(panels.periods))])
    table = pd.DataFrame(panels.coverage)
    st.subheader("Annual source inventory")
    st.dataframe(table, hide_index=True)
    st.subheader("Adjacent-year screening")
    rows = []
    for year, frame in panels.agendas.items():
        counts = frame.Result.value_counts()
        rows.append({"Period": f"{year-1}–{year}", "Observed keys": len(frame),
                     "Assessable": len(frame)-counts.get(UNABLE, 0),
                     "Meets rule": counts.get(MEETS, 0), "Unable to assess": counts.get(UNABLE, 0),
                     "Assessable with income comparison":
                         int((frame.Result.ne(UNABLE) & frame["Gap / ARI (%)"].notna()).sum())})
    frame = pd.DataFrame(rows)
    st.dataframe(frame, hide_index=True)
    csv_download(frame, "Export period coverage", "suri-pondo-coverage.csv")
    combined = pd.concat(panels.agendas.values(), ignore_index=True).drop(columns="case_id")
    csv_download(combined, "Export screening across all periods", "suri-pondo-all-periods.csv")
    st.caption("Each period has its own population. Match region, province, LGU name and type exactly. "
               "Incomplete identities are counted separately. Missing ARI does not change the review rule.")


def money(value):
    return "N/A" if value is None or pd.isna(value) else f"₱{value:,.2f}"


def brief(panels, reviews, selected):
    key = tuple(selected[c] for c in KEY)
    case_id = selected["case_id"]
    year = json.loads(case_id)[0]
    period = f"FY{year - 1}–FY{year}"
    title = f"{key[2]} · {period}"
    location = f"{key[3]} · {key[1]} · {key[0]}"
    result = selected["Result"]
    rule = "The review rule is met when less than 50% of the program appropriation was spent in each year."
    figures, sources, calculation_notes = [], [], []
    latest_program_budget = None
    for fy in (year - 1, year):
        row, issue = panels.filing(fy, key)
        for ref in panels.lookup("LDRRMF", fy, key):
            sources.append(f"FY{fy} LDRRMF · {ref['source_file']} · Sheet {ref['source_sheet']}")
        if issue:
            calculation_notes.append(f"FY{fy} · {issue}.")
        if fy == year and row:
            latest_program_budget = row[AMOUNTS[0]]
        for i, group in enumerate(GROUPS):
            appropriation = row[AMOUNTS[2*i]] if row else None
            spent = row[AMOUNTS[2*i+1]] if row else None
            utilization = ratio(spent, appropriation) if not issue else None
            gap = appropriation - spent if not issue else None
            if not issue and appropriation == 0:
                calculation_notes.append(f"FY{fy} · {group} utilization is unavailable because its appropriation is zero.")
            figures.append({"FY": fy, "Component": group, "Appropriated": money(appropriation),
                            "Reported spent": money(spent), "Utilization": "N/A" if utilization is None else f"{utilization:.1f}%",
                            "Gap": money(gap)})
    table = pd.DataFrame(figures)
    report_title = "Hearing question" if result == MEETS else "Screening finding"
    question = selected["Reason"]
    records = ""
    if result == MEETS:
        question = (f"Which activities were scheduled under the FY{year} program appropriation of "
                    f"{money(latest_program_budget)}, and what accounts for the "
                    f"{money(selected['Program gap (PHP)'])} gap from reported spending?")
        records = ("Request the annual work plan, activity status, outstanding obligations and carryover records. "
                   "Reconcile closing entries with the special trust fund ledger.")
    qrf_note = ("Before interpreting unused Quick Response Fund (QRF) money, establish whether a Sanggunian or "
                "Presidential State of Calamity declaration authorized a drawdown (RA 10121 §21; JMC No. 2013-1).")
    inc, inc_status = panels.income(year, key)
    scaled = selected["Gap / ARI (%)"]
    scaled_text = "N/A" if pd.isna(scaled) else f"{scaled:.2f}%"
    context = (f"FY{year} annual regular income (ARI) · {money(inc)}. "
               f"Program gap as a share of ARI · {scaled_text}. {inc_status}.")
    income_sources = [f"FY{year} ARI · {ref['source_file']} · Sheet {ref['source_sheet']}"
                      for ref in panels.income_rows(year, key)[0]]
    history = panels.history(key)
    prior = history[history.FY == year - 2]
    prior_text = "Outside source coverage"
    if not prior.empty:
        record = prior.iloc[0]
        rate = record["Program utilization (%)"]
        prior_text = record["LDRRMF"] if pd.isna(rate) else f"{rate:.1f}%"
    prior_context = f"FY{year - 2} program utilization · {prior_text}"

    st.divider()
    st.header(title)
    st.caption(location)
    st.write(f"**{result}** · {rule}")
    with st.container(border=True):
        st.subheader(report_title)
        st.write(question)
        if records:
            st.write(records)
    st.subheader("Reported fiscal figures")
    st.dataframe(table, hide_index=True)
    for source in sources:
        st.caption(source)
    for note in calculation_notes:
        st.caption(note)
    st.caption(qrf_note)
    st.write(context)
    for source in income_sources:
        st.caption(source)
    st.caption(prior_context)
    with st.expander("LGU filing history"):
        st.dataframe(history, hide_index=True)
        csv_download(history, "Export LGU history", f"suri-pondo-history-{key[2]}.csv")

    def lines(items):
        return "<br>".join(escape(item) for item in items)

    printable = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Suri-Pondo fiscal brief</title>
<style>
* {{box-sizing:border-box}}
body {{margin:32px auto;padding:0 16px;max-width:850px;color:#17283e;background:white;
       font:15px/1.4 system-ui,sans-serif}}
header {{border-bottom:2px solid #2353a1}}
header p, .source {{font-size:.9em;color:#36485f}}
h1 {{font-size:1.65em;margin:.3em 0}}
h2 {{font-size:1.15em;margin:1em 0 .35em}}
p {{margin:.4em 0}}
button {{float:right;background:#174698;color:white;border:0;border-radius:4px;padding:.7em 1em;cursor:pointer}}
table {{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}
th,td {{text-align:right;padding:.35em .4em;border-bottom:1px solid #ced7e1}}
th:first-child,td:first-child,th:nth-child(2),td:nth-child(2) {{text-align:left}}
.figures {{overflow-x:auto}}
@page {{margin:14mm}}
@media print {{body {{margin:0;max-width:none;padding:0;font-size:10pt}}
button {{display:none}} .figures {{overflow:visible}} tr {{break-inside:avoid}}}}
</style></head><body><header>
<button type="button" onclick="window.print()">Print brief</button>
<p>Suri-Pondo · Fiscal brief</p><h1>{escape(title)}</h1><p>{escape(location)}</p></header>
<p><strong>{escape(result)}</strong> · {escape(rule)}</p>
<h2>{escape(report_title)}</h2><p>{escape(question)}</p>
{f"<p>{escape(records)}</p>" if records else ""}
<h2>Reported fiscal figures</h2><div class="figures">{table.to_html(index=False, border=0)}</div>
<p class="source">{lines(sources)}</p>{f"<p>{lines(calculation_notes)}</p>" if calculation_notes else ""}
<p>{escape(qrf_note)}</p><h2>Income and filing history</h2>
<p>{escape(context)}</p><p class="source">{lines(income_sources)}</p><p>{escape(prior_context)}</p>
</body></html>"""
    st.download_button("Download printable brief", printable, f"suri-pondo-brief-{year}.html",
                       mime="text/html", on_click="ignore")
    if result != MEETS:
        return
    st.subheader("Council review")
    actions = reviews.history(case_id)
    if actions.empty:
        st.write("**Awaiting review**")
    else:
        latest = actions.iloc[0]
        label = " · Illustrative demo entry" if latest.demo else ""
        st.write(f"**{latest.status}**{label}")
        display = actions.rename(columns={
            "time": "Recorded (UTC)", "status": "Decision", "office": "Responsible office",
            "instruction": "Requested record or action", "due": "Due date", "rationale": "Notes or rationale",
            "evidence": "Redacted evidence reference", "demo": "Entry type",
        })
        display["Entry type"] = display["Entry type"].map({0: "Reviewer entry", 1: "Illustrative demo"})
        st.caption("Reviewer-entered history · latest decision first")
        st.dataframe(display, hide_index=True)
        if latest.status == "Closed":
            return
    token_key = f"submission-{case_id}"
    if token_key not in st.session_state:
        st.session_state[token_key] = uuid4().hex
    action = st.selectbox("Review decision", TYPES, key=f"type-{case_id}")
    with st.form(f"review-{case_id}-{action}", clear_on_submit=False):
        office = st.text_input("Responsible office")
        if action == "Closed":
            instruction, due = "", None
            rationale = st.text_area("Closure rationale")
            evidence = st.text_input("Redacted evidence reference")
        else:
            instruction = st.text_input("Requested record or next action")
            due = st.date_input("Due date", value=None)
            rationale = st.text_area("Local notes (optional)")
            evidence = st.text_input("Redacted evidence reference (optional)")
        demo = st.checkbox("Illustrative demo entry")
        if st.form_submit_button("Save decision"):
            try:
                snapshot = {"rule":"Program spending below 50% in both years",
                            "figures":figures,"sources":sources + income_sources,"income_context":context}
                reviews.save(case_id, snapshot, st.session_state[token_key], action, office, instruction,
                             due, rationale, evidence, demo)
            except (ValueError, sqlite3.Error) as exc:
                st.error(str(exc))
            else:
                st.session_state[token_key] = uuid4().hex
                st.session_state["saved_notice"] = True
                st.rerun()


def agenda(panels, reviews):
    st.sidebar.divider()
    st.sidebar.subheader("Agenda filters")
    year = st.sidebar.selectbox("Review period", panels.periods, index=panels.periods.index(2024),
                                format_func=lambda y: f"FY{y-1}–FY{y}")
    frame = panels.agendas[year].merge(reviews.current(), on="case_id", how="left",validate="one_to_one")
    initial_status = {MEETS: "Awaiting review", CLEAR: "N/A", UNABLE: "N/A"}
    frame["Review status"] = frame["Review status"].fillna(frame.Result.map(initial_status))
    frame["Demo"] = frame["Demo"].map({1: "Illustrative demo"}).fillna("")
    for field, label in (("REGION", "Region"), ("PROVINCE", "Province"), ("LGU TYPE", "LGU type")):
        choices = ["All", *sorted(frame[field].unique())]
        widget_key = f"agenda-{field}"
        if st.session_state.get(widget_key, "All") not in choices:
            st.session_state[widget_key] = "All"
        choice = st.sidebar.selectbox(label, choices, key=widget_key)
        if choice != "All":
            frame = frame[frame[field] == choice]
    population = len(frame)
    counts = frame.Result.value_counts()
    result = st.sidebar.selectbox("Screening result", [MEETS, CLEAR, UNABLE, "All results"])
    sort = st.sidebar.selectbox("Order by", ["Program gap (PHP)", "Gap / ARI (%)", "LGU name"],
                                help="Sets the row order for the meeting table and its CSV export.")
    if result != "All results":
        frame = frame[frame.Result == result]
    if sort == "LGU name":
        frame = frame.sort_values(["LGU NAME", *KEY[:2], "LGU TYPE"])
    else:
        frame = frame.sort_values([sort, *KEY], ascending=[False, True, True, True, True],
                                  na_position="last")

    exported = frame.drop(columns="case_id")
    with st.container(horizontal=True, vertical_alignment="center", horizontal_alignment="distribute"):
        st.title("Disaster fund review", width="content", anchor=False)
        csv_download(exported, "Export filtered agenda", f"suri-pondo-agenda-{year}.csv", primary=True)
    st.write(f"**FY{year-1}–FY{year}** · {population:,} LGUs in the selected regions, provinces and types")
    if year == 2025:
        st.caption("FY2025 figures are preliminary.")
    unable = counts.get(UNABLE, 0)
    metrics([("Assessable LGUs", population - unable), (MEETS, counts.get(MEETS, 0)), (UNABLE, unable)])
    st.caption("An LGU meets the rule when it spent less than 50% of its 70% program appropriation "
               "in each year. Quick Response Fund spending and regular income provide context.")

    st.subheader("Meeting agenda")
    st.caption(f"{len(frame):,} of {population:,} LGUs shown · {result}")
    leading_columns = ["LGU NAME", "PROVINCE", "Review status", "Program gap (PHP)", "Earlier %",
                       "Latest %", "Result", "Demo"]
    # Column selection disables browser-only header sorting so the grid and CSV share one order.
    st.dataframe(
        exported, hide_index=True, height=310,
        key="meeting-agenda", on_select="rerun", selection_mode="single-column",
        column_order=[*leading_columns, *[c for c in exported if c not in leading_columns]],
        column_config={
            "LGU NAME": st.column_config.TextColumn("LGU", pinned=True),
            "REGION": "Region", "PROVINCE": "Province", "LGU TYPE": "LGU type",
            "Earlier %": st.column_config.NumberColumn(f"FY{year-1} spent", format="%.1f%%"),
            "Latest %": st.column_config.NumberColumn(f"FY{year} spent", format="%.1f%%"),
            "Program gap (PHP)": st.column_config.NumberColumn(f"FY{year} gap (₱)", format="accounting"),
            "Gap / ARI (%)": st.column_config.NumberColumn("Gap / ARI", format="%.2f%%"),
            "Result": "Screening result",
        },
    )
    if frame.empty:
        st.info("No LGUs match these filters. Choose another screening result or broaden the location.")
        return
    labels = frame.set_index("case_id")[["LGU NAME", "PROVINCE", "REGION", "LGU TYPE"]].agg(" · ".join, axis=1)
    if "agenda-brief" in st.session_state and st.session_state["agenda-brief"] not in labels.index:
        st.session_state["agenda-brief"] = labels.index[0]
    selected_id = st.selectbox("Open LGU brief", frame.case_id, format_func=labels.__getitem__,
                               key="agenda-brief")
    brief(panels, reviews, frame.loc[frame.case_id == selected_id].iloc[0])


def run():
    st.sidebar.title("Suri-Pondo")
    view = st.sidebar.radio("Workspace", ["Review agenda","Panel coverage","Source filings"])
    signature = tuple((p.stat().st_size, p.stat().st_mtime_ns) for p in FILES.values())
    panels = load(signature)
    if st.session_state.pop("saved_notice", False):
        st.success("Council decision saved.")
    if view == "Source filings":
        source_explorer(panels)
    elif view == "Panel coverage":
        coverage(panels)
    else:
        path = os.environ.get("SURI_PONDO_DB", str(Path.home()/".suri-pondo"/"reviews.sqlite3"))
        agenda(panels, Reviews(path))


if __name__ == "__main__":
    run()
