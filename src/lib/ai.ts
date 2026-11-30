/* Qanat Assist: forecasting, risk scoring, anomaly checks, estimate memory and plain-language questions, chosen
   by industry. Everything here runs on the company's own records inside the browser (moving averages with trend,
   payment-history scoring, statistical outliers, nearest-match search) so the demo works offline; in production
   the "Ask" box and the explanations would call a language model on top of the same functions. */
import type { Data } from './types'
import type { Index } from './engine'
import { balance, invoiceBalance } from './engine'
import { projectSummary } from './projects'
import { industriesOf, type IndustryId } from './industry'
import { addDays, daysBetween, fmtAED, round2, today } from './util'

/* ---------------- demand forecast and reorder ---------------- */
/** Weekly issues for the last 12 weeks, a trend-adjusted forecast for the next 4, and what to order. */
export function demandForecast(d: Data, on = today()) {
  const from = addDays(on, -84)
  const out = d.items.map(it => {
    const weeks = Array(12).fill(0) as number[]
    for (const m of d.movements) if (m.sku === it.sku && m.kind === 'ISSUE' && m.date > from && m.date <= on) weeks[Math.min(11, Math.floor(daysBetween(from, m.date) / 7))] += -m.qty
    const first = weeks.slice(0, 6).reduce((s, x) => s + x, 0) / 6, last = weeks.slice(6).reduce((s, x) => s + x, 0) / 6
    const trend = first ? (last - first) / first : last ? 1 : 0
    const weekly = round2(last * (1 + Math.max(-0.5, Math.min(0.5, trend)) / 2))
    const next4 = Math.ceil(weekly * 4)
    const stock = d.warehouses.reduce((s, w) => s + balance(d, it.sku, w.id), 0)
    const cover = weekly > 0 ? round2(stock / weekly) : Infinity
    const order = Math.max(0, Math.ceil(next4 + it.reorderLevel - stock))
    return { sku: it.sku, name: it.name, weeks, weekly, trend: round2(trend * 100), next4, stock, cover, order, value: round2(order * it.cost) }
  })
  return out.filter(x => x.weeks.some(Boolean)).sort((a, b) => a.cover - b.cover)
}

/* ---------------- late-payment risk ---------------- */
/** Each customer's habit (average days paid after due), open balance and a 0–100 risk score. */
export function paymentRisk(d: Data, on = today()) {
  return d.customers.filter(c => !c.internal).map(c => {
    const invs = d.invoices.filter(i => i.customerId === c.id)
    const lates: number[] = []
    for (const i of invs) {
      const pays = d.payments.filter(p => p.kind === 'receipt' && p.allocations.some(a => a.docId === i.id)).map(p => p.date).sort()
      if (invoiceBalance(i) <= 0.005 && pays.length) lates.push(daysBetween(i.dueDate, pays[pays.length - 1]))
    }
    const open = invs.filter(i => invoiceBalance(i) > 0.005)
    const owed = round2(open.reduce((s, i) => s + invoiceBalance(i), 0))
    const overdue = round2(open.filter(i => i.dueDate < on).reduce((s, i) => s + invoiceBalance(i), 0))
    const avgLate = lates.length ? round2(lates.reduce((s, x) => s + x, 0) / lates.length) : 0
    const oldest = open.length ? Math.max(0, ...open.map(i => daysBetween(i.dueDate, on))) : 0
    const score = Math.round(Math.min(100, Math.max(0, avgLate) * 1.2 + (owed ? overdue / owed * 40 : 0) + Math.min(30, oldest / 3)))
    const why = [avgLate > 5 && `pays ${avgLate} days late on average`, overdue > 0 && `${fmtAED(overdue)} overdue`, oldest > 30 && `oldest ${oldest} days past due`].filter(Boolean) as string[]
    return { id: c.id, name: c.name, invoices: invs.length, avgLate, owed, overdue, score, level: score >= 60 ? 'High' : score >= 30 ? 'Medium' : 'Low', why }
  }).filter(r => r.invoices).sort((a, b) => b.score - a.score)
}

