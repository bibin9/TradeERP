import { ArrowRight, Boxes, Globe2, IdCard, Landmark, ShieldCheck, Users } from 'lucide-react'
import { useApp } from '../lib/store'
import { t } from '../lib/i18n'
import { Art, LogoMark } from './Art'

const ROLE_ICON: Record<string, React.ReactNode> = { hr: <IdCard size={18} />, owner: <ShieldCheck size={18} />, finance: <Landmark size={18} />, warehouse: <Boxes size={18} />, sales: <Users size={18} /> }
const ROLE_AR: Record<string, string> = { owner: 'المالك', finance: 'المدير المالي', warehouse: 'مشرف المستودع', sales: 'المبيعات', hr: 'الموارد البشرية' }

/** Branded sign-in for the demo: pick one of the seeded accounts. There is no password check in the prototype. */
export function Login() {
  const { data, signIn, prefs, setPrefs } = useApp()
  const ar = prefs.lang === 'ar'
  const users = data.users.filter(u => u.active)
  return (
    <div className="login" data-testid="login">
      <section className="login-brand">
        <div className="login-logo"><LogoMark size={46} /><span><b>Qanat</b> Trade</span></div>
        <h1>{ar ? 'كل تجارتك في مكان واحد' : 'Your whole trading business, in one place.'}</h1>
        <p>{t('Trading, stock and finance for UAE distributors')}</p>
        <div className="login-art"><Art name="warehouse" size={300} /></div>
        <ul className="login-points">
          <li>{ar ? 'مخزون مباشر لكل فرع ومستودع' : 'Live stock for every branch and warehouse'}</li>
          <li>{ar ? 'ضريبة القيمة المضافة 5٪ والعملة بالدرهم' : '5% VAT and AED built in'}</li>
          <li>{ar ? 'صلاحيات حسب الدور ولوحات لكل فريق' : 'Role-based access and dashboards for each team'}</li>
        </ul>
        <div className="login-org">{data.company.name}</div>
      </section>
      <section className="login-panel">
        <div className="login-top">
          <button className="btn btn-ghost" onClick={() => setPrefs(p => ({ ...p, lang: ar ? 'en' : 'ar' }))} data-testid="login-lang"><Globe2 size={16} /> {ar ? 'English' : 'العربية'}</button>
        </div>
        <div className="login-box">
          <h2>{t('Welcome back')}</h2>
          <p className="muted">{t('Choose a demo account to continue')}</p>
          <div className="login-users">
            {users.map((u, i) => {
              const r = data.roles.find(x => x.id === u.roleId)
              const scope = u.branches === 'all' ? (ar ? 'كل الفروع' : 'All branches') : u.branches.map(b => data.branches.find(x => x.id === b)?.name).join(', ')
              return (
                <button key={u.id} className="login-user" style={{ animationDelay: `${i * 60}ms` }} onClick={() => signIn(u.id)} data-testid={`login-${u.roleId}`}>
                  <span className="login-ico" aria-hidden>{ROLE_ICON[u.roleId] ?? <Users size={18} />}</span>
                  <span className="login-who"><b>{u.name}</b><span>{ar ? ROLE_AR[u.roleId] ?? r?.name : r?.name} · {scope}</span></span>
                  <ArrowRight size={18} className="login-go" aria-hidden />
                </button>
              )
            })}
          </div>
          <p className="login-note small muted">{ar ? 'نسخة تجريبية: لا حاجة لكلمة مرور. تُحفظ البيانات في هذا المتصفح فقط.' : 'Demo build: no password needed. Data stays in this browser.'}</p>
        </div>
      </section>
    </div>
  )
}
