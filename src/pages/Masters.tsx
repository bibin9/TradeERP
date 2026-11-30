import { ArrowRight, Plus } from 'lucide-react'
import { useApp, type DrawerSpec } from '../lib/store'
import { masterById } from '../lib/masters'
import type { ModuleId, PermAction } from '../lib/types'
import { PageHeader } from '../components/ui'

/** What "+ New" opens for each master, and the permission it needs. */
export const MASTER_NEW: Record<string, { spec: DrawerSpec; perm: [ModuleId, PermAction] }> = {
  items: { spec: { kind: 'item-new' }, perm: ['inventory', 'create'] },
  customers: { spec: { kind: 'party-new', type: 'customers' }, perm: ['crm', 'create'] },
  suppliers: { spec: { kind: 'party-new', type: 'suppliers' }, perm: ['crm', 'create'] },
  accounts: { spec: { kind: 'account-new' }, perm: ['finance', 'create'] },
  boms: { spec: { kind: 'bom-new' }, perm: ['manufacturing', 'create'] },
  locations: { spec: { kind: 'warehouse-new' }, perm: ['branches', 'create'] },
}

/** Masters › All Masters: every master list in one place, with how many records each holds. */
export function MastersHome() {
  const { data, pagesOf, navigate, openDrawer, can } = useApp()
  const list = pagesOf('masters').map(p => masterById(p.id)).filter(x => !!x)
  return (
    <div className="ws-page" data-testid="masters-home">
      <PageHeader title="Masters" subtitle={<span className="muted">Master data is the lists every document picks from: items, customers, suppliers, employees, accounts and warehouses. Set them up here once. You can also add a new one straight from a document: pick "+ New …" at the bottom of its list.</span>} />
      <div className="ms-grid">
        {list.map(m => {
          const nw = MASTER_NEW[m.id]
          return (
            <div key={m.id} className="ms-card card" data-testid={`ms-${m.id}`}>
              <button className="ms-open" onClick={() => navigate({ module: m.module, page: m.page })} data-testid={`ms-open-${m.id}`}>
                <b>{m.label}</b><span className="ws-count">{m.count(data)}</span><ArrowRight size={14} aria-hidden />
              </button>
              <p className="small muted">{m.blurb}</p>
              {nw && can(nw.perm[0], nw.perm[1]) && <button className="link small" onClick={() => openDrawer(nw.spec)} data-testid={`ms-new-${m.id}`}><Plus size={13} /> New</button>}
            </div>)
        })}
      </div>
    </div>
  )
}
