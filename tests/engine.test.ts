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
