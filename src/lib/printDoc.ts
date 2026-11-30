// Printable documents (tax invoice, proforma, credit note, delivery note) as a clean A4 page.
// Printed through a hidden frame so it works offline and without pop-ups; "Save as PDF" in the print dialog gives the PDF.
import type { Data } from './types'
import { VAT_RATE } from './engine'

export type DocKind = 'tax-invoice' | 'proforma' | 'credit-note' | 'delivery-note'
const TITLE: Record<DocKind, [string, string]> = {
  'tax-invoice': ['Tax Invoice', 'فاتورة ضريبية'], proforma: ['Proforma Invoice', 'فاتورة مبدئية'],
  'credit-note': ['Tax Credit Note', 'إشعار دائن ضريبي'], 'delivery-note': ['Delivery Note', 'إذن تسليم'],
}
export interface PrintSpec {
  kind: DocKind; no: string; date: string; customerId: string
  meta: [string, string][]; lines: { sku: string; qty: number; price?: number }[]; note?: string
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const aed = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const dmy = (iso: string) => iso ? iso.split('-').reverse().join('/') : ''

export function docHtml(d: Data, p: PrintSpec): string {
  const c = d.company, cust = d.customers.find(x => x.id === p.customerId)
  const priced = p.kind !== 'delivery-note'
  const rows = p.lines.map((l, i) => {
    const it = d.items.find(x => x.sku === l.sku); const net = l.qty * (l.price ?? 0); const vat = net * VAT_RATE
    return `<tr><td>${i + 1}</td><td><b>${esc(l.sku)}</b><br><span class="m">${esc(it?.name)}</span></td><td class="n">${l.qty} ${esc(it?.uom ?? '')}</td>${priced ? `<td class="n">${aed(l.price ?? 0)}</td><td class="n">${aed(net)}</td><td class="n">5%</td><td class="n">${aed(vat)}</td><td class="n">${aed(net + vat)}</td>` : ''}</tr>`
  }).join('')
  const net = p.lines.reduce((s, l) => s + l.qty * (l.price ?? 0), 0), vat = Math.round(net * VAT_RATE * 100) / 100
  const sign = p.kind === 'credit-note' ? '−' : ''
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(TITLE[p.kind][0])} ${esc(p.no)}</title><style>
  @page { size: A4; margin: 14mm }
  body { font: 12px/1.45 system-ui, -apple-system, "Segoe UI", Arial, sans-serif; color: #111827; margin: 0 }
  .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid ${esc(c.brandColor ?? '#0f766e')}; padding-bottom: 10px }
  .co b { font-size: 16px } .m { color: #6b7280 } h1 { margin: 0; font-size: 20px; text-align: right } h1 span { display: block; font-size: 15px; font-weight: 600; color: #374151 }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 14px 0 }
  .box { border: 1px solid #e5e7eb; border-radius: 6px; padding: 8px 10px } .box h3 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; color: #6b7280; letter-spacing: .04em }
  table { width: 100%; border-collapse: collapse } th { text-align: left; font-size: 11px; background: #f3f4f6; padding: 6px; border-bottom: 1px solid #d1d5db } td { padding: 6px; border-bottom: 1px solid #eef0f3; vertical-align: top }
  .n { text-align: right; white-space: nowrap } .tot { margin-left: auto; width: 300px; margin-top: 10px } .tot td { border: 0; padding: 3px 6px } .tot tr:last-child td { font-weight: 700; font-size: 14px; border-top: 2px solid #111827 }
  .note { margin-top: 18px; padding: 8px 10px; background: #f9fafb; border-radius: 6px } .sig { display: flex; justify-content: space-between; margin-top: 46px } .sig div { border-top: 1px solid #9ca3af; width: 200px; padding-top: 4px; color: #6b7280 }
  .foot { margin-top: 20px; font-size: 10px; color: #9ca3af; text-align: center }
  </style></head><body>
  <div class="top"><div class="co"><b>${esc(c.legalName)}</b><br>${esc(c.address)}<br>${esc(c.phone)} · ${esc(c.email)}<br><b>TRN ${esc(c.trn)}</b></div>
  <h1>${esc(TITLE[p.kind][0])}<span dir="rtl">${TITLE[p.kind][1]}</span></h1></div>
  <div class="grid"><div class="box"><h3>${p.kind === 'delivery-note' ? 'Deliver to' : 'Bill to'}</h3><b>${esc(cust?.name)}</b><br>${esc(cust?.contact)} · ${esc(cust?.phone)}<br>${esc(cust?.city)}${cust?.trn ? `<br>TRN ${esc(cust.trn)}` : ''}</div>
  <div class="box"><h3>Document</h3><table>${[['Number', p.no], ['Date', dmy(p.date)], ...p.meta].map(([k, v]) => `<tr><td class="m" style="border:0;padding:1px 0">${esc(k)}</td><td style="border:0;padding:1px 0"><b>${esc(v)}</b></td></tr>`).join('')}</table></div></div>
  <table><thead><tr><th>#</th><th>Item</th><th class="n">Qty</th>${priced ? '<th class="n">Unit price</th><th class="n">Taxable amount</th><th class="n">VAT rate</th><th class="n">VAT</th><th class="n">Total (AED)</th>' : ''}</tr></thead><tbody>${rows}</tbody></table>
  ${priced ? `<table class="tot"><tr><td>Total excluding VAT</td><td class="n">${sign}AED ${aed(net)}</td></tr><tr><td>VAT 5%</td><td class="n">${sign}AED ${aed(vat)}</td></tr><tr><td>Total including VAT</td><td class="n">${sign}AED ${aed(net + vat)}</td></tr></table>` : ''}
  ${p.note ? `<div class="note">${esc(p.note)}</div>` : ''}
  <div class="sig"><div>Prepared by</div><div>${p.kind === 'delivery-note' ? 'Received by (name, signature, date)' : 'Authorised signatory'}</div></div>
  <div class="foot">Prepared in Qanat ERP · demo document · amounts in UAE dirhams</div>
  </body></html>`
}

/** Print a document through a hidden frame. */
export function printDocument(d: Data, p: PrintSpec) {
  const f = document.createElement('iframe')
  f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  f.setAttribute('data-testid', 'print-frame'); f.setAttribute('data-doc', p.kind)
  document.body.appendChild(f)
  const w = f.contentWindow!; w.document.open(); w.document.write(docHtml(d, p)); w.document.close()
  setTimeout(() => { try { w.focus(); w.print() } catch { /* ignore */ } setTimeout(() => f.remove(), 60000) }, 250)
}
