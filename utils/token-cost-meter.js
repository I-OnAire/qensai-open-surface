/**
 * Standalone Multi-Provider LLM Token Cost Meter & Run Cost Receipt Builder
 *
 * Pure functions with zero external dependencies and no database side effects.
 * Computes exact per-provider token costs and formats consumer-facing cost
 * receipts conforming to `schemas/run-cost-receipt.schema.json`.
 */

/**
 * Compute token cost from a provider response.
 *
 * @param {string} provider
 * @param {string} model
 * @param {{ input: number, output: number }} tokens
 * @param {{ cost_per_input_token: number, cost_per_output_token: number }} rates
 */
export function computeTokenCost(provider, model, tokens, rates) {
  const inputTokens = Number(tokens?.input) || 0
  const outputTokens = Number(tokens?.output) || 0
  const inputCost = inputTokens * (Number(rates?.cost_per_input_token) || 0)
  const outputCost = outputTokens * (Number(rates?.cost_per_output_token) || 0)

  return {
    provider,
    model,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    input_cost: Math.round(inputCost * 1e8) / 1e8,
    output_cost: Math.round(outputCost * 1e8) / 1e8,
    total_cost: Math.round((inputCost + outputCost) * 1e8) / 1e8,
  }
}

/**
 * Format a USD cost value cleanly for UI and receipt display.
 *
 * @param {number} cost
 * @returns {string}
 */
export function formatCost(cost) {
  if (!cost || cost <= 0) return '$0.00'
  if (cost < 0.01) return `$${cost.toFixed(4)}`
  if (cost < 1) return `$${cost.toFixed(3)}`
  return `$${cost.toFixed(2)}`
}

/**
 * Generate a normalized `qensai.run-cost-receipt/v1` receipt from aggregated run costs.
 *
 * @param {object} runCost
 * @param {{ daily_remaining: number, monthly_remaining: number } | null} [budgetStatus]
 */
export function generateRunCostReceipt(runCost, budgetStatus = null) {
  const lines = []

  if (runCost.breakdown?.providers) {
    for (const [provider, data] of Object.entries(runCost.breakdown.providers)) {
      const label = `${provider.charAt(0).toUpperCase()}${provider.slice(1)} (${data.model})`
      lines.push({
        label,
        tokens: `${Number(data.input_tokens).toLocaleString('en-US')} in / ${Number(data.output_tokens).toLocaleString('en-US')} out`,
        cost: formatCost(data.cost),
      })
    }
  }

  if (runCost.breakdown?.gpu) {
    lines.push({
      label: `GPU (${runCost.breakdown.gpu.endpoint_id})`,
      tokens: `${Number(runCost.breakdown.gpu.duration_seconds).toFixed(1)}s compute`,
      cost: formatCost(runCost.breakdown.gpu.cost),
    })
  }

  return {
    schema_version: 'qensai.run-cost-receipt/v1',
    run_id: runCost.run_id,
    total_cost: runCost.total_cost,
    display: formatCost(runCost.total_cost),
    breakdown_lines: lines,
    budget_impact: {
      daily_after: budgetStatus ? Math.round((budgetStatus.daily_remaining - runCost.total_cost) * 1e6) / 1e6 : -1,
      monthly_after: budgetStatus ? Math.round((budgetStatus.monthly_remaining - runCost.total_cost) * 1e6) / 1e6 : -1,
    },
    timestamp: runCost.created_at || new Date().toISOString(),
  }
}
