import type { CompanyProfile, ModuleId } from './types'

export type IndustryId = 'trading' | 'retail' | 'services' | 'manufacturing' | 'contracting'
export interface IndustryProfile { id: IndustryId; name: string; blurb: string; later?: string }

/** Like ERPNext "domains": a company ticks one or more industries, and each screen shows when at least one ticked industry uses it. */
export const INDUSTRIES: IndustryProfile[] = [
  { id: 'trading', name: 'Trading and distribution', blurb: 'Buy and sell goods from warehouses: stock, transfers, receipts, returns and stock reports.' },
  { id: 'retail', name: 'Retail', blurb: 'Shops and showrooms selling from stock.', later: 'Point of sale is on the roadmap.' },
  { id: 'services', name: 'Services', blurb: 'Sell time, contracts or projects: quotations, invoices, bills, HR and finance. No stock screens.' },
  { id: 'manufacturing', name: 'Manufacturing', blurb: 'Buy raw materials, hold stock and sell finished goods.', later: 'Bills of materials and work orders are on the roadmap.' },
  { id: 'contracting', name: 'Contracting', blurb: 'Fit-out and MEP contractors: material requests to site, purchasing and stock.', later: 'Projects and timesheets are on the roadmap.' },
]
const STOCK: IndustryId[] = ['trading', 'retail', 'manufacturing', 'contracting']
/** Screens that only some industries use. Everything not listed is used by all. Keys are `module:page`. */
export const PAGE_NEEDS: Record<string, IndustryId[]> = {
  'reports:stock-valuation': STOCK, 'reports:ledger': STOCK, 'reports:in-transit': STOCK, 'reports:low-stock': STOCK, 'reports:stock-aging': STOCK,
  'inventory:stock': STOCK, 'inventory:transfers': STOCK,
  'procurement:receipts': STOCK, 'procurement:returns': STOCK, 'procurement:requests': ['trading', 'manufacturing', 'contracting', 'retail'],
}
export const pageKey = (m: ModuleId, p: string) => `${m}:${p}`
export const industriesOf = (c: CompanyProfile): IndustryId[] => (c.industries?.length ? c.industries : ['trading'])
export const industryLabel = (c: CompanyProfile) => industriesOf(c).map(i => INDUSTRIES.find(x => x.id === i)?.name ?? i).join(', ')
export const companyHidesModule = (c: CompanyProfile, m: ModuleId) => (c.hiddenModules ?? []).includes(m)
export const companyHidesPage = (c: CompanyProfile, m: ModuleId, p: string) => (c.hiddenPages ?? []).includes(pageKey(m, p))
/** Screens to switch off for a set of industries. */
export const hiddenFor = (ids: IndustryId[]) => Object.entries(PAGE_NEEDS).filter(([, need]) => !need.some(n => ids.includes(n))).map(([k]) => k)
/** Tick or untick an industry. At least one stays ticked. Replaces the company's switched-off screens with that mix's defaults. */
export function toggleIndustry(c: CompanyProfile, id: IndustryId): Pick<CompanyProfile, 'industries' | 'hiddenPages'> {
  const cur = industriesOf(c)
  const next = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]
  const ids = next.length ? next : cur
  return { industries: INDUSTRIES.map(i => i.id).filter(i => ids.includes(i)), hiddenPages: hiddenFor(ids) }
}
