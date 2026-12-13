#!/usr/bin/env node
/**
 * 1-Command Interactive Showcase for @qensai/open-surface
 *
 * Run: npm run demo
 * Zero external dependencies — executes end-to-end across all core modules.
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { scrubPII } from '../utils/pii-scrubber.js'
import { generateTraceparent, appendTraceSqlComment } from '../utils/trace-context.js'
import { precheckBlenderScript, readReviewerAnswer } from '../utils/blender-script-precheck.js'
import { profileTabularRows, recommendChart } from '../utils/bi-auto-profiler.js'
import { sanitizeSpecForCloud } from '../utils/cloud-sync-sanitizer.js'
import { matchBankRowsToBills } from '../utils/cashflow-bill-matcher.js'
import { computeTokenCost, formatCost } from '../utils/token-cost-meter.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

console.log('\n=== QenSAi Open Surface — End-to-End Demo ===\n')

// 1. Edge Hygiene: PII Scrubber + W3C Trace Context
const traceparent = generateTraceparent()
const scrubbed = scrubPII('Send Q4 report to jane.doe@example.com or call 555-867-5309 (from 10.20.30.40)')
console.log('1) PII Scrubber & W3C Trace Context')
console.log('   traceparent :', traceparent)
console.log('   scrubbed    :', scrubbed.text)
console.log('   redactions  :', JSON.stringify(scrubbed.redactions))
console.log('   sql comment :', appendTraceSqlComment('SELECT 1;', traceparent))

// 2. AI Code Safety: Blender Python Script Precheck + Fail-Closed Reviewer
const riskyScript = 'import bpy\nimport subprocess\nsubprocess.run(["whoami"])\n'
const findings = precheckBlenderScript(riskyScript)
const review = readReviewerAnswer('{"verdict": "NOT SAFE", "concerns": ["line 2: imports subprocess"]}')
console.log('\n2) Blender Python Script Safety Precheck')
console.log('   findings    :', findings.length, 'flagged ->', findings[0]?.reason)
console.log('   review      :', review.verdict, '|', review.concerns[0])

// 3. Enterprise BI: Auto-Profiler + Chart Recommender + Cloud-Sync Privacy Boundary
const sampleRows = [
  { month_date: '2026-10-01', revenue: 42000, region: 'North' },
  { month_date: '2026-11-01', revenue: 49500, region: 'South' },
  { month_date: '2026-12-01', revenue: 56200, region: 'West' },
]
const profile = profileTabularRows('QuarterlyRevenue', sampleRows)
const chart = recommendChart(profile)
const cloudSafe = sanitizeSpecForCloud({
  name: 'QuarterlyRevenue',
  _data: sampleRows,
  tables: [{ ...profile, columns: profile.columns.map((c) => ({ ...c, sampleValues: ['SECRET'], topValues: [{ value: 'SECRET', count: 3 }] })) }],
})
console.log('\n3) BI Auto-Profiler, Chart Mapper & Privacy Sanitizer')
console.log('   recommended :', `${chart.chartType} (${chart.xAxis} -> ${chart.yAxis})`)
console.log('   cloud-safe  :', `_data stripped=${!('_data' in cloudSafe)}, sampleValues=${JSON.stringify(cloudSafe.tables[0].columns[0].sampleValues)}`)

// 4. Cashflow Reconciliation: Bank-to-Bill Matcher
const matches = matchBankRowsToBills(
  [{ id: 'b1', name: 'Cloud Hosting', payee: 'DigitalOcean', amount_due: 48.0, due_date: '2026-12-05' }],
  [{ id: 't1', date: '2026-12-06', amount: -48.0, payee: 'DIGITALOCEAN.COM', transaction_type: 'debit' }],
)
console.log('\n4) Cashflow Bank-to-Bill Reconciliation')
console.log('   matched     :', `${matches[0].billName} <-> txn ${matches[0].txnId} (${matches[0].strength}, diff=${matches[0].dateDiff}d)`)

// 5. LLM Token Cost Metering + Tri-State Proof Pack Summary
const cost = computeTokenCost('example', 'reasoning-v2', { input: 2000, output: 500 }, {
  cost_per_input_token: 0.000003,
  cost_per_output_token: 0.000015,
})
const proofPack = JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas/examples/proof-pack.example.json'), 'utf8'))
const states = Object.entries(proofPack.claims).map(([k, v]) => `${k}=${v.state}`).join(', ')
console.log('\n5) Token Cost Metering & Tri-State Proof Pack')
console.log('   run cost    :', formatCost(cost.total_cost), `(${cost.input_tokens} in / ${cost.output_tokens} out)`)
console.log('   claims      :', states)
console.log('\nExplore live interactive demos:')
console.log('   Prompt Forge (Start Here) : https://qensai.dev/?page=start-here')
console.log('   Engineering Proof         : https://qensai.dev/showcase/engineering-proof-walkthrough.html')
console.log('   Research & Blog           : https://bots.qensai.dev/research | https://bots.qensai.dev/blog')
console.log('\n=== Demo Complete ===\n')
