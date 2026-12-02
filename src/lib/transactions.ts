import type { Data, ModuleId, PermAction } from './types'
import type { DrawerSpec } from './store'

/** Every transaction entry screen in one menu, grouped by area. Each screen still lives in its own module (same address,
 *  same permissions and switches) and stays in that module's menu too: Transactions is a second way in. */
export const TX_GROUPS = [
  { id: 'sales', label: 'Sales' }, { id: 'purchase', label: 'Purchase' }, { id: 'inventory', label: 'Inventory' },
  { id: 'finance', label: 'Finance' }, { id: 'hr', label: 'HR & Payroll' }, { id: 'production', label: 'Production & Projects' }, { id: 'crm', label: 'CRM' },
] as const
export type TxGroup = typeof TX_GROUPS[number]['id']
export interface TxDef {
  id: string; label: string; group: TxGroup; module: ModuleId; page: string; blurb: string
  /** "+ New" opens this, with the permission it needs. */
  create?: { spec: DrawerSpec; perm: [ModuleId, PermAction]; label?: string }
  count?: (d: Data) => number
}
const n = (a?: unknown[]) => (a ?? []).length
export const TRANSACTIONS: TxDef[] = [
  { id: 'enquiry', label: 'Enquiry', group: 'sales', module: 'sales', page: 'enquiries', blurb: 'A customer asks for a price.', create: { spec: { kind: 'enquiry-new' }, perm: ['sales', 'create'] }, count: d => d.enquiries.length },
  { id: 'quotation', label: 'Quotation', group: 'sales', module: 'sales', page: 'quotations', blurb: 'Prices offered, valid until a date.', create: { spec: { kind: 'quote-new' }, perm: ['sales', 'create'] }, count: d => d.quotations.length },
  { id: 'sales-order', label: 'Sales Order', group: 'sales', module: 'sales', page: 'orders', blurb: 'Confirmed order with salesman, discounts and credit checks.', create: { spec: { kind: 'so-new' }, perm: ['sales', 'create'] }, count: d => d.salesOrders.length },
  { id: 'delivery-invoice', label: 'Delivery & Tax Invoice', group: 'sales', module: 'sales', page: 'invoices', blurb: 'Each delivery issues stock and raises the tax invoice.', count: d => d.invoices.length },
  { id: 'sales-return', label: 'Sales Return / Credit Note', group: 'sales', module: 'sales', page: 'returns', blurb: 'Goods back from a customer against an invoice.', count: d => n(d.salesReturns) },
  { id: 'pos', label: 'Point of Sale', group: 'sales', module: 'sales', page: 'pos', blurb: 'Counter sales from a till.', count: d => n(d.posSales) },
  { id: 'commissions', label: 'Sales Commissions', group: 'sales', module: 'sales', page: 'commissions', blurb: 'Approve the month\'s commission into payroll.', count: d => n(d.commissionRuns) },
  { id: 'portal', label: 'Customer Portal', group: 'sales', module: 'sales', page: 'portal', blurb: 'Orders and payments customers place themselves.' },
  { id: 'material-request', label: 'Material Request', group: 'purchase', module: 'procurement', page: 'requests', blurb: 'Ask for goods from stock or a supplier.', create: { spec: { kind: 'mr-new' }, perm: ['procurement', 'create'] }, count: d => d.materialRequests.length },
  { id: 'rfq', label: 'Supplier Quotation (RFQ)', group: 'purchase', module: 'procurement', page: 'rfqs', blurb: 'Ask several suppliers and compare.', create: { spec: { kind: 'rfq-new' }, perm: ['procurement', 'create'] }, count: d => d.rfqs.length },
  { id: 'purchase-order', label: 'Purchase Order', group: 'purchase', module: 'procurement', page: 'orders', blurb: 'Order goods, with the supplier\'s last rate shown.', create: { spec: { kind: 'po-new' }, perm: ['procurement', 'create'] }, count: d => d.pos.length },
  { id: 'goods-receipt', label: 'Goods Receipt (GRN)', group: 'purchase', module: 'procurement', page: 'receipts', blurb: 'Receive goods against a purchase order.', count: d => d.pos.reduce((s, p) => s + p.receipts.length, 0) },
  { id: 'purchase-bill', label: 'Purchase Bill', group: 'purchase', module: 'finance', page: 'bills', blurb: 'The supplier\'s invoice, matched to the order.', create: { spec: { kind: 'bill-new' }, perm: ['finance', 'create'] }, count: d => d.bills.length },
  { id: 'purchase-return', label: 'Purchase Return / Debit Note', group: 'purchase', module: 'procurement', page: 'returns', blurb: 'Goods sent back to a supplier.', count: d => d.purchaseReturns.length },
  { id: 'landed-cost', label: 'Landed Cost', group: 'purchase', module: 'procurement', page: 'landed-costs', blurb: 'Freight, duty and clearing added to stock cost.', create: { spec: { kind: 'lcv-new' }, perm: ['procurement', 'create'] }, count: d => n(d.landedCosts) },
  { id: 'supplier-advance', label: 'Supplier Advance', group: 'purchase', module: 'procurement', page: 'advances', blurb: 'Money paid before the goods arrive.', count: d => n(d.supplierAdvances) },
  { id: 'opening-stock', label: 'Opening Stock', group: 'inventory', module: 'inventory', page: 'opening-stock', blurb: 'Stock and valuation by location and batch.', count: d => d.openings.length },
  { id: 'transfer', label: 'Stock Transfer (branch to branch)', group: 'inventory', module: 'inventory', page: 'transfers', blurb: 'Moves stock at cost: no profit or loss.', create: { spec: { kind: 'transfer-new' }, perm: ['inventory', 'create'] }, count: d => d.transfers.length },
  { id: 'material-issue', label: 'Material Issue / Receipt', group: 'inventory', module: 'inventory', page: 'entries', blurb: 'Goods used on a job, or received without an order.', create: { spec: { kind: 'ste-new', purpose: 'Material Issue' }, perm: ['inventory', 'post'], label: 'New issue' }, count: d => (d.stockEntries ?? []).filter(e => e.purpose === 'Material Issue' || e.purpose === 'Material Receipt').length },
  { id: 'damage', label: 'Damage / Write-off', group: 'inventory', module: 'inventory', page: 'damage', blurb: 'Broken, expired or missing goods to the P&L.', create: { spec: { kind: 'ste-new', purpose: 'Damage' }, perm: ['inventory', 'post'] }, count: d => (d.stockEntries ?? []).filter(e => e.purpose === 'Damage').length },
  { id: 'stock-count', label: 'Physical Stock Adjustment', group: 'inventory', module: 'inventory', page: 'count', blurb: 'Count the shelves; differences are booked.', count: d => (d.stockEntries ?? []).filter(e => e.purpose === 'Stock Count').length },
  { id: 'pick-list', label: 'Pick List', group: 'inventory', module: 'inventory', page: 'pick-lists', blurb: 'What to pick for today\'s deliveries.', count: d => n(d.pickLists) },
  { id: 'quality', label: 'Quality Inspection', group: 'inventory', module: 'inventory', page: 'quality', blurb: 'Check goods on receipt; failed lots are rejected.', count: d => n(d.inspections) },
  { id: 'receipt', label: 'Customer Receipt', group: 'finance', module: 'finance', page: 'receipts', blurb: 'Money received against invoices.', count: d => d.payments.filter(p => p.kind === 'receipt').length },
  { id: 'payment', label: 'Supplier Payment', group: 'finance', module: 'finance', page: 'supplier-payments', blurb: 'Pay bills by transfer or cheque.', create: { spec: { kind: 'supplier-pay' }, perm: ['finance', 'post'] }, count: d => d.payments.filter(p => p.kind === 'supplier').length },
  { id: 'pdc', label: 'Post-Dated Cheque', group: 'finance', module: 'finance', page: 'cheques', blurb: 'Cheques received or issued, held until their date.', create: { spec: { kind: 'pdc-new', direction: 'in' }, perm: ['finance', 'post'], label: 'Cheque received' }, count: d => n(d.pdcs) },
  { id: 'cheque-print', label: 'Cheque Printing', group: 'finance', module: 'finance', page: 'cheque-printing', blurb: 'Print payee, amount in words and figures on the leaf.' },
  { id: 'journal', label: 'Journal Voucher', group: 'finance', module: 'finance', page: 'journal', blurb: 'Manual double entry.', create: { spec: { kind: 'journal-new' }, perm: ['finance', 'post'] }, count: d => d.journals.filter(j => !j.auto).length },
  { id: 'amortization', label: 'Amortization (prepaid)', group: 'finance', module: 'finance', page: 'amortization', blurb: 'Rent, insurance and licences spread month by month.', count: d => n(d.amortizations) },
  { id: 'depreciation', label: 'Depreciation', group: 'finance', module: 'finance', page: 'assets', blurb: 'Monthly charge on fixed assets.', count: d => n(d.assets) },
  { id: 'reminders', label: 'Payment Reminders', group: 'finance', module: 'finance', page: 'reminders', blurb: 'Chase overdue invoices by letter.' },
  { id: 'opening-balances', label: 'Opening Balances', group: 'finance', module: 'finance', page: 'opening', blurb: 'Starting balances on the go-live date.' },
  { id: 'group', label: 'Inter-company Charges', group: 'finance', module: 'finance', page: 'group', blurb: 'Charges between group companies, invoiced both sides.' },
  { id: 'fx-revaluation', label: 'Exchange Revaluation', group: 'finance', module: 'finance', page: 'fx-revaluation', blurb: 'Revalue foreign-currency balances at month end.' },
  { id: 'period-close', label: 'Period Close', group: 'finance', module: 'finance', page: 'period-close', blurb: 'Lock a month once its books are final.' },
  { id: 'payroll', label: 'Payroll Run', group: 'hr', module: 'hr', page: 'payroll', blurb: 'Monthly salaries through WPS.', count: d => d.payrolls.length },
  { id: 'leave', label: 'Leave Request', group: 'hr', module: 'hr', page: 'leave', blurb: 'Annual, sick and unpaid leave.', create: { spec: { kind: 'leave-new' }, perm: ['hr', 'create'] }, count: d => d.leaves.length },
  { id: 'claim', label: 'Expense Claim', group: 'hr', module: 'hr', page: 'claims', blurb: 'Staff spends, approved and reimbursed.', create: { spec: { kind: 'claim-new' }, perm: ['hr', 'create'] }, count: d => n(d.claims) },
  { id: 'settlement', label: 'End of Service', group: 'hr', module: 'hr', page: 'gratuity', blurb: 'Gratuity and final settlement.', count: d => n(d.settlements) },
  { id: 'attendance', label: 'Attendance', group: 'hr', module: 'hr', page: 'attendance', blurb: 'Monthly absence and overtime for payroll.' },
  { id: 'checkin', label: 'Check-in', group: 'hr', module: 'hr', page: 'checkins', blurb: 'Daily in and out times from the device or phone.', count: d => n(d.checkins) },
  { id: 'documents', label: 'Visas & Documents', group: 'hr', module: 'hr', page: 'documents', blurb: 'Renew visas, Emirates IDs and passports.' },
  { id: 'recruitment', label: 'Recruitment', group: 'hr', module: 'hr', page: 'recruitment', blurb: 'Openings, applicants and offers.' },
  { id: 'appraisal', label: 'Appraisals', group: 'hr', module: 'hr', page: 'appraisals', blurb: 'Yearly reviews and ratings.' },
  { id: 'work-order', label: 'Work Order', group: 'production', module: 'manufacturing', page: 'work-orders', blurb: 'Make items from their bill of materials.', create: { spec: { kind: 'wo-new' }, perm: ['manufacturing', 'create'] }, count: d => n(d.workOrders) },
  { id: 'timesheet', label: 'Timesheet', group: 'production', module: 'projects', page: 'timesheets', blurb: 'Hours worked on projects.', create: { spec: { kind: 'time-new' }, perm: ['projects', 'create'] }, count: d => n(d.timesheets) },
  { id: 'subcontracting', label: 'Subcontracting', group: 'production', module: 'manufacturing', page: 'subcontracting', blurb: 'Send materials out to be made by a subcontractor.' },
  { id: 'estimate', label: 'Estimate / BOQ', group: 'production', module: 'projects', page: 'estimates', blurb: 'Price a job line by line before quoting.' },
  { id: 'task', label: 'Project Tasks', group: 'production', module: 'projects', page: 'tasks', blurb: 'Who does what, on a board.' },
  { id: 'deal', label: 'Pipeline Deal', group: 'crm', module: 'crm', page: 'pipeline', blurb: 'Leads and deals through to won or lost.', create: { spec: { kind: 'deal-new' }, perm: ['crm', 'create'] }, count: d => n(d.deals) },
  { id: 'campaign', label: 'Campaign', group: 'crm', module: 'crm', page: 'campaigns', blurb: 'Email and WhatsApp campaigns to customers.' },
]
export const txGroupLabel = (g: string) => TX_GROUPS.find(x => x.id === g)?.label ?? g
