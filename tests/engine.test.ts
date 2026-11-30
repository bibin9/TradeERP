import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seedData } from '../src/lib/seed'
import { balance, buildIndex, createTransfer, dispatchTransfer, receiveTransfer, receivePO, lowStock, transitLines, createSO, deliverSO } from '../src/lib/engine'
import { today } from '../src/lib/util'

const MAIN = 'WH-DXB-MAIN', SHJ = 'WH-SHJ'
const inTransit = (d: ReturnType<typeof seedData>, id: string) => transitLines(buildIndex(d), today()).filter(l => l.transfer.id === id).reduce((s, l) => s + l.outstanding, 0)

test('seed matches the LED-12 demo scenario', () => {
  const d = seedData()
  assert.equal(balance(d, 'LED-12', MAIN), 84)
  assert.equal(balance(d, 'LED-12', SHJ), 6)
  assert.equal(d.items.find(i => i.sku === 'LED-12')!.barcode, '100002')
  assert.equal(d.items.find(i => i.sku === 'LED-12')!.reorderLevel, 10)
  const open = d.transfers.filter(t => t.status !== 'Received' && t.lines.some(l => l.sku === 'LED-12'))
  assert.equal(open.length, 0, 'no open LED-12 transfer')
  assert.ok(lowStock(buildIndex(d), new Set([SHJ])).some(r => r.sku === 'LED-12'))
  for (const [k, v] of buildIndex(d).balance) assert.ok(v >= 0, `negative stock ${k}`)
})

test('transfer journey: dispatch, then receive updates stock, transit and low stock', () => {
  const d = seedData()
  const t = createTransfer(d, { fromWh: MAIN, toWh: SHJ, lines: [{ sku: 'LED-12', qty: 20 }] })
  assert.equal(balance(d, 'LED-12', MAIN), 84, 'draft posts nothing')
  dispatchTransfer(d, t.id)
  assert.equal(balance(d, 'LED-12', MAIN), 64)
  assert.equal(balance(d, 'LED-12', SHJ), 6)
  assert.equal(inTransit(d, t.id), 20)
  receiveTransfer(d, t.id, [{ sku: 'LED-12', qty: 20 }])
  assert.equal(balance(d, 'LED-12', SHJ), 26)
  assert.equal(inTransit(d, t.id), 0)
  assert.equal(t.status, 'Received')
  assert.ok(!lowStock(buildIndex(d), new Set([SHJ])).some(r => r.sku === 'LED-12'))
  const mv = d.movements.filter(m => m.docId === t.id)
  assert.deepEqual(mv.map(m => [m.kind, m.wh, m.qty]), [['TRANSFER_OUT', MAIN, -20], ['TRANSFER_IN', SHJ, 20]])
})

test('partial receipt, excess receipt and duplicate posting are handled', () => {
  const d = seedData()
  const t = createTransfer(d, { fromWh: MAIN, toWh: SHJ, lines: [{ sku: 'LED-12', qty: 20 }] })
  dispatchTransfer(d, t.id)
  assert.throws(() => dispatchTransfer(d, t.id), /already been dispatched/)
  receiveTransfer(d, t.id, [{ sku: 'LED-12', qty: 8 }])
  assert.equal(t.status, 'Partially Received')
  assert.equal(inTransit(d, t.id), 12)
  assert.throws(() => receiveTransfer(d, t.id, [{ sku: 'LED-12', qty: 13 }]), /only 12 outstanding/)
  receiveTransfer(d, t.id, [{ sku: 'LED-12', qty: 12 }])
  assert.throws(() => receiveTransfer(d, t.id, [{ sku: 'LED-12', qty: 1 }]), /already fully received/)
  assert.equal(balance(d, 'LED-12', SHJ), 26)
})

test('insufficient stock blocks dispatch and delivery', () => {
  const d = seedData()
  const t = createTransfer(d, { fromWh: SHJ, toWh: MAIN, lines: [{ sku: 'LED-12', qty: 7 }] })
  assert.throws(() => dispatchTransfer(d, t.id), /Not enough LED-12/)
  assert.equal(balance(d, 'LED-12', SHJ), 6)
  const so = createSO(d, { customerId: 'c4', wh: SHJ, lines: [{ sku: 'LED-12', qty: 9, price: 38 }] })
  assert.throws(() => deliverSO(d, so.id), /Not enough LED-12/)
})

