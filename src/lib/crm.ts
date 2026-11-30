/* CRM depth: contacts (the people at each customer and supplier, with marketing consent) and campaigns (an exhibition,
   an email offer or a WhatsApp broadcast) whose enquiries, quotations and orders are traced back so the return on the
   spend shows. Ideas follow ERPNext's Contact, Campaign and Email Campaign; the code is our own. */
import type { Data, Party } from './types'
import { PostingError, nextNo } from './engine'
import { audit } from './approvals'
import { addDays, round2, today, uid } from './util'

const fail = (m: string): never => { throw new PostingError(m) }

export interface Contact {
  id: string; name: string; partyType: 'customer' | 'supplier'; partyId: string; role: string
  email: string; phone: string; primary?: boolean; optIn: boolean; lastContact?: string; note?: string
}
export const CAMPAIGN_CHANNELS = ['Email', 'WhatsApp', 'Exhibition', 'Social media', 'Event'] as const
export type CampaignChannel = typeof CAMPAIGN_CHANNELS[number]
export type CampaignStatus = 'Planned' | 'Running' | 'Completed'
export interface Campaign {
  id: string; no: string; name: string; channel: CampaignChannel; start: string; end: string; budget: number; spent: number
  /** Who it goes to: contacts at customers in these lead stages and cities (empty = everyone), who agreed to marketing. */
  stages: string[]; cities: string[]; message: string; sentOn?: string; reached?: number; by: string
}

export const contacts = (d: Data) => d.contacts ?? []
export const campaigns = (d: Data) => d.campaigns ?? []
export const partyOf = (d: Data, c: Contact): Party | undefined => (c.partyType === 'customer' ? d.customers : d.suppliers).find(p => p.id === c.partyId)
const emailOk = (e: string) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)

export function addContact(d: Data, p: Omit<Contact, 'id'>, by: string): Contact {
  if (!p.name.trim()) fail('Enter the contact\'s name.')
  const party = (p.partyType === 'customer' ? d.customers : d.suppliers).find(x => x.id === p.partyId) ?? fail('Choose the company they work for.')
  if (!p.email.trim() && !p.phone.trim()) fail('Enter an email or a phone number.')
  if (!emailOk(p.email.trim())) fail('That email address does not look right.')
  if (p.email.trim() && contacts(d).some(c => c.email.toLowerCase() === p.email.trim().toLowerCase())) fail(`${p.email} is already a contact.`)
  const c: Contact = { ...p, id: uid('con'), name: p.name.trim(), email: p.email.trim(), phone: p.phone.trim(), role: p.role.trim() }
  const list = (d.contacts ??= [])
  if (c.primary || !list.some(x => x.partyId === c.partyId && x.partyType === c.partyType)) setPrimaryIn(d, c, party)
  list.push(c)
  audit(d, by, party.id, party.code, 'Contact added', `${c.name}${c.role ? `, ${c.role}` : ''}`)
  return c
}
function setPrimaryIn(d: Data, c: Contact, party: Party) {
  for (const x of contacts(d)) if (x.partyId === c.partyId && x.partyType === c.partyType) x.primary = false
  c.primary = true
  // the company record shows its main contact
  party.contact = c.name; if (c.phone) party.phone = c.phone; if (c.email) party.email = c.email
}
export function makePrimary(d: Data, id: string, by: string) {
  const c = contacts(d).find(x => x.id === id) ?? fail('Contact not found.')
  const party = partyOf(d, c) ?? fail('Company not found.')
  setPrimaryIn(d, c, party)
  audit(d, by, party.id, party.code, 'Main contact changed', c.name)
}
export function setOptIn(d: Data, id: string, on: boolean, by: string) {
  const c = contacts(d).find(x => x.id === id) ?? fail('Contact not found.')
  c.optIn = on
  audit(d, by, c.partyId, c.name, on ? 'Agreed to marketing' : 'Opted out of marketing')
}
export function logTouch(d: Data, id: string, note: string, by: string, date = today()) {
  const c = contacts(d).find(x => x.id === id) ?? fail('Contact not found.')
  if (!note.trim()) fail('Say what was discussed.')
  c.lastContact = date; c.note = note.trim()
  audit(d, by, c.partyId, c.name, 'Contacted', note.trim())
}

/** The contacts a campaign reaches: at customers matching its stages and cities, who agreed to marketing, with the right details for the channel. */
export function audience(d: Data, cp: Pick<Campaign, 'stages' | 'cities' | 'channel'>) {
  return contacts(d).filter(c => {
    if (c.partyType !== 'customer' || !c.optIn) return false
    const p = partyOf(d, c)
    if (!p || p.internal || (cp.stages.length && !cp.stages.includes(p.stage ?? '')) || (cp.cities.length && !cp.cities.includes(p.city))) return false
    return cp.channel === 'Email' ? !!c.email : cp.channel === 'WhatsApp' ? !!c.phone : true
  })
}

export function createCampaign(d: Data, p: Omit<Campaign, 'id' | 'no' | 'spent' | 'by' | 'sentOn' | 'reached'> & { spent?: number }, by: string): Campaign {
  if (!p.name.trim()) fail('Name the campaign.')
  if (!p.start || !p.end || p.end < p.start) fail('The end date must be on or after the start date.')
  if (!(p.budget >= 0)) fail('Enter the budget.')
  const c: Campaign = { ...p, name: p.name.trim(), id: uid('cmp'), no: nextNo(d, 'CMP'), spent: round2(p.spent ?? 0), by }
  ;(d.campaigns ??= []).push(c)
  audit(d, by, c.id, c.no, 'Campaign created', `${c.channel}: ${c.name}`)
  return c
}
export const campaignStatus = (c: Campaign, on = today()): CampaignStatus => (on < c.start ? 'Planned' : on > c.end ? 'Completed' : 'Running')

