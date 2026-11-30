import { useState } from 'react'
import { Contact as ContactIcon, Megaphone, MailCheck, TrendingUp, Users, Wallet } from 'lucide-react'
import { useApp } from '../lib/store'
import { CAMPAIGN_CHANNELS, addContact, audience, campaignResults, campaignStatus, campaigns, contacts, createCampaign, logTouch, makePrimary, partyOf, recordSpend, sendCampaign, setOptIn, type CampaignChannel, type Contact } from '../lib/crm'
import { DataTable } from '../components/DataTable'
import { Btn, PageHeader, Section, Badge, Field } from '../components/ui'
import { Kpi } from '../components/Kpi'
import { addDays, fmtAED, fmtDate, today } from '../lib/util'

/** CRM › Contacts: the people at each customer and supplier. */
export function ContactsPage() {
  const { idx, act, user, busy, can, openDrawer } = useApp()
  const d = idx.data
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'all' | 'customer' | 'supplier'>('all')
  const [add, setAdd] = useState(false)
  const [f, setF] = useState<Omit<Contact, 'id'>>({ name: '', partyType: 'customer', partyId: d.customers[0]?.id ?? '', role: '', email: '', phone: '', optIn: true })
  const [touch, setTouch] = useState<{ id: string; note: string } | null>(null)
  const canEdit = can('crm', 'create')
  const rows = contacts(d).filter(c => kind === 'all' || c.partyType === kind).filter(c => !q.trim() || `${c.name} ${c.role} ${c.email} ${partyOf(d, c)?.name}`.toLowerCase().includes(q.trim().toLowerCase()))
  const parties = f.partyType === 'customer' ? d.customers.filter(c => !c.internal) : d.suppliers

  return (
    <div>
      <PageHeader title="Contacts" subtitle={<span className="muted">The people you deal with at each customer and supplier: who they are, how to reach them, the last time you spoke, and whether they agreed to receive marketing.</span>}
        actions={canEdit ? <Btn variant="primary" onClick={() => setAdd(!add)} data-testid="con-new">New contact</Btn> : undefined} />
      <div className="kpis kpis-4">
        <Kpi icon={<ContactIcon size={18} />} label="Contacts" value={String(contacts(d).length)} sub={`${contacts(d).filter(c => c.partyType === 'customer').length} at customers`} />
        <Kpi icon={<MailCheck size={18} />} label="Agreed to marketing" value={String(contacts(d).filter(c => c.optIn).length)} sub="can receive campaigns" />
        <Kpi icon={<Users size={18} />} label="Customers with no contact" value={String(d.customers.filter(c => !c.internal && c.id !== 'c-walkin' && !contacts(d).some(x => x.partyId === c.id)).length)} sub="add one so nobody is lost" />
        <Kpi icon={<TrendingUp size={18} />} label="Not contacted in 60 days" value={String(contacts(d).filter(c => c.partyType === 'customer' && (!c.lastContact || c.lastContact < addDays(today(), -60))).length)} sub="customer contacts" tone="amber" />
      </div>
      {add && <Section title="New contact">
        <div className="form-grid" data-testid="con-form">
          <Field label="Name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} data-testid="con-name" /></Field>
          <Field label="Works for"><select value={f.partyType} onChange={e => { const t = e.target.value as 'customer' | 'supplier'; setF({ ...f, partyType: t, partyId: (t === 'customer' ? d.customers.filter(c => !c.internal) : d.suppliers)[0]?.id ?? '' }) }}><option value="customer">A customer</option><option value="supplier">A supplier</option></select></Field>
          <Field label="Company"><select value={f.partyId} onChange={e => setF({ ...f, partyId: e.target.value })} data-testid="con-party">{parties.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Job title"><input value={f.role} onChange={e => setF({ ...f, role: e.target.value })} placeholder="e.g. Procurement Manager" /></Field>
          <Field label="Email"><input value={f.email} onChange={e => setF({ ...f, email: e.target.value })} data-testid="con-email" /></Field>
          <Field label="Mobile / WhatsApp"><input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} data-testid="con-phone" /></Field>
          <Field label="Marketing" wide><label className="check"><input type="checkbox" checked={f.optIn} onChange={e => setF({ ...f, optIn: e.target.checked })} /> Agreed to receive offers and news</label></Field>
          <Field label="Main contact"><label className="check"><input type="checkbox" checked={!!f.primary} onChange={e => setF({ ...f, primary: e.target.checked })} /> The person to address documents to</label></Field>
        </div>
        <div className="inline-form"><Btn variant="primary" disabled={busy} onClick={() => { if (act(dd => addContact(dd, f, user.id), 'Contact added.')) { setAdd(false); setF({ ...f, name: '', role: '', email: '', phone: '', primary: false }) } }} data-testid="con-save">Save contact</Btn><Btn onClick={() => setAdd(false)}>Cancel</Btn></div>
      </Section>}
      {touch && <div className="inline-form" data-testid="con-touch">
        <input value={touch.note} onChange={e => setTouch({ ...touch, note: e.target.value })} placeholder="What did you talk about?" aria-label="Note" data-testid="con-touch-note" />
        <Btn variant="primary" disabled={busy} onClick={() => { if (act(dd => logTouch(dd, touch.id, touch.note, user.id), 'Saved.')) setTouch(null) }} data-testid="con-touch-save">Save</Btn><Btn onClick={() => setTouch(null)}>Cancel</Btn>
      </div>}
      <div className="toolbar slim">
        <div className="seg" role="tablist">{(['all', 'customer', 'supplier'] as const).map(o => <button key={o} role="tab" aria-selected={kind === o} className={kind === o ? 'on' : ''} onClick={() => setKind(o)}>{o === 'all' ? 'All' : o === 'customer' ? 'Customers' : 'Suppliers'}</button>)}</div>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by name, company, job or email" aria-label="Filter contacts" data-testid="con-filter" />
      </div>
      <div className="card table-card" data-testid="con-list"><DataTable cols={[
        { key: 'name', label: 'Name', render: r => <span>{String(r.name)}{r.primary ? <> <Badge tone="teal">Main</Badge></> : null}</span> },
        { key: 'company', label: 'Company' }, { key: 'role', label: 'Job title' }, { key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' },
        { key: 'optIn', label: 'Marketing', render: r => canEdit ? <label className="check small"><input type="checkbox" checked={!!r.optIn} onChange={e => act(dd => setOptIn(dd, String(r._id), e.target.checked, user.id))} aria-label={`Marketing for ${r.name}`} data-testid={`con-opt-${r._id}`} /> {r.optIn ? 'Yes' : 'No'}</label> : (r.optIn ? 'Yes' : 'No') },
        { key: 'last', label: 'Last contact', type: 'date' },
        { key: 'act', label: '', noSort: true, noCsv: true, render: r => <span className="rem-acts">
          {canEdit && <button className="link small" onClick={() => setTouch({ id: String(r._id), note: '' })} data-testid={`con-log-${r._id}`}>Log a call</button>}
          {canEdit && !r.primary && <button className="link small" onClick={() => act(dd => makePrimary(dd, String(r._id), user.id), 'Main contact changed.')}>Make main</button>}
          <button className="link small" onClick={() => openDrawer({ kind: 'party', type: r.pt === 'customer' ? 'customers' : 'suppliers', id: String(r.pid) })}>Company</button></span> },
      ]} rows={rows.map(c => ({ _id: c.id, name: c.name, primary: !!c.primary, company: partyOf(d, c)?.name ?? '', role: c.role, email: c.email, phone: c.phone, optIn: c.optIn, last: c.lastContact, pt: c.partyType, pid: c.partyId }))} empty="No contacts match." /></div>
    </div>
  )
}

/** CRM › Campaigns: what each marketing push cost and what it brought in. */
export function CampaignsPage() {
  const { idx, act, user, busy, can } = useApp()
  const d = idx.data
  const t = today()
  const list = [...campaigns(d)].sort((a, b) => b.start.localeCompare(a.start))
  const [open, setOpen] = useState<string | null>(list.find(c => campaignStatus(c, t) === 'Running')?.id ?? list[0]?.id ?? null)
  const [add, setAdd] = useState(false)
  const [f, setF] = useState({ name: '', channel: 'Email' as CampaignChannel, start: t, end: addDays(t, 14), budget: '', stages: ['Customer'] as string[], cities: [] as string[], message: '' })
  const [spend, setSpend] = useState('')
  const sel = list.find(c => c.id === open)
  const res = sel ? campaignResults(d, sel) : null
  const all = list.map(c => ({ c, r: campaignResults(d, c) }))
  const spent = list.reduce((s, c) => s + c.spent, 0), won = all.reduce((s, x) => s + x.r.won, 0)
  const canEdit = can('crm', 'create')
  const stages = ['Lead', 'Qualified', 'Customer', 'Inactive']
  const cities = [...new Set(d.customers.filter(c => !c.internal).map(c => c.city))]
  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v])
  const tone = (s: string) => (s === 'Running' ? 'green' : s === 'Planned' ? 'blue' : 'neutral') as 'green' | 'blue' | 'neutral'

  return (
    <div>
      <PageHeader title="Campaigns" subtitle={<span className="muted">An exhibition, an email offer or a WhatsApp broadcast. Tag enquiries with the campaign that brought them in, and see the quotations and orders it led to against what it cost.</span>}
        actions={canEdit ? <Btn variant="primary" onClick={() => setAdd(!add)} data-testid="cmp-new">New campaign</Btn> : undefined} />
      <div className="kpis kpis-4">
        <Kpi icon={<Megaphone size={18} />} label="Running" value={String(list.filter(c => campaignStatus(c, t) === 'Running').length)} sub={`${list.filter(c => campaignStatus(c, t) === 'Planned').length} planned`} />
        <Kpi icon={<Wallet size={18} />} label="Spent" value={fmtAED(spent)} sub={`of ${fmtAED(list.reduce((s, c) => s + c.budget, 0))} budget`} />
        <Kpi icon={<Users size={18} />} label="Enquiries from campaigns" value={String(all.reduce((s, x) => s + x.r.enquiries, 0))} sub={`${all.reduce((s, x) => s + x.r.orders, 0)} became orders`} />
        <Kpi icon={<TrendingUp size={18} />} label="Orders won" value={fmtAED(won)} sub={spent ? `${(won / spent).toFixed(1)} × what was spent` : 'nothing spent yet'} tone="green" testid="cmp-won" />
      </div>

      {add && <Section title="New campaign">
        <div className="form-grid" data-testid="cmp-form">
          <Field label="Name" wide><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. Summer switchgear offer" data-testid="cmp-name" /></Field>
          <Field label="Channel"><select value={f.channel} onChange={e => setF({ ...f, channel: e.target.value as CampaignChannel })} data-testid="cmp-channel">{CAMPAIGN_CHANNELS.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Starts"><input type="date" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></Field>
          <Field label="Ends"><input type="date" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></Field>
          <Field label="Budget (AED)"><input value={f.budget} onChange={e => setF({ ...f, budget: e.target.value })} inputMode="decimal" data-testid="cmp-budget" /></Field>
          <Field label="Customers in these stages" wide><span className="chips">{stages.map(s => <label key={s} className="check"><input type="checkbox" checked={f.stages.includes(s)} onChange={() => setF({ ...f, stages: toggle(f.stages, s) })} /> {s}</label>)}</span></Field>
          <Field label="In these cities (none ticked = all)" wide><span className="chips">{cities.map(s => <label key={s} className="check"><input type="checkbox" checked={f.cities.includes(s)} onChange={() => setF({ ...f, cities: toggle(f.cities, s) })} /> {s}</label>)}</span></Field>
          <Field label="Message" wide><textarea value={f.message} onChange={e => setF({ ...f, message: e.target.value })} rows={3} placeholder="What you are offering, and how to reply" data-testid="cmp-message" /></Field>
          <Field label="Will reach">{audience(d, f).length} contacts who agreed to marketing</Field>
        </div>
        <div className="inline-form"><Btn variant="primary" disabled={busy} onClick={() => { let id = ''; if (act(dd => { id = createCampaign(dd, { ...f, budget: Number(f.budget) || 0 }, user.id).id }, 'Campaign created.')) { setAdd(false); setOpen(id) } }} data-testid="cmp-save">Create campaign</Btn><Btn onClick={() => setAdd(false)}>Cancel</Btn></div>
      </Section>}

      {sel && res && <Section title={<>{sel.name} <Badge tone={tone(campaignStatus(sel, t))}>{campaignStatus(sel, t)}</Badge></>}>
        <div data-testid="cmp-detail">
          <p className="small muted">{sel.no} · {sel.channel} · {fmtDate(sel.start)} to {fmtDate(sel.end)} · audience: {sel.stages.length ? sel.stages.join(', ') : 'all stages'}{sel.cities.length ? ` in ${sel.cities.join(', ')}` : ''}{sel.sentOn ? ` · sent ${fmtDate(sel.sentOn)} to ${sel.reached} contacts` : ''}</p>
          {sel.message && <p className="cmp-msg">“{sel.message}”</p>}
          <div className="cmp-funnel" data-testid="cmp-funnel">
            {([['Reached', sel.reached ?? (sel.channel === 'Email' || sel.channel === 'WhatsApp' ? 0 : '—')], ['Enquiries', res.enquiries], ['Quotations', res.quotes], ['Orders', res.orders], ['Won', fmtAED(res.won)], ['Spent', `${fmtAED(sel.spent)} of ${fmtAED(sel.budget)}`], ['Return', res.roi === null ? '—' : `${res.roi.toFixed(1)} ×`], ['Cost per enquiry', res.costPerEnquiry === null ? '—' : fmtAED(res.costPerEnquiry)]] as [string, string | number][]).map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}
          </div>
          {canEdit && <div className="inline-form">
            {(sel.channel === 'Email' || sel.channel === 'WhatsApp') && !sel.sentOn && <Btn variant="primary" disabled={busy} onClick={() => act(dd => sendCampaign(dd, sel.id, user.id), () => `Sent to ${audience(d, sel).length} contacts. (In the demo nothing leaves the browser.)`)} data-testid="cmp-send">Send to {audience(d, sel).length} contacts</Btn>}
            <label className="tf"><span>Add spend (AED)</span><input value={spend} onChange={e => setSpend(e.target.value)} inputMode="decimal" data-testid="cmp-spend" /></label>
            <Btn disabled={busy} onClick={() => { if (act(dd => recordSpend(dd, sel.id, Number(spend), user.id), 'Spend recorded.')) setSpend('') }} data-testid="cmp-spend-save">Record spend</Btn>
          </div>}
          <DataTable compact cols={[
            { key: 'no', label: 'Enquiry' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'cust', label: 'Customer' }, { key: 'subject', label: 'Asked for' }, { key: 'status', label: 'Status' },
          ]} rows={d.enquiries.filter(e => e.campaignId === sel.id).map(e => ({ _id: e.id, no: e.no, date: e.date, cust: d.customers.find(c => c.id === e.customerId)?.name ?? '', subject: e.subject, status: e.status }))} empty="No enquiries tagged with this campaign yet. Choose it under From campaign when you record an enquiry." />
        </div>
      </Section>}

      <Section title="All campaigns">
        <div data-testid="cmp-list"><DataTable compact cols={[
          { key: 'name', label: 'Campaign' }, { key: 'channel', label: 'Channel' }, { key: 'start', label: 'Starts', type: 'date' }, { key: 'end', label: 'Ends', type: 'date' },
          { key: 'spent', label: 'Spent', type: 'aed', total: true }, { key: 'enq', label: 'Enquiries', type: 'num', total: true }, { key: 'won', label: 'Won', type: 'aed', total: true },
          { key: 'status', label: 'Status', render: r => <Badge tone={tone(String(r.status))}>{String(r.status)}</Badge> },
        ]} rows={all.map(({ c, r }) => ({ _id: c.id, name: c.name, channel: c.channel, start: c.start, end: c.end, spent: c.spent, enq: r.enquiries, won: r.won, status: campaignStatus(c, t) }))} onRowClick={r => setOpen(String(r._id))} empty="No campaigns yet." /></div>
      </Section>
    </div>
  )
}
