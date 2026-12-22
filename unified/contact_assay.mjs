// All direct stimuli, changes of postsynaptic sign and silencing below
// are confined to isolated replicas. No experimental arm goes to the body.
import { stimulate as run, variants } from './contact_replica.mjs'
import { vAB } from './contact_atlas.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const out = new URL('../results/unified/contact/stimulation.json', import.meta.url)
const plan = []
const add = (target, strength, mask, off = null) => plan.push({ target, strength, mask, off })
for (const v of [25, 10, 16, 35]) {
  for (const t of [
    'F',
    'M',
    'FM',
    'FB',
    'MA',
    'Fall',
    'Mall',
    'both',
    'LgLG1b',
    'LgLG1a',
    'vAB3',
    'vAB3ef',
    ...vAB,
    'PPN1',
    'mAL',
  ]) {
    for (const m of [0, 15]) add(t, v, m)
  }
  for (const t of ['F', 'M', 'vAB3ef', 'vAB3']) {
    for (const k of ['mAL', 'vAB3', 'PPN1']) {
      if (k === 'vAB3' && t.startsWith('vAB3')) continue
      add(t, v, 0, k)
      add(t, v, 15, k)
    }
  }
}
for (const t of ['F', 'M', 'vAB3ef'])
  for (let m = 0; m < 8; m++) {
    add(t, 25, m)
    add(t, 25, m, 'mAL')
  }
for (const t of ['F', 'M', 'vAB3', 'PPN1']) add(t, 0, 0)
const check = process.argv.includes('--check')
const result = { plan, changes: variants[15].changes, rows: [] }
const old = check ? JSON.parse(await readFile(out)) : null
const held = new Map()
for (const [j, p] of plan.entries()) {
  if (check && p.strength !== 25 && p.strength !== 0) {
    result.rows.push(old.rows[j])
    continue
  }
  const a = run(p)
  if (check) assert.deepEqual(old.rows[j], a, j + '')
  if (!p.strength) assert.equal(a.all, 0)
  const k = JSON.stringify(p)
  if (held.has(k)) assert.deepEqual(a, held.get(k))
  held.set(k, a)
  result.rows.push(a)
  if (p.strength === 25 && [0, 15].includes(p.mask) && j < 54)
    console.log(
      j,
      p.target,
      p.mask,
      p.off ?? 'intact',
      [...vAB, 'PPN1', 'mAL', 'pC1_3c', 'pC1_4a', 'pC1_4b', 'pC1cluster', 'Tk', 'DNp06']
        .map((k) => a.v[k].spikes)
        .join('/'),
      a.v.pC1_3c.min,
      a.v.pC1_3c.peak,
    )
}
for (const i of [0, 2, 20, 22]) assert.deepEqual(run(plan[i]), result.rows[i])
if (check) assert.deepEqual(result, old)
else await writeFile(out, JSON.stringify(result) + '\n')
