import { useState } from 'react'
import { CustomFieldsSection } from '../components/Customize'
import { CURRENCIES } from '../lib/currency'
import { useApp } from '../lib/store'
import { addAccount, addBranch, addItem, addParty, addWarehouse, customerExposure, invoiceBalance, updateItem, updateParty, UOMS } from '../lib/engine'
import type { AccountType, Item, LeadStage, Party, Uom } from '../lib/types'
import { Drawer, Field, Section, StatusBadge, KV } from '../components/ui'
import { Btn, Actions } from './common'
import { fmtAED, fmtDate } from '../lib/util'

export function ItemForm({ sku, pick }: { sku?: string; pick?: string }) {
  const { idx, act, openDrawer, closeDrawer, setPicked } = useApp()
  const existing = sku ? idx.items.get(sku) : undefined
  const [f, setF] = useState<Item>(existing ?? { sku: '', name: '', barcode: '', uom: 'PCS', category: 'Lighting', group: 'Indoor Lighting', cost: 0, price: 0, reorderLevel: 10 })
  const s = (k: keyof Item) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(x => ({ ...x, [k]: ['cost', 'price', 'reorderLevel'].includes(k) ? Number(e.target.value) : e.target.value }))
  const cats = [...new Set(idx.data.items.map(i => i.category))], groups = [...new Set(idx.data.items.map(i => i.group))]
  const save = () => {
    const ok = existing ? act(d => updateItem(d, existing.sku, f), 'Item updated.') : act(d => addItem(d, f), `Item ${f.sku.toUpperCase()} created.`)
    if (ok && pick) { setPicked(pick, f.sku.trim().toUpperCase()); closeDrawer() }
    else if (ok) openDrawer({ kind: 'item', sku: existing?.sku ?? f.sku.trim().toUpperCase() }, true)
  }
  return (
    <Drawer title={existing ? `Edit ${existing.sku}` : 'New item'} footer={<Actions><Btn perm={['inventory', 'create']} variant="primary" onClick={save}>{existing ? 'Save changes' : 'Create item'}</Btn></Actions>}>
      <div className="form-grid">
        <Field label="SKU"><input value={f.sku} disabled={!!existing} onChange={s('sku')} placeholder="e.g. LED-24" /></Field>
        <Field label="Barcode" hint="Type it or scan with a keyboard-style scanner"><input value={f.barcode} onChange={s('barcode')} placeholder="e.g. 100004" /></Field>
        <Field label="Item name" wide><input value={f.name} onChange={s('name')} /></Field>
        <Field label="Unit of measure"><select value={f.uom} onChange={e => setF(x => ({ ...x, uom: e.target.value as Uom }))}>{UOMS.map(u => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Stock category"><input list="cats" value={f.category} onChange={s('category')} /><datalist id="cats">{cats.map(c => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Stock group"><input list="groups" value={f.group} onChange={s('group')} /><datalist id="groups">{groups.map(c => <option key={c} value={c} />)}</datalist></Field>
        <Field label="Standard cost (AED)"><input type="number" min={0} step={0.01} value={f.cost} onChange={s('cost')} /></Field>
        <Field label="List price (AED)"><input type="number" min={0} step={0.01} value={f.price} onChange={s('price')} /></Field>
        <Field label="Reorder level"><input type="number" min={0} step={1} value={f.reorderLevel} onChange={s('reorderLevel')} /></Field>
      </div>
      <h3 className="form-sub">Tracking and units</h3>
      <div className="form-grid">
        <label className="check-row"><input type="checkbox" checked={!!f.batchTracked} onChange={e => setF(x => ({ ...x, batchTracked: e.target.checked }))} data-testid="item-batch" /> Track by batch (lot)</label>
        <Field label="Shelf life (days)" hint="0 or blank: lots do not expire"><input type="number" min={0} value={f.shelfLifeDays ?? ''} disabled={!f.batchTracked} onChange={e => setF(x => ({ ...x, shelfLifeDays: Number(e.target.value) || 0 }))} data-testid="item-shelf" /></Field>
        <label className="check-row"><input type="checkbox" checked={!!f.serialTracked} onChange={e => setF(x => ({ ...x, serialTracked: e.target.checked }))} data-testid="item-serial" /> Track each unit by serial number</label>
        <Field label="Serial prefix"><input value={f.serialPrefix ?? ''} disabled={!f.serialTracked} placeholder={f.sku.replace(/[^A-Z0-9]/gi, '')} onChange={e => setF(x => ({ ...x, serialPrefix: e.target.value.toUpperCase() }))} /></Field>
        <Field label="Also bought and sold in" hint="For example BOX of 10. Quantities are kept in the stock unit."><span className="uom-pair"><input value={f.uoms?.[0]?.uom ?? ''} placeholder="BOX" onChange={e => setF(x => ({ ...x, uoms: e.target.value ? [{ uom: e.target.value.toUpperCase(), factor: x.uoms?.[0]?.factor ?? 10 }] : [] }))} data-testid="item-alt-uom" />
          <span className="muted">of</span><input type="number" min={2} value={f.uoms?.[0]?.factor ?? ''} disabled={!f.uoms?.[0]} onChange={e => setF(x => ({ ...x, uoms: x.uoms?.[0] ? [{ uom: x.uoms[0].uom, factor: Math.max(2, Math.floor(Number(e.target.value))) }] : [] }))} data-testid="item-alt-factor" /><span className="muted">{f.uom}</span></span></Field>
      </div>
    </Drawer>
  )
}

const STAGES: LeadStage[] = ['Lead', 'Qualified', 'Customer', 'Inactive']
export function PartyForm({ type, id, pick }: { type: 'customers' | 'suppliers'; id?: string; pick?: string }) {
  const { idx, act, openDrawer, closeDrawer, setPicked } = useApp()
  const existing = id ? idx.data[type].find(p => p.id === id) : undefined
  const [f, setF] = useState<Omit<Party, 'id' | 'code'>>(existing ?? { name: '', contact: '', phone: '', email: '', city: 'Dubai', trn: '', creditDays: 30, stage: type === 'customers' ? 'Lead' : undefined })
  const s = (k: keyof Party) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF(x => ({ ...x, [k]: k === 'creditDays' || k === 'creditLimit' ? Number(e.target.value) : k === 'priceListId' ? (e.target.value || undefined) : e.target.value }))
  const label = type === 'customers' ? 'customer' : 'supplier'
  const save = () => {
    let newId = id ?? ''
    const ok = existing ? act(d => updateParty(d, type, existing.id, f), 'Saved.') : act(d => { newId = addParty(d, type, f).id }, `New ${label} created.`)
    if (ok && pick) { setPicked(pick, newId); closeDrawer() }
    else if (ok) openDrawer({ kind: 'party', type, id: newId }, true)
  }
  return (
    <Drawer title={existing ? `Edit ${existing.name}` : `New ${label}`} footer={<Actions><Btn variant="primary" onClick={save}>{existing ? 'Save changes' : `Create ${label}`}</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Company name" wide><input value={f.name} onChange={s('name')} /></Field>
        <Field label="Contact person"><input value={f.contact} onChange={s('contact')} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={s('phone')} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={s('email')} /></Field>
        <Field label="City / emirate"><input value={f.city} onChange={s('city')} /></Field>
        <Field label="TRN (VAT number)"><input value={f.trn} onChange={s('trn')} /></Field>
        <Field label="Credit terms (days)"><input type="number" min={0} value={f.creditDays} onChange={s('creditDays')} /></Field>
        <Field label="Billing currency" hint="New invoices or bills for this party carry the day's rate"><select value={f.currency ?? ''} onChange={e => setF(x => ({ ...x, currency: e.target.value || undefined }))} data-testid="party-currency"><option value="">AED</option>{CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}</select></Field>
        {type === 'customers' && <Field label="Credit limit (AED, 0 = none)"><input type="number" min={0} step={1000} value={f.creditLimit ?? 0} onChange={s('creditLimit')} data-testid="party-credit-limit" /></Field>}
        {type === 'customers' && (idx.data.commissionPlans ?? []).length > 0 && <Field label="Salesperson"><select value={f.salesRep ?? ''} onChange={e => setF(x => ({ ...x, salesRep: e.target.value || undefined }))} data-testid="party-sales-rep"><option value="">None</option>{(idx.data.commissionPlans ?? []).map(p => <option key={p.empId} value={p.empId}>{idx.data.employees.find(e => e.id === p.empId)?.name}</option>)}</select></Field>}
        {type === 'customers' && <Field label="Price list"><select value={f.priceListId ?? ''} onChange={s('priceListId')} data-testid="party-price-list"><option value="">Standard selling</option>{(idx.data.priceLists ?? []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
        {type === 'customers' && <Field label="Lead stage"><select value={f.stage} onChange={s('stage')}>{STAGES.map(x => <option key={x}>{x}</option>)}</select></Field>}
      </div>
    </Drawer>
  )
}
export function PartyView({ type, id }: { type: 'customers' | 'suppliers'; id: string }) {
  const { idx, openDrawer, act } = useApp()
  const p = idx.data[type].find(x => x.id === id)
  if (!p) return <Drawer title="Not found"><p>This record no longer exists.</p></Drawer>
  const invs = type === 'customers' ? idx.data.invoices.filter(i => i.customerId === id).sort((a, b) => b.date.localeCompare(a.date)) : []
  const pos = type === 'suppliers' ? idx.data.pos.filter(x => x.supplierId === id).sort((a, b) => b.date.localeCompare(a.date)) : []
  const bal = invs.reduce((s, i) => s + invoiceBalance(i), 0)
  return (
    <Drawer wide title={<>{p.name} {p.stage && <StatusBadge status={p.stage} />}</>} subtitle={`${p.code} · ${p.city}`}
      footer={<Actions><Btn variant="primary" onClick={() => openDrawer({ kind: 'party-edit', type, id })}>Edit details</Btn></Actions>}>
      <KV items={[['Contact', p.contact], ['Phone', p.phone], ['Email', p.email], ['TRN', p.trn || '—'], ['Credit terms', `${p.creditDays} days`], ...(type === 'customers' ? [['Balance due', <b key="b">{fmtAED(bal)}</b>] as [string, React.ReactNode], ['Credit limit', p.creditLimit ? `${fmtAED(p.creditLimit)} · ${fmtAED(Math.max(0, p.creditLimit - customerExposure(idx.data, p.id)))} available` : 'No limit'] as [string, React.ReactNode], ['Price list', idx.data.priceLists?.find(x => x.id === p.priceListId)?.name ?? 'Standard selling'] as [string, React.ReactNode], ...(p.salesRep ? [['Salesperson', idx.data.employees.find(e => e.id === p.salesRep)?.name ?? ''] as [string, React.ReactNode]] : [])] : [])]} />
      {type === 'customers' && <Section title="Lead stage">
        <div className="seg" role="group" aria-label="Lead stage">{STAGES.map(s => <button key={s} className={p.stage === s ? 'on' : ''} onClick={() => act(d => updateParty(d, 'customers', id, { stage: s }), `Stage set to ${s}.`)}>{s}</button>)}</div>
      </Section>}
      {type === 'customers' && <Section title={`Invoices (${invs.length})`}>
        {invs.length ? <table className="dt"><thead><tr><th>Invoice</th><th>Date</th><th>Due</th><th className="num">Total</th><th className="num">Balance</th></tr></thead>
          <tbody>{invs.slice(0, 15).map(i => <tr key={i.id} className="clickable" onClick={() => openDrawer({ kind: 'invoice', id: i.id })}><td className="link">{i.no}</td><td>{fmtDate(i.date)}</td><td>{fmtDate(i.dueDate)}</td><td className="num">{fmtAED(i.total)}</td><td className="num">{fmtAED(invoiceBalance(i))}</td></tr>)}</tbody></table>
          : <p className="muted">No invoices yet.</p>}
      </Section>}
      {type === 'suppliers' && <Section title={`Purchase orders (${pos.length})`}>
        <table className="dt"><thead><tr><th>PO</th><th>Date</th><th>Status</th></tr></thead>
          <tbody>{pos.slice(0, 15).map(x => <tr key={x.id} className="clickable" onClick={() => openDrawer({ kind: 'po', id: x.id })}><td className="link">{x.no}</td><td>{fmtDate(x.date)}</td><td><StatusBadge status={x.status} /></td></tr>)}</tbody></table>
      </Section>}
      <CustomFieldsSection doctype={type === 'customers' ? 'customer' : 'supplier'} id={p.id} perm={['crm', 'create']} />
    </Drawer>
  )
}

export function WarehouseForm({ pick }: { pick?: string }) {
  const { idx, act, closeDrawer, prefs, setPicked } = useApp()
  const [f, setF] = useState({ code: '', name: '', branchId: prefs.branch !== 'all' ? prefs.branch : idx.data.branches[0].id })
  return (
    <Drawer title="New warehouse" footer={<Actions><Btn variant="primary" onClick={() => { let id = ''; if (act(d => { id = addWarehouse(d, f).id }, `Warehouse ${f.name} created.`)) { if (pick) setPicked(pick, id); closeDrawer() } }}>Create warehouse</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Branch"><select value={f.branchId} onChange={e => setF({ ...f, branchId: e.target.value })}>{idx.data.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
        <Field label="Warehouse code"><input value={f.code} onChange={e => setF({ ...f, code: e.target.value })} placeholder="e.g. SHJ-IND" /></Field>
        <Field label="Warehouse name" wide><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Sharjah Industrial Area Store" /></Field>
      </div>
    </Drawer>
  )
}
export function BranchForm() {
  const { act, closeDrawer } = useApp()
  const [f, setF] = useState({ code: '', name: '', city: '' })
  return (
    <Drawer title="New branch" footer={<Actions><Btn variant="primary" onClick={() => { if (act(d => addBranch(d, f), `Branch ${f.name} created. Add a warehouse to start holding stock.`)) closeDrawer() }}>Create branch</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Branch code"><input value={f.code} onChange={e => setF({ ...f, code: e.target.value })} placeholder="e.g. RAK" /></Field>
        <Field label="Branch name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Ras Al Khaimah" /></Field>
        <Field label="City / emirate"><input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></Field>
      </div>
    </Drawer>
  )
}
export function AccountForm({ pick, type }: { pick?: string; type?: AccountType }) {
  const { act, closeDrawer, setPicked } = useApp()
  const [f, setF] = useState<{ code: string; name: string; type: AccountType }>({ code: '', name: '', type: type ?? 'Expense' })
  return (
    <Drawer title="New ledger account" footer={<Actions><Btn variant="primary" onClick={() => { if (act(d => addAccount(d, f), 'Account created.')) { if (pick) setPicked(pick, f.code.trim()); closeDrawer() } }}>Create account</Btn></Actions>}>
      <div className="form-grid">
        <Field label="Ledger code"><input value={f.code} onChange={e => setF({ ...f, code: e.target.value })} placeholder="e.g. 6300" /></Field>
        <Field label="Account name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Account type"><select value={f.type} onChange={e => setF({ ...f, type: e.target.value as AccountType })}>{(['Asset', 'Liability', 'Equity', 'Income', 'Expense'] as const).map(t => <option key={t}>{t}</option>)}</select></Field>
      </div>
    </Drawer>
  )
}
