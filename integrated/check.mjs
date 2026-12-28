import '../unified/native_node.mjs'
import { Observation } from './room.mjs'
import { presets, prepare } from './scenes.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const check = process.argv.includes('--check')
const file = new URL('../results/integrated/initial.json', import.meta.url)
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const times = {
  fruit: 600,
  pool: 600,
  screen: 650,
  screenPair: 650,
  screenMirror: 650,
  open: 2000,
  openFed: 2000,
  dropFruit: 450,
  dropHalf: 450,
  dropWater: 450,
  dropSip: 450,
  orchard: 160,
  rivals: 160,
  court: 160,
  lay: 200,
}
export function trial(key, ticks, cut = {}) {
  const h = new Observation(key),
    w = h.w
  Object.assign(w.cut, cut)
  const ledger = new IntakeLedger(w),
    n = w.flies.length
  const rows = [],
    stream = createHash('sha256'),
    history = []
  const original = hash(h.frame)
  for (let i = 0; i < ticks; i++) {
    h.next()
    if (w.flies.length === n) ledger.tick(w)
    const f = h.frame
    for (const [j, v] of f.flies.entries()) {
      const a = w.flies[j],
        c = v.circuit
      assert.ok(c.every(Number.isFinite))
      assert.equal(a.integration.samples, a.palate.primary.steps)
      assert.ok(!a.alive || v.local.fired === a.palate.primary.brain.fired)
      const q = (rows[j] ??= {
        sex: v.pose.sex,
        air: 0,
        landed: 0,
        repeat: 0,
        food: 0,
        water: 0,
        peakSlow: 0,
        peakMDN: 0,
        mn9: 0,
        local: 0,
        events: [],
        writes: 0,
        song: 0,
        contact: 0,
        eggs: 0,
      })
      q.peakSlow = Math.max(q.peakSlow, c[2])
      q.peakMDN = Math.max(q.peakMDN, c[4])
      if (v.air > q.air) q.events.push(['air', f.ms])
      if (a.thorax.landed > q.landed) q.events.push(['land', f.ms])
      Object.assign(q, {
        air: v.air,
        landed: a.thorax.landed,
        repeat: a.thorax.repeat,
        food: v.food,
        water: v.water,
        writes: v.written,
        eggs: v.laid ?? 0,
      })
      q.mn9 += v.feedback?.taste?.count.MN9 ?? 0
      q.local += +(c[10] > c[9])
      q.song += +(v.pose.song > 0.2)
      q.contact += +(v.contact > 0)
    }
    const s = JSON.stringify(f)
    stream.update(s)
    history.push(hash(f))
  }
  const end = h.end,
    first = h.first,
    ms = w.ms,
    log = hash(h.log)
  assert.equal(end, ticks)
  h.seek(0)
  assert.equal(h.current, first)
  assert.equal(hash(h.frame), first ? history[first - 1] : original)
  while (h.current < end) {
    h.next()
    assert.equal(hash(h.frame), history[h.current - 1])
  }
  assert.equal(ms, w.ms)
  assert.equal(log, hash(h.log))
  assert.ok(w.maxError < 1e-5)
  return {
    key,
    ticks,
    ms,
    original,
    frames: stream.digest('hex'),
    log,
    rows,
    ledger: w.flies.length === n ? ledger.finish() : null,
  }
}
if (import.meta.url === new URL('file://' + process.argv[1]).href) {
  const results = []
  const expected = check ? JSON.parse(readFileSync(file)) : []
  // Archived IntegratedRoom comparisons cover the original 51 release IDs.
  // The three additional CandidateRoom dust trials have their own worker checks.
  for (const [key] of presets.filter(([key]) => !['dustHead','dustBack','dustMixed'].includes(key))) {
    const t = trial(key, times[key] ?? 12)
    if (check) assert.deepEqual(t, expected[results.length])
    results.push(t)
    console.log(
      results.length,
      key,
      t.rows.map((q) => [q.food, q.water, q.air, q.repeat, q.local]),
    )
    globalThis.gc?.()
  }
  assert.equal(new Set(results.map((q) => q.key)).size, 51)
  if (check) assert.equal(results.length, expected.length)
  else writeFileSync(file, JSON.stringify(results, null, 2) + '\n')
}
