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

export type ResponseTableRowStatus = 'pending' | 'staged' | 'posted'

export interface ResponseTableRow {
  row_id: string
  task_id?: string | null
  thread_id?: string | null
  question: string
  options: string[]
  answer: string | null
  status: ResponseTableRowStatus
  updated_at?: string | null
}

export interface ResponseTable {
  schema_version: 'qensai.response-table/v1'
  workspace_id: string
  topic_slug: string | null
  oversight?: {
    topic: string
    spoc_key: string
  }
  rows: ResponseTableRow[]
  generated_at: string
}

export interface SpocTopicTemplate {
  topic_id: string
  title: string
  classification: string[]
  keywords: string[]
  description: string
  scope: string
}

export interface SpocTopicCatalog {
  schema_version: 'qensai.spoc-topic-catalog/v1'
  classification_filter?: string | null
  topics: SpocTopicTemplate[]
  fetched_at: string
}

export interface RunCostReceipt {
  schema_version: 'qensai.run-cost-receipt/v1'
  run_id: string
  total_cost: number
  display: string
  breakdown_lines: Array<{
    label: string
    tokens: string
    cost: string
  }>
  budget_impact: {
    daily_after: number
    monthly_after: number
  }
  timestamp: string
}

export type LearningLoopStageId =
  | 'task-fail'
  | 'capture'
  | 'detect'
  | 'proposal-staged'
  | 'approve'
  | 'modify'
  | 'next-task'

export interface LearningLoop {
  schema_version: 'qensai.learning-loop/v1'
  loop_id: string
  domain: string
  status: 'open' | 'awaiting_approval' | 'closed'
  stages: Array<{
    id: LearningLoopStageId
    detail: string
    recorded_at: string | null
    task_id?: string | null
  }>
  score_progression: {
    before: number | null
    after: number | null
    delta: number | null
  }
  updated_at: string
}

export interface MediaClipLineage {
  schema_version: 'qensai.media-clip-lineage/v1'
  clip_id: string
  source_asset: {
    asset_id: string
    sha256: string
    duration_seconds: number
  }
  segment: {
    start_seconds: number
    end_seconds: number
    title: string
  }
  editorial_claims?: Array<{
    claim_text: string
    verified: boolean
  }>
  readiness: 'draft' | 'review_required' | 'ready_to_publish' | 'blocked'
  created_at: string
}

export interface ApiEnvelopeMeta {
  action?: string
  ts: string
}

export type ApiResponse<T> =
  | ({ ok: true; _meta: ApiEnvelopeMeta } & T)
  | { ok: false; error: string; detail?: string; _meta: ApiEnvelopeMeta }
