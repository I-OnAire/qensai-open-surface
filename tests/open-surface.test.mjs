import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { scrubPII } from '../utils/pii-scrubber.js'
import {
  generateTraceparent,
  parseTraceparent,
  createChildSpan,
  formatTraceSqlComment,
  appendTraceSqlComment,
} from '../utils/trace-context.js'
import { getAzurePowerBIConfig } from '../utils/azure-powerbi-auth.js'
import {
  assertJsonShape,
  parseJsonBody,
  validateSafeHttpsUrl,
} from '../utils/json-shape-guard.js'
import { computeTokenCost, formatCost, generateRunCostReceipt } from '../utils/token-cost-meter.js'
import { precheckBlenderScript, readReviewerAnswer } from '../utils/blender-script-precheck.js'
import { sanitizeSpecForCloud } from '../utils/cloud-sync-sanitizer.js'
import { profileTabularRows, recommendChart } from '../utils/bi-auto-profiler.js'
import { matchBankRowsToBills } from '../utils/cashflow-bill-matcher.js'
import { parseCanonicalHeader } from '../tools/file-header-linter.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

test('all JSON schemas and read-only examples parse cleanly with expected schema_version', () => {
  const pairs = [
    ['proof-pack', 'qensai.proof-pack/v1'],
    ['health-drift-receipt', 'qensai.health-drift-receipt/v1'],
    ['relay-envelope', 'qensai.relay-envelope/v1'],
    ['response-table', 'qensai.response-table/v1'],
    ['spoc-topic-catalog', 'qensai.spoc-topic-catalog/v1'],
    ['run-cost-receipt', 'qensai.run-cost-receipt/v1'],
    ['learning-loop', 'qensai.learning-loop/v1'],
    ['media-clip-lineage', 'qensai.media-clip-lineage/v1'],
  ]

  for (const [name, expectedVersion] of pairs) {
    const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', `${name}.schema.json`), 'utf8'))
    const example = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', 'examples', `${name}.example.json`), 'utf8'))
    assert.equal(schema.properties.schema_version.const, expectedVersion)
    assert.equal(example.schema_version, expectedVersion)
  }
})

test('pii-scrubber redacts sensitive values and preserves safe loopback IPs', () => {
  const res = scrubPII('Email alice@example.com, phone 555-867-5309, host 127.0.0.1, remote 10.20.30.40')
  assert.equal(res.hadPII, true)
  assert.equal(res.redactions.EMAIL, 1)
  assert.equal(res.redactions.PHONE, 1)
  assert.equal(res.redactions.IP, 1)
  assert.ok(res.text.includes('127.0.0.1'))
  assert.ok(res.text.includes('[REDACTED-EMAIL]'))
  assert.ok(res.text.includes('[REDACTED-IP]'))
})

test('trace-context propagates traceId across child spans and rejects SQL injection in comments', () => {
  const rootTp = generateTraceparent()
  const parsed = parseTraceparent(rootTp)
  assert.ok(parsed)

  const child = createChildSpan(rootTp, { serviceName: 'relay-desk' })
  assert.equal(child.traceId, parsed.traceId)
  assert.equal(child.parentSpanId, parsed.parentId)

  assert.equal(formatTraceSqlComment("00-bad'; DROP TABLE users;--"), '')
  assert.equal(appendTraceSqlComment('SELECT 1;', rootTp), `SELECT 1 /* traceparent='${rootTp}' */;`)
})

test('json-shape-guard blocks deep nesting, oversized payloads, and SSRF hosts', () => {
  let nested = { a: 1 }
  for (let i = 0; i < 40; i++) nested = { next: nested }
  assert.equal(assertJsonShape(nested).ok, false)

  const big = parseJsonBody({ body: 'x'.repeat(200) }, { maxBytes: 100 })
  assert.equal(big.ok, false)
  assert.equal(big.status, 413)

  assert.equal(validateSafeHttpsUrl('https://169.254.169.254/latest/meta-data').ok, false)
  assert.equal(validateSafeHttpsUrl('https://10.0.0.5/internal').ok, false)
  assert.equal(validateSafeHttpsUrl('http://example.com').ok, false)
  assert.equal(validateSafeHttpsUrl('https://api.example.com/v1/health').ok, true)
})

test('token-cost-meter computes deterministic costs and builds run-cost receipts', () => {
  const cost = computeTokenCost('example', 'reasoning-v2', { input: 2000, output: 500 }, {
    cost_per_input_token: 0.000003,
    cost_per_output_token: 0.000015,
  })
  assert.equal(cost.total_cost, 0.0135)
  assert.equal(formatCost(0.0042), '$0.0042')
  assert.equal(formatCost(0.0142), '$0.014')
  assert.equal(formatCost(1.5), '$1.50')

  const receipt = generateRunCostReceipt(
    {
      run_id: '8f2a4c10-9b7e-4d3a-a12f-6c8e0b5d1a99',
      total_cost: 0.0135,
      breakdown: {
        providers: {
          example: { model: 'reasoning-v2', input_tokens: 2000, output_tokens: 500, cost: 0.0135 },
        },
      },
      created_at: '2026-12-13T18:00:00.000Z',
    },
    { daily_remaining: 10, monthly_remaining: 100 },
  )
  assert.equal(receipt.schema_version, 'qensai.run-cost-receipt/v1')
  assert.equal(receipt.budget_impact.daily_after, 9.9865)
})