test('purchase order partial receipt updates stock and remaining quantity', () => {
  const d = seedData()
  const po = d.pos.find(p => p.status === 'Partially Received')!
  const line = po.lines[0]
  const before = balance(d, line.sku, po.wh)
  const remaining = line.qty - line.received
  receivePO(d, po.id, [{ sku: line.sku, qty: 10 }])
  assert.equal(balance(d, line.sku, po.wh), before + 10)
  assert.equal(line.qty - line.received, remaining - 10)
  assert.throws(() => receivePO(d, po.id, [{ sku: line.sku, qty: remaining }]), /only \d+ remaining/)
})

test('sales delivery issues stock, raises an invoice and blocks a second delivery', () => {
  const d = seedData()
  const so = createSO(d, { customerId: 'c1', wh: MAIN, lines: [{ sku: 'LED-12', qty: 4, price: 38 }] })
  const inv = deliverSO(d, so.id)
  assert.equal(balance(d, 'LED-12', MAIN), 80)
  assert.equal(inv.net, 152); assert.equal(inv.vat, 7.6); assert.equal(inv.total, 159.6)
  assert.throws(() => deliverSO(d, so.id), /already been delivered/)
})

import { createMR, mrPlan, mrTransfer, mrToRFQ, recordOffer, compareRFQ, awardRFQ, createPurchaseReturn, returnable, releaseHold } from '../src/lib/buying'
import { decide } from '../src/lib/approvals'
import { createBillFromPO, billBalance, journalFor, trialBalance } from '../src/lib/accounting'

test('material request: approval, transfer from spare stock, rest to RFQ, award raises a PO', () => {
  const d = seedData()
  const owner = d.users.find(u => u.id === 'u1')!
  const mr = createMR(d, { wh: SHJ, neededBy: today(), purpose: 'Test job', lines: [{ sku: 'LED-12', qty: 300 }] }, 'u3')
  assert.equal(mr.status, 'Awaiting approval')
  assert.throws(() => mrTransfer(d, mr.id, 'u3'), /waiting for approval/)
  decide(d, mr.approvalId!, owner, true)
  assert.equal(mr.status, 'Approved')
  const plan = mrPlan(d, mr)[0]
  assert.equal(plan.fromWh, MAIN)
  assert.ok(plan.transfer > 0 && plan.buy > 0)
  mrTransfer(d, mr.id, 'u1')
  assert.ok(mr.lines[0].viaTransfer >= plan.transfer, 'takes spare stock from every warehouse that has it')
  if (plan.buy > 0) {
    const rfq = mrToRFQ(d, mr.id, ['s1', 's2'], 'u1')
    assert.equal(mr.status, 'Fulfilled')
    recordOffer(d, rfq.id, { supplierId: 's1', sku: 'LED-12', price: 25, leadDays: 5 }, 'u1')
    recordOffer(d, rfq.id, { supplierId: 's2', sku: 'LED-12', price: 23, leadDays: 8 }, 'u1')
    assert.equal(compareRFQ(d, rfq).best, 's2')
    assert.throws(() => awardRFQ(d, rfq.id, 's1', '', 'u1'), /not the lowest/)
    const po = awardRFQ(d, rfq.id, 's1', 'Faster delivery', 'u1')
    assert.equal(po.lines[0].cost, 25)
    assert.equal(rfq.status, 'Awarded')
  }
})

test('purchase return before billing comes off the bill; after billing a debit note reduces the balance', () => {
  const d = seedData()
  const po = d.pos.find(p => p.status === 'Open' && !p.approvalId)!
  receivePO(d, po.id, po.lines.map(l => ({ sku: l.sku, qty: l.qty })))
  const sku = po.lines[0].sku, cost = po.lines[0].cost
  const r1 = createPurchaseReturn(d, { poId: po.id, reason: 'Damaged', lines: [{ sku, qty: 1 }] }, 'u3')
  assert.equal(r1.mode, 'before-bill')
  const full = po.lines.reduce((s, l) => s + l.qty * l.cost, 0)
  const bill = createBillFromPO(d, po.id, { supplierRef: 'T-1', supplierTotal: 1 })
  assert.equal(bill.net, Math.round((full - cost) * 100) / 100)
  assert.ok(bill.hold, 'mismatched supplier total puts the bill on hold')
  releaseHold(d, bill.id, d.users.find(u => u.id === 'u2')!, 'Credit note to follow')
  assert.equal(bill.hold, undefined)
  const before = billBalance(bill)
  const r2 = createPurchaseReturn(d, { poId: po.id, reason: 'Wrong spec', lines: [{ sku, qty: 1 }] }, 'u3')
  assert.equal(r2.mode, 'debit-note')
  assert.equal(billBalance(bill), Math.round((before - r2.total) * 100) / 100)
  assert.equal(returnable(d, po.id).find(x => x.sku === sku)!.returned, 2)
  const idx = buildIndex(d)
  const tb = trialBalance(idx, journalFor(idx), today())
  assert.ok(tb.balanced, 'books still balance')
})

