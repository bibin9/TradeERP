import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MODULES } from '../src/lib/store'
import { SCREEN_HELP } from '../src/lib/help/screens'
import { WORKFLOWS } from '../src/lib/help/workflows'
import { GLOSSARY } from '../src/lib/help/basics'

const keys = MODULES.flatMap(m => m.pages.map(p => `${m.id}:${p.id}`))
test('every screen has help', () => {
  const missing = keys.filter(k => !SCREEN_HELP[k])
  assert.deepEqual(missing, [])
})
test('help points only at real screens, workflows and glossary terms', () => {
  for (const w of WORKFLOWS) for (const s of w.steps) assert.ok(keys.includes(s.screen), `${w.id} → ${s.screen}`)
  const ids = new Set(WORKFLOWS.map(w => w.id)), terms = new Set(GLOSSARY.map(g => g.term))
  for (const [k, h] of Object.entries(SCREEN_HELP)) {
    assert.ok(keys.includes(k), `stale help ${k}`)
    for (const f of h.flows ?? []) assert.ok(ids.has(f), `${k} → workflow ${f}`)
    for (const t of h.terms ?? []) assert.ok(terms.has(t), `${k} → term ${t}`)
  }
})
