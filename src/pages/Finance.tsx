import { useMemo, useState } from 'react'
import { Plus, Printer, Download, CheckCircle2, AlertTriangle, Landmark, Wallet, Scale } from 'lucide-react'
import { useApp, type DrawerSpec } from '../lib/store'
import { journalFor, trialBalance, profitAndLoss, balanceSheet, ledgerFor, vatSummary, vatPeriods, billBalance, bankLines, payablesFromBills, toggleCleared, setStatement, type JournalEntry } from '../lib/accounting'
import { DataTable, toCsv, type Col, type Row, type Sort } from '../components/DataTable'
import { Btn, PageHeader, Section, StatusBadge, EmptyState } from '../components/ui'
import { DensityToggle } from '../components/TableBits'
import { Kpi } from '../components/Kpi'
import { addDays, daysBetween, downloadText, fmtAED, fmtAEDShort, fmtDate, today, cx } from '../lib/util'

export const DemoScope = ({ children }: { children?: React.ReactNode }) => (
  <p className="demo-note scope-note">{children ?? 'Demo scope: simplified double-entry books with 5% UAE VAT. Not a statutory accounting or tax filing configuration.'}</p>
)

export function openSource(openDrawer: (d: DrawerSpec) => void, s: JournalEntry['source']) {
  if (!s) return
  const map: Record<string, DrawerSpec> = { po: { kind: 'po', id: s.id }, transfer: { kind: 'transfer', id: s.id }, so: { kind: 'so', id: s.id }, srn: { kind: 'srn', id: s.id }, bill: { kind: 'bill', id: s.id },
    payment: { kind: 'payment', id: s.id }, payroll: { kind: 'payroll', id: s.id }, journal: { kind: 'journal', id: s.id }, opening: { kind: 'opening', id: s.id } }
  openDrawer(map[s.kind])
}

/* ---------------- period helpers ---------------- */
type Preset = 'month' | 'last-month' | 'qtd' | 'ytd' | '12m' | 'custom'
function presetRange(p: Preset, t: string): [string, string] {
  const [y, m] = t.split('-').map(Number)
  const ms = `${y}-${String(m).padStart(2, '0')}-01`
  if (p === 'month') return [ms, t]
  if (p === 'last-month') { const s = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10); return [s, addDays(ms, -1)] }
  if (p === 'qtd') return [`${y}-${String(Math.floor((m - 1) / 3) * 3 + 1).padStart(2, '0')}-01`, t]
  if (p === 'ytd') return [`${y}-01-01`, t]
  return [addDays(t, -364), t]
}
function usePeriod(initial: Preset = 'ytd') {
  const t = today()
  const [preset, setPreset] = useState<Preset>(initial)
  const [range, setRange] = useState<[string, string]>(() => presetRange(initial, t))
  const choose = (p: Preset) => { setPreset(p); if (p !== 'custom') setRange(presetRange(p, t)) }
  const bar = (
    <div className="toolbar slim period-bar" role="search" aria-label="Period">
      <label className="tf"><span>Period</span><select value={preset} onChange={e => choose(e.target.value as Preset)} data-testid="fin-period">
        <option value="month">This month</option><option value="last-month">Last month</option><option value="qtd">Quarter to date</option><option value="ytd">Year to date</option><option value="12m">Last 12 months</option><option value="custom">Custom</option>
      </select></label>
      <label className="tf"><span>From</span><input type="date" value={range[0]} onChange={e => { setPreset('custom'); setRange([e.target.value, range[1]]) }} /></label>
      <label className="tf"><span>To</span><input type="date" value={range[1]} onChange={e => { setPreset('custom'); setRange([range[0], e.target.value]) }} /></label>
    </div>
  )
  return { from: range[0], to: range[1], bar }
}
const useEntries = () => { const { idx } = useApp(); return useMemo(() => journalFor(idx), [idx]) }

