/**
 * Standalone W3C Trace Context Level 1 Utility
 *
 * Provides:
 * - Strict `traceparent` parsing and generation (`00-<traceId>-<spanId>-<flags>`)
 * - Child-span creation with OpenTelemetry-compatible service attributes
 * - `AsyncLocalStorage` propagation across async Node.js request handlers
 * - SQL-injection-safe trace comment formatting for `pg_stat_activity` correlation
 *
 * Zero external dependencies (Node.js >= 20 built-ins only).
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes } from 'node:crypto'

export const TRACEPARENT_HEADER = 'traceparent'
export const TRACESTATE_HEADER = 'tracestate'
export const TRACE_ID_HEADER = 'x-trace-id'

const TRACEPARENT_REGEX = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/
const ZERO_TRACE_ID = '00000000000000000000000000000000'
const ZERO_PARENT_ID = '0000000000000000'
const INVALID_VERSION = 'ff'

export const traceContextStorage = new AsyncLocalStorage()

function randomNonZeroHex(byteLength) {
  for (let i = 0; i < 8; i++) {
    const hex = randomBytes(byteLength).toString('hex')
    if (!/^0+$/.test(hex)) return hex
  }
  return '1'.padStart(byteLength * 2, '0')
}

export function parseTraceparent(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().toLowerCase()
  const match = TRACEPARENT_REGEX.exec(trimmed)
  if (!match) return null

  const [, version, traceId, parentId, traceFlags] = match
  if (version === INVALID_VERSION) return null
  if (traceId === ZERO_TRACE_ID || parentId === ZERO_PARENT_ID) return null

  const flagsInt = Number.parseInt(traceFlags, 16)
  return {
    version,
    traceId,
    parentId,
    traceFlags,
    sampled: (flagsInt & 0x01) === 0x01,
    raw: `${version}-${traceId}-${parentId}-${traceFlags}`,
  }
}

export function isValidTraceparent(value) {
  return parseTraceparent(value) !== null
}

export function generateTraceparent(options = {}) {
  const traceId =
    options.traceId && /^[0-9a-f]{32}$/.test(String(options.traceId).toLowerCase()) && options.traceId !== ZERO_TRACE_ID
      ? String(options.traceId).toLowerCase()
      : randomNonZeroHex(16)
  const parentId =
    options.parentId && /^[0-9a-f]{16}$/.test(String(options.parentId).toLowerCase()) && options.parentId !== ZERO_PARENT_ID
      ? String(options.parentId).toLowerCase()
      : randomNonZeroHex(8)
  const flags = options.sampled === false ? '00' : '01'
  return `00-${traceId}-${parentId}-${flags}`
}

export function createChildSpan(parentTraceparent, options = {}) {
  const parsed = parseTraceparent(parentTraceparent)
  const traceId = parsed ? parsed.traceId : randomNonZeroHex(16)
  const spanId = randomNonZeroHex(8)
  const sampled = options.sampled ?? (parsed ? parsed.sampled : true)
  const flags = sampled ? '01' : '00'

  const attributes = {
    'service.name': String(options.serviceName || 'qensai-client'),
    ...(options.attributes && typeof options.attributes === 'object' ? options.attributes : {}),
  }

  return {
    traceparent: `00-${traceId}-${spanId}-${flags}`,
    traceId,
    spanId,
    parentSpanId: parsed ? parsed.parentId : null,
    sampled,
    attributes,
    startedAtMs: Date.now(),
  }
}

function readHeader(input, targetName) {
  if (!input || typeof input !== 'object') return null
  const lower = targetName.toLowerCase()
  const bag = 'headers' in input && input.headers ? input.headers : input

  if (typeof Headers !== 'undefined' && bag instanceof Headers) {
    const val = bag.get(targetName) ?? bag.get(lower)
    return val && val.trim() ? val.trim() : null
  }

  for (const [k, v] of Object.entries(bag)) {
    if (k.toLowerCase() === lower && v !== undefined) {
      const first = Array.isArray(v) ? v[0] : v
      return typeof first === 'string' && first.trim() ? first.trim() : null
    }
  }
  return null
}

export function extractTraceContext(headersOrReq) {
  const rawTraceparent = readHeader(headersOrReq, TRACEPARENT_HEADER)
  const parsed = parseTraceparent(rawTraceparent)
  const tracestate = readHeader(headersOrReq, TRACESTATE_HEADER)

  return {
    traceparent: parsed ? parsed.raw : null,
    tracestate,
    parsed,
    traceId: parsed ? parsed.traceId : null,
    parentId: parsed ? parsed.parentId : null,
    sampled: parsed ? parsed.sampled : false,
  }
}

export function resolveRequestTrace(headersOrReq, options = {}) {
  const incoming = extractTraceContext(headersOrReq)
  const span = createChildSpan(incoming.traceparent, {
    sampled: incoming.parsed ? incoming.parsed.sampled : true,
    serviceName: options.serviceName || 'qensai-client',
    attributes: options.attributes,
  })
  return {
    ...span,
    incomingTraceparent: incoming.traceparent,
    tracestate: incoming.tracestate,
  }
}

export function getActiveTraceContext() {
  return traceContextStorage.getStore() || null
}

export function runWithTraceContext(ctx, fn) {
  return traceContextStorage.run(ctx, fn)
}

export function buildOutboundTraceHeaders(baseHeaders = {}, options = {}) {
  const active = getActiveTraceContext()
  const explicitTp = typeof options === 'string' ? options : options?.traceparent
  const parentTp = isValidTraceparent(explicitTp) ? explicitTp : active?.traceparent || null

  const span = createChildSpan(parentTp, {
    sampled: active ? active.sampled : true,
    serviceName: typeof options === 'object' ? options?.serviceName : 'qensai-client',
  })

  const headers = {
    ...baseHeaders,
    [TRACEPARENT_HEADER]: span.traceparent,
  }
  if (active?.tracestate) {
    headers[TRACESTATE_HEADER] = active.tracestate
  }
  return { headers, span }
}

/**
 * Format a strictly validated W3C `traceparent` as a SQL comment for
 * `pg_stat_activity` correlation. Malformed inputs return '' to prevent SQL injection.
 */
export function formatTraceSqlComment(traceparent) {
  const parsed = parseTraceparent(traceparent)
  if (!parsed) return ''
  return `/* traceparent='${parsed.raw}' */`
}

export function appendTraceSqlComment(sql, traceparent) {
  const comment = formatTraceSqlComment(traceparent)
  if (!comment) return sql
  const trimmed = String(sql).trimEnd()
  if (trimmed.endsWith(';')) {
    return `${trimmed.slice(0, -1)} ${comment};`
  }
  return `${trimmed} ${comment}`
}
