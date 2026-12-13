/**
 * Standalone Tabular Auto-Profiler & BI Chart Recommendation Engine
 *
 * Profiles in-memory tabular rows (`Array<Record<string, unknown>>`) to infer:
 * - Column data types (`integer`, `number`, `money`, `date`, `boolean`, `string`)
 * - Semantic roles (`key`, `date`, `measure`, `dimension`)
 * - Null rate and distinct cardinality
 *
 * Also recommends an appropriate BI visualization (`line`, `bar`, `scatter`,
 * `kpi-card`, `table`) from the inferred schema shape — without leaking raw
 * rows or requiring external dependencies.
 */

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2})?)?/
const MONEY_RE = /^-?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})$/
const INT_RE = /^-?\d+$/
const NUM_RE = /^-?\d+(?:\.\d+)?$/
const KEY_NAME_RE = /(?:^id$|_id$|Id$|uuid$|guid$|key$)/

function classifyValue(val) {
  if (val === null || val === undefined || val === '') return 'null'
  if (typeof val === 'boolean') return 'boolean'
  if (typeof val === 'number') return Number.isInteger(val) ? 'integer' : 'number'
  const s = String(val).trim()
  if (!s) return 'null'
  if (s === 'true' || s === 'false') return 'boolean'
  if (ISO_DATE_RE.test(s)) return 'date'
  if (s.includes('$') && MONEY_RE.test(s)) return 'money'
  if (INT_RE.test(s)) return 'integer'
  if (NUM_RE.test(s)) return 'number'
  return 'string'
}

/**
 * Profile an array of row objects into a structural table schema.
 *
 * @param {string} tableName
 * @param {Array<Record<string, unknown>>} rows
 */
export function profileTabularRows(tableName, rows) {
  const safeRows = Array.isArray(rows) ? rows : []
  const rowCount = safeRows.length
  const colNames = [...new Set(safeRows.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : [])))]

  const columns = colNames.map((name) => {
    const counts = { integer: 0, number: 0, money: 0, date: 0, boolean: 0, string: 0, null: 0 }
    const distinct = new Set()

    for (const row of safeRows) {
      const raw = row?.[name]
      const kind = classifyValue(raw)
      counts[kind] += 1
      if (kind !== 'null') distinct.add(String(raw))
    }

    const nonNull = rowCount - counts.null
    let dataType = 'string'
    if (nonNull > 0) {
      if (counts.date === nonNull) dataType = 'date'
      else if (counts.boolean === nonNull) dataType = 'boolean'
      else if (counts.money > 0 && counts.money + counts.number + counts.integer === nonNull) dataType = 'money'
      else if (counts.integer === nonNull) dataType = 'integer'
      else if (counts.integer + counts.number === nonNull) dataType = 'number'
    }

    const isNumeric = dataType === 'integer' || dataType === 'number' || dataType === 'money'
    const isUnique = nonNull > 0 && distinct.size === nonNull
    let role = 'dimension'
    if (dataType === 'date') role = 'date'
    else if (KEY_NAME_RE.test(name) && isUnique) role = 'key'
    else if (isNumeric) role = 'measure'

    return {
      name,
      dataType,
      role,
      nullCount: counts.null,
      nullRate: rowCount > 0 ? Math.round((counts.null / rowCount) * 1000) / 1000 : 0,
      distinctCount: distinct.size,
      sampleValues: [],
    }
  })

  return { name: tableName, rowCount, columns }
}

/**
 * Recommend a BI chart type from a profiled table schema.
 *
 * @param {{ rowCount: number, columns: Array<{ name: string, role: string, distinctCount: number }> }} profile
 * @returns {{ chartType: 'kpi-card' | 'line' | 'bar' | 'scatter' | 'table', xAxis: string | null, yAxis: string | null, reason: string }}
 */
export function recommendChart(profile) {
  const cols = profile?.columns || []
  const dates = cols.filter((c) => c.role === 'date')
  const measures = cols.filter((c) => c.role === 'measure')
  const dims = cols.filter((c) => c.role === 'dimension')

  if (profile.rowCount === 1 && measures.length >= 1) {
    return { chartType: 'kpi-card', xAxis: null, yAxis: measures[0].name, reason: 'Single-row aggregate measure fits a KPI card.' }
  }
  if (dates.length >= 1 && measures.length >= 1) {
    return { chartType: 'line', xAxis: dates[0].name, yAxis: measures[0].name, reason: 'Time column + numeric measure maps cleanly to a trend line.' }
  }
  if (dims.length >= 1 && measures.length >= 1 && dims[0].distinctCount <= 20) {
    return { chartType: 'bar', xAxis: dims[0].name, yAxis: measures[0].name, reason: 'Low-cardinality category + numeric measure fits a bar chart.' }
  }
  if (measures.length >= 2) {
    return { chartType: 'scatter', xAxis: measures[0].name, yAxis: measures[1].name, reason: 'Two continuous measures fit a correlation scatter plot.' }
  }
  return { chartType: 'table', xAxis: null, yAxis: null, reason: 'Default structured table view for high-cardinality or text-only data.' }
}
