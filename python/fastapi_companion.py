"""
Loopback-Only Local Data Companion Pattern (FastAPI + Pydantic)

Demonstrates a hardened local-companion API pattern used for same-device BI
and cashflow processing:
- Binds strictly to loopback (`127.0.0.1`) with explicit CORS allowlist
- Resolves external desktop tool binaries from a fixed allowlist (never accepts
  arbitrary executable paths from HTTP request bodies)
- Provides health and schema-only inline profiling endpoints
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

ALLOWLISTED_TOOLS: Dict[str, List[str]] = {
    "tabular-editor-2": [
        r"C:\Tools\TabularEditor\TE2\TabularEditor.exe",
        r"C:\Program Files (x86)\Tabular Editor\TabularEditor.exe",
    ],
    "tabular-editor-3": [
        r"C:\Program Files\Tabular Editor 3\TabularEditor3.exe",
        r"C:\Tools\TabularEditor\TE3\TabularEditor3.exe",
    ],
}

ENV_OVERRIDES: Dict[str, str] = {
    "tabular-editor-2": "TE2_EXE",
    "tabular-editor-3": "TE3_EXE",
}


def resolve_allowlisted_binary(tool_key: str) -> Optional[str]:
    """Return the first existing allowlisted executable path, or None."""
    override = os.getenv(ENV_OVERRIDES.get(tool_key, ""), "")
    if override and os.path.isfile(override):
        return override
    for candidate in ALLOWLISTED_TOOLS.get(tool_key, []):
        if os.path.isfile(candidate):
            return candidate
    return None


app = FastAPI(
    title="QenSAi Local Data Companion (Reference Pattern)",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization", "traceparent"],
)


class ProfileRequest(BaseModel):
    table_name: str = Field(default="dataset", min_length=1, max_length=128)
    rows: List[Dict[str, Any]] = Field(..., max_length=50000)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "ok": True,
        "service": "local-data-companion",
        "tools_available": {
            key: resolve_allowlisted_binary(key) is not None
            for key in ALLOWLISTED_TOOLS
        },
        "ts": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/profile/shape")
def profile_shape(req: ProfileRequest) -> Dict[str, Any]:
    """Return structural column metadata only (never echoes literal cell values)."""
    if not req.rows:
        raise HTTPException(status_code=400, detail="rows must be non-empty")

    keys = sorted({k for row in req.rows for k in row.keys()})
    columns = []
    for key in keys:
        non_null = sum(1 for row in req.rows if row.get(key) is not None and row.get(key) != "")
        distinct = len({str(row.get(key)) for row in req.rows if row.get(key) is not None and row.get(key) != ""})
        columns.append({
            "name": key,
            "non_null_count": non_null,
            "null_count": len(req.rows) - non_null,
            "distinct_count": distinct,
        })

    return {
        "ok": True,
        "table_name": req.table_name,
        "row_count": len(req.rows),
        "columns": columns,
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8765)
