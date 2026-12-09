"""Closed-loop multi-user hearing docket persistence and audit trail (opt-in via TATAG_PONDO_DOCKET_DB)."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hmac
import json
import os
from pathlib import Path
import sqlite3
from typing import Any, Literal
import uuid

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

Authority = Literal["local", "national", "budget"]
Role = Literal["viewer", "analyst", "secretariat", "chair"]
DispositionStatus = Literal["queued", "requested", "responded", "verified_closed", "escalated"]
ExplanationCategory = Literal[
    "procurement_delay",
    "multi_year_stf_carryover",
    "obligation_pending",
    "accounting_reclass",
    "unverified",
]

CLOSE_CAPABLE_ROLES = {"secretariat", "chair"}
VALID_ROLES = {"viewer", "analyst", "secretariat", "chair"}


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def configured_docket_db() -> Path | None:
    raw = os.environ.get("TATAG_PONDO_DOCKET_DB", "").strip()
    return Path(raw) if raw else None


def configured_api_token() -> str:
    return os.environ.get("TATAG_PONDO_API_TOKEN", "").strip()


class DocketCreateRequest(BaseModel):
    docket_id: str | None = None
    authority: Authority = "local"
    title: str = Field(min_length=1, max_length=240)
    chair_office: str = Field(default="", max_length=240)
    meeting_date: str = Field(default="", max_length=40)
    prepared_by: str = Field(default="", max_length=160)
    opening_note: str = Field(default="", max_length=2000)
    payload: dict[str, Any] = Field(default_factory=dict)


class DocketPatchRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=240)
    chair_office: str | None = Field(default=None, max_length=240)
    meeting_date: str | None = Field(default=None, max_length=40)
    prepared_by: str | None = Field(default=None, max_length=160)
    opening_note: str | None = Field(default=None, max_length=2000)
    payload: dict[str, Any] | None = None
    expected_version: int | None = None


class DispositionRequest(BaseModel):
    status: DispositionStatus
    assigned_office: str = Field(default="", max_length=240)
    due_date: str = Field(default="", max_length=40)
    explanation_category: ExplanationCategory = "unverified"
    evidence_reference: str = Field(default="", max_length=500)
    notes: str = Field(default="", max_length=2000)


class DocketStore:
    """SQLite WAL-backed governance docket and case disposition store."""

    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with self._conn() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS dockets (
                    docket_id TEXT PRIMARY KEY,
                    authority TEXT NOT NULL,
                    title TEXT NOT NULL,
                    chair_office TEXT NOT NULL,
                    meeting_date TEXT NOT NULL,
                    prepared_by TEXT NOT NULL,
                    opening_note TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    version INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS dispositions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    docket_id TEXT NOT NULL,
                    case_key TEXT NOT NULL,
                    status TEXT NOT NULL,
                    assigned_office TEXT NOT NULL,
                    due_date TEXT NOT NULL,
                    explanation_category TEXT NOT NULL,
                    evidence_reference TEXT NOT NULL,
                    notes TEXT NOT NULL,
                    updated_by TEXT NOT NULL,
                    updated_role TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    UNIQUE(docket_id, case_key),
                    FOREIGN KEY(docket_id) REFERENCES dockets(docket_id) ON DELETE CASCADE
                );
                CREATE TABLE IF NOT EXISTS audit_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    docket_id TEXT NOT NULL,
                    case_key TEXT,
                    actor TEXT NOT NULL,
                    role TEXT NOT NULL,
                    action TEXT NOT NULL,
                    detail_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(docket_id) REFERENCES dockets(docket_id) ON DELETE CASCADE
                );
                """
            )

    @contextmanager
    def _conn(self):
        conn = sqlite3.connect(self.db_path, timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _log(self, conn: sqlite3.Connection, docket_id: str, case_key: str | None, actor: str, role: str, action: str, detail: dict):
        conn.execute(
            """
            INSERT INTO audit_log (docket_id, case_key, actor, role, action, detail_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (docket_id, case_key, actor, role, action, json.dumps(detail, ensure_ascii=False), _now_iso()),
        )

    def list_dockets(self) -> list[dict[str, Any]]:
        with self._conn() as conn:
            rows = conn.execute(
                """
                SELECT d.docket_id, d.authority, d.title, d.chair_office, d.meeting_date,
                       d.prepared_by, d.version, d.created_at, d.updated_at,
                       COUNT(s.id) AS disposition_count
                FROM dockets d
                LEFT JOIN dispositions s ON s.docket_id = d.docket_id
                GROUP BY d.docket_id
                ORDER BY d.updated_at DESC
                """
            ).fetchall()
            return [dict(r) for r in rows]

    def create_docket(self, req: DocketCreateRequest, *, actor: str, role: str) -> dict[str, Any]:
        docket_id = (req.docket_id or "").strip() or f"docket-{uuid.uuid4().hex[:12]}"
        now = _now_iso()
        payload_json = json.dumps(req.payload, ensure_ascii=False)
        with self._conn() as conn:
            existing = conn.execute("SELECT version FROM dockets WHERE docket_id = ?", (docket_id,)).fetchone()
            if existing:
                next_ver = int(existing["version"]) + 1
                conn.execute(
                    """
                    UPDATE dockets
                    SET authority = ?, title = ?, chair_office = ?, meeting_date = ?,
                        prepared_by = ?, opening_note = ?, payload_json = ?, version = ?, updated_at = ?
                    WHERE docket_id = ?
                    """,
                    (
                        req.authority, req.title, req.chair_office, req.meeting_date,
                        req.prepared_by, req.opening_note, payload_json, next_ver, now, docket_id,
                    ),
                )
                self._log(conn, docket_id, None, actor, role, "upsert_docket", {"version": next_ver, "title": req.title})
            else:
                conn.execute(
                    """
                    INSERT INTO dockets (
                        docket_id, authority, title, chair_office, meeting_date,
                        prepared_by, opening_note, payload_json, version, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (
                        docket_id, req.authority, req.title, req.chair_office, req.meeting_date,
                        req.prepared_by, req.opening_note, payload_json, now, now,
                    ),
                )
                self._log(conn, docket_id, None, actor, role, "create_docket", {"version": 1, "title": req.title})
        return self.get_docket(docket_id)

    def get_docket(self, docket_id: str) -> dict[str, Any]:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM dockets WHERE docket_id = ?", (docket_id,)).fetchone()
            if row is None:
                raise HTTPException(404, f"Docket '{docket_id}' not found.")
            disps = conn.execute(
                "SELECT * FROM dispositions WHERE docket_id = ? ORDER BY updated_at DESC",
                (docket_id,),
            ).fetchall()
            audit_count = conn.execute(
                "SELECT COUNT(*) FROM audit_log WHERE docket_id = ?",
                (docket_id,),
            ).fetchone()[0]
        item = dict(row)
        item["payload"] = json.loads(item.pop("payload_json"))
        item["dispositions"] = [dict(d) for d in disps]
        item["audit_count"] = int(audit_count)
        return item

    def patch_docket(self, docket_id: str, req: DocketPatchRequest, *, actor: str, role: str) -> dict[str, Any]:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM dockets WHERE docket_id = ?", (docket_id,)).fetchone()
            if row is None:
                raise HTTPException(404, f"Docket '{docket_id}' not found.")
            current_ver = int(row["version"])
            if req.expected_version is not None and req.expected_version != current_ver:
                raise HTTPException(409, f"Docket version conflict: expected {req.expected_version}, found {current_ver}.")
            next_ver = current_ver + 1
            now = _now_iso()
            conn.execute(
                """
                UPDATE dockets
                SET title = ?, chair_office = ?, meeting_date = ?, prepared_by = ?,
                    opening_note = ?, payload_json = ?, version = ?, updated_at = ?
                WHERE docket_id = ?
                """,
                (
                    req.title if req.title is not None else row["title"],
                    req.chair_office if req.chair_office is not None else row["chair_office"],
                    req.meeting_date if req.meeting_date is not None else row["meeting_date"],
                    req.prepared_by if req.prepared_by is not None else row["prepared_by"],
                    req.opening_note if req.opening_note is not None else row["opening_note"],
                    json.dumps(req.payload, ensure_ascii=False) if req.payload is not None else row["payload_json"],
                    next_ver,
                    now,
                    docket_id,
                ),
            )
            self._log(conn, docket_id, None, actor, role, "patch_docket", {"version": next_ver})
        return self.get_docket(docket_id)

    def set_disposition(
        self,
        docket_id: str,
        case_key: str,
        req: DispositionRequest,
        *,
        actor: str,
        role: str,
    ) -> dict[str, Any]:
        if req.status in ("verified_closed", "escalated") and role not in CLOSE_CAPABLE_ROLES:
            raise HTTPException(
                403,
                f"Role '{role}' cannot set disposition '{req.status}'; secretariat or chair role required.",
            )
        now = _now_iso()
        with self._conn() as conn:
            row = conn.execute("SELECT docket_id FROM dockets WHERE docket_id = ?", (docket_id,)).fetchone()
            if row is None:
                raise HTTPException(404, f"Docket '{docket_id}' not found.")
            conn.execute(
                """
                INSERT INTO dispositions (
                    docket_id, case_key, status, assigned_office, due_date,
                    explanation_category, evidence_reference, notes, updated_by, updated_role, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(docket_id, case_key) DO UPDATE SET
                    status = excluded.status,
                    assigned_office = excluded.assigned_office,
                    due_date = excluded.due_date,
                    explanation_category = excluded.explanation_category,
                    evidence_reference = excluded.evidence_reference,
                    notes = excluded.notes,
                    updated_by = excluded.updated_by,
                    updated_role = excluded.updated_role,
                    updated_at = excluded.updated_at
                """,
                (
                    docket_id, case_key, req.status, req.assigned_office, req.due_date,
                    req.explanation_category, req.evidence_reference, req.notes, actor, role, now,
                ),
            )
            self._log(
                conn,
                docket_id,
                case_key,
                actor,
                role,
                "set_disposition",
                {
                    "status": req.status,
                    "assigned_office": req.assigned_office,
                    "due_date": req.due_date,
                    "explanation_category": req.explanation_category,
                    "evidence_reference": req.evidence_reference,
                },
            )
            saved = conn.execute(
                "SELECT * FROM dispositions WHERE docket_id = ? AND case_key = ?",
                (docket_id, case_key),
            ).fetchone()
            return dict(saved)

    def get_audit_log(self, docket_id: str) -> list[dict[str, Any]]:
        with self._conn() as conn:
            row = conn.execute("SELECT docket_id FROM dockets WHERE docket_id = ?", (docket_id,)).fetchone()
            if row is None:
                raise HTTPException(404, f"Docket '{docket_id}' not found.")
            entries = conn.execute(
                "SELECT id, docket_id, case_key, actor, role, action, detail_json, created_at "
                "FROM audit_log WHERE docket_id = ? ORDER BY id ASC",
                (docket_id,),
            ).fetchall()
        return [
            {
                **{k: r[k] for k in ("id", "docket_id", "case_key", "actor", "role", "action", "created_at")},
                "detail": json.loads(r["detail_json"]),
            }
            for r in entries
        ]


def _require_store() -> DocketStore:
    db_path = configured_docket_db()
    if db_path is None:
        raise HTTPException(
            503,
            "Server-side docket persistence is disabled (TATAG_PONDO_DOCKET_DB not configured); "
            "hearing drafts remain local to the browser.",
        )
    return DocketStore(db_path)


def _authorize_mutation(
    x_tatag_token: str | None,
    x_tatag_role: str | None,
    x_tatag_actor: str | None,
) -> tuple[str, str]:
    expected = configured_api_token()
    if expected:
        if not x_tatag_token or not hmac.compare_digest(x_tatag_token, expected):
            raise HTTPException(401, "Missing or invalid X-Tatag-Token for docket mutation.")
    role = (x_tatag_role or "analyst").strip().lower()
    if role not in VALID_ROLES:
        raise HTTPException(422, f"Unknown X-Tatag-Role '{role}'.")
    if role == "viewer":
        raise HTTPException(403, "Role 'viewer' is read-only and cannot mutate dockets.")
    actor = (x_tatag_actor or "").strip() or "secretariat-reviewer"
    return actor, role


router = APIRouter(prefix="/api/dockets", tags=["dockets"])


@router.get("/status")
def docket_status():
    db_path = configured_docket_db()
    return {
        "enabled": db_path is not None,
        "auth_required": bool(configured_api_token()),
        "storage": "sqlite_wal" if db_path is not None else "browser_local",
        "roles": sorted(VALID_ROLES),
    }


@router.get("")
def list_dockets():
    store = _require_store()
    return {"dockets": store.list_dockets()}


@router.post("")
def create_docket(
    body: DocketCreateRequest,
    x_tatag_token: str | None = Header(default=None),
    x_tatag_role: str | None = Header(default=None),
    x_tatag_actor: str | None = Header(default=None),
):
    actor, role = _authorize_mutation(x_tatag_token, x_tatag_role, x_tatag_actor)
    store = _require_store()
    return store.create_docket(body, actor=actor, role=role)


@router.get("/{docket_id}")
def get_docket(docket_id: str):
    store = _require_store()
    return store.get_docket(docket_id)


@router.patch("/{docket_id}")
def patch_docket(
    docket_id: str,
    body: DocketPatchRequest,
    x_tatag_token: str | None = Header(default=None),
    x_tatag_role: str | None = Header(default=None),
    x_tatag_actor: str | None = Header(default=None),
):
    actor, role = _authorize_mutation(x_tatag_token, x_tatag_role, x_tatag_actor)
    store = _require_store()
    return store.patch_docket(docket_id, body, actor=actor, role=role)


@router.post("/{docket_id}/cases/{case_key:path}/disposition")
def set_case_disposition(
    docket_id: str,
    case_key: str,
    body: DispositionRequest,
    x_tatag_token: str | None = Header(default=None),
    x_tatag_role: str | None = Header(default=None),
    x_tatag_actor: str | None = Header(default=None),
):
    actor, role = _authorize_mutation(x_tatag_token, x_tatag_role, x_tatag_actor)
    store = _require_store()
    return store.set_disposition(docket_id, case_key, body, actor=actor, role=role)


@router.get("/{docket_id}/audit-log")
def get_docket_audit_log(docket_id: str):
    store = _require_store()
    return {"docket_id": docket_id, "entries": store.get_audit_log(docket_id)}
