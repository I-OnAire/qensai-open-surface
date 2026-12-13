/**
 * Public TypeScript contracts for the QenSAi Open Surface SDK.
 *
 * These interfaces describe the sanitized input/output boundary for:
 * - Prompt Forge Proof Packs & tri-state governance claims
 * - Health & Drift Proof Receipts
 * - Relay Desk routing envelopes
 * - Standardized API response envelopes
 */

export type ClaimState = 'measured_true' | 'measured_false' | 'unmeasured'

export interface Claim {
  state: ClaimState
  /** Measured count when available; null when unmeasured (never coerced to 0). */
  count: number | null
  /** Human-auditable explanation of why this claim holds its current state. */
  because: string
}

export const CLAIM_KEYS = [
  'governed',
  'witnessed',
  'sealed',
  'lineageRecorded',
  'scoreVerified',
  'promoted',
  'approved',
] as const

export type ClaimKey = (typeof CLAIM_KEYS)[number]

export type ScoreSource = 'governance_engine' | 'model_diagnostic' | 'demonstration' | 'none'

export type GovernanceDomain =
  | 'promotion-gate'
  | 'assumption-crusher'
  | 'contradiction-hunter'
  | 'signal-compass'
  | 'workflow-integrity'

export type ActionSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical'

export interface GovernanceFinding {
  check: string
  finding: string
  severity: ActionSeverity
  domain: GovernanceDomain
}

export interface ProofPackCounts {
  events: number | null
  gates: number | null
  witnesses: number | null
  seals: number | null
  agents: number | null
}

export interface ProofPack {
  schema_version: 'qensai.proof-pack/v1'
  run_id: string
  task_id: string | null
  pipeline: 'governed' | 'direct-ai'
  is_demonstration: boolean
  blocked: boolean
  block_reason: string | null
  counts: ProofPackCounts
  claims: Record<ClaimKey, Claim>
  score: {
    value: number | null
    source: ScoreSource
    verified: boolean
  }
  findings?: GovernanceFinding[]
  lineage: {
    trace_id: string
    input_sha256: string
    output_sha256: string | null
    chain_head_sha256: string | null
  }
  runtime: {
    provider: string
    model: string
    elapsed_ms: number
  }
  emitted_at: string
}

export type DriftTier = 'HEALTHY' | 'CAUTION' | 'WARNING' | 'CRITICAL' | 'RECOVERY'

export interface HealthDriftReceipt {
  schema_version: 'qensai.health-drift-receipt/v1'
  receipt_id: string
  service: string
  status: 'ok' | 'degraded' | 'blocked'
  drift_tier: DriftTier
  step_sequence?: Array<{
    step: string
    tier: DriftTier
    recorded_at: string
  }>
  integrity: {
    payload_sha256: string
    chain_verified: boolean
    trace_id: string
  }
  checked_at: string
}

export interface RelayEnvelope<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  schema_version: 'qensai.relay-envelope/v1'
  envelope_id: string
  direction: 'outbox' | 'inbox'
  thread_id: string
  task_id: string | null
  target_service: string
  action: 'stage' | 'dispatch' | 'reply' | 'resolve'
  payload: TPayload
  payload_sha256?: string
  traceparent: string
  created_at: string
}

export interface ApiEnvelopeMeta {
  action?: string
  ts: string
}

export type ApiResponse<T> =
  | ({ ok: true; _meta: ApiEnvelopeMeta } & T)
  | { ok: false; error: string; detail?: string; _meta: ApiEnvelopeMeta }
