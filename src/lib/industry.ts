import type { CompanyProfile, ModuleId } from './types'

export type IndustryId = 'trading' | 'services' | 'mixed'
export interface IndustryProfile { id: IndustryId; name: string; blurb: string; hiddenModules: ModuleId[]; hiddenPages: string[] }

/** Stock-only screens a service company does not need. Keys are `module:page`. */
const STOCK_PAGES = [
  'reports:stock-valuation', 'reports:ledger', 'reports:in-transit', 'reports:low-stock', 'reports:stock-aging',
  'procurement:receipts', 'inventory:stock', 'inventory:transfers',
]

export const INDUSTRIES: IndustryProfile[] = [
  { id: 'trading', name: 'Trading', blurb: 'Buy and sell goods from warehouses: stock, transfers, goods receipts and stock reports.', hiddenModules: [], hiddenPages: [] },
  { id: 'services', name: 'Services', blurb: 'Sell time, projects or contracts: quotations, invoices, bills, HR and finance. Stock screens are hidden.', hiddenModules: [], hiddenPages: STOCK_PAGES },
  { id: 'mixed', name: 'Trading and services', blurb: 'Everything on: sell goods from stock and bill service work.', hiddenModules: [], hiddenPages: [] },
]
export const industryOf = (c: CompanyProfile) => INDUSTRIES.find(i => i.id === (c.industry ?? 'trading')) ?? INDUSTRIES[0]
export const pageKey = (m: ModuleId, p: string) => `${m}:${p}`
export const companyHidesModule = (c: CompanyProfile, m: ModuleId) => (c.hiddenModules ?? []).includes(m)
export const companyHidesPage = (c: CompanyProfile, m: ModuleId, p: string) => (c.hiddenPages ?? []).includes(pageKey(m, p))
/** Apply an industry preset: replaces the company's switched-off modules and screens. */
export const presetFor = (id: IndustryId): Pick<CompanyProfile, 'industry' | 'hiddenModules' | 'hiddenPages'> => {
  const p = INDUSTRIES.find(i => i.id === id)!
  return { industry: id, hiddenModules: [...p.hiddenModules], hiddenPages: [...p.hiddenPages] }
}