function StatementTable({ sections, testid }: { sections: { title: string; rows: { code: string; name: string; amount: number }[]; total: number; totalLabel: string; strong?: boolean }[]; testid: string }) {
  const { navigate, setReportState } = useApp()
  void setReportState
  return (
    <table className="dt statement" data-testid={testid}>
      <tbody>
        {sections.map(s => (
          <FragmentRows key={s.title} s={s} onAccount={code => { sessionStorage.setItem('qanat.glAccount', code); navigate({ module: 'finance', page: 'ledger' }) }} />
        ))}
      </tbody>
    </table>
  )
}
function FragmentRows({ s, onAccount }: { s: { title: string; rows: { code: string; name: string; amount: number }[]; total: number; totalLabel: string; strong?: boolean }; onAccount: (c: string) => void }) {
  return (
    <>
      {s.title && <tr className="st-head"><td colSpan={2}>{s.title}</td></tr>}
      {s.rows.map(r => <tr key={r.code} className="clickable" onClick={() => onAccount(r.code)}><td><span className="muted">{r.code}</span> {r.name}</td><td className="num">{fmtAED(r.amount)}</td></tr>)}
      <tr className={cx('st-total', s.strong && 'st-strong')}><td>{s.totalLabel}</td><td className="num">{fmtAED(s.total)}</td></tr>
    </>
  )
}
const printBtn = <Btn icon={<Printer size={16} />} onClick={() => window.print()}>Print</Btn>

/* ---------------- statements ---------------- */
export function ProfitLoss() {
  const { idx } = useApp()
  const entries = useEntries()
  const { from, to, bar } = usePeriod('ytd')
  const p = profitAndLoss(idx, entries, from, to)
  const margin = p.revenue ? p.net / p.revenue : 0
  return (
    <div>
      <PageHeader title="Profit & Loss" subtitle={<span className="muted">{fmtDate(from)} to {fmtDate(to)} · from posted documents and journals</span>} actions={printBtn} />
      {bar}
      <div className="kpis kpis-4">
        <Kpi testid="pl-revenue" label="Revenue" value={fmtAEDShort(p.revenue)} sub="Sales net of VAT" icon={<Landmark size={18} />} onClick={() => {}} />
        <Kpi testid="pl-gross" label="Gross profit" value={fmtAEDShort(p.gross)} sub={`${p.revenue ? ((p.gross / p.revenue) * 100).toFixed(1) : 0}% gross margin`} tone="green" icon={<Scale size={18} />} onClick={() => {}} />
        <Kpi testid="pl-opex" label="Operating expenses" value={fmtAEDShort(p.op)} sub="Payroll, rent, freight and admin" tone="amber" icon={<Wallet size={18} />} onClick={() => {}} />
        <Kpi testid="pl-net" label="Net profit" value={fmtAEDShort(p.net)} sub={`${(margin * 100).toFixed(1)}% net margin`} tone={p.net >= 0 ? 'teal' : 'red'} icon={<CheckCircle2 size={18} />} onClick={() => {}} />
      </div>
      <Section title="Statement" className="statement-card">
        <StatementTable testid="pnl" sections={[
          { title: 'Revenue', rows: p.income, total: p.revenue, totalLabel: 'Total revenue' },
          { title: 'Cost of sales', rows: p.cogs, total: p.cost, totalLabel: 'Total cost of sales' },
          { title: '', rows: [], total: p.gross, totalLabel: 'Gross profit', strong: true },
          { title: 'Operating expenses', rows: p.opex, total: p.op, totalLabel: 'Total operating expenses' },
          { title: '', rows: [], total: p.net, totalLabel: 'Net profit for the period', strong: true },
        ]} />
      </Section>
      <DemoScope />
    </div>
  )
}

