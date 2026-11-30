import { SRNNew, SRNView } from './Selling'
import { BOMView, BOMNew, WOView, WONew } from './Manufacturing'
import { ProjectView, ProjectNew, TimeNew, ServiceView, ServiceNew } from './Projects'
import { AssetView, AssetNew, ClaimView, ClaimNew } from './Control'
import { PDCView, PDCNew } from './Cheques'
import { STEView, STENew, LCVView, LCVNew } from './StockDocs'
import { useApp } from '../lib/store'
import { ItemDrawer, TransferNew, TransferView, PONew, POView, SONew, SOView, InvoiceView, OpeningView } from './Docs'
import { DealView, DealNew } from './Deals'
import { EnquiryView, EnquiryNew, QuoteNew, QuoteView } from './Quotes'
import { MRView, MRNew, RFQView, RFQNew, PRNView, PRNNew } from './Buying'
import { BillView, BillNew, SupplierPay, PaymentView, JournalView, JournalNew } from './Books'
import { EmployeeView, LeaveNew, PayrollView, Payslip } from './People'
import { ItemForm, PartyForm, PartyView, WarehouseForm, BranchForm, AccountForm } from './Masters'

export function Drawers() {
  const { drawers } = useApp()
  const d = drawers[drawers.length - 1]
  if (!d) return null
  const k = JSON.stringify(d) + drawers.length
  switch (d.kind) {
    case 'item': return <ItemDrawer key={k} sku={d.sku} />
    case 'item-new': return <ItemForm key={k} />
    case 'item-edit': return <ItemForm key={k} sku={d.sku} />
    case 'transfer': return <TransferView key={k} id={d.id} />
    case 'transfer-new': return <TransferNew key={k} preset={d.preset} />
    case 'po': return <POView key={k} id={d.id} />
    case 'po-new': return <PONew key={k} preset={d.preset} />
    case 'so': return <SOView key={k} id={d.id} />
    case 'so-new': return <SONew key={k} />
    case 'deal': return <DealView key={k} id={d.id} />
    case 'deal-new': return <DealNew key={k} preset={d.preset} />
    case 'enquiry': return <EnquiryView key={k} id={d.id} />
    case 'enquiry-new': return <EnquiryNew key={k} />
    case 'quote-new': return <QuoteNew key={k} />
    case 'quote': return <QuoteView key={k} id={d.id} />
    case 'mr': return <MRView key={k} id={d.id} />
    case 'mr-new': return <MRNew key={k} />
    case 'rfq': return <RFQView key={k} id={d.id} />
    case 'rfq-new': return <RFQNew key={k} />
    case 'prn': return <PRNView key={k} id={d.id} />
    case 'ste': return <STEView key={k} id={d.id} />
    case 'ste-new': return <STENew key={k} purpose={d.purpose} />
    case 'lcv': return <LCVView key={k} id={d.id} />
    case 'lcv-new': return <LCVNew key={k} receiptNo={d.receiptNo} />
    case 'pdc': return <PDCView key={k} id={d.id} />
    case 'wo': return <WOView key={k} id={d.id} />
    case 'wo-new': return <WONew key={k} bomId={d.bomId} />
    case 'bom': return <BOMView key={k} id={d.id} />
    case 'bom-new': return <BOMNew key={k} />
    case 'project': return <ProjectView key={k} id={d.id} />
    case 'project-new': return <ProjectNew key={k} />
    case 'time-new': return <TimeNew key={k} projectId={d.projectId} />
    case 'service': return <ServiceView key={k} id={d.id} />
    case 'service-new': return <ServiceNew key={k} />
    case 'asset': return <AssetView key={k} id={d.id} />
    case 'asset-new': return <AssetNew key={k} />
    case 'claim': return <ClaimView key={k} id={d.id} />
    case 'claim-new': return <ClaimNew key={k} />
    case 'pdc-new': return <PDCNew key={k} direction={d.direction} partyId={d.partyId} />
    case 'srn': return <SRNView key={k} id={d.id} />
    case 'srn-new': return <SRNNew key={k} invoiceId={d.invoiceId} />
    case 'prn-new': return <PRNNew key={k} poId={d.poId} />
    case 'invoice': return <InvoiceView key={k} id={d.id} />
    case 'opening': return <OpeningView key={k} id={d.id} />
    case 'party': return <PartyView key={k} type={d.type} id={d.id} />
    case 'party-new': return <PartyForm key={k} type={d.type} />
    case 'party-edit': return <PartyForm key={k} type={d.type} id={d.id} />
    case 'warehouse-new': return <WarehouseForm key={k} />
    case 'branch-new': return <BranchForm key={k} />
    case 'account-new': return <AccountForm key={k} />
    case 'bill': return <BillView key={k} id={d.id} />
    case 'bill-new': return <BillNew key={k} poId={d.poId} />
    case 'supplier-pay': return <SupplierPay key={k} supplierId={d.supplierId} billId={d.billId} />
    case 'payment': return <PaymentView key={k} id={d.id} />
    case 'journal': return <JournalView key={k} id={d.id} />
    case 'journal-new': return <JournalNew key={k} />
    case 'employee': return <EmployeeView key={k} id={d.id} />
    case 'leave-new': return <LeaveNew key={k} empId={d.empId} />
    case 'payroll': return <PayrollView key={k} id={d.id} />
    case 'payslip': return <Payslip key={k} runId={d.runId} empId={d.empId} />
  }
}
