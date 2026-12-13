/**
 * Standalone JSON Shape Guard, Safe Body Parser & SSRF-Safe URL Validator
 *
 * Protects serverless and API ingest endpoints against:
 * - Pathological JSON nesting / key-explosion / oversized arrays (DoS)
 * - Oversized request payloads (configurable max byte cap, default 1 MiB)
 * - Control-character injection
 * - SSRF via RFC1918, link-local, or cloud metadata literal hosts
 *
 * Zero external dependencies (Node.js >= 20).
 */

export const JSON_SHAPE_LIMITS = Object.freeze({
  MAX_DEPTH: 32,
  MAX_KEYS: 5_000,
  MAX_ARRAY_LENGTH: 5_000,
})

export const BODY_MAX_BYTES = 1 * 1024 * 1024
const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g

/**
 * Walk a parsed JSON value and reject pathological shapes before handlers spend work on them.
 *
 * @param {unknown} value
 * @param {{ MAX_DEPTH?: number, MAX_KEYS?: number, MAX_ARRAY_LENGTH?: number }} [limits]
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
export function assertJsonShape(value, limits = JSON_SHAPE_LIMITS) {
  const maxDepth = limits.MAX_DEPTH ?? JSON_SHAPE_LIMITS.MAX_DEPTH
  const maxKeys = limits.MAX_KEYS ?? JSON_SHAPE_LIMITS.MAX_KEYS
  const maxArray = limits.MAX_ARRAY_LENGTH ?? JSON_SHAPE_LIMITS.MAX_ARRAY_LENGTH
  let keyCount = 0

  function walk(node, depth) {
    if (node === null || typeof node !== 'object') return { ok: true }
    if (depth > maxDepth) {
      return { ok: false, error: `JSON nesting exceeds max depth of ${maxDepth}` }
    }
    if (Array.isArray(node)) {
      if (node.length > maxArray) {
        return { ok: false, error: `JSON array exceeds max length of ${maxArray}` }
      }
      for (const item of node) {
        const r = walk(item, depth + 1)
        if (!r.ok) return r
      }
      return { ok: true }
    }
    const keys = Object.keys(node)
    keyCount += keys.length
    if (keyCount > maxKeys) {
      return { ok: false, error: `JSON exceeds max total key count of ${maxKeys}` }
    }
    for (const k of keys) {
      const r = walk(node[k], depth + 1)
      if (!r.ok) return r
    }
    return { ok: true }
  }

  return walk(value, 0)
}

/**
 * Parse a buffered HTTP request body with byte-size and JSON-shape caps.
 *
 * @param {{ body?: unknown }} req
 * @param {{ maxBytes?: number, limits?: typeof JSON_SHAPE_LIMITS }} [options]
 * @returns {{ ok: true, value: object } | { ok: false, status: number, error: string }}
 */
export function parseJsonBody(req, { maxBytes = BODY_MAX_BYTES, limits = JSON_SHAPE_LIMITS } = {}) {
  const raw = req?.body
  if (raw == null || raw === '') return { ok: true, value: {} }

  if (typeof raw === 'object' && !(raw instanceof Buffer)) {
    const shape = assertJsonShape(raw, limits)
    if (!shape.ok) return { ok: false, status: 400, error: shape.error }
    return { ok: true, value: raw }
  }

  const text = typeof raw === 'string' ? raw : Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw)
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    return { ok: false, status: 413, error: 'Request body too large' }
  }

  let value
  try {
    value = JSON.parse(text || '{}')
  } catch (err) {
    return { ok: false, status: 400, error: `Body is not valid JSON: ${err.message}` }
  }

  const shape = assertJsonShape(value, limits)
  if (!shape.ok) return { ok: false, status: 400, error: shape.error }
  return { ok: true, value }
}

/** Strip non-printable ASCII control characters (preserving tabs/newlines). */
export function stripControlChars(input) {
  return typeof input === 'string' ? input.replace(CONTROL_CHARS, '') : ''
}

function isBlockedPrivateIpv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  if (a === 10) return true // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return true // RFC1918
  if (a === 192 && b === 168) return true // RFC1918
  if (a === 169 && b === 254) return true // link-local / cloud metadata
  if (a === 127 || a === 0) return true // loopback / unspecified
  return false
}

/**
 * Validate an outbound HTTPS URL, rejecting credentials and private/metadata literal hosts.
 *
 * @param {string} raw
 * @param {string} [fieldName='url']
 * @returns {{ ok: true, value: string } | { ok: false, error: string }}
 */
export function validateSafeHttpsUrl(raw, fieldName = 'url') {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, error: `${fieldName} must be a non-empty string` }
  }
  if (raw.length > 2048) {
    return { ok: false, error: `${fieldName} exceeds max length of 2048` }
  }
  let u
  try {
    u = new URL(raw)
  } catch {
    return { ok: false, error: `${fieldName} is not a valid URL` }
  }
  if (u.protocol !== 'https:') {
    return { ok: false, error: `${fieldName} must use https://` }
  }
  if (u.username || u.password) {
    return { ok: false, error: `${fieldName} must not include embedded credentials` }
  }
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host === '::1' || host.endsWith('.internal') || isBlockedPrivateIpv4(host)) {
    return { ok: false, error: `${fieldName} host is not allowed` }
  }
  return { ok: true, value: u.toString() }
}