export function BalanceSheetPage() {
  const { idx } = useApp()
  const entries = useEntries()
  const [asOf, setAsOf] = useState(today())
  const b = balanceSheet(idx, entries, asOf)
  return (
    <div>
      <PageHeader title="Balance Sheet" subtitle={<span className="muted">As of {fmtDate(asOf)}</span>} actions={printBtn} />
      <div className="toolbar slim"><label className="tf"><span>As of</span><input type="date" value={asOf} onChange={e => setAsOf(e.target.value || today())} /></label>
        <span className={cx('balance-chip', b.balanced ? 'ok' : 'bad')} data-testid="bs-check">{b.balanced ? <><CheckCircle2 size={15} /> Assets = Liabilities + Equity</> : <><AlertTriangle size={15} /> Out of balance</>}</span></div>
      <div className="two-col">
        <Section title="Assets"><StatementTable testid="bs-assets" sections={[{ title: '', rows: b.assets, total: b.ta, totalLabel: 'Total assets', strong: true }]} /></Section>
        <Section title="Liabilities and equity"><StatementTable testid="bs-le" sections={[
          { title: 'Liabilities', rows: b.liabilities, total: b.tl, totalLabel: 'Total liabilities' },
          { title: 'Equity', rows: [...b.equity, { code: 'P&L', name: 'Current period earnings', amount: b.earnings }], total: b.te, totalLabel: 'Total equity' },
          { title: '', rows: [], total: b.tl + b.te, totalLabel: 'Total liabilities and equity', strong: true },
        ]} /></Section>
      </div>
      <DemoScope />
    </div>
  )
}

