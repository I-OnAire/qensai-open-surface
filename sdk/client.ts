/**
 * Lightweight HTTP Client Wrapper for QenSAi Public Surfaces
 *
 * Demonstrates clean, read-only and stage-by-default interaction with:
 * - Service health & drift receipts
 * - Prompt Forge Proof Pack retrieval
 * - Relay Desk staging & listing
 *
 * Propagates W3C `traceparent` headers on every outbound request.
 * All proprietary evaluation, traversal, and storage mechanics execute server-side.
 */

import type {
  ApiResponse,
  HealthDriftReceipt,
  LearningLoop,
  ProofPack,
  RelayEnvelope,
  ResponseTable,
  ResponseTableRowStatus,
  SpocTopicTemplate,
} from './types'

export interface QensaiClientOptions {
  /** Base URL of the governance portal or API gateway (e.g., https://api.example.com). */
  baseUrl: string
  /** Optional bearer token for authenticated org-scoped endpoints. */
  bearerToken?: string
  /** Optional organization ID header for multi-tenant scoping. */
  orgId?: string
  /** Optional custom fetch implementation (defaults to global fetch). */
  fetchImpl?: typeof fetch
  /** Optional default timeout in milliseconds (default: 15000). */
  timeoutMs?: number
}

export interface StageRelayItemInput {
  kind: string
  title: string
  description?: string
  ref?: string
  meta?: Record<string, unknown>
}

export class QensaiOpenClient {
  private readonly baseUrl: string
  private readonly bearerToken?: string
  private readonly orgId?: string
  private readonly fetchImpl: typeof fetch
  private readonly timeoutMs: number

  constructor(options: QensaiClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
    this.bearerToken = options.bearerToken
    this.orgId = options.orgId
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch
    this.timeoutMs = options.timeoutMs ?? 15_000
  }

  private async request<T>(
    path: string,
    init: { method?: 'GET' | 'POST'; body?: unknown; traceparent?: string } = {},
  ): Promise<ApiResponse<T>> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), this.timeoutMs)

    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }
    if (this.bearerToken) {
      headers.Authorization = `Bearer ${this.bearerToken}`
    }
    if (this.orgId) {
      headers['X-Organization-ID'] = this.orgId
    }
    if (init.traceparent) {
      headers.traceparent = init.traceparent
    }

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers,
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        signal: controller.signal,
      })

      const data = (await response.json()) as ApiResponse<T>
      return data
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Network request failed',
        _meta: { action: path, ts: new Date().toISOString() },
      }
    } finally {
      clearTimeout(timer)
    }
  }

  /** Fetch service liveness and status receipt. */
  async getHealth(traceparent?: string): Promise<ApiResponse<{ status: string; service: string; ts: string }>> {
    return this.request('/api/health', { method: 'GET', traceparent })
  }

  /** Fetch a read-only Prompt Forge Proof Pack by run ID. */
  async getProofPack(runId: string, traceparent?: string): Promise<ApiResponse<{ proof_pack: ProofPack }>> {
    const query = `?id=${encodeURIComponent(runId)}`
    return this.request(`/api/evidence-bundle${query}`, { method: 'GET', traceparent })
  }

  /** Fetch an organization-scoped drift verification receipt. */
  async getDriftReceipt(traceparent?: string): Promise<ApiResponse<{ receipt: HealthDriftReceipt }>> {
    return this.request('/api/drift-proof-run', {
      method: 'POST',
      body: { step: 'read_history' },
      traceparent,
    })
  }

  /** List staged Relay Desk items for the authenticated organization. */
  async listRelayStaged(limit = 40, traceparent?: string): Promise<ApiResponse<{ items: RelayEnvelope[] }>> {
    const query = `?action=list&limit=${encodeURIComponent(String(limit))}`
    return this.request(`/api/relay-desk-stage${query}`, { method: 'GET', traceparent })
  }

  /** Stage a new Relay Desk work item (stage-by-default; promotion is operator-governed). */
  async stageRelayItem(
    input: StageRelayItemInput,
    traceparent?: string,
  ): Promise<ApiResponse<{ request_id: string; deduped: boolean }>> {
    return this.request('/api/relay-desk-stage?action=stage', {
      method: 'POST',
      body: input,
      traceparent,
    })
  }

  /** Mark a staged Relay Desk item as handled without bypassing operator promotion gates. */
  async resolveRelayItem(
    ref: string,
    resolution?: string,
    traceparent?: string,
  ): Promise<ApiResponse<{ matched: boolean; request_id: string | null }>> {
    return this.request('/api/relay-desk-stage?action=resolve', {
      method: 'POST',
      body: { ref, resolution },
      traceparent,
    })
  }

  /** Fetch the governed Decision Response Table for a topic or workspace. */
  async getResponseTable(
    options: { topic?: string; status?: ResponseTableRowStatus; task?: string; thread?: string } = {},
    traceparent?: string,
  ): Promise<ApiResponse<ResponseTable>> {
    const qs = new URLSearchParams()
    if (options.topic) qs.set('topic', options.topic)
    if (options.status) qs.set('status', options.status)
    if (options.task) qs.set('task', options.task)
    if (options.thread) qs.set('thread', options.thread)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return this.request(`/api/relay-response-table${suffix}`, { method: 'GET', traceparent })
  }

  /** List organization-scoped SPOC topic templates, optionally filtered by classification. */
  async listSpocTopics(
    classification?: string,
    traceparent?: string,
  ): Promise<ApiResponse<{ topics: SpocTopicTemplate[] }>> {
    const suffix = classification ? `?classification=${encodeURIComponent(classification)}` : ''
    return this.request(`/api/spoc-topics${suffix}`, { method: 'GET', traceparent })
  }

  /** Fetch recent governed feedback & learning loops for a BI or agent workspace. */
  async getLearningLoops(traceparent?: string): Promise<ApiResponse<{ latest: LearningLoop | null; history: LearningLoop[] }>> {
    return this.request('/api/kpbi/learning-loops', { method: 'GET', traceparent })
  }
}
