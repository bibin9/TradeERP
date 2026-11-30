import { useState } from 'react'
import { MasterSelect } from '../components/MasterSelect'
import { ScanLine, Trash2, Plus } from 'lucide-react'
import { useApp } from '../lib/store'
import { journalFor } from '../lib/accounting'
import { Btn } from '../components/ui'
import { fmtAED, fmtDate } from '../lib/util'
import type { Item } from '../lib/types'

export interface EditLine { sku: string; qty: number; amount?: number }

export function findItem(items: Item[], code: string): Item | undefined {
  const c = code.trim().toLowerCase()
  if (!c) return undefined
  return items.find(i => i.barcode === c) ?? items.find(i => i.sku.toLowerCase() === c)
}

/** Line entry with barcode/SKU scanning. Keyboard-style scanners type the code and press Enter. */
export function LineEditor({ lines, onChange, amountLabel, defaultAmount, info }: {
  lines: EditLine[]; onChange: (l: EditLine[]) => void; amountLabel?: string; defaultAmount?: (it: Item) => number
  info?: (sku: string, qty: number) => React.ReactNode
}) {
  const { idx, toast } = useApp()
  const [code, setCode] = useState('')
  // lines are always in the stock unit; a line can be entered in a bigger unit (BOX of 10) and is converted
  const [unit, setUnit] = useState<Record<string, string>>({})
  const factorOf = (sku: string) => idx.items.get(sku)?.uoms?.find(u => u.uom === unit[sku])?.factor ?? 1
  const add = (it: Item) => {
    const ex = lines.find(l => l.sku === it.sku)
    if (ex) onChange(lines.map(l => (l.sku === it.sku ? { ...l, qty: l.qty + 1 } : l)))
    else onChange([...lines, { sku: it.sku, qty: 1, amount: defaultAmount?.(it) }])
  }
  const scan = () => {
    const it = findItem(idx.data.items, code)
    if (!it) { toast('err', `No item found for “${code}”. Try a barcode such as 100002 or a SKU such as LED-12.`); return }
    add(it); setCode('')
  }
  return (
    <div className="lines">
      <div className="scan-row">
        <label className="scan"><ScanLine size={16} aria-hidden />
          <input value={code} onChange={e => setCode(e.target.value)} placeholder="Scan or type barcode / SKU, then Enter" aria-label="Scan or type barcode or SKU"
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); scan() } }} data-testid="scan-input" /></label>
        <MasterSelect kind="item" value="" aria-label="Add item" onChange={v => { const it = idx.items.get(v); if (it) add(it) }} testid="line-add-item">
          <option value="">Add item…</option>{idx.data.items.map(i => <option key={i.sku} value={i.sku}>{i.sku} · {i.name}</option>)}
        </MasterSelect>
      </div>
      <table className="dt line-table">
        <thead><tr><th>Item</th><th className="num">Quantity</th>{amountLabel && <th className="num">{amountLabel} (AED)</th>}{info && <th>Availability</th>}<th aria-label="Remove" /></tr></thead>
        <tbody>
          {lines.length === 0 && <tr><td colSpan={5} className="empty-cell">No lines yet. Scan a barcode or pick an item above.</td></tr>}
          {lines.map((l, i) => {
            const it = idx.items.get(l.sku)
            return (
              <tr key={l.sku}>
                <td><b>{l.sku}</b> <span className="muted">{it?.name}</span></td>
                <td className="num"><span className="qty-in"><input type="number" min={1} step={1} value={l.qty ? l.qty / factorOf(l.sku) : ''} aria-label={`Quantity for ${l.sku}`} data-testid={`qty-${l.sku}`}
                  onChange={e => onChange(lines.map((x, j) => (j === i ? { ...x, qty: Math.max(0, Math.floor(Number(e.target.value))) * factorOf(l.sku) } : x)))} />
                  {it?.uoms?.length ? <select className="uom-sel" value={unit[l.sku] ?? it.uom} aria-label={`Unit for ${l.sku}`} data-testid={`uom-${l.sku}`} onChange={e => { const f = it.uoms?.find(u => u.uom === e.target.value)?.factor ?? 1; setUnit({ ...unit, [l.sku]: e.target.value }); onChange(lines.map((x, j) => j === i ? { ...x, qty: Math.max(1, Math.round(x.qty / factorOf(l.sku))) * f } : x)) }}>
                    <option value={it.uom}>{it.uom}</option>{it.uoms.map(u => <option key={u.uom} value={u.uom}>{u.uom} of {u.factor}</option>)}</select> : <span className="muted">{it?.uom}</span>}
                  {factorOf(l.sku) > 1 && <small className="muted uom-eq" data-testid={`uom-eq-${l.sku}`}>= {l.qty} {it?.uom}</small>}</span></td>
                {amountLabel && <td className="num"><input type="number" min={0} step={0.01} className="amt" value={l.amount ?? ''} aria-label={`${amountLabel} for ${l.sku}`}
                  onChange={e => onChange(lines.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))} /></td>}
                {info && <td className="small">{info(l.sku, l.qty)}</td>}
                <td><button className="icon-btn" aria-label={`Remove ${l.sku}`} onClick={() => onChange(lines.filter((_, j) => j !== i))}><Trash2 size={16} /></button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Postings({ sourceId }: { sourceId: string }) {
  const { idx } = useApp()
  const entries = journalFor(idx).filter(e => e.source?.id === sourceId)
  const acc = new Map(idx.data.accounts.map(a => [a.code, a.name]))
  if (!entries.length) return <p className="muted small">No finance postings yet. They appear when stock is posted.</p>
  return (
    <div className="postings">
      {entries.map(e => (
        <div key={e.id} className="posting">
          <div className="posting-head"><b>{e.ref}</b> · {fmtDate(e.date)} · {e.memo}</div>
          <table className="dt compact-table">
            <thead><tr><th>Account</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
            <tbody>{e.lines.map((l, i) => <tr key={i}><td>{l.account} {acc.get(l.account)}</td><td className="num">{l.debit ? fmtAED(l.debit) : ''}</td><td className="num">{l.credit ? fmtAED(l.credit) : ''}</td></tr>)}</tbody>
          </table>
        </div>
      ))}
      <p className="demo-note">Illustrative posting for the demo. Ledger mapping and 5% VAT treatment are not a statutory accounting configuration.</p>
    </div>
  )
}

export function AddLineHint() { return <span className="muted small"><Plus size={12} /> Tip: a scanner gun works in the scan box.</span> }
export function Actions({ children }: { children: React.ReactNode }) { return <div className="drawer-actions">{children}</div> }
export { Btn }
