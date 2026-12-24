// Observation only. Compare all liquid volumes over the same window, and
// record the first second of visual stimulation, including rail reversals.
import { Observation } from './room.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { writeFileSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import refs from '../results/integrated/initial.json' with { type: 'json' }
const path = new URL('../results/integrated/guide-trials.json', import.meta.url)
const check = process.argv.includes('--check')
const baseline = check ? JSON.parse(readFileSync(path)) : []
const results = []
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x))
for (const ref of refs
  .filter((r) => /^(drop|ball|loom)/.test(r.key))
  .sort((a, b) => Number(a.key.startsWith('drop')) - Number(b.key.startsWith('drop')))) {
  const t = new Observation(ref.key),
    liquid = ref.key.startsWith('drop'),
    ledger = new IntakeLedger(t.w)
  const prefix = createHash('sha256'),
    digest = createHash('sha256')
  const q = {
    key: ref.key,
    frames: liquid ? 2000 : 100,
    first: {},
    peaks: { lc4: 0, lplc: 0, gf: 0, ttm: 0, z: 0 },
    spikes: 0,
    air: 0,
    lipFrames: 0,
    footFrames: 0,
    headingTurns: 0,
    orbitTurns: 0,
    path: 0,
    seconds: [],
  }
  let prev = t.frame.flies[0].pose
  for (let i = 1; i <= q.frames; i++) {
    t.next()
    ledger.tick(t.w)
    const f = t.frame,
      a = f.flies[0],
      s = a.pose,
      o = a.optic,
      u = a.feedback.taste
    const b = JSON.stringify(f)
    if (i <= ref.ticks) prefix.update(b)
    digest.update(b)
    assert.equal(f.ms, i * 10)
    const note = (k, ok) => {
      if (ok) q.first[k] ??= f.ms
    }
    q.headingTurns += wrap(s.yaw - prev.yaw) / (2 * Math.PI)
    q.path += Math.hypot(s.x - prev.x, s.y - prev.y)
    if (liquid) q.orbitTurns += wrap(Math.atan2(s.y, s.x) - Math.atan2(prev.y, prev.x)) / (2 * Math.PI)
    prev = s
    for (const k of ['lc4', 'lplc', 'gf', 'ttm']) q.peaks[k] = Math.max(q.peaks[k], ...o[k])
    q.peaks.z = Math.max(q.peaks.z, s.z)
    q.spikes = o.spikes
    q.air = a.air
    note('spike', o.spikes > 0)
    note('impulse', o.impulse > 0)
    note('flight', a.air > 0)
    const foot = u.foot.some((x) => x > 0) || a.feedback.foot > 0,
      lip = u.lipMask.some((x) => x >= 0)
    q.lipFrames += +lip
    q.footFrames += +foot
    note('foot', foot)
    note('lip', lip)
    note('draw', a.feedback.jaw?.amount > 0)
    note('swallow', a.food + a.water > 0)
    if (i % (liquid ? 100 : 10) === 0)
      q.seconds.push([f.ms, s.x, s.y, s.yaw, q.headingTurns, q.orbitTurns, a.food, a.water, o.spikes, s.z])
  }
  assert.equal(prefix.digest('hex'), ref.frames)
  q.digest = digest.digest('hex')
  q.account = ledger.finish()
  console.log(
    q.key,
    JSON.stringify(q.first),
    q.spikes,
    q.air,
    q.peaks.z.toFixed(2),
    q.orbitTurns.toFixed(2),
    q.headingTurns.toFixed(2),
    q.account.subjects[0].swallowed,
  )
  if (check) assert.deepEqual(JSON.parse(JSON.stringify(q)), baseline[results.length])
  results.push(q)
  globalThis.gc?.()
}
assert.equal(results.length, 17)
if (!check) writeFileSync(path, JSON.stringify(results, null, 2) + '\n')
