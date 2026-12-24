// Separate sensory and behavioral endpoints, with the release hash checked
// before extending beyond the original startup test.
import '../unified/native_node.mjs'
import { Observation } from './room.mjs'
import refs from '../results/integrated/initial.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const groups = {
  interaction: ['orchard', 'hungry', 'youngM', 'youngF', 'trio', 'familiar', 'rivals', 'unfold', 'open'],
  contact: ['contactA', 'contactB', 'contactC', 'contactD', 'scentMM', 'scentBare', 'scentMF', 'scentAdded'],
}
const mode = process.argv[2]
const file = new URL('../results/integrated/' + mode + '.json', import.meta.url)
const records = []
for (const key of groups[mode]) {
  const t = new Observation(key)
  const ref = refs.find((q) => q.key === key)
  const n = ['open', 'unfold'].includes(key) ? 2000 : mode === 'contact' ? 250 : 600
  const h = createHash('sha256'),
    full = createHash('sha256')
  const rows = t.frame.flies.map((f) => ({
    id: f.id,
    sex: f.pose.sex,
    initialWing: f.pose.wingRatio,
    first: {},
    song: 0,
    wingContacts: 0,
    feet: 0,
    pressure: 0,
    da1: 0,
    pn: 0,
    pc1: 0,
  }))
  for (let i = 1; i <= n; i++) {
    t.next()
    const frame = JSON.stringify(t.frame)
    full.update(frame)
    if (i <= ref.ticks) h.update(frame)
    if (i === ref.ticks) assert.equal(h.digest('hex'), ref.frames)
    for (const [j, f] of t.frame.flies.entries()) {
      const r = rows[j],
        a = t.w.flies[j]
      const mark = (k, when) => {
        if (when) r.first[k] ??= t.frame.ms
      }
      const wing = f.feedback.edge.some((x) => x > 0),
        foot = f.sites.length > 0
      r.song += +(f.pose.song > 0.2)
      r.wingContacts += +wing
      r.feet += +foot
      r.pressure += +(f.contact > 0)
      if (f.pose.sex === 'M' && t.w.flies.length > 1) {
        assert.ok(a.rival.core)
        const x = a.rival.counts
        for (const [field, k] of [
          ['da1', 'ORN_DA1'],
          ['pn', 'DA1_lPN'],
          ['pc1', 'pC1cluster'],
        ]) {
          assert.ok(Number.isFinite(x[k]), k)
          r[field] += x[k]
        }
      } else r.da1 = r.pn = r.pc1 = null
      mark('wing', wing)
      mark('foot', foot)
      mark('song', f.pose.song > 0.2)
      mark('food', f.food > 0)
      mark('water', f.water > 0)
      mark('air', f.air > 0)
      Object.assign(r, {
        food: f.food,
        water: f.water,
        air: f.air,
        repeat: a.thorax.repeat,
        wingRatio: f.pose.wingRatio,
      })
    }
  }
  const q = { key, n, rows, hash: full.digest('hex') }
  records.push(q)
  console.log(
    key,
    rows.map((r) => [r.song, r.wingContacts, r.feet, r.da1, r.pn, r.air, r.food, r.water]),
  )
  globalThis.gc?.()
}
if (process.argv.includes('--check')) assert.deepEqual(records, JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(records, null, 2) + '\n')
