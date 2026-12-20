// Revisit each candidate once at the registered, difficult snapshot.
// The underlying state remains unmodified. This is still development data.
import { incident } from './incident.mjs'
import { opponent } from './opponent.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
const dir = new URL('../results/night/', import.meta.url)
const cat = async (name) => JSON.parse(await readFile(new URL(name + '.json', dir)))
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const base = await cat('incident')
  const design = await cat('opponent')
  const cases = design.cases
    .filter((q) => q.seed === 40000)
    .map(({ mode, params, cut }) => ({ mode, params, cut: cut ?? {} }))
  assert.equal(cases.length, 8)
  for (const q of cases) {
    const aliases = design.cases.filter((t) => t.mode === q.mode)
    assert.equal(aliases.length, 3)
    for (const a of aliases) assert.deepEqual([q.params, q.cut], [a.params, a.cut ?? {}])
  }
  const path = new URL('adverse.json', dir)
  const data = { id: base.id, revision: base.revision, at: base.at, end: base.end, cases }
  const rows = []
  if (process.argv.includes('--resume')) {
    const { rows: done, ...rest } = await cat('adverse')
    assert.deepEqual(rest, data)
    rows.push(...done)
  }
  for (const { mode, params, cut } of cases.slice(rows.length)) {
    const apply = (w, p) => {
      Object.assign(w.cut, cut)
      Object.assign(w.dark, cut)
      return opponent(w, p)
    }
    rows.push(incident(mode, apply, params))
    await writeFile(path.pathname + '.part', JSON.stringify({ ...data, rows }) + '\n')
    await rename(path.pathname + '.part', path)
  }
}
