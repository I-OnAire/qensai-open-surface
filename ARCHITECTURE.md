# Architecture Overview (Open Surface)

This document describes the high-level architecture of the QenSAi suite from an **external integration boundary** perspective. Core governance mechanics — including intent-traversal algorithms, composite scoring engines, gate enforcement internals, and proprietary database schemas — are intentionally represented as an abstracted black-box **Governance Core**.

---

## System Boundary & End-to-End Flow

All user and workspace inputs pass through a strict **stage-by-default** boundary, undergo server-side governance checks inside the proprietary core, and return normalized, verifiable **Proof Receipts** to the requesting surface.

```mermaid
flowchart LR
    subgraph Surfaces["Client & Builder Surfaces (Open Contracts)"]
        PF["Prompt Forge\n(Prompt Evaluation UI)"]
        RD["Relay Desk\n(Multi-Agent Staging & Routing)"]
        BI["BI Workspaces\n(Power BI / Fabric / Proposal Intel)"]
        SDK["@qensai/open-surface\n(SDK & Standalone Utils)"]
    end

    subgraph Edge["API Gateway & Edge Hygiene"]
        PII["PII Scrubber\n& Input Sanitization"]
        TRC["W3C Trace Context\n(traceparent Propagation)"]
        AUTH["Tenant Auth & Org Scoping\n(JWT / Entra ID)"]
    end

    subgraph Core["Proprietary Governance Core (Black Box)"]
        GATE["Admission & Policy Gates\n(Stage-by-Default Enforcement)"]
        TRAV["Intent-Traversal &\nScoring Engine (Proprietary)"]
        DB[("Governed State &\nAudit Ledger (Proprietary)")]
    end

    subgraph Receipts["Verifiable Outputs (Public Schemas)"]
        PP["Prompt Forge Proof Pack\n(proof-pack.v1)"]
        DR["Health & Drift Receipt\n(health-drift-receipt.v1)"]
        RE["Relay Envelope\n(relay-envelope.v1)"]
    end

    PF --> Edge
    RD --> Edge
    BI --> Edge
    SDK --> Edge

    Edge --> GATE
    GATE --> TRAV
    TRAV <--> DB
    TRAV --> Receipts

    PP --> PF
    DR --> PF
    RE --> RD
    RE --> BI
```

---

## Stage-by-Default Governance Lifecycle

A core architectural rule across the suite is that **no client surface can directly promote or execute an ungoverned mutation**. Every request follows a deterministic sequence:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client Surface / SDK
    participant Edge as API Gateway (Trace + PII)
    participant Core as Governance Core (Black Box)
    participant Ledger as Audit Ledger (Black Box)

    Client->>Edge: Submit Request + W3C traceparent
    Edge->>Edge: Redact PII & Validate Org Scope
    Edge->>Core: Stage Request (status = staged)
    Core->>Ledger: Record Staged Event + Payload SHA-256
    Core->>Core: Run Admission, Traversal & Witness Checks
    alt Governance Checks Pass
        Core->>Ledger: Seal Lineage & Emit Proof Receipt
        Core-->>Client: 200 OK + Proof Pack (tri-state claims)
    else Policy Violation or Drift Threshold Exceeded
        Core->>Ledger: Record Block Reason & Drift Tier
        Core-->>Client: Blocked Receipt (blocked = true, reason)
    end
```

---

## Key Engineering Design Principles

### 1. Tri-State Evidence Claims (`measured_true | measured_false | unmeasured`)
In Prompt Forge Proof Packs (`schemas/proof-pack.schema.json`), every governance assertion is explicitly modeled with three states:
- `measured_true`: Observed and verified in the run's evidence payload.
- `measured_false`: Observed as absent (for example, a direct-AI baseline run where no governance stage executed).
- `unmeasured`: Telemetry was not returned for this run.

Surfaces are prohibited from coercing `unmeasured` to `0` (which falsely implies a failure) or defaulting it to `true` (which creates a vacuous pass). All user-facing claim sentences are generated from a single phrasing authority (`sdk/claims.ts`).

### 2. End-to-End W3C Trace Propagation
Every inbound and outbound request carries a validated W3C `traceparent` header (`utils/trace-context.js`). Within Node.js runtimes, `AsyncLocalStorage` propagates the active span across async boundaries, and strictly validated trace IDs can be appended to database queries as SQL comments (`/* traceparent='...' */`) without introducing SQL injection vectors.

### 3. Defense-in-Depth PII Scrubbing
Before text payloads reach downstream analytics or LLM providers, `utils/pii-scrubber.js` strips common sensitive identifiers (SSNs, Luhn-validated payment cards, emails, phone numbers, non-loopback IPv4 addresses, and contextual bank numbers) and returns structured redaction counts for auditability.

### 4. Separation of Compute vs. Display Surfaces
- **Display & Workspace Surfaces** (AIAGF portal, Prompt Forge, Relay Desk, BI Workspaces) consume sanitized, read-only projections and submit staged requests.
- **Control Plane & Security Ops** (proprietary backend) own policy evaluation, dual-key security controls, drift state transitions, and immutable audit storage.

---

## Data Contracts Summary

| Schema | Version | Purpose |
|---|---|---|
| `schemas/proof-pack.schema.json` | `qensai.proof-pack/v1` | Normalized Prompt Forge run receipt with tri-state claims, findings, and SHA-256 lineage pointers. |
| `schemas/health-drift-receipt.schema.json` | `qensai.health-drift-receipt/v1` | Service liveness and organization-scoped drift verification arc (`HEALTHY` -> `CAUTION` -> `WARNING` -> `CRITICAL` -> `RECOVERY`). |
| `schemas/relay-envelope.schema.json` | `qensai.relay-envelope/v1` | Correlated `outbox` / `inbox` routing envelope for Relay Desk staging and cross-workspace dispatch. |
