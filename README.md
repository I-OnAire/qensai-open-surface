# QenSAi Open Surface

[![CI](https://github.com/I-OnAire/qensai-open-surface/actions/workflows/ci.yml/badge.svg)](https://github.com/I-OnAire/qensai-open-surface/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Node.js >=20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](https://nodejs.org/)
[![JSON Schema 2020-12](https://img.shields.io/badge/JSON%20Schema-2020--12-06b6d4.svg)](./schemas/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-22c55e.svg)](./package.json)

> Public JSON schemas, TypeScript client contracts, tri-state governance claim primitives, and zero-dependency engineering utilities for the **QenSAi AI Governance & BI Suite**.

This repository publishes the **open integration surface** of the QenSAi ecosystem so engineers, security reviewers, and integrators can inspect our data contracts, defensive boundaries, and standalone tooling without exposing proprietary backend governance engines, intent-traversal logic, or core database schemas.

---

## Live Demos, Presentations & Deep Dives

Every schema and utility in this repository backs a live interactive surface you can explore right now:

| Experience | Live Link | What It Showcases |
|---|---|---|
| **Prompt Forge · Start Here** | [qensai.dev/?page=start-here](https://qensai.dev/?page=start-here) | Interactive guided journey into governed AI, 4-step pipeline stepper, and Raw vs. Governed previews |
| **Prompt Forge Workbench** | [qensai.dev/?page=forge](https://qensai.dev/?page=forge) | Run prompts live, inspect tri-state governance claims (`sdk/claims.ts`), and export Proof Packs (`schemas/proof-pack.schema.json`) |
| **Governance Wash** | [qensai.dev/?page=governance-wash](https://qensai.dev/?page=governance-wash) | Side-by-side raw vs. governed AI output diffs and applied corrections |
| **Mind's Eye Registry Explorer** | [qensai.dev/?page=minds-eye](https://qensai.dev/?page=minds-eye) | Public read-only governance registry and reference map |
| **Before an Agent Acts (Showcase)** | [qensai.dev/showcase/before-an-agent-acts.html](https://qensai.dev/showcase/before-an-agent-acts.html) | Interactive executive & engineering presentation on preflighting and bounding AI agents |
| **Engineering Proof Walkthrough** | [qensai.dev/showcase/engineering-proof-walkthrough.html](https://qensai.dev/showcase/engineering-proof-walkthrough.html) | End-to-end walkthrough of verifiable receipts, lineage, and fail-closed gates |
| **ISO/IEC 42001 Governance** | [qensai.dev/showcase/iso-42001-governance.html](https://qensai.dev/showcase/iso-42001-governance.html) | How the control plane maps to ISO/IEC 42001 AI management controls |
| **Accountable Agent Operations** | [qensai.dev/showcase/accountable-agent-operations.html](https://qensai.dev/showcase/accountable-agent-operations.html) | Multi-agent oversight, Relay Desk, and Decision Response Tables in action |
| **System Map & Walkthrough** | [AIAGF System Map](https://qensai.dev/guides/aiagf-system-map.html) · [Guided Walkthrough](https://qensai.dev/guides/qensai-walkthrough.html) | Visual architecture map across capabilities, workflows, and governed workspaces |
| **Research & Blog** | [Research](https://bots.qensai.dev/research) · [Blog](https://bots.qensai.dev/blog) · [Ecosystem](https://bots.qensai.dev/ecosystem) | Technical papers, governance case studies, and full product ecosystem overview |

---

## What the Suite Covers (Builder's Perspective)

1. **AIAGF Governance Control Plane**
   - Multi-tenant governance portal and API gateway enforcing stage-by-default submission, organization-scoped drift verification, and cryptographic receipt emission.
2. **Prompt Forge & Tri-State Proof Packs**
   - Emits normalized **Proof Packs** (`qensai.proof-pack/v1`) where every governance claim (`governed`, `witnessed`, `sealed`, `lineageRecorded`, `scoreVerified`, `promoted`, `approved`) uses a strict **tri-state contract** (`measured_true | measured_false | unmeasured`)—unrecorded signals never collapse to `0` and never silently pass.
3. **Relay Desk, Decision Response Table & SPOC Coordination**
   - Multi-agent staging and routing via correlated **Relay Envelopes** (`qensai.relay-envelope/v1`).
   - Structured **Decision Response Tables** (`qensai.response-table/v1`) surfacing governed `question · options · answer · status` rows beside agent conversations.
   - Organization-scoped **SPOC Topic Catalogs** (`qensai.spoc-topic-catalog/v1`) for deterministic topic routing and reusable governance scoping.
4. **Enterprise BI Workspaces, Feedback Loops & Cashflow Reconciliation**
   - Tabular Object Model (`.bim`) TypeScript contracts, automated column profiler & chart recommender, Entra ID (Azure AD) workspace resolution, and a strict **Cloud-Sync Privacy Sanitizer** that preserves schema shape while stripping every literal client cell value.
   - Governed **Feedback & Learning Loop** contracts (`qensai.learning-loop/v1`) showing how BI workspaces propose tasks and track score progression without privileged control-plane writes.
   - Deterministic **Cashflow Bank-to-Bill Reconciliation** matching (`strong | check | weak`) and a loopback-only **Python FastAPI** local companion pattern.
5. **AI Execution Safety, Media Lineage, Ops Diagnostics & Provenance Tooling**
   - Line-level static safety precheck + fail-closed reviewer-verdict parser for AI-generated Blender Python scripts, plus **Media Clip Lineage** contracts (`qensai.media-clip-lineage/v1`).
   - DoS-resistant JSON depth/key/array guards, 1 MiB body caps, SSRF-safe HTTPS URL validation, W3C Trace Context Level 1 propagation, multi-provider LLM token cost receipts, polyglot canonical file-header linter CLI, Windows PowerShell port auditor, and context-isolated Electron preload bridge.

---

## Repository Layout

```text
qensai-open-surface/
├── .github/workflows/ci.yml                   # Automated Node 20/22 CI (tests + schema validation)
├── README.md                                  # Suite overview & quick start
├── ARCHITECTURE.md                            # High-level system & privacy-boundary diagrams
├── LICENSE                                    # Apache-2.0 for open surface + proprietary backend notice
├── package.json                               # ESM package manifest (zero runtime dependencies)
├── schemas/                                   # 8 JSON Schemas (Draft 2020-12) + read-only examples
│   ├── proof-pack.schema.json
│   ├── health-drift-receipt.schema.json
│   ├── relay-envelope.schema.json
│   ├── response-table.schema.json
│   ├── spoc-topic-catalog.schema.json
│   ├── run-cost-receipt.schema.json
│   ├── learning-loop.schema.json
│   ├── media-clip-lineage.schema.json
│   └── examples/
├── sdk/                                       # Public TypeScript contracts & HTTP client wrapper
│   ├── types.ts
│   ├── claims.ts                              # Single-authority tri-state claim phrasing
│   ├── client.ts                              # W3C traceparent-aware client (Forge, Relay Desk, Response Table, SPOC, Loops)
│   └── index.ts
├── utils/                                     # Zero-dependency standalone engineering utilities
│   ├── pii-scrubber.js                        # SSN, Luhn card, email, phone, IPv4, contextual bank redaction
│   ├── trace-context.js                       # W3C Trace Context Level 1 + AsyncLocalStorage + safe SQL comments
│   ├── json-shape-guard.js                    # JSON DoS shape caps, safe body parser, SSRF-safe HTTPS validator
│   ├── token-cost-meter.js                    # Pure multi-provider token metering & run-cost receipt builder
│   ├── blender-script-precheck.js             # Static safety scan & fail-closed reviewer parser for AI Blender Python
│   ├── cloud-sync-sanitizer.js                # BI privacy boundary (strips literal cell values, preserves shape)
│   ├── bi-auto-profiler.js                    # Tabular type/role profiler & BI chart recommendation engine
│   ├── cashflow-bill-matcher.js               # Deterministic bank-to-bill reconciliation with 1-to-1 dedup
│   ├── azure-powerbi-auth.js                  # Entra ID client-credentials & Power BI workspace resolver
│   └── tabular-bim-types.ts                   # Power BI / Tabular Editor (.bim) contracts & safe naming helpers
├── python/                                    # Loopback-only FastAPI + Pydantic local data companion pattern
│   ├── fastapi_companion.py
│   └── requirements.txt
├── ops/                                       # Desktop & host diagnostics
│   ├── Get-ListeningPortAudit.ps1             # Windows PowerShell listening-port & process risk auditor
│   └── electron-safe-preload.js               # Context-isolated Electron contextBridge allowlist pattern
├── tools/
│   └── file-header-linter.mjs                 # Polyglot canonical file-header & provenance scanner CLI
└── tests/
    └── open-surface.test.mjs                  # Zero-dependency `node:test` verification suite
```

---

## Quick Start & Verification

Run the full test and schema validation suite or the 1-command end-to-end showcase (requires Node.js >= 20, zero `npm install` needed):

```bash
npm test
npm run demo
```

Run the standalone polyglot file-header linter CLI:

```bash
node tools/file-header-linter.mjs --root .
```

### Example: Relay Desk, Response Table & SPOC Client

```ts
import { QensaiOpenClient } from './sdk/index.ts'
import { generateTraceparent } from './utils/trace-context.js'

const client = new QensaiOpenClient({
  baseUrl: 'https://api.example.com',
  bearerToken: process.env.QENSAI_ACCESS_TOKEN,
  orgId: process.env.QENSAI_ORG_ID,
})

const traceparent = generateTraceparent()
const topics = await client.listSpocTopics('governance', traceparent)
const decisions = await client.getResponseTable({ topic: 'crypto-agility-review', status: 'pending' }, traceparent)
console.log({ topics, decisions })
```

### Example: BI Privacy Boundary & AI Script Precheck

```js
import { sanitizeSpecForCloud } from './utils/cloud-sync-sanitizer.js'
import { precheckBlenderScript, readReviewerAnswer } from './utils/blender-script-precheck.js'

// Strip literal client cell values while keeping table/column schema shape
const cloudSafeSpec = sanitizeSpecForCloud(localModelSpec)

// Flag unsafe imports/calls before executing AI-generated Blender Python
const findings = precheckBlenderScript(generatedPythonScript)
const review = readReviewerAnswer(reviewerModelOutput) // fail-closed: SAFE or NOT SAFE
```

---

## Open Surface vs. Proprietary Core

This repository intentionally exposes **only** public contracts, schemas, client wrappers, and general-purpose engineering utilities. Core backend implementations remain **closed-source and proprietary**, including:

- Core intent-traversal and geometric governance scoring engines
- Internal gate-enforcement pipelines, dual-key security ceremonies, and kill-switch watchdogs
- Proprietary multi-tenant database schemas, row-level security policies, and audit ledgers
- Production credentials, tenant identifiers, and internal deployment manifests

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the high-level boundary diagrams.

---

## License & IP Scope

- **Open Surface (this repository):** Licensed under the [Apache License 2.0](./LICENSE). You may freely inspect, use, and integrate these JSON schemas, TypeScript interfaces, CLI tools, and standalone utilities.
- **Core Backend Services (closed-source):** All proprietary QenSAi control-plane services, intent-traversal engines, geometric governance scoring mechanics, dual-key security controls, database schemas, and associated patent-pending methods remain the exclusive intellectual property of **QenSAi Labs** and are **not** licensed under Apache 2.0.
