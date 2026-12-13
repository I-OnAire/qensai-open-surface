#!/usr/bin/env node
/**
 * Standalone Polyglot File-Header Provenance Linter CLI
 *
 * Walks a directory tree and checks source/documentation files for canonical
 * single-line metadata headers:
 *   - JS/TS/CSS: `/** Field: value *\/`
 *   - MD/HTML:   `<!-- Field: value -->`
 *   - PY/SH:     `# Field: value`
 *
 * Usage:
 *   node tools/file-header-linter.mjs --root ./src --json
 *
 * Zero external dependencies (Node.js >= 20).
 */

import fs from 'node:fs'
import path from 'node:path'

const DEFAULT_IGNORE = new Set([
  'node_modules', '.git', 'dist', 'build', '.next', '.vercel', 'coverage', '__pycache__',
])

const COMMENT_FORMATS = {
  '.js': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.mjs': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.cjs': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.ts': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.tsx': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.jsx': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.css': /^\/\*\*\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*\*\/$/,
  '.md': /^<!--\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*-->$/,
  '.html': /^<!--\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*-->$/,
  '.py': /^#\s*([A-Za-z][A-Za-z0-9 _-]{1,30}):\s*(.+?)\s*$/,
}

export const REQUIRED_FIELDS = Object.freeze(['File', 'Purpose', 'Owner'])

/**
 * Parse canonical per-line metadata headers from the top of a file.
 *
 * @param {string} content
 * @param {string} ext - lowercase extension including leading dot
 * @returns {Record<string, string>}
 */
export function parseCanonicalHeader(content, ext) {
  const regex = COMMENT_FORMATS[ext.toLowerCase()]
  if (!regex) return {}

  const lines = String(content || '').split(/\r?\n/).slice(0, 20)
  const fields = {}

  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#!')) continue
    const match = regex.exec(line)
    if (!match) {
      if (Object.keys(fields).length > 0) break
      continue
    }
    fields[match[1].trim()] = match[2].trim()
  }

  return fields
}

/**
 * Scan a directory recursively and report canonical header coverage.
 *
 * @param {string} rootDir
 * @param {{ requiredFields?: readonly string[] }} [options]
 */
export function scanDirectoryHeaders(rootDir, { requiredFields = REQUIRED_FIELDS } = {}) {
  const results = []

  function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (DEFAULT_IGNORE.has(entry.name)) continue
      const fullPath = path.join(current, entry.name)
      if (entry.isDirectory()) {
        walk(fullPath)
        continue
      }
      const ext = path.extname(entry.name).toLowerCase()
      if (!Object.hasOwn(COMMENT_FORMATS, ext)) continue

      const content = fs.readFileSync(fullPath, 'utf8')
      const headers = parseCanonicalHeader(content, ext)
      const missing = requiredFields.filter((f) => !headers[f])
      results.push({
        file: path.relative(rootDir, fullPath).replace(/\\/g, '/'),
        complete: missing.length === 0,
        missing,
        headers,
      })
    }
  }

  walk(rootDir)

  const completeCount = results.filter((r) => r.complete).length
  return {
    root: path.resolve(rootDir),
    total_scanned: results.length,
    complete: completeCount,
    incomplete: results.length - completeCount,
    files: results,
  }
}

// CLI entrypoint
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('file-header-linter.mjs')) {
  const args = process.argv.slice(2)
  const rootIdx = args.indexOf('--root')
  const rootDir = rootIdx !== -1 && args[rootIdx + 1] ? args[rootIdx + 1] : process.cwd()
  const asJson = args.includes('--json')

  const report = scanDirectoryHeaders(rootDir)
  if (asJson) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(`Scanned ${report.total_scanned} files under ${report.root}: ${report.complete} complete, ${report.incomplete} incomplete.`)
  }
}
