"""Transactional, local review records. Source filings are never modified."""
import json
import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path

import pandas as pd

TYPES = ["Evidence requested", "Follow-up assigned", "Closed"]
FINDING_CATEGORIES = [
    "",
    "Procurement or bidding delay",
    "Activity completed — late liquidation/posting",
    "Verified Special Trust Fund carryover",
    "Unobligated / unimplemented work plan",
    "Disaster exposure / drawdown variance",
    "Filing or spelling discrepancy",
]
COUNCIL_ACTIONS = [
    "",
    "Revise procurement or implementation milestone",
    "Reconcile Special Trust Fund ledger",
    "Correct and re-submit BLGF filing",
    "Prioritize technical assistance / reprogram",
    "No further action — verified compliant",
]
EVIDENCE_ITEMS = [
    "Activity completion status",
    "Procurement milestones",
    "Outstanding obligations",
    "Verified STF carryover",
    "Disaster exposure / declaration",
]


class Reviews:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(exist_ok=True, parents=True)
        with closing(sqlite3.connect(self.path)) as db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, snapshot TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS actions (
                    seq INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, id TEXT NOT NULL REFERENCES cases,
                    time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL,
                    office TEXT, instruction TEXT, due TEXT, rationale TEXT, evidence TEXT, demo INTEGER);
                CREATE INDEX IF NOT EXISTS actions_by_case ON actions (id, seq);
            """)
            cols = {row[1] for row in db.execute("PRAGMA table_info(actions)")}
            for col in ("referral_basis", "finding_category", "council_action", "evidence_checklist"):
                if col not in cols:
                    db.execute(f"ALTER TABLE actions ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")

    def history(self, case_id):
        with closing(sqlite3.connect(self.path)) as db:
            return pd.read_sql_query(
                "SELECT time,status,office,instruction,due,rationale,evidence,demo,"
                "referral_basis,finding_category,council_action,evidence_checklist "
                "FROM actions WHERE id=? ORDER BY seq DESC",
                db,
                params=[case_id],
            )

    def current(self):
        with closing(sqlite3.connect(self.path)) as db:
            return pd.read_sql_query("""
                SELECT a.id AS case_id, a.status AS "Review status", a.office AS Office,
                       a.instruction AS "Next action", a.due AS "Due date", a.demo AS Demo
                FROM actions a JOIN (SELECT id, max(seq) AS seq FROM actions GROUP BY id) b
                ON a.seq=b.seq""", db)

    def pilot_summary(self, year_prefix):
        with closing(sqlite3.connect(self.path)) as db:
            rows = db.execute("""
                SELECT a.id, a.status, a.referral_basis, a.finding_category, a.council_action
                FROM actions a JOIN (SELECT id, max(seq) AS seq FROM actions GROUP BY id) b
                ON a.seq=b.seq
                WHERE a.id LIKE ?
            """, [f"[{year_prefix},%"]).fetchall()
            findings = sum(1 for r in rows if (r[3] or "").strip())
            actions_chosen = sum(1 for r in rows if (r[4] or "").strip())
            referrals = sum(1 for r in rows if (r[2] or "").strip() and not (r[2] or "").startswith("Recurring"))
            closed = sum(1 for r in rows if r[1] == "Closed")
            return {
                "cases_with_actions": len(rows),
                "referrals_actioned": referrals,
                "documented_findings": findings,
                "council_actions_chosen": actions_chosen,
                "closed_cases": closed,
            }

    def save(self, case_id, snapshot, token, status, office, instruction, due, rationale, evidence, demo,
             referral_basis="", finding_category="", council_action="", evidence_checklist=""):
        if status not in TYPES or not token or not office.strip():
            raise ValueError("Choose a review action and enter the responsible office.")
        if finding_category not in FINDING_CATEGORIES:
            raise ValueError("Choose a documented finding category from the list.")
        if council_action not in COUNCIL_ACTIONS:
            raise ValueError("Choose a council action from the list.")
        if status == "Closed":
            if not rationale.strip() or not evidence.strip():
                raise ValueError("Closure requires a rationale and a redacted evidence reference.")
            due, instruction = None, ""
        elif not instruction.strip() or not due:
            raise ValueError("Enter the requested record or next action and its due date.")
        else:
            due = date.fromisoformat(str(due)).isoformat()
        if isinstance(evidence_checklist, list):
            clean_items = [str(item) for item in evidence_checklist if str(item) in EVIDENCE_ITEMS]
            checklist_text = json.dumps(clean_items, ensure_ascii=False)
        else:
            checklist_text = str(evidence_checklist or "")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("PRAGMA foreign_keys = ON")
            db.execute("BEGIN IMMEDIATE")
            existing = db.execute("SELECT id FROM actions WHERE token=?", [token]).fetchone()
            if existing:
                if existing[0] != case_id:
                    raise ValueError("This submission belongs to another case.")
                return
            last = db.execute("SELECT status FROM actions WHERE id=? ORDER BY seq DESC LIMIT 1",
                              [case_id]).fetchone()
            if last and last[0] == "Closed":
                raise ValueError("This case has already been closed.")
            db.execute("INSERT OR IGNORE INTO cases VALUES (?,?)",
                       [case_id, json.dumps(snapshot, ensure_ascii=False, default=str, allow_nan=False)])
            db.execute(
                "INSERT INTO actions(token,id,status,office,instruction,due,rationale,evidence,demo,"
                "referral_basis,finding_category,council_action,evidence_checklist) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                [token, case_id, status, office.strip(), instruction.strip(), due, rationale, evidence,
                 int(demo), str(referral_basis or "").strip(), finding_category, council_action, checklist_text],
            )
