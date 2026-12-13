/**
 * Standalone BI Cloud-Sync Privacy Boundary Sanitizer
 *
 * Enforces the rule: a cloud-synced BI schema payload may describe the SHAPE of
 * client data (table names, column names, inferred types, row counts), but MUST
 * NOT carry any field that can reproduce a literal client cell value.
 *
 * Stripped fields:
 * - `_data` (raw row arrays)
 * - `sampleValues` (emptied to `[]` so the structure stays valid without leaking cells)
 * - `topValues` (most-frequent verbatim values + counts)
 * - `stats` (min/max expose literal outlier cells such as largest invoice or salary)
 * - `dateRange` (min/max expose literal client dates)
 * - `reconciliations[].before/after.orderLineTotal` (row-derived financial totals)
 *
 * Pure — never mutates the caller's local copy. Zero external dependencies.
 */

export const CLIENT_VALUE_BEARING_FIELDS = Object.freeze([
  '_data',
  'sampleValues',
  'topValues',
  'stats',
  'dateRange',
])

function sanitizeColumn(column) {
  const {
    sampleValues: _samples,
    topValues: _top,
    stats: _stats,
    dateRange: _dateRange,
    ...structural
  } = column
  return { ...structural, sampleValues: [] }
}

function sanitizeTable(table) {
  return {
    ...table,
    columns: Array.isArray(table.columns) ? table.columns.map(sanitizeColumn) : table.columns,
  }
}

function withoutTotal(side) {
  const { orderLineTotal: _total, ...counts } = side
  return counts
}

function sanitizeReconciliation(record) {
  return {
    ...record,
    ...(record.before ? { before: withoutTotal(record.before) } : {}),
    ...(record.after ? { after: withoutTotal(record.after) } : {}),
  }
}

/**
 * Strip every client-value-bearing field from a BI ModelSpec before cloud persistence.
 *
 * @template T
 * @param {T} spec
 * @returns {T}
 */
export function sanitizeSpecForCloud(spec) {
  if (!spec || typeof spec !== 'object') return spec
  const { _data: _raw, ...rest } = spec
  return {
    ...rest,
    tables: Array.isArray(rest.tables) ? rest.tables.map(sanitizeTable) : rest.tables,
    ...(Array.isArray(rest.reconciliations)
      ? { reconciliations: rest.reconciliations.map(sanitizeReconciliation) }
      : {}),
  }
}
