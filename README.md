# QenSAi Open Surface

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![JSON Schema 2020-12](https://img.shields.io/badge/JSON%20Schema-2020--12-06b6d4.svg)](./schemas/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-22c55e.svg)](./package.json)

> Public JSON schemas, TypeScript client contracts, and standalone engineering utilities for the **QenSAi AI Governance & BI Suite**.

This repository publishes the **open integration surface** of the QenSAi ecosystem so engineers, auditors, and integrators can inspect our data contracts, claim semantics, and standalone utilities without exposing proprietary backend governance engines, intent-traversal logic, or core database schemas.

---

## What the Suite Does (Builder's Perspective)

Modern AI applications fail in predictable ways: unverified model outputs get promoted into production workflows, missing telemetry silently renders as a "pass," and multi-agent tasks bypass human review. The QenSAi suite solves these problems by separating **consumer/builder workspaces** from a **governed control plane**:

1. **AIAGF Governance Control Plane**
   - Multi-tenant governance portal and API gateway.
   - Enforces stage-by-default task submission, organization-scoped drift verification, and cryptographic receipt emission.
   - Treats governance telemetry as first-class evidence rather than best-effort logs.

2. **Prompt Forge**
   - Interactive prompt evaluation and side-by-side comparison workbench.
   - Emits normalized **Proof Packs** (`qensai.proof-pack/v1`) where every governance claim (`governed`, `witnessed`, `sealed`, `lineageRecorded`, `scoreVerified`, `promoted`, `approved`) uses a strict **tri-state contract** (`measured_true | measured_false | unmeasured`).
   - *Engineering invariant:* unmeasured fields are never coerced to `0` and never render as a vacuous pass.

3. **Relay Desk**
   - Governed multi-agent routing and workbench staging surface.
   - Uses structured routing envelopes (`qensai.relay-envelope/v1`) with W3C `traceparent` correlation so held items, agent turns, and cross-workspace requests can be staged, audited, and resolved without bypassing operator promotion gates.

4. **BI Workspaces (King PBI / Proposal Intel)**
   - Enterprise Power BI, Microsoft Fabric, and Dataverse integration workspaces.
   - Pairs governed proposal/reporting workflows with defense-in-depth PII scrubbing and Entra ID (Azure AD) service-principal authentication.

---

## Repository Layout

```text
qensai-open-surface/
├── README.md                                  # Suite overview & quick start
├── ARCHITECTURE.md                            # High-level system flow (black-box core)
├── LICENSE                                    # Apache-2.0 for open surface + proprietary backend notice
├── package.json                               # ESM package manifest (zero runtime dependencies)
├── schemas/
│   ├── proof-pack.schema.json                 # JSON Schema (Draft 2020-12) for Prompt Forge Proof Packs
│   ├── health-drift-receipt.schema.json       # JSON Schema for Health & Drift Proof Receipts
│   ├── relay-envelope.schema.json             # JSON Schema for Relay Desk routing envelopes
│   └── examples/
│       ├── proof-pack.example.json            # Sanitized read-only Proof Pack sample
│       ├── health-drift-receipt.example.json  # Sanitized read-only Health/Drift Receipt sample
│       └── relay-envelope.example.json        # Sanitized read-only Relay Desk turn envelope
├── sdk/
│   ├── types.ts                               # Public TypeScript interfaces
│   ├── claims.ts                              # Tri-state claim phrasing authority
│   ├── client.ts                              # Lightweight HTTP client wrapper (W3C traceparent-aware)
│   └── index.ts                               # Barrel export
└── utils/
    ├── pii-scrubber.js                        # Zero-dependency PII redaction (SSN, Luhn card, email, phone, IP, bank)
    ├── trace-context.js                       # W3C Trace Context Level 1 + SQL-injection-safe comment formatter
    └── azure-powerbi-auth.js                  # Entra ID client-credentials token & Power BI workspace resolver
```

---

## Quick Start

### 1. Render Auditable Tri-State Claims

```ts
import proofPack from './schemas/examples/proof-pack.example.json' with { type: 'json' }
import { claimSentence, hasUnmeasuredClaims, UNMEASURED_CAVEAT } from './sdk/index.ts'
import type { ClaimKey, ProofPack } from './sdk/index.ts'

const pack = proofPack as ProofPack

for (const key of Object.keys(pack.claims) as ClaimKey[]) {
  console.log(`${key}: ${claimSentence(key, pack.claims[key])}`)
}

if (hasUnmeasuredClaims(pack.claims)) {
  console.warn(UNMEASURED_CAVEAT)
}
```

### 2. Interact with Public Endpoints via `QensaiOpenClient`

```ts
import { QensaiOpenClient } from './sdk/index.ts'
import { generateTraceparent } from './utils/trace-context.js'

const client = new QensaiOpenClient({
  baseUrl: 'https://api.example.com',
  bearerToken: process.env.QENSAI_ACCESS_TOKEN,
  orgId: process.env.QENSAI_ORG_ID,
})

const traceparent = generateTraceparent()
const health = await client.getHealth(traceparent)
console.log(health)
```

### 3. Use Standalone Utilities Independently

```js
import { scrubPII } from './utils/pii-scrubber.js'
import { appendTraceSqlComment, generateTraceparent } from './utils/trace-context.js'

const scrubbed = scrubPII('Contact jane.doe@example.com or 555-867-5309')
// -> { text: 'Contact [REDACTED-EMAIL] or [REDACTED-PHONE]', redactions: { EMAIL: 1, PHONE: 1 }, hadPII: true }

const sql = appendTraceSqlComment('SELECT 1;', generateTraceparent())
// -> "SELECT 1 /* traceparent='00-...' */;"
```

---

## Open Surface vs. Proprietary Core

This repository intentionally exposes **only** the public contracts, schemas, client wrappers, and general-purpose utilities. The following components remain **closed-source and proprietary** (including patent-pending mechanics):

- Core intent-traversal and geometric governance scoring engines
- Internal gate-enforcement pipelines, dual-key security ceremonies, and kill-switch watchdogs
- Proprietary multi-tenant database schemas, row-level security policies, and ledger storage
- Production credentials, tenant identifiers, and internal deployment manifests

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the high-level boundary diagram.

---

## License & IP Scope

- **Open Surface (this repository):** Licensed under the [Apache License 2.0](./LICENSE). You may freely inspect, use, and integrate these JSON schemas, TypeScript interfaces, and standalone utilities.
- **Core Backend Services (closed-source):** All proprietary QenSAi control-plane services, intent-traversal engines, geometric governance scoring mechanics, dual-key security controls, database schemas, and associated patent-pending methods remain the exclusive intellectual property of **QenSAi Labs** and are **not** licensed under Apache 2.0.
