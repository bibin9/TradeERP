import { useEffect, useLayoutEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../lib/store'
import { getLang, t } from '../lib/i18n'
import { Art } from './Art'

interface TourStep { sel?: string; title: [string, string]; body: [string, string] }
const STEPS: TourStep[] = [
  { title: ['Welcome to Qanat Trade', 'مرحباً بك في قنات تريد'], body: ['A one-minute tour of the places you will use every day. You can open it again from the user menu.', 'جولة سريعة على أهم الأماكن التي ستستخدمها يومياً. يمكنك فتحها مجدداً من قائمة المستخدم.'] },
  { sel: '.topnav .tn-items, .sidebar .sb-scroll, .mob-menu-btn', title: ['Everything in one menu', 'كل شيء في قائمة واحدة'], body: ['Reports, stock, buying, selling, finance, HR and setup. Groups and order can be changed in Settings.', 'التقارير والمخزون والمشتريات والمبيعات والمالية والموارد البشرية والإعداد. يمكن تغيير الترتيب من الإعدادات.'] },
  { sel: '.ctx', title: ['Pick a branch and warehouse', 'اختر الفرع والمستودع'], body: ['Every dashboard, report and list follows the location you pick here.', 'كل اللوحات والتقارير والقوائم تتبع الموقع الذي تختاره هنا.'] },
  { sel: '.search', title: ['Search anything', 'ابحث عن أي شيء'], body: ['SKUs, barcodes, customers and document numbers. Press Ctrl K from anywhere, or scan a barcode.', 'الأصناف والباركود والعملاء وأرقام المستندات. اضغط Ctrl K من أي مكان أو امسح الباركود.'] },
  { sel: '.kpis', title: ['Numbers you can click', 'أرقام قابلة للنقر'], body: ['Each card opens the report behind it, already filtered.', 'كل بطاقة تفتح التقرير الخاص بها مع التصفية.'] },
  { sel: '[data-testid="notif-btn"]', title: ['Alerts for your role', 'تنبيهات حسب دورك'], body: ['Low stock, late deliveries, overdue invoices and expiring visas appear here.', 'المخزون المنخفض والتأخيرات والفواتير المتأخرة وانتهاء التأشيرات تظهر هنا.'] },
  { sel: '[data-testid="quick-create"]', title: ['Create in two clicks', 'أنشئ بنقرتين'], body: ['Start a transfer, purchase order or sales order from any page.', 'ابدأ تحويلاً أو أمر شراء أو أمر بيع من أي صفحة.'] },
  { sel: '[data-testid="lang-toggle"]', title: ['English or Arabic', 'العربية أو الإنجليزية'], body: ['Switch the whole screen to Arabic, right to left, with one click.', 'حوّل الشاشة بالكامل إلى العربية من اليمين إلى اليسار بنقرة واحدة.'] },
]

export function Tour() {
  const { tour, setTour, setPrefs, prefs } = useApp()
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const ar = getLang() === 'ar'
  const steps = STEPS.filter(s => !s.sel || document.querySelector(s.sel))
  const step = steps[Math.min(i, steps.length - 1)]
  useEffect(() => { if (tour) setI(0) }, [tour])
  useLayoutEffect(() => {
    if (!tour || !step?.sel) { setRect(null); return }
    const el = document.querySelector(step.sel) as HTMLElement | null
    const upd = () => setRect(el ? el.getBoundingClientRect() : null)
    el?.scrollIntoView({ block: 'nearest' }); upd()
    window.addEventListener('resize', upd); window.addEventListener('scroll', upd, true)
    return () => { window.removeEventListener('resize', upd); window.removeEventListener('scroll', upd, true) }
  }, [tour, step, prefs.lang])
  useEffect(() => {
    if (!tour) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') end() }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })
  if (!tour || !step) return null
  const end = () => { setTour(false); setPrefs(p => ({ ...p, tourDone: true })) }
  const last = i >= steps.length - 1
  const pad = 6
  const vw = window.innerWidth, vh = window.innerHeight
  let style: React.CSSProperties = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }
  if (rect) {
    const w = Math.min(340, vw - 24)
    const below = rect.bottom + 14 + 190 < vh
    const left = Math.max(12, Math.min(vw - w - 12, rect.left + rect.width / 2 - w / 2))
    style = below ? { left, top: rect.bottom + 14, width: w } : { left, top: Math.max(12, rect.top - 14 - 200), width: w }
  }
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={step.title[ar ? 1 : 0]} data-testid="tour">
      {rect ? <div className="tour-hole" style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
        : <div className="tour-dim" />}
      <div className={`tour-card${rect ? '' : ' tour-center'}`} style={style} key={i}>
        <button className="icon-btn tour-x" onClick={end} aria-label={t('Skip tour')}><X size={16} /></button>
        {!rect && <div className="tour-art"><Art name="welcome" size={180} /></div>}
        <h3>{step.title[ar ? 1 : 0]}</h3>
        <p>{step.body[ar ? 1 : 0]}</p>
        <div className="tour-foot">
          <span className="tour-dots" aria-label={`${i + 1} / ${steps.length}`}>{steps.map((_, n) => <i key={n} className={n === i ? 'on' : ''} />)}</span>
          {i > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setI(i - 1)}>{t('Back')}</button>}
          <button className="btn btn-primary btn-sm" onClick={() => (last ? end() : setI(i + 1))} data-testid="tour-next">{last ? t('Done') : i === 0 ? t('Start the tour') : t('Next')}</button>
        </div>
      </div>
    </div>
  )
}
