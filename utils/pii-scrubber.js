/**
 * Standalone PII Scrubber Utility
 *
 * Defense-in-depth redaction for text payloads before logging, analytics,
 * or LLM submission. Detects and masks:
 * - US Social Security Numbers (SSN)
 * - Luhn-validated payment card numbers (13-19 digits)
 * - Email addresses
 * - North American phone numbers
 * - Non-loopback IPv4 addresses
 * - Contextual bank/routing/IBAN numbers
 *
 * Zero external dependencies. Safe for Node.js and modern browser runtimes.
 */

const SSN_PATTERN = /\b(?!(?:0{3}|666|9\d{2}))\d{3}[-\s]\d{2}[-\s]\d{4}\b/g
const CARD_CANDIDATE_PATTERN = /\b(?:\d[ -]*?){13,19}\b/g
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g
const PHONE_PATTERN = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g
const IPV4_PATTERN =
  /\b(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\.(?:25[0-5]|2[0-4]\d|[01]?\d\d?)\b/g
const BANK_CONTEXT_KEYWORDS =
  /\b(?:account|routing|iban|aba|swift|bic|bank\s*(?:account|number|no))\b/i
const BANK_NUMBER_PATTERN = /\b\d{8,17}\b/g

const SAFE_IPS = new Set([
  '0.0.0.0',
  '127.0.0.1',
  '255.255.255.255',
  '255.255.255.0',
])

function luhnCheck(raw) {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 13 || digits.length > 19) return false
  let sum = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10)
    if (alt) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alt = !alt
  }
  return sum % 10 === 0
}

/**
 * Redact common PII categories from a string and return redaction counts.
 *
 * @param {string} text
 * @returns {{ text: string, redactions: Record<string, number>, hadPII: boolean }}
 */
export function scrubPII(text) {
  if (!text || typeof text !== 'string') {
    return { text: text || '', redactions: {}, hadPII: false }
  }

  const redactions = {}
  let result = text

  function replaceAndCount(pattern, tag, validator) {
    pattern.lastIndex = 0
    result = result.replace(pattern, (match) => {
      if (validator && !validator(match)) return match
      redactions[tag] = (redactions[tag] || 0) + 1
      return `[REDACTED-${tag}]`
    })
  }

  replaceAndCount(SSN_PATTERN, 'SSN')
  replaceAndCount(CARD_CANDIDATE_PATTERN, 'CARD', (m) => {
    const d = m.replace(/\D/g, '')
    return d.length >= 13 && d.length <= 19 && luhnCheck(m)
  })
  replaceAndCount(EMAIL_PATTERN, 'EMAIL')
  replaceAndCount(PHONE_PATTERN, 'PHONE')
  replaceAndCount(IPV4_PATTERN, 'IP', (m) => !SAFE_IPS.has(m))
  if (BANK_CONTEXT_KEYWORDS.test(text)) {
    replaceAndCount(BANK_NUMBER_PATTERN, 'BANK')
  }

  const total = Object.values(redactions).reduce((a, b) => a + b, 0)
  return { text: result, redactions, hadPII: total > 0 }
}
