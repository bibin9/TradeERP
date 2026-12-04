/* Turn a report run (runSpec) into table columns and rows: plain records, one level of groups,
   several levels with subtotals (summary or detailed), or the month-wise view. Shared by the
   report builder and the Sales Reports screen, and used for the Excel export. */
import { cellValue, fmtCell, type Col, type Row } from '../components/DataTable'
import { isNumeric, monthLabel, type BuilderOut } from './builder'
import type { BuilderSpec } from '../lib/types'
import { round2 } from '../lib/util'
import { writeSheet, type XRow } from '../lib/xlsx'

export type TableKind = 'records' | 'groups' | 'levels' | 'pivot'
export interface OutTable { kind: TableKind; cols: Col[]; rows: Row[]; bold: (r: Row) => boolean; clickable: (r: Row) => boolean }

const isRecord = (r: Row) => !r._kind || r._kind === 'row' || r._kind === 'leaf'
const sumRecords = (key: string) => (rows: Row[]) => round2(rows.filter(isRecord).reduce((s, r) => s + (Number(r[key]) || 0), 0))

export function outTable(out: BuilderOut, spec: BuilderSpec): OutTable {
  const sumKeys = new Set(out.sumFields.map(f => f.key))
  if (out.pivot) {
    const p = out.pivot
    const cols: Col[] = [
      { key: 'name', label: p.by?.label ?? 'Sales' },
      ...p.months.map(m => ({ key: m, label: monthLabel(m), type: p.measure.type, total: true }) as Col),
      { key: 'total', label: 'Total', type: p.measure.type, total: true },
    ]
    if (p.trend) cols.push(
      { key: 'avg', label: 'Monthly average', type: p.measure.type, total: true },
      { key: 'change', label: 'Change on last month', type: p.measure.type, total: true },
      { key: 'changePct', label: 'Change %', type: 'pct' },
      { key: 'trend', label: 'Trend' })
    return { kind: 'pivot', cols, rows: p.rows as Row[], bold: () => false, clickable: () => false }
  }
  if (out.flat) {
    const detail = !!spec.detail
    const num = out.fields.filter(f => isNumeric(f.type) && f.type !== 'pct')
    if (!detail) {
      const cols: Col[] = [
        ...out.levels.map((f, i) => ({ key: `_g${i}`, label: f.label }) as Col),
        { key: 'count', label: 'Lines', type: 'num', total: true, totalFn: sumRecords('count') },
        ...num.filter(f => sumKeys.has(f.key)).map(f => ({ key: f.key, label: f.label, type: f.type, total: true, totalFn: sumRecords(f.key) }) as Col),
      ]
      return { kind: 'levels', cols, rows: out.flat as Row[], bold: r => r._kind === 'sub', clickable: () => false }
    }
    const cols: Col[] = [
      { key: '_label', label: 'Group', value: r => (r._kind === 'row' ? '' : String(r._label ?? '')),
        render: r => r._kind === 'row' ? null : <span style={{ paddingLeft: (r._level ?? 0) * 14, fontWeight: 600 }}>{r._label}</span> },
      ...out.fields.filter(f => !out.levels.some(l => l.key === f.key)).map(f => {
        const s = isNumeric(f.type) && f.type !== 'pct' && sumKeys.has(f.key)
        const col: Col = { key: f.key, label: f.label, type: f.type, total: s, totalFn: s ? sumRecords(f.key) : undefined,
          value: (r: Row) => (r._kind === 'head' || (r._kind === 'sub' && !s) ? '' : r[f.key]) }
        col.render = r => (r._kind === 'head' || (r._kind === 'sub' && !s) ? null : fmtCell(col, r[f.key]))
        return col
      }),
    ]
    return { kind: 'levels', cols, rows: out.flat as Row[], bold: r => r._kind === 'sub' || r._kind === 'head', clickable: r => r._kind === 'row' }
  }
  if (out.groups && out.levels[0]) {
    const g = out.levels[0]
    const cols: Col[] = [{ key: 'group', label: g.label }, { key: 'count', label: 'Lines', type: 'num', total: true },
      ...out.fields.filter(f => f.key !== g.key && isNumeric(f.type) && f.type !== 'pct' && sumKeys.has(f.key)).map(f => ({ key: f.key, label: f.label, type: f.type, total: true }) as Col)]
    return { kind: 'groups', cols, rows: out.groups.map(x => ({ _id: x.name, group: x.name, count: x.count, ...x.sums })), bold: () => false, clickable: () => true }
  }
  const cols: Col[] = out.fields.map(f => ({ key: f.key, label: f.label, type: f.type, total: isNumeric(f.type) && f.type !== 'pct' && sumKeys.has(f.key) }))
  return { kind: 'records', cols, rows: out.rows.map(r => ({ ...r, _id: String(r._id) })), bold: () => false, clickable: () => true }
}

/** The table as an .xlsx workbook: title lines, header, rows (subtotals bold) and a totals row. */
export function tableXlsx(name: string, title: string[], t: OutTable): Uint8Array {
  const cols = t.cols.filter(c => !c.noCsv)
  const val = (c: Col, r: Row) => {
    const v = cellValue(c, r)
    if (v == null || v === '') return ''
    if (c.type === 'pct' && typeof v === 'number') return round2(v * 100)
    if (c.type && c.type !== 'text' && c.type !== 'date' && typeof v === 'number') return round2(v)
    return String(v)
  }
  const rows: XRow[] = t.rows.map(r => ({ cells: cols.map(c => val(c, r)), bold: t.bold(r) }))
  const hasTotals = cols.some(c => c.total)
  const footer = hasTotals ? cols.map((c, i) => c.total ? (c.totalFn ? c.totalFn(t.rows) : round2(t.rows.reduce((s, r) => s + (Number(cellValue(c, r)) || 0), 0))) : i === 0 ? 'Total' : '') : undefined
  return writeSheet(name, title, cols.map(c => c.label + (c.type === 'aed' ? ' (AED)' : c.type === 'pct' ? ' %' : '')), rows, footer)
}
