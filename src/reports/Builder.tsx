import { ss } from '../lib/tenants'
import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, Download, Search, FileSpreadsheet, Mail, Plus, Printer, Save, Trash2, X, Wand2 } from 'lucide-react'
import { useApp } from '../lib/store'
import type { ModuleId } from '../lib/types'
import { DataTable, toCsv, type Col, type Sort } from '../components/DataTable'
import { Btn, EmptyState, Modal, PageHeader, Section } from '../components/ui'
import { downloadText, fmtAED, fmtAEDShort, fmtQty, today, uid, cx } from '../lib/util'
import { chartAnim } from '../lib/motion'
import { BUILDER_KEY as KEY, LIBRARY, MONTHS, reportsInGroup, SOURCES, builderLink, isNumeric, runSpec, sourceById, type BuilderSpec, type Cond, type LibEntry, type Op } from './builder'
import { outTable, tableXlsx } from './outTable'
import { downloadBytes } from '../lib/xlsx'
import { REPORT_GROUPS } from '../lib/transactions'

const PIE = ['#0f766e', '#2a9d8f', '#5eb8ad', '#1e3a5f', '#8aa1bd', '#e9a23b', '#c2410c', '#7c3aed', '#64748b', '#99e0d6']
const OPS: { op: Op; label: string }[] = [{ op: '=', label: 'is' }, { op: '!=', label: 'is not' }, { op: 'contains', label: 'contains' }, { op: '>', label: '>' }, { op: '>=', label: '≥' }, { op: '<', label: '<' }, { op: '<=', label: '≤' }]
const blank = (source = 'sales-invoices'): BuilderSpec => ({ id: '', name: '', source, columns: sourceById(source)!.defaults, conds: [], groupBy: '', chart: 'none', sort: null })

function initial(): BuilderSpec {
  try { const s = ss.get(KEY); if (s) { const p = JSON.parse(s) as BuilderSpec; if (sourceById(p.source)) return p } } catch { /* ignore */ }
  return blank()
}

