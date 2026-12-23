// Read the existing pump before and after each 0.5 ms integration, without
// setting a target volume or passing the recorded outcome into the body.
import { assay } from './assay.mjs'
import { mealNL, pumpVolume } from '../endocrine/hydration.mjs'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const path = new URL('../results/unified/meniscus/', import.meta.url).pathname
const check = process.argv.includes('--check')
const source = existsSync(path + 'sizes.json') ? path + 'sizes.json' : process.env.CYBER_RECORDED_HALF
const ref = JSON.parse(readFileSync(source))
function run(volume, cut) {
  const params = { seed: 4119, kind: 'water', distance: 3, offset: 0, yaw: 0, volume }
  const peak = { oral: 0, stretch: 0, md: 0, mn11: 0, gate: 0, entry: 0, inlet: 0, fluid: 0 }
  let ticks = 0,
    compressed = 0,
    first = null
  const trajectory = []
  const setup = (w) => {
    if (cut === 'ppk28' || cut === 'MN11') w.cut[cut] = w.dark[cut] = true
    const [a] = w.flies
    const b = a.brain.feeding
    const fn = b.advance.bind(b)
    b.advance = (s, e, c, relax) => {
      const time = ticks++ * 0.5
      const old = a.digest.volume * mealNL
      fn(s, e, c, relax)
      const closed = b.swallow > 0.4 || (a.digest.compressing && b.swallow >= 0.2)
      if (closed) {
        first ??= time + 0.5
        compressed++
      }
      const q = {
        oral: old,
        stretch: s.bolus || 0,
        md: b.mdC,
        mn11: b.swallow,
        gate: a.stimulus.oral?.gate ?? 0,
        entry: b.entry,
        inlet: b.valve,
        fluid: b.fill,
      }
      assert.ok(Math.abs(q.oral / (mealNL * pumpVolume) - q.stretch) < 1e-7)
      for (const k of Object.keys(peak)) {
        assert.ok(Number.isFinite(q[k]), k)
        peak[k] = Math.max(peak[k], q[k])
      }
      if (time >= 230 && time < 700 && (time % 2 === 0 || time + 0.5 === first))
        trajectory.push([time, ...Object.values(q), closed, a.stats.waterNL])
    }
  }
  const q = assay(params, { setup })
  const record = ref.find((x) => x.params.volume === volume && x.params.kind === 'water')
  if (cut === 'intact') {
    assert.ok(record)
    assert.deepEqual(q, record)
  }
  const s = q.account.subjects[0]
  assert.equal(ticks, 9000)
  if (cut === 'MN11') assert.equal(q.intake, 0)
  if (cut === 'ppk28') assert.equal(s.drawn, 0)
  const inMouth = s.drawn - s.swallowed
  if (first === null) assert.equal(s.swallowed, 0)
  if (s.swallowed > 0) assert.ok(first <= q.first.swallow && first >= q.first.draw - 10)
  console.log(volume, cut, s.drawn, s.swallowed, inMouth, peak.mn11, first)
  return {
    params,
    cut,
    peak,
    ticks,
    compressed,
    first,
    account: q.account,
    clearance: q.surfaces,
    digest: q.digest,
    trajectory,
  }
}
const entries = []
for (const cut of ['intact', 'ppk28', 'MN11', 'restore'])
  for (const v of [0.5, 0.6]) {
    const q = run(v, cut)
    if (cut === 'restore') {
      const ref = entries.find((t) => t.params.volume === v && t.cut === 'intact')
      assert.deepEqual({ ...q, cut: 'intact' }, ref)
    }
    entries.push(q)
  }
const file = path + 'pump.json'
const data = {
  intervalMs: 0.5,
  capacityNL: mealNL * pumpVolume,
  ordered: [
    'ms',
    'oral',
    'stretch',
    'md',
    'mn11',
    'gate',
    'entry',
    'inlet',
    'fluid',
    'compression',
    'waterNL',
  ],
  entries,
}
if (check) assert.deepEqual(data, JSON.parse(readFileSync(file)))
else {
  writeFileSync(file + '.tmp', JSON.stringify(data) + '\n')
  renameSync(file + '.tmp', file)
}
