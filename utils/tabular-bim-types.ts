/**
 * Power BI / Tabular Object Model (.bim) Public TypeScript Contracts
 *
 * Clean type definitions and Analysis Services naming helpers for generating
 * Tabular Editor 2 / TMSL-compatible `.bim` semantic models.
 */

/** Tabular Editor 2 safe compatibility level (1550 works broadly across PBI & TE2 builds). */
export const BIM_COMPATIBILITY_LEVEL = 1550

export interface BIMAnnotation {
  name: string
  value: string
}

export interface BIMColumn {
  type?: 'calculatedTableColumn'
  name: string
  dataType: 'int64' | 'double' | 'decimal' | 'dateTime' | 'boolean' | 'string'
  sourceColumn: string
  description?: string
  isNameInferred?: boolean
  isDataTypeInferred?: boolean
  isHidden?: boolean
  formatString?: string
  summarizeBy?: 'none' | 'sum' | 'count' | 'min' | 'max' | 'average'
  annotations?: BIMAnnotation[]
}

export interface BIMMeasure {
  name: string
  expression: string
  formatString?: string
  description?: string
}

export interface BIMPartition {
  name: string
  mode: 'import'
  source: {
    type: 'm' | 'calculated'
    expression: string
  }
}

export interface BIMTable {
  name: string
  description?: string
  columns: BIMColumn[]
  measures?: BIMMeasure[]
  partitions: BIMPartition[]
}

export interface BIMRelationship {
  name: string
  fromTable: string
  fromColumn: string
  fromCardinality: 'one' | 'many'
  toTable: string
  toColumn: string
  toCardinality: 'one' | 'many'
  crossFilteringBehavior: 'oneDirection' | 'bothDirections' | 'automatic'
  isActive: boolean
}

export interface BIMRole {
  name: string
  modelPermission: 'read'
  tablePermissions: Array<{ name: string; filterExpression: string }>
}

export interface BIMModel {
  name: string
  id: string
  description?: string
  compatibilityLevel: number
  model: {
    culture: string
    defaultPowerBIDataSourceVersion: 'powerBI_V3'
    tables: BIMTable[]
    relationships: BIMRelationship[]
    roles?: BIMRole[]
  }
}

/** Map a generic profiler data type to a Tabular Object Model dataType. */
export function mapToBIMDataType(dataType: string): BIMColumn['dataType'] {
  switch (dataType) {
    case 'integer':
      return 'int64'
    case 'number':
      return 'double'
    case 'money':
      return 'decimal'
    case 'date':
    case 'datetime':
      return 'dateTime'
    case 'boolean':
      return 'boolean'
    default:
      return 'string'
  }
}

/** Sanitize a string into a valid Analysis Services database name (strips file extensions & leading punctuation). */
export function toDatabaseName(name: string): string {
  const cleaned = (name || '')
    .replace(/\.(xlsx?|csv|tsv|json|bim|tmsl)$/i, '')
    .replace(/^[^A-Za-z0-9]+/, '')
    .replace(/[\\/:*?"<>|.\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return (cleaned || 'SemanticModel').slice(0, 100)
}