/* ---------------- anomalies ---------------- */
/** Bills far above the supplier's usual amount, likely duplicates, and journals on weekends or round sums. */
export function anomalies(d: Data) {
  const out: { kind: string; ref: string; detail: string; severity: 'High' | 'Medium' }[] = []
  const bySup = new Map<string, number[]>()
  for (const b of d.bills) bySup.set(b.supplierId, [...(bySup.get(b.supplierId) ?? []), b.net])
  for (const b of d.bills) {
    const xs = bySup.get(b.supplierId)!
    if (xs.length >= 4) {
      const mean = xs.reduce((s, x) => s + x, 0) / xs.length, sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length)
      if (sd && (b.net - mean) / sd > 2.5) out.push({ kind: 'Unusual amount', ref: b.no, detail: `${round2(b.net)} against a usual ${round2(mean)} from ${d.suppliers.find(s => s.id === b.supplierId)?.name}`, severity: 'Medium' })
    }
    const twin = d.bills.find(o => o.id < b.id && o.supplierId === b.supplierId && Math.abs(o.net - b.net) < 0.01 && Math.abs(daysBetween(o.date, b.date)) <= 7)
    if (twin) out.push({ kind: 'Possible duplicate', ref: b.no, detail: `Same supplier and amount as ${twin.no} within a week`, severity: 'High' })
  }
  for (const j of d.journals.filter(x => !x.auto)) {
    const wd = new Date(j.date + 'T00:00:00Z').getUTCDay()
    const amt = j.lines.reduce((s, l) => s + l.debit, 0)
    if (wd === 6) out.push({ kind: 'Weekend posting', ref: j.no, detail: `Manual journal on a Saturday: ${j.memo}`, severity: 'Medium' })
    if (amt >= 10000 && amt % 1000 === 0) out.push({ kind: 'Round-sum journal', ref: j.no, detail: `${amt} posted by hand: ${j.memo}`, severity: 'Medium' })
  }
  return out
}

/* ---------------- projects: cost to complete ---------------- */
/** Earned value: progress against cost gives a cost performance index and the estimate at completion. */
export function projectForecast(idx: Index) {
  return (idx.data.projects ?? []).filter(p => p.status === 'Open' && p.budgetCost > 0).map(p => {
    const s = projectSummary(idx, p.id)
    const earned = p.budgetCost * s.progress
    const cpi = s.cost > 0 && earned > 0 ? earned / s.cost : null
    const eac = cpi ? round2(p.budgetCost / cpi) : null
    const overrun = eac ? round2(eac - p.budgetCost) : null
    return { id: p.id, no: p.no, name: p.name, budget: p.budgetCost, spent: s.cost, progress: Math.round(s.progress * 100), cpi: cpi ? round2(cpi) : null, eac, overrun, risk: cpi !== null && cpi < 0.9 ? 'Over budget' : cpi !== null && cpi < 1 ? 'Watch' : 'On track' }
  })
}

/* ---------------- estimate memory ---------------- */
const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9² ]/g, ' ').split(/\s+/).filter(w => w.length > 2))
/** Past BOQ lines most like a new description, with their rates, so an estimator starts from experience. */
export function suggestRates(d: Data, description: string, unit?: string) {
  const want = words(description)
  if (!want.size) return []
  const seen: { est: string; description: string; unit: string; matRate: number; labourHrs: number; crew: string; score: number }[] = []
  for (const e of d.estimates ?? []) for (const l of e.lines) {
    const w = words(l.description); const common = [...want].filter(x => w.has(x)).length
    const score = common / Math.max(want.size, w.size) + (unit && unit === l.unit ? 0.2 : 0)
    if (common) seen.push({ est: `${e.no} rev ${e.rev}`, description: l.description, unit: l.unit, matRate: l.matRate * l.matPer, labourHrs: l.labourHrs, crew: l.crew, score: round2(score) })
  }
  return seen.sort((a, b) => b.score - a.score).slice(0, 3)
}