test('blender-script-precheck flags unsafe imports/calls and fails closed on ambiguous reviews', () => {
  const safeFindings = precheckBlenderScript('import bpy\nimport math\nbpy.ops.mesh.primitive_cube_add()\n')
  assert.equal(safeFindings.length, 0)

  const unsafeFindings = precheckBlenderScript('import subprocess\nsubprocess.run(["whoami"])\neval("1+1")\n')
  assert.ok(unsafeFindings.length >= 2)

  assert.equal(readReviewerAnswer('{"verdict": "SAFE", "concerns": []}').verdict, 'SAFE')
  assert.equal(readReviewerAnswer('{"verdict": "SAFE", "concerns": ["line 2: network call"]}').verdict, 'NOT SAFE')
  assert.equal(readReviewerAnswer('Looks good to me!').verdict, 'NOT SAFE')
})

test('cloud-sync-sanitizer strips literal cell values without mutating the local spec', () => {
  const localSpec = {
    name: 'QuarterlySales',
    _data: [{ customer: 'Acme', amount: 99000 }],
    tables: [
      {
        name: 'Orders',
        columns: [
          {
            name: 'Customer',
            dataType: 'string',
            sampleValues: ['Acme', 'Globex'],
            topValues: [{ value: 'Acme', count: 42 }],
            stats: { min: 100, max: 99000 },
            dateRange: { min: '2026-01-01', max: '2026-12-01' },
          },
        ],
      },
    ],
    reconciliations: [{ before: { rows: 120, orderLineTotal: 540000 }, after: { rows: 120, orderLineTotal: 540000 } }],
  }

  const cloud = sanitizeSpecForCloud(localSpec)
  assert.equal('_data' in cloud, false)
  assert.deepEqual(cloud.tables[0].columns[0].sampleValues, [])
  assert.equal('topValues' in cloud.tables[0].columns[0], false)
  assert.equal('stats' in cloud.tables[0].columns[0], false)
  assert.equal('dateRange' in cloud.tables[0].columns[0], false)
  assert.equal('orderLineTotal' in cloud.reconciliations[0].before, false)
  assert.equal(cloud.reconciliations[0].before.rows, 120)
  // Local copy untouched
  assert.equal(localSpec.tables[0].columns[0].sampleValues.length, 2)
})

test('file-header-linter parses canonical per-line headers across JS and Markdown', () => {
  const jsHeaders = parseCanonicalHeader(
    '/** File: src/app.js */\n/** Purpose: App entry */\n/** Owner: Core */\nconsole.log(1)\n',
    '.js',
  )
  assert.equal(jsHeaders.File, 'src/app.js')
  assert.equal(jsHeaders.Owner, 'Core')

  const mdHeaders = parseCanonicalHeader('<!-- File: README.md -->\n<!-- Purpose: Overview -->\n# Title\n', '.md')
  assert.equal(mdHeaders.Purpose, 'Overview')
})

test('azure-powerbi-auth reads null defaults cleanly when env vars are unset', () => {
  const cfg = getAzurePowerBIConfig({})
  assert.equal(cfg.tenantId, null)
  assert.equal(cfg.clientId, null)
})

test('bi-auto-profiler infers column types/roles and recommends appropriate charts', () => {
  const profile = profileTabularRows('MonthlyRevenue', [
    { month_date: '2026-01-01', revenue: 12000, region: 'North' },
    { month_date: '2026-02-01', revenue: 15400, region: 'South' },
  ])
  assert.equal(profile.rowCount, 2)
  assert.equal(profile.columns.find((c) => c.name === 'month_date')?.role, 'date')
  assert.equal(profile.columns.find((c) => c.name === 'revenue')?.role, 'measure')

  const chart = recommendChart(profile)
  assert.equal(chart.chartType, 'line')
  assert.equal(chart.xAxis, 'month_date')
  assert.equal(chart.yAxis, 'revenue')
})

test('cashflow-bill-matcher pairs bank debits to bills with one-to-one dedup', () => {
  const bills = [
    { id: 'b1', name: 'Cloud Hosting', payee: 'DigitalOcean', amount_due: 48.0, due_date: '2026-12-05' },
    { id: 'b2', name: 'Fiber Internet', payee: 'Sonic', amount_due: 79.99, due_date: '2026-12-10' },
  ]
  const txns = [
    { id: 't1', date: '2026-12-06', amount: -48.0, payee: 'DIGITALOCEAN.COM', transaction_type: 'debit' },
    { id: 't2', date: '2026-12-11', amount: -82.5, payee: 'SONIC FIBER', transaction_type: 'debit' },
  ]
  const matches = matchBankRowsToBills(bills, txns)
  assert.equal(matches.length, 2)
  assert.equal(matches[0].billId, 'b1')
  assert.equal(matches[0].strength, 'strong')
  assert.equal(matches[1].billId, 'b2')
  assert.equal(matches[1].strength, 'check')
})
