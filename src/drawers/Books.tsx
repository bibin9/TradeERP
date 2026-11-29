import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useApp } from '../lib/store'
import { Drawer, Section, KV, StatusBadge, Field, DocStepper, AsideBlock, AsideRow } from '../components/ui'
import { Btn, Postings, Actions } from './common'
import { billBalance, createBillFromPO, createExpenseBill, paySupplier, unbilledReceipts, addJournal, ACC } from '../lib/accounting'
import { fmtAED, fmtDate, today, round2 } from '../lib/util'
import { VAT_RATE } from '../lib/engine'

const banks = (accounts: { code: string; name: string; bank?: boolean }[]) => accounts.filter(a => a.bank)

export function BillView({ id }: { id: string }) {
  const { idx, openDrawer } = useApp()
  const b = idx.data.bills.find(x => x.id === id)
  if (!b) return <Drawer title="Bill not found"><p>This bill no longer exists.</p></Drawer>
  const bal = billBalance(b)
  const late = b.dueDate < today() && bal > 0
  const po = b.poId ? idx.data.pos.find(p => p.id === b.poId) : undefined
  const pays = idx.data.payments.filter(p => p.allocations.some(a => a.docId === b.id))
  return (
    <Drawer wide title={<>{b.no} <StatusBadge status={bal <= 0 ? 'Paid' : late ? 'Overdue' : 'Open'} /></>} subtitle={<>{idx.suppliers.get(b.supplierId)?.name} · supplier invoice {b.supplierRef}</>}
      head={<DocStepper steps={[{ label: 'Goods received', sub: po ? po.no : 'Expense bill', state: 'done' }, { label: 'Billed', sub: fmtDate(b.date), state: 'done' }, { label: 'Due', sub: fmtDate(b.dueDate), state: bal <= 0 || late ? 'done' : 'current' }, { label: 'Paid', sub: bal <= 0 ? 'Settled' : `${fmtAED(bal)} open`, state: bal <= 0 ? 'done' : 'todo' }]} />}
      aside={<AsideBlock title="Amounts"><AsideRow label="Net">{fmtAED(b.net)}</AsideRow><AsideRow label="VAT 5%">{fmtAED(b.vat)}</AsideRow><AsideRow label="Total">{fmtAED(b.total)}</AsideRow><AsideRow label="Paid">{fmtAED(b.paid)}</AsideRow><AsideRow label="Balance">{fmtAED(bal)}</AsideRow></AsideBlock>}
      footer={bal > 0 ? <Actions><Btn perm={['finance', 'post']} variant="primary" onClick={() => openDrawer({ kind: 'supplier-pay', supplierId: b.supplierId, billId: b.id })} data-testid="bill-pay">Pay this bill</Btn></Actions> : undefined}>
      <KV items={[['Bill date', fmtDate(b.date)], ['Due date', fmtDate(b.dueDate)], ['Branch', idx.branches.get(b.branchId)?.name ?? ''], ['Description', b.memo || '—']]} />
      {po && <p><button className="link" onClick={() => openDrawer({ kind: 'po', id: po.id })}>Open {po.no}</button> · covers {b.receiptIds.length} goods receipt{b.receiptIds.length === 1 ? '' : 's'}</p>}
      {pays.length > 0 && <Section title="Payments">{pays.map(p => <div key={p.id} className="wh-row"><span><b>{p.no}</b> · {fmtDate(p.date)}</span><span>{fmtAED(p.allocations.find(a => a.docId === b.id)?.amount ?? 0)}</span></div>)}</Section>}
      <Section title="Finance posting"><Postings sourceId={b.id} /></Section>
    </Drawer>
  )
}