/* ---------------- ask in plain language ---------------- */
export interface Answer { text: string; go?: { module: string; page: string } }
/** Understands common questions and answers them from the books, pointing to the screen with the detail. */
export function ask(idx: Index, q: string, on = today()): Answer {
  const d = idx.data, s = q.toLowerCase()
  if (/(who|which).*(owe|overdue|late)|overdue|receivable/.test(s)) {
    const r = paymentRisk(d, on).filter(x => x.owed > 0).slice(0, 3)
    return { text: r.length ? `Most at risk: ${r.map(x => `${x.name} owes ${fmtAED(x.owed)}${x.overdue ? ` (${fmtAED(x.overdue)} overdue)` : ''}`).join('; ')}.` : 'Nobody owes you anything right now.', go: { module: 'finance', page: 'receivables' } }
  }
  if (/(low|out of|run out|reorder|stock)/.test(s)) {
    const f = demandForecast(d, on).filter(x => x.order > 0).slice(0, 3)
    return { text: f.length ? `Order soon: ${f.map(x => `${x.sku} (${x.stock} left, about ${x.cover === Infinity ? 'no' : x.cover} weeks of cover; order ${x.order})`).join('; ')}.` : 'Stock covers the next four weeks of demand.', go: { module: 'reports', page: 'low-stock' } }
  }
  if (/(sales|revenue|sold).*(month|week|year)|this month|last month/.test(s)) {
    const last = /last month/.test(s), m = last ? addDays(`${on.slice(0, 7)}-01`, -1).slice(0, 7) : on.slice(0, 7)
    const inv = d.invoices.filter(i => i.date.startsWith(m))
    const top = new Map<string, number>(); for (const i of inv) top.set(i.customerId, (top.get(i.customerId) ?? 0) + i.net)
    const best = [...top].sort((a, b) => b[1] - a[1])[0]
    return { text: `Sales ${last ? 'last month' : 'this month'}: ${fmtAED(inv.reduce((t, i) => t + i.net, 0))} over ${inv.length} invoices${best ? `; biggest customer ${d.customers.find(c => c.id === best[0])?.name} at ${fmtAED(best[1])}` : ''}.`, go: { module: 'reports', page: 'insights' } }
  }
  if (/(project|job).*(budget|over|cost)|overrun/.test(s)) {
    const p = projectForecast(idx).sort((a, b) => (a.cpi ?? 9) - (b.cpi ?? 9))[0]
    return { text: p ? `${p.no} ${p.name} is ${p.progress}% done with ${fmtAED(p.spent)} spent of ${fmtAED(p.budget)}; ${p.eac ? `at this rate it finishes at ${fmtAED(p.eac)} (${p.risk.toLowerCase()})` : 'too early to forecast'}.` : 'No open projects with a budget.', go: { module: 'projects', page: 'list' } }
  }
  if (/(visa|emirates id|passport|expir)/.test(s)) {
    const soon = d.employees.filter(e => e.status !== 'Left' && daysBetween(on, e.visaExpiry) <= 60).sort((a, b) => a.visaExpiry.localeCompare(b.visaExpiry))
    return { text: soon.length ? `${soon.length} visas expire within 60 days; first ${soon[0].name} on ${soon[0].visaExpiry}.` : 'No visas expire in the next 60 days.', go: { module: 'hr', page: 'documents' } }
  }
  if (/(cash|bank|money)/.test(s)) {
    const bank = d.accounts.filter(a => a.bank).map(a => a.code)
    return { text: `Cash in bank and petty cash is on the Cash Flow and Bank screens; ${d.invoices.filter(i => invoiceBalance(i) > 0).length} customer invoices are still open.`, go: { module: 'finance', page: bank.length ? 'cash-flow' : 'bank' } }
  }
  return { text: 'Try: "who owes us the most?", "what will run out of stock?", "sales last month", "which project is over budget?" or "visas expiring".' }
}

/** Which assistants a company sees, by its industries. */
export function assistantsFor(inds: IndustryId[]) {
  const has = (...x: IndustryId[]) => x.some(i => inds.includes(i))
  return { forecast: has('trading', 'retail', 'manufacturing', 'contracting'), risk: has('trading', 'services', 'manufacturing', 'contracting'), projects: has('services', 'contracting'), estimates: has('contracting'), anomalies: true }
}
export const companyAssistants = (d: Data) => assistantsFor(industriesOf(d.company))

/* ---------------- demo data ---------------- */
/** A freight bill keyed in twice under two invoice numbers, for the checks to catch. */
export function seedAssist(T: string, bill: (p: { supplierId: string; supplierRef: string; account: string; net: number; date: string; memo: string }) => void) {
  try {
    bill({ supplierId: 's5', supplierRef: 'GFC-24811', account: '6200', net: 1850, date: addDays(T, -6), memo: 'Container clearing, Jebel Ali' })
    bill({ supplierId: 's5', supplierRef: 'GFC-24811A', account: '6200', net: 1850, date: addDays(T, -3), memo: 'Container clearing, Jebel Ali' })
  } catch { /* period closed */ }
}