/** Send an email or WhatsApp campaign to its audience (in the demo nothing leaves the browser). */
export function sendCampaign(d: Data, id: string, by: string, on = today()) {
  const c = campaigns(d).find(x => x.id === id) ?? fail('Campaign not found.')
  if (c.channel !== 'Email' && c.channel !== 'WhatsApp') fail(`A ${c.channel.toLowerCase()} campaign is not sent from here. Record its enquiries as they come.`)
  if (c.sentOn) fail(`${c.no} was already sent on ${c.sentOn}.`)
  if (campaignStatus(c, on) !== 'Running') fail('Send it while the campaign is running, between its start and end dates.')
  if (!c.message.trim()) fail('Write the message first.')
  const to = audience(d, c)
  if (!to.length) fail('Nobody in the audience: check the stages and cities, and that contacts agreed to marketing.')
  c.sentOn = on; c.reached = to.length
  for (const x of to) x.lastContact = on
  audit(d, by, c.id, c.no, 'Sent', `${c.channel} to ${to.length} contacts`)
  return to.length
}
export function recordSpend(d: Data, id: string, amount: number, by: string) {
  const c = campaigns(d).find(x => x.id === id) ?? fail('Campaign not found.')
  if (!(amount > 0)) fail('Enter an amount above zero.')
  c.spent = round2(c.spent + amount)
  audit(d, by, c.id, c.no, 'Spend recorded', `AED ${amount.toFixed(2)}`)
}

/** What the campaign brought in: enquiries tagged with it, the quotations made from them and the orders won. */
export function campaignResults(d: Data, c: Campaign) {
  const enq = d.enquiries.filter(e => e.campaignId === c.id)
  const qIds = new Set(d.quotations.filter(q => q.enquiryId && enq.some(e => e.id === q.enquiryId)).map(q => q.id))
  const orders = d.salesOrders.filter(s => s.quoteId && qIds.has(s.quoteId) && s.status !== 'Cancelled')
  const won = round2(orders.reduce((s, o) => s + o.lines.reduce((t, l) => t + l.qty * l.price, 0), 0))
  return { enquiries: enq.length, quotes: qIds.size, orders: orders.length, won, roi: c.spent ? round2(won / c.spent) : null, costPerEnquiry: enq.length ? round2(c.spent / enq.length) : null }
}

/** Seed: a contact or two per company, three campaigns, and past enquiries traced to the two that have run. */
export function seedCrm(d: Data, T: string) {
  d.contacts = []
  const roles = ['Procurement Manager', 'Project Engineer', 'Facilities Manager', 'Accounts Payable', 'Site Supervisor']
  const extra: Record<string, [string, string]> = { c1: ['Deepa Nair', 'Project Engineer'], c3: ['Khalid Mansoori', 'Procurement Officer'], c5: ['Tomás Ruiz', 'Chief Engineer'], c7: ['Bilal Aziz', 'Accounts Payable'], c10: ['Nadia Farouk', 'Leasing & Operations'] }
  d.customers.filter(c => !c.internal && c.contact).forEach((c, i) => {
    d.contacts!.push({ id: uid('con'), name: c.contact, partyType: 'customer', partyId: c.id, role: roles[i % roles.length], email: c.email, phone: c.phone, primary: true, optIn: i % 4 !== 3, lastContact: addDays(T, -((i * 7) % 40) - 2) })
    const x = extra[c.id]
    if (x) d.contacts!.push({ id: uid('con'), name: x[0], partyType: 'customer', partyId: c.id, role: x[1], email: `${x[0].split(' ')[0].toLowerCase()}@${c.email.split('@')[1] ?? 'example.com'}`, phone: c.phone.replace(/\d{2}$/, '77'), optIn: true })
  })
  d.suppliers.filter(s => !s.internal && s.contact).forEach(s => d.contacts!.push({ id: uid('con'), name: s.contact, partyType: 'supplier', partyId: s.id, role: 'Sales', email: s.email, phone: s.phone, primary: true, optIn: false }))
  const expo = createCampaign(d, { name: 'Middle East Electricity expo stand', channel: 'Exhibition', start: addDays(T, -75), end: addDays(T, -72), budget: 18000, spent: 16450, stages: [], cities: [], message: 'Stand H4-12: LED retrofit and switchgear for contractors.' }, 'u1')
  const mail = createCampaign(d, { name: 'Year-end LED retrofit offer', channel: 'Email', start: addDays(T, -30), end: addDays(T, 20), budget: 2500, spent: 900, stages: ['Customer', 'Qualified'], cities: [], message: 'Swap old tubes for LED panels before year end: 8% off orders over AED 5,000, free delivery in the UAE.' }, 'u4')
  mail.sentOn = addDays(T, -28); mail.reached = audience(d, mail).length
  createCampaign(d, { name: 'Contractor WhatsApp broadcast: cable prices', channel: 'WhatsApp', start: addDays(T, 5), end: addDays(T, 19), budget: 600, stages: ['Customer', 'Lead', 'Qualified'], cities: ['Dubai', 'Sharjah'], message: 'This week\'s cable prices for contractors. Reply with your BOQ for a same-day quote.' }, 'u4')
  // trace enquiries: tenders and walk-ins in the fortnight after the expo, emails since the offer went out
  for (const e of d.enquiries) {
    if ((e.source === 'Tender' || e.source === 'Walk-in') && e.date >= expo.start && e.date <= addDays(expo.end, 14)) e.campaignId = expo.id
    else if (e.source === 'Email' && e.date >= mail.sentOn!) e.campaignId = mail.id
  }
}