export function BillNew({ poId }: { poId?: string }) {
  const { idx, act, openDrawer } = useApp()
  const billable = idx.data.pos.filter(p => unbilledReceipts(idx.data, p.id).length)
  const [mode, setMode] = useState<'po' | 'expense'>(poId || billable.length ? 'po' : 'expense')
  const [po, setPo] = useState(poId ?? billable[0]?.id ?? '')
  const [ref, setRef] = useState('')
  const [date, setDate] = useState(today())
  const [sup, setSup] = useState(idx.data.suppliers[0]?.id ?? '')
  const [account, setAccount] = useState('6200')
  const [net, setNet] = useState('')
  const [memo, setMemo] = useState('')
  const open = po ? unbilledReceipts(idx.data, po) : []
  const poDoc = idx.data.pos.find(p => p.id === po)
  const poNet = round2(open.reduce((s, r) => s + r.lines.reduce((t, l) => t + l.qty * (poDoc?.lines.find(x => x.sku === l.sku)?.cost ?? 0), 0), 0))
  const save = () => {
    let id = ''
    const ok = mode === 'po' ? act(d => { id = createBillFromPO(d, po, { supplierRef: ref, date }).id }, 'Bill recorded and matched to the goods receipts.')
      : act(d => { id = createExpenseBill(d, { supplierId: sup, supplierRef: ref, account, net: Number(net), date, memo }).id }, 'Expense bill recorded.')
    if (ok) openDrawer({ kind: 'bill', id }, true)
  }
  return (
    <Drawer title="New purchase bill" subtitle="Record a supplier invoice. VAT at 5% is added automatically (demo)." footer={<Actions><Btn perm={['finance', 'create']} variant="primary" onClick={save} data-testid="bill-save">Save bill</Btn></Actions>}>
      <div className="seg" role="tablist" style={{ marginBottom: 12 }}><button className={mode === 'po' ? 'on' : ''} onClick={() => setMode('po')}>Match a purchase order</button><button className={mode === 'expense' ? 'on' : ''} onClick={() => setMode('expense')}>Expense (no PO)</button></div>
      <div className="form-grid">
        {mode === 'po' ? <>
          <Field label="Purchase order" wide><select value={po} onChange={e => setPo(e.target.value)} data-testid="bill-po">{!billable.length && <option value="">No unbilled receipts</option>}{billable.map(p => <option key={p.id} value={p.id}>{p.no} · {idx.suppliers.get(p.supplierId)?.name} · {unbilledReceipts(idx.data, p.id).length} receipt(s)</option>)}</select></Field>
          <div className="field-wide muted small">Matches {open.length} unbilled goods receipt{open.length === 1 ? '' : 's'}: net {fmtAED(poNet)}, VAT {fmtAED(round2(poNet * VAT_RATE))}, total <b>{fmtAED(round2(poNet * (1 + VAT_RATE)))}</b>.</div>
        </> : <>
          <Field label="Supplier"><select value={sup} onChange={e => setSup(e.target.value)}>{idx.data.suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Expense account"><select value={account} onChange={e => setAccount(e.target.value)}>{idx.data.accounts.filter(a => a.type === 'Expense' && !a.system || ['1500', '1510'].includes(a.code)).map(a => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></Field>
          <Field label="Amount before VAT"><input type="number" min={0} step="0.01" value={net} onChange={e => setNet(e.target.value)} /></Field>
          <Field label="Description"><input value={memo} onChange={e => setMemo(e.target.value)} placeholder="e.g. DEWA October" /></Field>
        </>}
        <Field label="Supplier invoice no."><input value={ref} onChange={e => setRef(e.target.value)} placeholder="e.g. INV-20931" data-testid="bill-ref" /></Field>
        <Field label="Bill date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      </div>
    </Drawer>
  )
}

export function SupplierPay({ supplierId, billId }: { supplierId?: string; billId?: string }) {
  const { idx, act, openDrawer } = useApp()
  const withOpen = idx.data.suppliers.filter(s => idx.data.bills.some(b => b.supplierId === s.id && billBalance(b) > 0))
  const [sup, setSup] = useState(supplierId ?? withOpen[0]?.id ?? '')
  const open = idx.data.bills.filter(b => b.supplierId === sup && billBalance(b) > 0 && (!billId || b.id === billId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  const due = round2(open.reduce((s, b) => s + billBalance(b), 0))
  const [amt, setAmt] = useState('')
  const [bank, setBank] = useState<string>(ACC.bank)
  const [date, setDate] = useState(today())
  const save = () => { let id = ''; if (act(d => { id = paySupplier(d, { supplierId: sup, amount: Number(amt || due), bankAccount: bank, date, billIds: billId ? [billId] : undefined }).id }, 'Supplier payment recorded.')) openDrawer({ kind: 'payment', id }, true) }
  return (
    <Drawer title="Pay supplier" subtitle="Allocated to the oldest open bills first." footer={<Actions><Btn perm={['finance', 'post']} variant="primary" onClick={save} disabled={!due} data-testid="pay-save">Record payment of {fmtAED(Number(amt || due))}</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Supplier" wide><select value={sup} onChange={e => setSup(e.target.value)} disabled={!!billId} data-testid="pay-supplier">{withOpen.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Pay from"><select value={bank} onChange={e => setBank(e.target.value)}>{banks(idx.data.accounts).map(a => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></Field>
        <Field label="Payment date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
        <Field label="Amount" hint={`Open: ${fmtAED(due)}`}><input type="number" min={0} step="0.01" value={amt} placeholder={due.toFixed(2)} onChange={e => setAmt(e.target.value)} data-testid="pay-amount" /></Field>
      </div>
      <Section title={`Open bills (${open.length})`}>
        <table className="dt"><thead><tr><th>Bill</th><th>Supplier invoice</th><th>Due</th><th className="num">Balance</th></tr></thead>
          <tbody>{open.map(b => <tr key={b.id}><td>{b.no}</td><td>{b.supplierRef}</td><td className={b.dueDate < today() ? 'neg' : ''}>{fmtDate(b.dueDate)}</td><td className="num">{fmtAED(billBalance(b))}</td></tr>)}</tbody></table>
      </Section>
    </Drawer>
  )
}

export function PaymentView({ id }: { id: string }) {
  const { idx, openDrawer } = useApp()
  const p = idx.data.payments.find(x => x.id === id)
  if (!p) return <Drawer title="Payment not found"><p>This payment no longer exists.</p></Drawer>
  const acc = idx.data.accounts.find(a => a.code === p.bankAccount)
  const party = p.kind === 'receipt' ? idx.customers.get(p.partyId)?.name : p.kind === 'supplier' ? idx.suppliers.get(p.partyId)?.name : 'Employees (WPS salary transfer)'
  return (
    <Drawer wide title={<>{p.no} <StatusBadge status="Paid" /></>} subtitle={<>{p.kind === 'receipt' ? 'Customer receipt' : p.kind === 'supplier' ? 'Supplier payment' : 'Salary payment'} · {party}</>}>
      <KV items={[['Date', fmtDate(p.date)], ['Amount', <b key="a">{fmtAED(p.amount)}</b>], [p.kind === 'receipt' ? 'Received into' : 'Paid from', `${acc?.code} · ${acc?.name}`], ['Reference', p.ref]]} />
      {p.allocations.length > 0 && <Section title="Allocated to">{p.allocations.map(a => {
        const inv = idx.data.invoices.find(i => i.id === a.docId), bill = idx.data.bills.find(b => b.id === a.docId)
        return <div key={a.docId} className="wh-row"><button className="link" onClick={() => openDrawer(inv ? { kind: 'invoice', id: inv.id } : { kind: 'bill', id: a.docId })}>{inv?.no ?? bill?.no}</button><span>{fmtAED(a.amount)}</span></div>
      })}</Section>}
      {p.kind === 'payroll' && <p><button className="link" onClick={() => openDrawer({ kind: 'payroll', id: p.partyId })}>Open payroll run</button></p>}
      <Section title="Finance posting"><Postings sourceId={p.id} /></Section>
    </Drawer>
  )
}

export function JournalView({ id }: { id: string }) {
  const { idx } = useApp()
  const j = idx.data.journals.find(x => x.id === id)
  if (!j) return <Drawer title="Journal not found"><p>This journal no longer exists.</p></Drawer>
  return <Drawer wide title={j.no} subtitle={<>{fmtDate(j.date)} · {j.memo} · {j.auto ? 'recurring / opening entry' : 'manual journal'}</>}><Postings sourceId={j.id} /></Drawer>
}

export function JournalNew() {
  const { idx, act, openDrawer } = useApp()
  const [date, setDate] = useState(today())
  const [memo, setMemo] = useState('')
  const [lines, setLines] = useState([{ account: '6300', debit: '', credit: '' }, { account: ACC.bank as string, debit: '', credit: '' }])
  const dr = round2(lines.reduce((s, l) => s + Number(l.debit || 0), 0)), cr = round2(lines.reduce((s, l) => s + Number(l.credit || 0), 0))
  const set = (i: number, k: 'account' | 'debit' | 'credit', v: string) => setLines(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)))
  const save = () => { let id = ''; if (act(d => { id = addJournal(d, { date, memo, lines: lines.map(l => ({ account: l.account, debit: Number(l.debit || 0), credit: Number(l.credit || 0) })) }).id }, 'Journal posted.')) openDrawer({ kind: 'journal', id }, true) }
  return (
    <Drawer wide title="New journal entry" subtitle="For accruals, corrections and costs without a document. Debits must equal credits."
      footer={<Actions><span className={dr === cr && dr > 0 ? 'pos' : 'neg'} data-testid="jv-diff">Debits {fmtAED(dr)} · Credits {fmtAED(cr)}{dr !== cr ? ` · difference ${fmtAED(dr - cr)}` : ''}</span><Btn perm={['finance', 'post']} variant="primary" onClick={save} data-testid="jv-save">Post journal</Btn></Actions>}>
      <div className="form-grid"><Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Description"><input value={memo} onChange={e => setMemo(e.target.value)} placeholder="e.g. DEWA bill for November" data-testid="jv-memo" /></Field></div>
      <table className="dt jv-table"><thead><tr><th>Account</th><th className="num">Debit</th><th className="num">Credit</th><th /></tr></thead>
        <tbody>{lines.map((l, i) => <tr key={i}>
          <td><select value={l.account} onChange={e => set(i, 'account', e.target.value)} aria-label={`Account line ${i + 1}`}>{idx.data.accounts.map(a => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></td>
          <td className="num"><input type="number" min={0} step="0.01" className="amt" value={l.debit} onChange={e => set(i, 'debit', e.target.value)} aria-label={`Debit line ${i + 1}`} data-testid={`jv-dr-${i}`} /></td>
          <td className="num"><input type="number" min={0} step="0.01" className="amt" value={l.credit} onChange={e => set(i, 'credit', e.target.value)} aria-label={`Credit line ${i + 1}`} data-testid={`jv-cr-${i}`} /></td>
          <td>{lines.length > 2 && <button className="icon-btn" onClick={() => setLines(ls => ls.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`}><Trash2 size={16} /></button>}</td></tr>)}</tbody></table>
      <button className="link small" onClick={() => setLines(ls => [...ls, { account: '6700', debit: '', credit: '' }])}><Plus size={13} /> Add line</button>
    </Drawer>
  )
}