test('starter edition: no approval steps for quotes, orders or material requests', async () => {
  const d = seedData()
  const { createPOWithApproval } = await import('../src/lib/approvals')
  const { createMR } = await import('../src/lib/buying')
  d.company.edition = 'starter'
  const sup = d.suppliers[0].id, it = d.items[0]
  const po = createPOWithApproval(d, { supplierId: sup, wh: d.warehouses[0].id, lines: [{ sku: it.sku, qty: 10000, cost: it.cost }] }, 'u4')
  assert.notEqual(po.status, 'Awaiting approval')
  const mr = createMR(d, { wh: d.warehouses[0].id, neededBy: '2099-01-01', purpose: 'Site', lines: [{ sku: it.sku, qty: 5 }] }, 'u3')
  assert.equal(mr.status, 'Approved')
})

test('selling: part delivery invoices what went out, return issues a credit note, refund clears the credit, books balance', async () => {
  const { deliveriesOf, invoiceBalance: ib } = await import('../src/lib/engine')
  const { createSalesReturn, refundCustomer } = await import('../src/lib/selling')
  const { journalFor, trialBalance } = await import('../src/lib/accounting')
  const d = seedData()
  const so = createSO(d, { customerId: 'c4', wh: MAIN, lines: [{ sku: 'LED-12', qty: 10, price: 40 }] })
  const inv1 = deliverSO(d, so.id, today(), [{ sku: 'LED-12', qty: 4 }])
  assert.equal(so.status, 'Partly delivered')
  assert.equal(inv1.net, 160)
  assert.throws(() => deliverSO(d, so.id, today(), [{ sku: 'LED-12', qty: 7 }]))
  const inv2 = deliverSO(d, so.id)
  assert.equal(so.status, 'Delivered'); assert.equal(inv2.net, 240); assert.equal(deliveriesOf(so).length, 2)
  // pay the first invoice in full, then return 2 → credit due 84
  inv1.paid = inv1.total
  const before = balance(d, 'LED-12', MAIN)
  const r = createSalesReturn(d, { invoiceId: inv1.id, lines: [{ sku: 'LED-12', qty: 2 }], reason: 'Damaged' }, 'u4')
  assert.equal(r.total, 84); assert.equal(balance(d, 'LED-12', MAIN), before + 2); assert.equal(ib(inv1), -84)
  assert.throws(() => createSalesReturn(d, { invoiceId: inv1.id, lines: [{ sku: 'LED-12', qty: 3 }], reason: 'x' }, 'u4'))
  refundCustomer(d, inv1.id, 84)
  assert.equal(ib(inv1), 0)
  const idx = buildIndex(d); const tb = trialBalance(idx, journalFor(idx), today())
  assert.ok(tb.balanced, 'books balance')
})

test('credit limit: an order over the limit waits on hold until Finance releases it', async () => {
  const { customerExposure } = await import('../src/lib/engine')
  const { decide } = await import('../src/lib/approvals')
  const d = seedData()
  const c = d.customers.find(x => x.id === 'c4')!
  c.creditLimit = customerExposure(d, 'c4') + 100
  const so = createSO(d, { customerId: 'c4', wh: MAIN, lines: [{ sku: 'LED-12', qty: 5, price: 40 }], by: 'u4' })
  assert.equal(so.status, 'On credit hold')
  assert.throws(() => deliverSO(d, so.id))
  decide(d, so.approvalId!, d.users.find(u => u.id === 'u2')!, true)
  assert.equal(so.status, 'Confirmed')
  deliverSO(d, so.id)
  assert.equal(so.status, 'Delivered')
})
