# Architecture Overview (Open Surface)

This document describes the high-level architecture of the QenSAi suite from an **external integration boundary** perspective. Core governance mechanics — including intent-traversal algorithms, composite scoring engines, gate enforcement internals, and proprietary database schemas — are intentionally represented as an abstracted black-box **Governance Core**.

---

## System Boundary & End-to-End Flow

All workspace inputs pass through a strict **edge hygiene & stage-by-default** boundary, undergo server-side governance checks inside the proprietary core, and return normalized, verifiable **Proof Receipts**, **Decision Response Tables**, or **Cost Receipts** to the requesting surface.

```mermaid
flowchart LR
    subgraph Surfaces["Client & Builder Surfaces (Open Contracts)"]
        PF["Prompt Forge\n(Prompt Evaluation UI)"]
        RD["Relay Desk +\nResponse Table"]
        SPOC["SPOC Topic\nCatalog"]
        BI["BI Workspaces\n(Power BI / .bim / Privacy Gate)"]
        SDK["@qensai/open-surface\n(SDK, Utils & Header CLI)"]
    end

    subgraph Edge["API Gateway & Edge Hygiene"]
        PII["PII Scrubber &\nCloud-Sync Sanitizer"]
        GUARD["JSON Shape Guard,\nSSRF & Script Precheck"]
        TRC["W3C Trace Context\n(traceparent Propagation)"]
    end

    subgraph Core["Proprietary Governance Core (Black Box)"]
        GATE["Admission & Policy Gates\n(Stage-by-Default Enforcement)"]
        TRAV["Intent-Traversal &\nScoring Engine (Proprietary)"]
        DB[("Governed State &\nAudit Ledger (Proprietary)")]
    end

    subgraph Receipts["Verifiable Outputs (Public Schemas)"]
        PP["Proof Pack\n(proof-pack.v1)"]
        DR["Health & Drift Receipt\n(health-drift-receipt.v1)"]
        RT["Response Table &\nRelay Envelope (v1)"]
        CR["Run Cost Receipt\n(run-cost-receipt.v1)"]
    end

    PF --> Edge
    RD --> Edge
    SPOC --> Edge
    BI --> Edge
    SDK --> Edge

    Edge --> GATE
    GATE --> TRAV
    TRAV <--> DB
    TRAV --> Receipts

    PP --> PF
    DR --> PF
    CR --> PF
    RT --> RD
    RT --> BI
```

---

## Relay Desk, Response Table & SPOC Coordination Flow

Relay Desk pairs human-in-the-loop agent conversations with a structured **Decision Response Table** (`question · options · answer · status`) and **SPOC Topic Templates** so multi-agent work remains deterministic, org-scoped, and auditable:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Relay Desk / SDK
    participant Edge as Gateway (Trace + Shape Guard)
    participant Core as Governance Core (Black Box)
    participant Ledger as Audit Ledger (Black Box)

    Client->>Edge: GET /api/spoc-topics (org-scoped + traceparent)
    Edge->>Core: Verify Org Identity & Classification Filter
    Core-->>Client: SPOC Topic Templates (spoc-topic-catalog.v1)

    Client->>Edge: POST /api/relay-desk-stage?action=stage
    Edge->>Edge: Validate JSON Shape, Byte Cap & PII
    Edge->>Core: Persist Staged Item (never auto-promoted)
    Core->>Ledger: Record Staged Envelope + SHA-256

    Client->>Edge: GET /api/relay-response-table?topic=...
    Edge->>Core: Derive Governed Decision Rows
    Core-->>Client: Response Table (pending / staged / posted)
```

---

## Key Engineering Design Principles

1. **Tri-State Evidence Claims (`sdk/claims.ts`):** Every governance assertion is `measured_true`, `measured_false`, or `unmeasured`. Unrecorded telemetry never coerces to `0` and never silently passes.
2. **Schema-Only BI Cloud Privacy Boundary (`utils/cloud-sync-sanitizer.js`):** Cloud-synced BI profiles retain structural shape (table names, column types, row counts) while stripping every field capable of reproducing literal client cell values (`_data`, `sampleValues`, `topValues`, `stats`, `dateRange`, `orderLineTotal`).
3. **Fail-Closed AI Script Precheck (`utils/blender-script-precheck.js`):** AI-generated Blender Python scripts undergo deterministic line-level scanning plus a fail-closed second-model JSON verdict parser before workstation execution.
4. **Ingest DoS & SSRF Resistance (`utils/json-shape-guard.js`):** Enforces max JSON nesting depth, key counts, array lengths, payload byte caps, and RFC1918/metadata SSRF blocking at the request boundary.
5. **End-to-End W3C Trace Propagation (`utils/trace-context.js`):** Propagates `traceparent` across HTTP hops, `AsyncLocalStorage`, and SQL-injection-safe `pg_stat_activity` comments.
6. **Transparent Token & Compute Metering (`utils/token-cost-meter.js`):** Pure functions emit itemized provider + GPU cost receipts with post-run daily/monthly budget impact.

---

## Public Data Contracts Summary

| Schema | Version | Purpose |
|---|---|---|
| `schemas/proof-pack.schema.json` | `qensai.proof-pack/v1` | Normalized Prompt Forge receipt with tri-state claims, findings, and SHA-256 lineage pointers. |
| `schemas/health-drift-receipt.schema.json` | `qensai.health-drift-receipt/v1` | Service liveness and org-scoped drift verification arc (`HEALTHY` → `RECOVERY`). |
| `schemas/relay-envelope.schema.json` | `qensai.relay-envelope/v1` | Correlated `outbox` / `inbox` routing envelope for Relay Desk staging and dispatch. |
| `schemas/response-table.schema.json` | `qensai.response-table/v1` | Structured Relay Desk decision rows (`question · options · answer · status`) with SPOC oversight metadata. |
| `schemas/spoc-topic-catalog.schema.json` | `qensai.spoc-topic-catalog/v1` | Organization-scoped SPOC topic template catalog for deterministic coordination. |
| `schemas/run-cost-receipt.schema.json` | `qensai.run-cost-receipt/v1` | Itemized LLM token and GPU compute cost receipt with budget impact. |
| `schemas/learning-loop.schema.json` | `qensai.learning-loop/v1` | Closed-loop governance feedback cycle (7 stages + before/after score progression). |
| `schemas/media-clip-lineage.schema.json` | `qensai.media-clip-lineage/v1` | Media clip provenance tying source asset hash, timecode bounds, claims, and publication readiness. |
