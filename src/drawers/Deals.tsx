import { useState } from 'react'
import { MasterSelect } from '../components/MasterSelect'
import { FileText, Trophy } from 'lucide-react'
import { useApp } from '../lib/store'
import { createDeal, moveDeal, convertDeal, dealValue, VAT_RATE } from '../lib/engine'
import { priceFor } from '../lib/engine'
import { DEAL_STAGES, STAGE_PROBABILITY, type DealStage } from '../lib/types'
import { Drawer, Field, KV, Section, Badge } from '../components/ui'
import { Btn, LineEditor, Actions, type EditLine, lineUnit, QtyShown } from './common'
import { addDays, fmtAED, fmtDate, today, cx } from '../lib/util'

export function DealView({ id }: { id: string }) {
  const { idx, act, openDrawer, busy } = useApp()
  const d = idx.data.deals.find(x => x.id === id)
  if (!d) return <Drawer title="Deal not found"><p>This deal no longer exists.</p></Drawer>
  const cust = idx.customers.get(d.customerId)
  const value = dealValue(d)
  const so = d.soId ? idx.data.salesOrders.find(s => s.id === d.soId) : undefined
  const convert = (markWon: boolean) => {
    let soId = ''
    if (act(x => { if (markWon) moveDeal(x, d.id, 'Won'); soId = convertDeal(x, d.id).id }, `${d.no} won and converted into a sales order.`)) openDrawer({ kind: 'so', id: soId }, true)
  }
  return (
    <Drawer wide title={<>{d.no} · {d.title} <Badge tone={d.stage === 'Won' ? 'green' : d.stage === 'Lost' ? 'red' : 'blue'}>{d.stage}</Badge></>}
      subtitle={<>{cust?.name} · owner {d.owner} · ships from {idx.whs.get(d.wh)?.name}</>}
      footer={<Actions>
        {!d.soId && d.stage !== 'Lost' && <Btn perm={['crm', 'post']} variant="primary" disabled={busy} icon={d.stage === 'Won' ? <FileText size={16} /> : <Trophy size={16} />} data-testid="deal-convert" onClick={() => convert(d.stage !== 'Won')}>{d.stage === 'Won' ? 'Create sales order' : 'Mark won and create sales order'}</Btn>}
        {so && <Btn icon={<FileText size={16} />} onClick={() => openDrawer({ kind: 'so', id: so.id })}>Open {so.no}</Btn>}
        {cust && <Btn variant="ghost" onClick={() => openDrawer({ kind: 'party', type: 'customers', id: cust.id })}>Open customer</Btn>}
      </Actions>}>
      <KV items={[['Deal value', <b key="v">{fmtAED(value)}</b>], ['Probability', `${Math.round(STAGE_PROBABILITY[d.stage] * 100)}%`], ['Weighted', fmtAED(value * STAGE_PROBABILITY[d.stage])], ['Expected close', fmtDate(d.expectedClose)], ['Created', fmtDate(d.created)], ['Customer stage', cust?.stage ?? '—']]} />
      <Section title="Stage">
        <div className="stepper" role="group" aria-label="Deal stage">
          {DEAL_STAGES.map(s => <button key={s} disabled={!!d.soId || busy} className={cx(d.stage === s && 'on', s === 'Lost' && 'lost')} aria-pressed={d.stage === s}
            onClick={() => act(x => moveDeal(x, d.id, s as DealStage), `${d.no} moved to ${s}.`)}>{s}</button>)}
        </div>
        {d.soId && <p className="small">Converted into <b>{so?.no}</b>. The deal is closed; deliver the order from Sales.</p>}
      </Section>
      <Section title="Quoted lines">
        <table className="dt"><thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Line total</th></tr></thead>
          <tbody>{d.lines.map(l => <tr key={l.sku}><td><button className="link" onClick={() => openDrawer({ kind: 'item', sku: l.sku })}>{l.sku}</button> <span className="muted">{idx.items.get(l.sku)?.name}</span></td><td className="num"><QtyShown sku={l.sku} qty={l.qty} uom={l.uom} mix={l.mix} /></td><td className="num">{fmtAED(l.price)}</td><td className="num">{fmtAED(l.qty * l.price)}</td></tr>)}</tbody></table>
        <div className="totals"><span>Net {fmtAED(value)}</span><span>VAT 5% (demo) {fmtAED(value * VAT_RATE)}</span><b>Total {fmtAED(value * (1 + VAT_RATE))}</b></div>
      </Section>
      <Section title="Stage history">
        <ul className="plain">{[...d.history].reverse().map((h, i) => <li key={i}>{fmtDate(h.date)} · {h.stage}</li>)}</ul>
      </Section>
    </Drawer>
  )
}

export function DealNew({ preset }: { preset?: { stage?: string } }) {
  const { idx, act, openDrawer, prefs } = useApp()
  const owners = [...new Set(idx.data.deals.map(d => d.owner))].sort()
  const [f, setF] = useState({ title: '', customerId: '', owner: owners[0] ?? '', stage: (preset?.stage ?? 'Lead') as DealStage, expectedClose: addDays(today(), 30), wh: prefs.warehouse !== 'all' ? prefs.warehouse : 'WH-DXB-MAIN' })
  const [lines, setLines] = useState<EditLine[]>([])
  const value = lines.reduce((s, l) => s + l.qty * (l.amount ?? 0), 0)
  const save = () => { let id = ''; if (act(d => { id = createDeal(d, { ...f, lines: lines.map(l => ({ sku: l.sku, qty: l.qty, price: l.amount ?? 0, ...lineUnit(l) })) }).id }, 'Deal added to the pipeline.')) openDrawer({ kind: 'deal', id }, true) }
  return (
    <Drawer wide title="New pipeline deal" footer={<Actions><Btn perm={['crm', 'create']} variant="primary" onClick={save} data-testid="deal-save">Add to pipeline</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Deal title" wide><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="e.g. Office tower lighting upgrade" data-testid="deal-title" /></Field>
        <Field label="Customer or lead"><MasterSelect kind="customer" value={f.customerId} onChange={v => setF({ ...f, customerId: v })} testid="deal-customer"><option value="">Choose…</option>{idx.data.customers.map(c => <option key={c.id} value={c.id}>{c.name} ({c.stage})</option>)}</MasterSelect></Field>
        <Field label="Owner"><input list="owners" value={f.owner} onChange={e => setF({ ...f, owner: e.target.value })} /><datalist id="owners">{owners.map(o => <option key={o} value={o} />)}</datalist></Field>
        <Field label="Stage"><select value={f.stage} onChange={e => setF({ ...f, stage: e.target.value as DealStage })}>{DEAL_STAGES.filter(s => s !== 'Won' && s !== 'Lost').map(s => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Expected close"><input type="date" value={f.expectedClose} onChange={e => setF({ ...f, expectedClose: e.target.value })} /></Field>
        <Field label="Ship from"><MasterSelect kind="warehouse" value={f.wh} onChange={v => setF({ ...f, wh: v })}>{idx.data.warehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</MasterSelect></Field>
      </div>
      <LineEditor side="sell" lines={lines} onChange={setLines} amountLabel="Quoted price" defaultAmount={i => priceFor(idx.data, f.customerId, i.sku)} />
      <div className="totals"><b>Deal value {fmtAED(value)}</b></div>
    </Drawer>
  )
}
