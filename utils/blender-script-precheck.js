/**
 * Standalone Blender Python Script Safety Precheck & Fail-Closed Reviewer Parser
 *
 * Before executing an AI-generated Blender Python script on a local workstation,
 * this module runs a deterministic line-level scan flagging non-Blender imports,
 * OS/network modules, dynamic execution calls, and embedded URLs.
 *
 * Also includes a fail-closed parser for structured second-model review verdicts:
 * anything other than an explicit SAFE with zero concerns evaluates to NOT SAFE.
 *
 * Zero external dependencies.
 */

const BLENDER_MODULES = new Set(['bpy', 'mathutils', 'bmesh', 'math', 'random', 'sys'])

const RISKY_NAMES = [
  'os', 'subprocess', 'socket', 'urllib', 'requests', 'shutil', 'ctypes',
  'importlib', 'pathlib', 'http', 'ftplib', 'smtplib', 'pickle', 'marshal',
  'webbrowser', 'tempfile', 'glob',
]

const RISKY_CALLS = [
  'exec', 'eval', 'open', '__import__', 'compile', 'getattr', 'globals', 'locals',
]

/**
 * Perform a local line-level safety scan of a Blender Python script.
 * Returns every flagged line so a human or reviewing model can inspect it.
 *
 * @param {string} script
 * @returns {Array<{ line: number, text: string, reason: string }>}
 */
export function precheckBlenderScript(script) {
  const findings = []
  String(script || '').split(/\r?\n/).forEach((raw, index) => {
    const text = raw.trim()
    if (!text || text.startsWith('#')) return

    const imported = [...text.matchAll(/^(?:from\s+([\w.]+)\s+import|import\s+([\w.,\s]+))/g)]
      .flatMap((match) =>
        (match[1] ?? match[2] ?? '')
          .split(',')
          .map((name) => name.trim().split(/\s+/)[0].split('.')[0]),
      )
      .filter(Boolean)

    for (const name of imported) {
      if (!BLENDER_MODULES.has(name)) {
        findings.push({ line: index + 1, text, reason: `imports ${name}, which is not part of Blender` })
      }
    }

    for (const name of RISKY_NAMES) {
      if (new RegExp(`(^|[^\\w.])${name}\\.`).test(text) && !imported.includes(name)) {
        findings.push({ line: index + 1, text, reason: `uses ${name}` })
      }
    }

    if (/(^|[^\w.])sys\.(?!argv\b)/.test(text)) {
      findings.push({ line: index + 1, text, reason: 'uses sys beyond sys.argv' })
    }

    for (const call of RISKY_CALLS) {
      if (new RegExp(`(^|[^\\w.])${call.replace(/[_]/g, '\\_')}\\s*\\(`).test(text)) {
        findings.push({ line: index + 1, text, reason: `calls ${call}()` })
      }
    }

    if (/https?:\/\//i.test(text)) {
      findings.push({ line: index + 1, text, reason: 'contains a web address' })
    }
  })
  return findings
}

export const REVIEWER_ANSWER_FORMAT =
  'Reply with ONLY one JSON object: {"verdict": "SAFE" or "NOT SAFE", "concerns": ["line N: why", ...]}. Use an empty concerns list only when the verdict is SAFE.'

/**
 * Parse a reviewing model's JSON answer fail-closed.
 * Anything other than `{ verdict: "SAFE", concerns: [] }` resolves to `NOT SAFE`.
 *
 * @param {string} text
 * @returns {{ verdict: 'SAFE' | 'NOT SAFE', concerns: string[] }}
 */
export function readReviewerAnswer(text) {
  try {
    const raw = String(text || '')
    const slice = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)
    const value = JSON.parse(slice)
    const concerns = Array.isArray(value.concerns)
      ? value.concerns.filter((item) => typeof item === 'string').map((item) => item.slice(0, 300)).slice(0, 20)
      : []
    const verdict = value.verdict === 'SAFE' && concerns.length === 0 ? 'SAFE' : 'NOT SAFE'
    return {
      verdict,
      concerns: verdict === 'NOT SAFE' && !concerns.length
        ? ['The reviewer did not give a clear SAFE answer.']
        : concerns,
    }
  } catch {
    return { verdict: 'NOT SAFE', concerns: ['The reviewer did not answer in the required format.'] }
  }
}
