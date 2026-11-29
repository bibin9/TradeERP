/** Brand themes. Colours are applied as CSS variables; charts read `chart` (kept in sync by applyTheme). */
export interface Theme { id: string; name: string; navy: string; navy2: string; navy3: string; navyText: string; accent: string; dark: string; muted: string }
export const THEMES: Theme[] = [
  { id: 'qanat', name: 'Navy & Teal', navy: '#0f1b2d', navy2: '#16263d', navy3: '#22375a', navyText: '#c7d2e0', accent: '#0f766e', dark: '#1e3a5f', muted: '#8aa1bd' },
  { id: 'gold', name: 'Midnight & Gold', navy: '#15181f', navy2: '#1e232d', navy3: '#2e3543', navyText: '#d0d4dc', accent: '#9a6a12', dark: '#2e3543', muted: '#a3abb8' },
  { id: 'blue', name: 'Graphite & Blue', navy: '#1a1e24', navy2: '#242a32', navy3: '#353d48', navyText: '#c9ced6', accent: '#1d5fd1', dark: '#353d48', muted: '#94a3b8' },
  { id: 'forest', name: 'Forest & Sand', navy: '#11261d', navy2: '#183328', navy3: '#26493a', navyText: '#c5d6cc', accent: '#2f7d32', dark: '#26493a', muted: '#9bb3a6' },
  { id: 'plum', name: 'Plum & Rose', navy: '#23142a', navy2: '#2e1b37', navy3: '#45284f', navyText: '#dacbdf', accent: '#b0215f', dark: '#45284f', muted: '#b39abb' },
]
const hex = (h: string) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
const toHex = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
/** Mix colour a with b by t (0 = a, 1 = b). */
export const mix = (a: string, b: string, t: number) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)) }
const lum = (h: string) => { const [r, g, b] = hex(h).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
/** Contrast ratio of white text on this colour. */
export const contrastWithWhite = (h: string) => 1.05 / (lum(h) + 0.05)
export const isHex = (s: string) => /^#[0-9a-fA-F]{6}$/.test(s)

export const chart = { accent: '#0f766e', light: '#5eb8ad', mid: '#2a9d8f', dark: '#1e3a5f', muted: '#8aa1bd', logoLine: '#99e0d6' }

export function resolveTheme(id?: string, brand?: string): Theme {
  const base = THEMES.find(t => t.id === id) ?? THEMES[0]
  if (id === 'custom' && brand && isHex(brand)) {
    // keep white text readable on buttons: darken the brand colour until contrast >= 4.5
    let acc = brand; for (let i = 0; i < 10 && contrastWithWhite(acc) < 4.5; i++) acc = mix(acc, '#000000', 0.12)
    return { ...THEMES[0], id: 'custom', name: 'Custom', accent: acc, navy: mix(acc, '#0b0f17', 0.82), navy2: mix(acc, '#0b0f17', 0.75), navy3: mix(acc, '#0b0f17', 0.62), navyText: mix(acc, '#ffffff', 0.8), dark: mix(acc, '#0b0f17', 0.6), muted: mix(acc, '#c3ccd8', 0.6) }
  }
  return base
}

export function applyTheme(t: Theme, dark = false) {
  const a = t.accent
  const base = dark ? '#151d29' : '#ffffff'
  Object.assign(chart, { accent: a, light: mix(a, '#ffffff', 0.4), mid: mix(a, '#ffffff', 0.18), dark: dark ? mix(t.dark, '#ffffff', 0.3) : t.dark, muted: t.muted, logoLine: mix(a, '#ffffff', 0.6) })
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', dark)
  const r = document.documentElement.style
  const v: Record<string, string> = {
    '--navy': t.navy, '--navy-2': t.navy2, '--navy-3': t.navy3, '--navy-text': t.navyText,
    '--teal': dark ? mix(a, '#ffffff', 0.12) : a, '--teal-2': dark ? mix(a, '#ffffff', 0.45) : mix(a, '#000000', 0.18), '--teal-soft': mix(a, base, dark ? 0.78 : 0.9), '--teal-line': mix(a, base, dark ? 0.45 : 0.6),
    '--teal-light': chart.light, '--teal-hover': mix(a, base, dark ? 0.86 : 0.95),
    '--accent-bright': t.id === 'qanat' ? '#2dd4bf' : mix(a, '#ffffff', 0.35),
  }
  for (const [k, val] of Object.entries(v)) r.setProperty(k, val)
}