export function TrialBalancePage() {
  const { idx } = useApp()
  const entries = useEntries()
  const [asOf, setAsOf] = useState(today())
  const tb = trialBalance(idx, entries, asOf)
  const rows: Row[] = tb.rows.map(r => ({ _id: r.code, ...r, debit: r.debit || null, credit: r.credit || null }))
  const cols: Col[] = [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Account' }, { key: 'type', label: 'Type' }, { key: 'debit', label: 'Debit', type: 'aed', total: true }, { key: 'credit', label: 'Credit', type: 'aed', total: true }]
  const { navigate } = useApp()
  return (
    <div>
      <PageHeader title="Trial Balance" subtitle={<span className="muted">Closing balance of every account as of {fmtDate(asOf)}</span>}
        actions={<><Btn icon={<Download size={16} />} onClick={() => downloadText(`trial-balance-${asOf}.csv`, toCsv(cols, rows))}>Export CSV</Btn>{printBtn}</>} />
      <div className="toolbar slim"><label className="tf"><span>As of</span><input type="date" value={asOf} onChange={e => setAsOf(e.target.value || today())} /></label>
        <span className={cx('balance-chip', tb.balanced ? 'ok' : 'bad')} data-testid="tb-check">{tb.balanced ? <><CheckCircle2 size={15} /> Debits equal credits · {fmtAED(tb.dr)}</> : <><AlertTriangle size={15} /> Difference {fmtAED(tb.dr - tb.cr)}</>}</span><DensityToggle /></div>
      <div className="card table-card"><DataTable cols={cols} rows={rows} onRowClick={r => { sessionStorage.setItem('qanat.glAccount', r.code); navigate({ module: 'finance', page: 'ledger' }) }} /></div>
      <DemoScope />
    </div>
  )
}

export function GeneralLedger() {
  const { idx, openDrawer } = useApp()
  const entries = useEntries()
  const [account, setAccount] = useState(() => sessionStorage.getItem('qanat.glAccount') || '1110')
  const { from, to, bar } = usePeriod('ytd')
  const g = ledgerFor(entries, account, from, to)
  const a = idx.data.accounts.find(x => x.code === account)
  const rows: Row[] = g.lines.map(l => ({ _id: l.id, _src: l.source, date: l.date, doc: l.docNo, ref: l.ref, memo: l.memo, debit: l.debit || null, credit: l.credit || null, balance: l.balance }))
  return (
    <div>
      <PageHeader title="General Ledger" subtitle={<span className="muted">Every posting to one account with a running balance (debit positive).</span>} actions={printBtn} />
      <div className="toolbar slim">
        <label className="tf"><span>Account</span><select value={account} onChange={e => { setAccount(e.target.value); sessionStorage.setItem('qanat.glAccount', e.target.value) }} data-testid="gl-account">
          {idx.data.accounts.map(x => <option key={x.code} value={x.code}>{x.code} · {x.name}</option>)}</select></label>
      </div>
      {bar}
      <div className="gl-summary"><span>Opening <b>{fmtAED(g.opening)}</b></span><span>Debits <b>{fmtAED(rows.reduce((s, r) => s + (r.debit ?? 0), 0))}</b></span><span>Credits <b>{fmtAED(rows.reduce((s, r) => s + (r.credit ?? 0), 0))}</b></span><span>Closing <b data-testid="gl-closing">{fmtAED(g.closing)}</b></span><span className="muted">{a?.type}</span></div>
      <div className="card table-card"><DataTable cols={[{ key: 'date', label: 'Date', type: 'date' }, { key: 'doc', label: 'Document' }, { key: 'ref', label: 'Reference' }, { key: 'memo', label: 'Description' },
        { key: 'debit', label: 'Debit', type: 'aed', total: true }, { key: 'credit', label: 'Credit', type: 'aed', total: true }, { key: 'balance', label: 'Balance', type: 'aed' }]} rows={rows}
        onRowClick={r => openSource(openDrawer, r._src)} empty="No postings to this account in the period." /></div>
    </div>
  )
}

export function JournalEntries() {
  const { idx, openDrawer } = useApp()
  const entries = useEntries()
  const { from, to, bar } = usePeriod('month')
  const [kind, setKind] = useState('All')
  const acc = new Map(idx.data.accounts.map(a => [a.code, a.name]))
  const kinds: Record<string, string[]> = { All: [], Sales: ['so', 'srn'], Purchases: ['po', 'bill'], Stock: ['transfer', 'opening'], Payments: ['payment'], Payroll: ['payroll'], Manual: ['journal'] }
  const rows: Row[] = entries.filter(e => e.date >= from && e.date <= to && (kind === 'All' || kinds[kind].includes(e.source?.kind ?? '')))
    .flatMap(e => e.lines.map((l, i) => ({ _id: e.id + i, _src: e.source, date: e.date, doc: e.docNo, ref: e.ref, memo: i === 0 ? e.memo : '', account: `${l.account} ${acc.get(l.account) ?? ''}`, debit: l.debit || null, credit: l.credit || null })))
  return (
    <div>
      <PageHeader title="Journal Entries" subtitle={<span className="muted">Automatic postings from documents plus manual journals. Click a line to open its source.</span>}
        actions={<Btn perm={['finance', 'post']} variant="primary" icon={<Plus size={16} />} onClick={() => openDrawer({ kind: 'journal-new' })} data-testid="journal-new">New journal entry</Btn>} />
      {bar}
      <div className="toolbar slim"><div className="seg" role="tablist">{Object.keys(kinds).map(k => <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
        <span className="chips-count">{rows.length} lines</span><DensityToggle /></div>
      <div className="card table-card"><DataTable cols={[{ key: 'date', label: 'Date', type: 'date' }, { key: 'doc', label: 'Document' }, { key: 'ref', label: 'Reference' }, { key: 'memo', label: 'Description' }, { key: 'account', label: 'Account' },
        { key: 'debit', label: 'Debit', type: 'aed', total: true }, { key: 'credit', label: 'Credit', type: 'aed', total: true }]} rows={rows} onRowClick={r => openSource(openDrawer, r._src)} /></div>
      <DemoScope />
    </div>
  )
}

export function ChartOfAccounts() {
  const { idx, openDrawer, navigate } = useApp()
  const entries = useEntries()
  const tb = trialBalance(idx, entries, today())
  const bal = new Map(tb.rows.map(r => [r.code, r.debit - r.credit]))
  const [sort, setSort] = useState<Sort>(null)
  const rows: Row[] = idx.data.accounts.map(a => ({ _id: a.code, ...a, kind: a.bank ? 'Bank / cash' : a.system ? 'System' : '', balance: bal.get(a.code) ?? 0 }))
  return (
    <div>
      <PageHeader title="Chart of Accounts" subtitle={<span className="muted">{rows.length} accounts. System accounts are used by automatic postings.</span>}
        actions={<Btn perm={['finance', 'create']} variant="primary" icon={<Plus size={16} />} onClick={() => openDrawer({ kind: 'account-new' })}>New account</Btn>} />
      <div className="card table-card"><DataTable sort={sort} onSort={setSort} groupBy="type" rows={rows} onRowClick={r => { sessionStorage.setItem('qanat.glAccount', r.code); navigate({ module: 'finance', page: 'ledger' }) }}
        cols={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Account name' }, { key: 'type', label: 'Type' }, { key: 'kind', label: 'Use' }, { key: 'balance', label: 'Balance (Dr + / Cr −)', type: 'aed' }]} /></div>
    </div>
  )
}

/* ---------------- payables ---------------- */
export function Bills() {
  const { idx, openDrawer } = useApp()
  const [tab, setTab] = useState('Open')
  const t = today()
  const ap = payablesFromBills(idx, t)
  const rows: Row[] = idx.data.bills.filter(b => tab === 'All' || (tab === 'Open' ? billBalance(b) > 0 : tab === 'Overdue' ? billBalance(b) > 0 && b.dueDate < t : billBalance(b) <= 0))
    .map(b => ({ _id: b.id, no: b.no, supplierRef: b.supplierRef, date: b.date, dueDate: b.dueDate, supplier: idx.suppliers.get(b.supplierId)?.name, source: b.poId ? idx.data.pos.find(p => p.id === b.poId)?.no : 'Expense', total: b.total, balance: billBalance(b),
      status: billBalance(b) <= 0 ? 'Paid' : b.dueDate < t ? 'Overdue' : 'Open' })).reverse()
  return (
    <div>
      <PageHeader title="Purchase Bills" subtitle={<span className="muted">Supplier invoices matched to goods receipts, plus expense bills. Bills replace the old payables estimate.</span>}
        actions={<><Btn perm={['finance', 'post']} icon={<Wallet size={16} />} onClick={() => openDrawer({ kind: 'supplier-pay' })}>Pay supplier</Btn><Btn perm={['finance', 'create']} variant="primary" icon={<Plus size={16} />} onClick={() => openDrawer({ kind: 'bill-new' })} data-testid="bill-new">New bill</Btn></>} />
      <div className="mini-stats fin-stats">
        <div><small>Open payables</small><b data-testid="ap-total">{fmtAED(ap.total)}</b></div>
        <div><small>Overdue</small><b className={ap.overdue ? 'neg' : ''}>{fmtAED(ap.overdue)}</b></div>
        <div><small>Due in 14 days</small><b>{fmtAED(ap.dueSoon)}</b></div>
        <div><small>Received, not yet billed</small><b>{fmtAED(ap.grni)}</b></div>
      </div>
      <div className="toolbar slim"><div className="seg" role="tablist">{['Open', 'Overdue', 'Paid', 'All'].map(o => <button key={o} role="tab" aria-selected={tab === o} className={tab === o ? 'on' : ''} onClick={() => setTab(o)}>{o}</button>)}</div><span className="chips-count">{rows.length} bills</span><DensityToggle /></div>
      <div className="card table-card"><DataTable rows={rows} onRowClick={r => openDrawer({ kind: 'bill', id: r._id })} rowName={r => r.no}
        cols={[{ key: 'no', label: 'Bill' }, { key: 'supplierRef', label: 'Supplier invoice' }, { key: 'supplier', label: 'Supplier' }, { key: 'source', label: 'Source' }, { key: 'date', label: 'Bill date', type: 'date' }, { key: 'dueDate', label: 'Due', type: 'date' },
          { key: 'total', label: 'Total', type: 'aed', total: true }, { key: 'balance', label: 'Balance', type: 'aed', total: true }, { key: 'status', label: 'Status', render: r => <StatusBadge status={r.status} /> }]} /></div>
      <DemoScope />
    </div>
  )
}
export function PaymentsList({ kind }: { kind: 'supplier' | 'receipt' }) {
  const { idx, openDrawer } = useApp()
  const acc = new Map(idx.data.accounts.map(a => [a.code, a.name]))
  const rows: Row[] = idx.data.payments.filter(p => p.kind === kind).map(p => ({ _id: p.id, no: p.no, date: p.date, party: kind === 'receipt' ? idx.customers.get(p.partyId)?.name : idx.suppliers.get(p.partyId)?.name, ref: p.ref, bank: acc.get(p.bankAccount), amount: p.amount })).reverse()
  return (
    <div>
      <PageHeader title={kind === 'receipt' ? 'Customer Receipts' : 'Supplier Payments'} subtitle={<span className="muted">{kind === 'receipt' ? 'Money received against customer invoices. Record new receipts from an invoice.' : 'Payments to suppliers, allocated to their oldest open bills first.'}</span>}
        actions={kind === 'supplier' ? <Btn perm={['finance', 'post']} variant="primary" icon={<Plus size={16} />} onClick={() => openDrawer({ kind: 'supplier-pay' })} data-testid="pay-new">Pay supplier</Btn> : <Btn onClick={() => openDrawer({ kind: 'invoice', id: idx.data.invoices.find(i => i.total > i.paid)?.id ?? '' })}>Open an unpaid invoice</Btn>} />
      <div className="card table-card"><DataTable rows={rows} onRowClick={r => openDrawer({ kind: 'payment', id: r._id })}
        cols={[{ key: 'no', label: kind === 'receipt' ? 'Receipt' : 'Voucher' }, { key: 'date', label: 'Date', type: 'date' }, { key: kind === 'receipt' ? 'party' : 'party', label: kind === 'receipt' ? 'Customer' : 'Supplier' }, { key: 'ref', label: 'Reference' }, { key: 'bank', label: 'Paid via' }, { key: 'amount', label: 'Amount', type: 'aed', total: true }]} /></div>
    </div>
  )
}

/* ---------------- bank ---------------- */
export function BankCash() {
  const { idx, act, can } = useApp()
  const entries = useEntries()
  const banks = idx.data.accounts.filter(a => a.bank)
  const [account, setAccount] = useState(banks[0]?.code ?? '1110')
  const [show, setShow] = useState<'unreconciled' | 'all'>('unreconciled')
  const lines = bankLines(entries, account)
  const rec = idx.data.bankRecs[account] ?? { statementDate: today(), statementBalance: 0, cleared: [] }
  const cleared = new Set(rec.cleared)
  const book = lines.reduce((s, l) => s + l.debit - l.credit, 0)
  const clearedBal = lines.filter(l => cleared.has(l.key)).reduce((s, l) => s + l.debit - l.credit, 0)
  const diff = Math.round((rec.statementBalance - clearedBal) * 100) / 100
  const open = lines.filter(l => !cleared.has(l.key))
  const shown = (show === 'all' ? lines : open).slice().reverse()
  const editable = can('finance', 'post')
  return (
    <div>
      <PageHeader title="Bank & Cash" subtitle={<span className="muted">Book balances and a simple statement reconciliation: tick the items that appear on the bank statement.</span>} />
      <div className="bank-cards">
        {banks.map(b => {
          const bal = lines && bankLines(entries, b.code).reduce((s, l) => s + l.debit - l.credit, 0)
          return <button key={b.code} className={cx('bank-card', account === b.code && 'on')} onClick={() => setAccount(b.code)} data-testid={`bank-${b.code}`}><Landmark size={18} /><span><small>{b.code} · {b.name}</small><b>{fmtAED(bal)}</b></span></button>
        })}
      </div>
      <Section title="Reconciliation" className="rec-card">
        <div className="rec-grid">
          <label className="tf"><span>Statement date</span><input type="date" value={rec.statementDate} disabled={!editable} onChange={e => act(d => setStatement(d, account, e.target.value, rec.statementBalance))} /></label>
          <label className="tf"><span>Statement balance</span><input type="number" step="0.01" value={rec.statementBalance} disabled={!editable} onChange={e => act(d => setStatement(d, account, rec.statementDate, Number(e.target.value)))} data-testid="stmt-balance" /></label>
          <div><small>Book balance</small><b>{fmtAED(book)}</b></div>
          <div><small>Cleared balance</small><b>{fmtAED(clearedBal)}</b></div>
          <div className={cx('rec-diff', diff === 0 ? 'ok' : 'bad')} data-testid="rec-diff"><small>Difference</small><b>{diff === 0 ? <><CheckCircle2 size={16} /> Reconciled</> : fmtAED(diff)}</b></div>
        </div>
      </Section>
      <div className="toolbar slim"><div className="seg" role="tablist"><button className={show === 'unreconciled' ? 'on' : ''} onClick={() => setShow('unreconciled')} role="tab" aria-selected={show === 'unreconciled'}>Not yet cleared ({open.length})</button><button className={show === 'all' ? 'on' : ''} onClick={() => setShow('all')} role="tab" aria-selected={show === 'all'}>All ({lines.length})</button></div><DensityToggle /></div>
      <div className="card table-card"><DataTable rows={shown.map(l => ({ _id: l.key, ...l, money_in: l.debit || null, money_out: l.credit || null }))}
        empty={<EmptyState title="Everything is cleared">Every book entry matches the statement.</EmptyState>}
        cols={[{ key: 'clr', label: 'Cleared', noSort: true, render: r => <input type="checkbox" checked={cleared.has(r._id)} disabled={!editable} aria-label={`Cleared ${r.docNo}`} onChange={() => act(d => toggleCleared(d, account, r._id))} data-testid={`clr-${r.docNo}`} /> },
          { key: 'date', label: 'Date', type: 'date' }, { key: 'docNo', label: 'Document' }, { key: 'memo', label: 'Description' }, { key: 'money_in', label: 'Money in', type: 'aed', total: true }, { key: 'money_out', label: 'Money out', type: 'aed', total: true }, { key: 'balance', label: 'Book balance', type: 'aed' }]} /></div>
    </div>
  )
}

/* ---------------- VAT ---------------- */
export function VatSummary() {
  const { idx } = useApp()
  const periods = vatPeriods(today(), 4)
  const [pid, setPid] = useState(periods[0].id)
  const p = periods.find(x => x.id === pid) ?? periods[0]
  const v = vatSummary(idx, p.from, p.to)
  const due = addDays(p.to, 28)
  return (
    <div>
      <PageHeader title="VAT Summary" subtitle={<span className="muted">Standard-rated 5% output and input VAT laid out like the VAT 201 return boxes.</span>} actions={printBtn} />
      <div className="toolbar slim"><label className="tf"><span>Tax period</span><select value={pid} onChange={e => setPid(e.target.value)} data-testid="vat-period">{periods.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <span className="muted small">Filing due {fmtDate(due)}{daysBetween(today(), due) >= 0 ? ` (in ${daysBetween(today(), due)} days)` : ''}</span></div>
      <div className="two-col">
        <Section title="VAT on sales and other outputs">
          <table className="dt statement"><thead><tr><th>Box</th><th className="num">Amount</th><th className="num">VAT</th></tr></thead><tbody>
            {v.emirates.map((e, i) => <tr key={e.emirate}><td>1{String.fromCharCode(97 + i)}. Standard rated supplies in {e.emirate}</td><td className="num">{fmtAED(e.net)}</td><td className="num">{fmtAED(e.vat)}</td></tr>)}
            <tr className="st-total"><td>8. Totals</td><td className="num">{fmtAED(v.outNet)}</td><td className="num" data-testid="vat-out">{fmtAED(v.outVat)}</td></tr>
          </tbody></table>
        </Section>
        <Section title="VAT on expenses and other inputs">
          <table className="dt statement"><thead><tr><th>Box</th><th className="num">Amount</th><th className="num">VAT</th></tr></thead><tbody>
            <tr><td>9. Standard rated expenses</td><td className="num">{fmtAED(v.inNet)}</td><td className="num">{fmtAED(v.inVat)}</td></tr>
            <tr className="st-total"><td>11. Totals</td><td className="num">{fmtAED(v.inNet)}</td><td className="num" data-testid="vat-in">{fmtAED(v.inVat)}</td></tr>
          </tbody></table>
          <div className="vat-net">
            <div><span>12. Total value of due tax</span><b>{fmtAED(v.outVat)}</b></div>
            <div><span>13. Total value of recoverable tax</span><b>{fmtAED(v.inVat)}</b></div>
            <div className="vat-pay"><span>14. Payable tax for the period</span><b data-testid="vat-payable">{fmtAED(v.payable)}</b></div>
          </div>
        </Section>
      </div>
      <DemoScope>Demo scope: only standard-rated 5% supplies and expenses are modelled. Zero-rated, exempt, reverse charge and adjustments are not covered. Check figures with your tax agent before filing.</DemoScope>
    </div>
  )
}