export function ReportBuilder() {
  const app = useApp()
  const { idx, can, available, openDrawer, toast, act, user, navigate } = app
  const sources = SOURCES.filter(s => available(s.module) && can(s.module, 'view'))
  const [spec, setSpecRaw] = useState<BuilderSpec>(() => { const s = initial(); return sources.some(x => x.id === s.source) ? s : blank(sources[0]?.id) })
  const setSpec = (fn: (s: BuilderSpec) => BuilderSpec) => setSpecRaw(s => { const n = fn(s); try { ss.set(KEY, JSON.stringify(n)) } catch { /* ignore */ } return n })
  const [saving, setSaving] = useState(false)
  useEffect(() => { const h = () => setSpecRaw(initial()); window.addEventListener('qanat-builder', h); return () => window.removeEventListener('qanat-builder', h) }, [])
  const src = sourceById(spec.source)
  const out = useMemo(() => (src ? runSpec(idx, spec) : null), [idx, spec, src])
  if (!src || !out) return <EmptyState art="lock" title="No data you can report on">Your role cannot view any of the report sources.</EmptyState>
  const fmap = new Map(src.fields.map(f => [f.key, f]))
  const saved = (idx.data.customReports ?? [])
  const gField = fmap.get(spec.groupBy)
  const firstNum = out.fields.find(f => isNumeric(f.type) && f.type !== 'pct')
  const measure = firstNum ? firstNum.label : 'Count'
  const chartData = out.groups ? out.groups.slice(0, spec.chart === 'line' ? 60 : 12).map(g => ({ name: g.name, value: firstNum ? g.sums[firstNum.key] : g.count })) : []
  if (spec.chart === 'line') chartData.sort((a, b) => a.name.localeCompare(b.name))
  const fmtV = (v: number) => firstNum?.type === 'aed' ? fmtAEDShort(v) : fmtQty(v)

  const table = outTable(out, spec)
  const tableCols: Col[] = table.cols
  const tableRows = table.rows
  const groupRows = out.groups ?? []
  const [sort, setSort] = [spec.sort as Sort, (s: Sort) => setSpec(x => ({ ...x, sort: s }))]
  const numCols = out.fields.filter(f => isNumeric(f.type) && f.type !== 'pct')
  const groupable = src.fields.filter(f => !isNumeric(f.type) || f.type === 'num')
  const years = [...new Set(out.rows.map(r => Number(String(r[src.dateField ?? ''] ?? '').slice(0, 4))).filter(Boolean))].sort()

  const setSource = (id: string) => setSpec(() => ({ ...blank(id), from: spec.from, to: spec.to }))
  const toggleCol = (k: string, on: boolean) => setSpec(s => ({ ...s, columns: on ? [...s.columns, k] : s.columns.filter(c => c !== k) }))
  const moveCol = (k: string, d: -1 | 1) => setSpec(s => { const a = [...s.columns]; const i = a.indexOf(k); const j = i + d; if (j < 0 || j >= a.length) return s; [a[i], a[j]] = [a[j], a[i]]; return { ...s, columns: a } })
  const setCond = (i: number, patch: Partial<Cond>) => setSpec(s => ({ ...s, conds: s.conds.map((c, k) => k === i ? { ...c, ...patch } : c) }))
  const title = spec.name || (spec.id ? 'Saved report' : `${src.label} report`)
  const fileName = (spec.name || src.label).replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
  const exportCsv = () => { downloadText(`${fileName}-${today()}.csv`, toCsv(tableCols, tableRows)); toast('ok', `Exported ${tableRows.length} rows to CSV. It opens in Excel.`) }
  const subtitle = `${src.label}${spec.from || spec.to ? ` · ${spec.from ?? '…'} to ${spec.to ?? '…'}` : ''}${spec.conds.length ? ' · ' + spec.conds.map(c => `${fmap.get(c.field)?.label} ${OPS.find(o => o.op === c.op)?.label} ${c.value}`).join(', ') : ''}`
  const exportXlsx = () => { downloadBytes(`${fileName}-${today()}.xlsx`, tableXlsx(title, [`${idx.data.company.legalName} · ${title}`, subtitle, `Printed ${today()} · Values in AED`], table)); toast('ok', `Exported ${tableRows.length} rows to Excel.`) }
  const setPivot = (patch: Partial<NonNullable<BuilderSpec['pivot']>> | null) => setSpec(s => ({ ...s, pivot: patch === null ? null : { by: '', measure: numCols[0]?.key ?? '', ...(s.pivot ?? {}), ...patch } }))
  const email = () => {
    const lines = [`${title} (${src.label}), ${today()}`, `${out.rows.length} records.`, ...Object.entries(out.totals).map(([k, v]) => `${fmap.get(k)?.label}: ${fmap.get(k)?.type === 'aed' ? fmtAED(v) : fmtQty(v)}`), '', 'The CSV export is attached separately.']
    location.href = `mailto:?subject=${encodeURIComponent(`${title} · ${idx.data.company.name}`)}&body=${encodeURIComponent(lines.join('\n'))}`
  }
  const save = (name: string, asNew: boolean) => {
    const id = !asNew && spec.id ? spec.id : uid('rep')
    const n: BuilderSpec = { ...spec, id, name, createdBy: spec.createdBy ?? user.id, createdAt: spec.createdAt ?? new Date().toISOString() }
    if (act(d => { d.customReports = [...(d.customReports ?? []).filter(r => r.id !== id), n] }, `Saved “${name}”. Everyone in the company can open it from All reports.`)) setSpec(() => n)
    setSaving(false)
  }
  const drill = (g: string) => setSpec(s => ({ ...s, groupBy: '', chart: 'none', conds: [...s.conds, { field: s.groupBy, op: '=', value: g === '(blank)' ? '' : g }] }))

  return (
    <div className="report builder">
      <PageHeader title={title}
        crumbs={<><button className="link" onClick={() => navigate({ module: 'reports', page: 'library' })}>All reports</button> <span aria-hidden>›</span> Report builder</>}
        subtitle={<span className="muted">Pick what to report on, the columns, filters and grouping. Save it to share with the company.</span>}
        actions={<>
          <Btn icon={<Plus size={16} />} onClick={() => setSpec(() => blank(spec.source))} data-testid="rb-new">New</Btn>
          <Btn icon={<Save size={16} />} variant="primary" onClick={() => setSaving(true)} data-testid="rb-save">Save</Btn>
          <Btn perm={['reports', 'export']} icon={<FileSpreadsheet size={16} />} onClick={exportXlsx} disabled={!tableRows.length} data-testid="rb-xlsx">Export to Excel</Btn>
          <Btn perm={['reports', 'export']} icon={<Download size={16} />} onClick={exportCsv} disabled={!tableRows.length} data-testid="rb-csv">CSV</Btn>
          <Btn perm={['reports', 'export']} icon={<Printer size={16} />} onClick={() => window.print()}>Print / PDF</Btn>
          <Btn icon={<Mail size={16} />} onClick={email} data-testid="rb-email">Email</Btn>
        </>} />
      <div className="print-header">
        <div className="print-brand">{idx.data.company.legalName} · TRN {idx.data.company.trn} · prepared in PROfix</div>
        <h1>{title}</h1>
        <div>{subtitle}</div>
        <div>Printed {new Date().toLocaleString('en-GB')} · {tableRows.length} rows · Values in AED</div>
      </div>

      <div className="rb">
        <aside className="rb-side card" aria-label="Report settings">
          <label className="field"><span className="field-label">Report on</span>
            <select value={spec.source} onChange={e => setSource(e.target.value)} data-testid="rb-source">
              {sources.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select></label>
          {saved.length > 0 && <label className="field"><span className="field-label">Open a saved report</span>
            <select value={spec.id} onChange={e => { const r = saved.find(x => x.id === e.target.value); if (r) setSpec(() => r) }} data-testid="rb-open">
              <option value="">Choose…</option>{saved.filter(r => sources.some(s => s.id === r.source)).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select></label>}
          {src.dateField && <div className="rb-dates">
            <label className="field"><span className="field-label">From</span><input type="date" value={spec.from ?? ''} onChange={e => setSpec(s => ({ ...s, from: e.target.value || undefined }))} data-testid="rb-from" /></label>
            <label className="field"><span className="field-label">To</span><input type="date" value={spec.to ?? ''} onChange={e => setSpec(s => ({ ...s, to: e.target.value || undefined }))} data-testid="rb-to" /></label>
          </div>}

          <div className="rb-block">
            <div className="rb-head"><b>Filters</b><button className="link small" onClick={() => setSpec(s => ({ ...s, conds: [...s.conds, { field: src.fields[0].key, op: '=', value: '' }] }))} data-testid="rb-add-filter"><Plus size={13} /> Add</button></div>
            {!spec.conds.length && <p className="small muted">No filters. Every record is included.</p>}
            {spec.conds.map((c, i) => (
              <div key={i} className="rb-cond">
                <select value={c.field} onChange={e => setCond(i, { field: e.target.value })} aria-label="Field" data-testid={`rb-cond-field-${i}`}>{src.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
                <select value={c.op} onChange={e => setCond(i, { op: e.target.value as Op })} aria-label="Condition" data-testid={`rb-cond-op-${i}`}>{OPS.map(o => <option key={o.op} value={o.op}>{o.label}</option>)}</select>
                <CondValue rows={out.rows} spec={spec} cond={c} type={fmap.get(c.field)?.type} onChange={v => setCond(i, { value: v })} testId={`rb-cond-value-${i}`} />
                <button className="icon-btn" aria-label="Remove filter" onClick={() => setSpec(s => ({ ...s, conds: s.conds.filter((_, k) => k !== i) }))}><X size={14} /></button>
              </div>
            ))}
          </div>

          <div className="rb-two">
            <label className="field"><span className="field-label">Group by</span>
              <select value={spec.groupBy} onChange={e => setSpec(s => ({ ...s, groupBy: e.target.value, chart: e.target.value ? (s.chart === 'none' ? (e.target.value === 'month' ? 'line' : 'bar') : s.chart) : 'none' }))} data-testid="rb-group">
                <option value="">No grouping</option>{groupable.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
              </select></label>
            <label className="field"><span className="field-label">Chart</span>
              <select value={spec.chart} disabled={!spec.groupBy} onChange={e => setSpec(s => ({ ...s, chart: e.target.value as BuilderSpec['chart'] }))} data-testid="rb-chart">
                <option value="none">None</option><option value="bar">Bar</option><option value="line">Line</option><option value="pie">Pie</option>
              </select></label>
          </div>

          {spec.groupBy && <div className="rb-block" data-testid="rb-levels">
            <div className="rb-head"><b>Then group by</b><button className="link small" onClick={() => setSpec(s => ({ ...s, thenBy: [...(s.thenBy ?? []), groupable.find(f => f.key !== s.groupBy && !(s.thenBy ?? []).includes(f.key))?.key ?? ''] }))} data-testid="rb-add-level"><Plus size={13} /> Add level</button></div>
            {!(spec.thenBy ?? []).length && <p className="small muted">One level. Add more to get subtotals inside each group.</p>}
            {(spec.thenBy ?? []).map((k, i) => (
              <div key={i} className="rb-cond">
                <select value={k} onChange={e => setSpec(s => ({ ...s, thenBy: (s.thenBy ?? []).map((x, j) => j === i ? e.target.value : x) }))} aria-label={`Level ${i + 2}`} data-testid={`rb-level-${i}`}>{groupable.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
                <button className="icon-btn" aria-label="Remove level" onClick={() => setSpec(s => ({ ...s, thenBy: (s.thenBy ?? []).filter((_, j) => j !== i) }))}><X size={14} /></button>
              </div>))}
            <div className="sr-layout" role="radiogroup" aria-label="Layout">
              <label className="check"><input type="radio" name="rb-layout" checked={!spec.detail} onChange={() => setSpec(s => ({ ...s, detail: false }))} data-testid="rb-summary" /> Summary</label>
              <label className="check"><input type="radio" name="rb-layout" checked={!!spec.detail} onChange={() => setSpec(s => ({ ...s, detail: true }))} data-testid="rb-detailed" /> Detailed</label>
            </div>
          </div>}

          <div className="rb-block">
            <div className="rb-head"><b>Order by</b></div>
            <div className="rb-cond">
              <select value={spec.sort?.key ?? ''} onChange={e => setSpec(s => ({ ...s, sort: e.target.value ? { key: e.target.value, dir: s.sort?.dir ?? 'asc' } : null, sort2: e.target.value ? s.sort2 : null }))} aria-label="Order by" data-testid="rb-sort1">
                <option value="">As entered</option>{src.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
              <select value={spec.sort?.dir ?? 'asc'} disabled={!spec.sort} onChange={e => setSpec(s => ({ ...s, sort: s.sort ? { ...s.sort, dir: e.target.value as 'asc' | 'desc' } : null }))} aria-label="Direction"><option value="asc">A to Z, low first</option><option value="desc">Z to A, high first</option></select>
            </div>
            {spec.sort && <div className="rb-cond">
              <select value={spec.sort2?.key ?? ''} onChange={e => setSpec(s => ({ ...s, sort2: e.target.value ? { key: e.target.value, dir: s.sort2?.dir ?? 'asc' } : null }))} aria-label="Then order by" data-testid="rb-sort2">
                <option value="">Then by…</option>{src.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select>
              <select value={spec.sort2?.dir ?? 'asc'} disabled={!spec.sort2} onChange={e => setSpec(s => ({ ...s, sort2: s.sort2 ? { ...s.sort2, dir: e.target.value as 'asc' | 'desc' } : null }))} aria-label="Then direction"><option value="asc">Low first</option><option value="desc">High first</option></select>
            </div>}
          </div>

          {numCols.length > 0 && <div className="rb-block" data-testid="rb-footer">
            <div className="rb-head"><b>Footer sum</b><span className="small muted">{spec.sumCols?.length ? `${spec.sumCols.length} of ${numCols.length}` : 'All'}</span></div>
            <ul className="rb-cols">{numCols.map(f => {
              const on = !spec.sumCols?.length || spec.sumCols.includes(f.key)
              return <li key={f.key}><label className="check"><input type="checkbox" checked={on} onChange={() => setSpec(s => { const cur = s.sumCols?.length ? s.sumCols : numCols.map(x => x.key); const n = on ? cur.filter(k => k !== f.key) : [...cur, f.key]; return { ...s, sumCols: n.length === numCols.length ? [] : n.length ? n : [f.key] } })} data-testid={`rb-sum-${f.key}`} /> {f.label}</label></li>
            })}</ul>
          </div>}

          {src.dateField && numCols.length > 0 && <div className="rb-block" data-testid="rb-monthwise">
            <div className="rb-head"><label className="check"><input type="checkbox" checked={!!spec.pivot} onChange={e => setPivot(e.target.checked ? {} : null)} data-testid="rb-pivot" /> <b>Month wise</b></label></div>
            {spec.pivot && <>
              <div className="rb-two">
                <label className="field"><span className="field-label">Rows</span>
                  <select value={spec.pivot.by} onChange={e => setPivot({ by: e.target.value })} data-testid="rb-pivot-by"><option value="">All sales</option>{groupable.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
                <label className="field"><span className="field-label">Value</span>
                  <select value={spec.pivot.measure} onChange={e => setPivot({ measure: e.target.value })} data-testid="rb-pivot-measure">{numCols.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label>
              </div>
              <div className="rb-two">
                <label className="field"><span className="field-label">From year</span>
                  <select value={spec.pivot.fromYear ?? ''} onChange={e => setPivot({ fromYear: Number(e.target.value) || undefined })} data-testid="rb-pivot-from"><option value="">Any</option>{years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
                <label className="field"><span className="field-label">To year</span>
                  <select value={spec.pivot.toYear ?? ''} onChange={e => setPivot({ toYear: Number(e.target.value) || undefined })} data-testid="rb-pivot-to"><option value="">Any</option>{years.map(y => <option key={y} value={y}>{y}</option>)}</select></label>
              </div>
              <div className="rb-months" aria-label="Months">{MONTHS.map((m, i) => {
                const on = !spec.pivot!.months?.length || spec.pivot!.months.includes(i + 1)
                return <label key={m} className="check"><input type="checkbox" checked={on} onChange={() => { const cur = spec.pivot!.months?.length ? spec.pivot!.months : MONTHS.map((_, j) => j + 1); const n = on ? cur.filter(x => x !== i + 1) : [...cur, i + 1].sort((a, b) => a - b); setPivot({ months: n.length === 12 ? [] : n }) }} data-testid={`rb-month-${i + 1}`} /> {m}</label>
              })}</div>
              <label className="check"><input type="checkbox" checked={!!spec.pivot.trend} onChange={e => setPivot({ trend: e.target.checked })} data-testid="rb-trend" /> Show trend (average, change on last month)</label>
            </>}
          </div>}

          <div className="rb-block">
            <div className="rb-head"><b>Columns</b><span className="small muted">{spec.columns.length} shown</span></div>
            <ul className="rb-cols">
              {spec.columns.map(k => fmap.get(k)).filter(Boolean).map((f, i, a) => (
                <li key={f!.key} className="on">
                  <label className="check"><input type="checkbox" checked onChange={() => toggleCol(f!.key, false)} data-testid={`rb-col-${f!.key}`} /> {f!.label}</label>
                  <span className="rb-move"><button className="icon-btn" disabled={i === 0} aria-label={`Move ${f!.label} up`} onClick={() => moveCol(f!.key, -1)}>↑</button><button className="icon-btn" disabled={i === a.length - 1} aria-label={`Move ${f!.label} down`} onClick={() => moveCol(f!.key, 1)}>↓</button></span>
                </li>))}
              {src.fields.filter(f => !spec.columns.includes(f.key)).map(f => (
                <li key={f.key}><label className="check"><input type="checkbox" checked={false} onChange={() => toggleCol(f.key, true)} data-testid={`rb-col-${f.key}`} /> {f.label}</label></li>))}
            </ul>
          </div>
        </aside>

        <section className="rb-main">
          <div className="chips" aria-label="Applied filters">
            <span className="chip">{src.label}</span>
            {(spec.from || spec.to) && <span className="chip">{spec.from ?? '…'} – {spec.to ?? '…'}<button aria-label="Clear dates" onClick={() => setSpec(s => ({ ...s, from: undefined, to: undefined }))}><X size={13} /></button></span>}
            {spec.conds.filter(c => c.value !== '' || c.op === '=' || c.op === '!=').map((c, i) => <span key={i} className="chip chip-teal">{fmap.get(c.field)?.label} {OPS.find(o => o.op === c.op)?.label} {c.value || '(blank)'}</span>)}
            {gField && <span className="chip">Grouped by {out.levels.map(l => l.label).join(' › ')}{spec.detail ? ', detailed' : ''}</span>}
            {out.pivot && <span className="chip">Month wise{out.pivot.by ? ` by ${out.pivot.by.label}` : ''}, {out.pivot.measure.label}</span>}
            <span className="chips-count" data-testid="rb-count">{out.rows.length} {out.rows.length === 1 ? 'record' : 'records'}{gField ? ` in ${groupRows.length} groups` : ''}</span>
          </div>
          {gField && !out.pivot && spec.chart !== 'none' && chartData.length > 0 && (
            <div className="card chart-card" data-testid="rb-chartcard">
              <div className="card-head"><h3>{measure} by {gField.label.toLowerCase()}</h3><span className="muted small">{spec.chart === 'line' ? '' : 'Click to drill into a group'}</span></div>
              <ResponsiveContainer width="100%" height={220}>
                {spec.chart === 'pie' ? (
                  <PieChart><Tooltip formatter={v => fmtV(Number(v))} />
                    <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} isAnimationActive={chartAnim()} onClick={(d: { name?: string }) => drill(String(d.name))} label={(p: { name?: string }) => String(p.name ?? '').slice(0, 18)}>
                      {chartData.map((d, i) => <Cell key={d.name} fill={PIE[i % PIE.length]} cursor="pointer" />)}
                    </Pie></PieChart>
                ) : spec.chart === 'line' ? (
                  <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}><CartesianGrid vertical={false} stroke="#e6eaf0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} /><YAxis tickFormatter={fmtV} width={70} tick={{ fontSize: 12 }} /><Tooltip formatter={v => fmtV(Number(v))} />
                    <Line dataKey="value" stroke="#0f766e" strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={chartAnim()} /></LineChart>
                ) : (
                  <BarChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: 4 }}><CartesianGrid vertical={false} stroke="#e6eaf0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} tickFormatter={(v: string) => v.length > 14 ? v.slice(0, 13) + '…' : v} /><YAxis tickFormatter={fmtV} width={70} tick={{ fontSize: 12 }} /><Tooltip formatter={v => fmtV(Number(v))} cursor={{ fill: '#f0f4f8' }} />
                    <Bar dataKey="value" fill="#0f766e" radius={[4, 4, 0, 0]} maxBarSize={56} cursor="pointer" isAnimationActive={chartAnim()} onClick={(d: { name?: string }) => drill(String(d.name))} /></BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
          <div className="card table-card" data-testid="rb-table">
            <DataTable cols={tableCols} rows={tableRows} sort={table.kind === 'levels' ? null : sort} onSort={table.kind === 'levels' ? undefined : setSort} caption={title}
              highlight={table.bold}
              onRowClick={table.kind === 'groups' ? r => drill(String(r.group)) : table.kind === 'pivot' ? undefined : r => { if (table.clickable(r) && r._open) openDrawer(r._open) }}
              empty={spec.columns.length ? 'No records match. Loosen a filter or widen the dates.' : 'Tick at least one column.'} />
          </div>
          {table.kind === 'groups' && <p className="small muted">Click a group to see its records.</p>}
        </section>
      </div>
      {saving && <SaveModal initial={spec.name} existing={!!spec.id} onClose={() => setSaving(false)} onSave={save} />}
    </div>
  )
}

function CondValue({ rows, spec, cond, type, onChange, testId }: { rows: Record<string, unknown>[]; spec: BuilderSpec; cond: Cond; type?: string; onChange: (v: string) => void; testId: string }) {
  void spec
  if (type === 'date') return <input type="date" value={cond.value} onChange={e => onChange(e.target.value)} aria-label="Value" data-testid={testId} />
  if (type && type !== 'text') return <input type="number" value={cond.value} onChange={e => onChange(e.target.value)} aria-label="Value" data-testid={testId} />
  const opts = [...new Set(rows.map(r => String(r[cond.field] ?? '')).filter(Boolean))].sort().slice(0, 200)
  const id = `dl-${testId}`
  return <><input list={id} value={cond.value} onChange={e => onChange(e.target.value)} aria-label="Value" placeholder="Value" data-testid={testId} /><datalist id={id}>{opts.map(o => <option key={o} value={o} />)}</datalist></>
}

function SaveModal({ initial, existing, onClose, onSave }: { initial: string; existing: boolean; onClose: () => void; onSave: (n: string, asNew: boolean) => void }) {
  const [name, setName] = useState(initial)
  return (
    <Modal title="Save report" onClose={onClose} actions={<><Btn onClick={onClose}>Cancel</Btn>
      {existing && <Btn disabled={!name.trim()} onClick={() => onSave(name.trim(), true)}>Save as new</Btn>}
      <Btn variant="primary" disabled={!name.trim()} onClick={() => onSave(name.trim(), false)} data-testid="rb-save-confirm">{existing ? 'Update' : 'Save'}</Btn></>}>
      <p className="muted">Saves the source, columns, filters, dates, grouping levels, layout, order, footer sums, month-wise settings and chart. Everyone in the company can open it from All reports.</p>
      <label className="field"><span className="field-label">Report name</span>
        <input autoFocus value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Overdue invoices by customer" data-testid="rb-name" onKeyDown={e => { if (e.key === 'Enter' && name.trim()) onSave(name.trim(), false) }} /></label>
    </Modal>
  )
}

/** Every standard report, grouped like ERPNext's report list, plus the company's saved reports. */
export function ReportLibrary() {
  const { idx, can, available, navigate, act, user, allPagesOf } = useApp()
  const [q, setQ] = useState('')
  const [more, setMore] = useState<string[]>([])
  const saved = idx.data.customReports ?? []
  const ok = (m: ModuleId) => available(m) && can(m, 'view')
  const pageOk = (m: ModuleId, p: string) => ok(m) || m === 'reports' ? allPagesOf(m).some(x => x.id === p) : false
  const openEntry = (e: LibEntry) => {
    const t = e.target
    if ('page' in t) navigate({ module: t.page[0], page: t.page[1] })
    else if ('preset' in t) builderLink({ ...t.preset, name: e.name })
  }
  const match = (e: LibEntry) => !q || `${e.name} ${e.erp ?? ''} ${e.what}`.toLowerCase().includes(q.toLowerCase())
  const total = LIBRARY.reduce((s, a) => s + a.reports.length, 0)
  const ready = LIBRARY.reduce((s, a) => s + a.reports.filter(r => !('later' in r.target)).length, 0)
  return (
    <div className="report library">
      <PageHeader title="All reports" subtitle={<span className="muted">{ready} of {total} standard reports ready, by area. Anything not here can be built in the report builder.</span>}
        actions={<><input className="lib-search" placeholder="Find a report…" value={q} onChange={e => setQ(e.target.value)} aria-label="Find a report" data-testid="lib-search" />
          <Btn variant="primary" icon={<Wand2 size={16} />} onClick={() => builderLink({ source: 'sales-invoices', columns: sourceById('sales-invoices')!.defaults, conds: [], groupBy: '', chart: 'none' })} data-testid="lib-builder">Report builder</Btn></>} />
      {saved.length > 0 && (
        <section className="card lib-area">
          <h3><BookOpen size={16} /> Saved reports</h3>
          <ul className="lib-list">
            {saved.filter(r => ok(sourceById(r.source)?.module ?? 'reports') && (!q || r.name.toLowerCase().includes(q.toLowerCase()))).map(r => (
              <li key={r.id}><button className="lib-item" onClick={() => builderLink(r)} data-testid={`lib-saved-${r.name}`}><b>{r.name}</b><span className="small muted">{sourceById(r.source)?.label} · by {idx.data.users.find(u => u.id === r.createdBy)?.name ?? 'someone'}</span></button>
                {(r.createdBy === user.id || user.roleId === 'owner') && <button className="icon-btn" aria-label={`Delete ${r.name}`} onClick={() => act(d => { d.customReports = (d.customReports ?? []).filter(x => x.id !== r.id) }, `Deleted “${r.name}”.`)}><Trash2 size={14} /></button>}</li>))}
          </ul>
        </section>
      )}
      <div className="lib-grid">
        {LIBRARY.filter(a => ok(a.module)).map(a => {
          const all = a.reports.filter(match)
          if (!all.length) return null
          const folded = !q && all.length > MAIN_REPORTS + 1 && !more.includes(a.area)
          const list = folded ? all.slice(0, MAIN_REPORTS) : all
          return (
            <section key={a.area} className="card lib-area" data-testid={`lib-area-${a.module}`}>
              <h3>{a.area} <span className="small muted">{a.reports.filter(r => !('later' in r.target)).length} ready</span></h3>
              <ul className="lib-list">
                {list.map(e => {
                  const later = 'later' in e.target ? e.target.later : ''
                  const blocked = 'page' in e.target && !pageOk(e.target.page[0], e.target.page[1])
                  return (
                    <li key={e.name}>
                      <button className={cx('lib-item', (later || blocked) && 'off')} disabled={!!later || blocked} onClick={() => openEntry(e)} data-testid={`lib-${e.name}`}>
                        <b>{e.name}</b><span className="small muted">{e.what}{e.erp && e.erp !== e.name ? ` ERPNext: ${e.erp}.` : ''}</span>
                      </button>
                      {later ? <span className="tag">{later}</span> : blocked ? <span className="tag">Off</span> : 'preset' in e.target ? <span className="tag tag-teal">Builder</span> : <Download size={0} aria-hidden />}
                    </li>)
                })}
              </ul>
              {!q && all.length > MAIN_REPORTS + 1 && <button className="link small lib-more" onClick={() => setMore(m => m.includes(a.area) ? m.filter(x => x !== a.area) : [...m, a.area])} aria-expanded={!folded} data-testid={`lib-more-${a.module}`}>
                {folded ? <><ChevronDown size={14} /> More reports ({all.length - MAIN_REPORTS})</> : <><ChevronUp size={14} /> Fewer</>}</button>}
            </section>
          )
        })}
      </div>
    </div>
  )
}

/** How many reports each area or group shows before "More". */
const MAIN_REPORTS = 6

/** Reports › Sales reports (or Purchase, Inventory…): the group's main reports first, the rest under More, like the Transactions groups. */
export function ReportGroupPage({ group }: { group: string }) {
  const { can, available, navigate, allPagesOf } = useApp()
  const [q, setQ] = useState('')
  const [all, setAll] = useState(false)
  const g = REPORT_GROUPS.find(x => x.id === group)
  const ok = (m: ModuleId) => available(m) && can(m, 'view')
  const pageOk = (m: ModuleId, p: string) => ok(m) || m === 'reports' ? allPagesOf(m).some(x => x.id === p) : false
  const s = q.trim().toLowerCase()
  const list = reportsInGroup(group).filter(e => ok(e.module) && !('later' in e.target) && !('page' in e.target && !pageOk(e.target.page[0], e.target.page[1])))
    .filter(e => !s || `${e.name} ${e.erp ?? ''} ${e.what}`.toLowerCase().includes(s))
  const folded = !s && !all && list.length > MAIN_REPORTS + 1
  const shown = folded ? list.slice(0, MAIN_REPORTS) : list
  const open = (e: LibEntry) => { const t = e.target; if ('page' in t) navigate({ module: t.page[0], page: t.page[1] }); else if ('preset' in t) builderLink({ ...t.preset, name: e.name }) }
  const card = (e: LibEntry) => (
    <div key={e.name} className="ms-card card" data-testid={`rg-${e.name}`}>
      <button className="ms-open" onClick={() => open(e)} data-testid={`rg-open-${e.name}`}><b>{e.name}</b><ArrowRight size={14} aria-hidden /></button>
      <p className="small muted">{e.what}</p>
    </div>)
  const title = g ? (g.id === 'dashboards' ? 'Dashboards' : `${g.label} reports`) : 'Reports'
  return (
    <div className="ws-page" data-testid="report-group">
      <PageHeader title={title}
        subtitle={<span className="muted">The main reports first. Click More for the rest, or search. Anything not here can be built in the report builder.</span>}
        actions={<Btn icon={<Wand2 size={16} />} onClick={() => navigate({ module: 'reports', page: 'builder' })}>Report builder</Btn>} />
      <div className="toolbar slim"><label className="list-search tx-search"><Search size={15} aria-hidden /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a report…" aria-label="Find a report" data-testid="rg-search" /></label>
        <span className="chips-count">{list.length} reports</span></div>
      {list.length === 0 ? <EmptyState title="No report matches">Try another word, or open All reports.</EmptyState> : <>
        <Section title={folded ? 'Main reports' : title}><div className="ms-grid tx-grid">{shown.map(card)}</div></Section>
        {list.length > MAIN_REPORTS + 1 && !s && <div className="rg-more"><Btn icon={all ? <ChevronUp size={16} /> : <ChevronDown size={16} />} onClick={() => setAll(x => !x)} data-testid="rg-more">{all ? 'Show only the main reports' : `More reports (${list.length - MAIN_REPORTS})`}</Btn></div>}
      </>}
    </div>
  )
}
