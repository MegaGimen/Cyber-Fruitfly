// Compare preserved and selectively interrupted outputs of a pair with
// anatomically identified targets. A current pulse is not a natural stimulus.
import '../unified/native_node.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { Observation } from '../central/record.mjs'
import { stimulus, instrument } from './impulse.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const live = process.argv.includes('--live')
const pilot = process.argv.includes('--pilot'),
  check = process.argv.includes('--check')
// --membrane also keeps the monitored membrane peaks in the body arms. It
// writes a separate file so room.json and its check stay unchanged.
const membrane = live && process.argv.includes('--membrane')
const folder = new URL('../results/unified/', import.meta.url).pathname
const out = folder + 'labial/' + (live ? (membrane ? 'room-membrane' : 'room') : 'clamp') + '.json'
const tmp = process.env.CYBER_CB_TEST ?? out + '.partial'
const fixed = JSON.parse(readFileSync(folder + 'central/releases.json'))
const saved = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const write = (file) => {
  writeFileSync(file + '.tmp', JSON.stringify(saved) + '\n')
  renameSync(file + '.tmp', file)
}
function test(spec) {
  const hash = createHash('sha256')
  if (!live) {
    const n = new NerveCord(preparedGraph(), 0.275, 2000, 0.15)
    const device = stimulus(n, spec)
    for (let t = 0; t < 800; t++) {
      device.before(t)
      n.advance(10)
      device.after(t)
      if (t < 100 || !spec.pulses) assert.equal(n.fired, 0)
      if (n.fired) {
        hash.update(t + '/')
        hash.update(n.raster())
      }
    }
    const x = device.record()
    if (spec.arm === 'silent') {
      assert.equal(x.total, x.counts.inputL + x.counts.inputR)
      assert.equal(x.total, x.requested.length)
    }
    return { ...x, raster: hash.digest('hex') }
  }
  const trace = new Observation(spec.key),
    w = trace.w
  const ref = fixed.find((v) => v.key === spec.key)
  assert.equal(ref.ticks, 80)
  assert.equal(w.flies.length, 1)
  const a = w.flies[0],
    n = a.central.port.cns
  assert.ok(a.central.shared && n === a.rival.core)
  const device = stimulus(n, spec)
  instrument(n, device)
  const ledger = new IntakeLedger(w)
  const onset = {},
    peak = {},
    body = []
  const original = createHash('sha256')
  for (let j = 0; j < 80; j++) {
    trace.next()
    const f = trace.frame,
      b = f.flies[0]
    ledger.tick(w)
    assert.equal(n.clock, w.ms * 10)
    const packet = JSON.stringify(f)
    if (w.ms <= 100) original.update(packet)
    hash.update(packet)
    const pulse = b.feedback.taste.count
    const lobes = a.palate.lobes.state
    const values = {
      proboscis: a.proboscis,
      lab: Math.max(...lobes.lab),
      bend: Math.max(...lobes.bend),
      pump: a.brain.mouth.pump,
      tip: Math.max(...a.palate.lips),
      foot: Math.max(...a.palate.legs),
      touch: b.feedback.taste.lipMask.filter((v) => v >= 0).length,
      wet: pulse.LB3a,
      draw: b.feedback.jaw?.amount ?? 0,
    }
    for (const [label, v] of Object.entries(values)) {
      assert.ok(Number.isFinite(v), label)
      if (v > 0) onset[label] ??= w.ms
      peak[label] = Math.max(peak[label] ?? -Infinity, v)
    }
    body.push([
      w.ms,
      +a.proboscis.toFixed(7),
      +values.lab.toFixed(7),
      +values.bend.toFixed(7),
      pulse.MN9,
      pulse.MN6,
      pulse.MN7,
      values.touch,
      +values.draw.toFixed(8),
    ])
  }
  const frames = hash.digest('hex')
  if (!spec.pulses && spec.arm === 'intact') assert.equal(frames, ref.frames)
  const q = ledger.finish()
  const x = device.record()
  return {
    ...x,
    ...(membrane ? { membrane: x.peak } : {}),
    origin: original.digest('hex'),
    frames,
    onset,
    peak,
    body,
    read: q.subjects[0],
    error: q.maxError,
    water: a.stats.waterNL,
    food: a.stats.foodNL,
  }
}
let i = 0
const scenes = live ? ['dropHalf', 'dropSip', 'dropTaste'] : ['isolated']
for (const key of scenes) {
  let front
  if (pilot && live && key !== 'dropHalf') continue
  for (const pulses of live ? [0, 1, 8, 32] : [0, 1, 2, 4, 8, 16, 32])
    for (const side of !live && pulses === 1 ? ['L', 'R', 'both'] : ['both']) {
      if (pilot && ![0, 8].includes(pulses)) continue
      let baseline
      for (const arm of ['intact', 'noMotor', 'onlyMotor', 'silent', 'restore']) {
        const spec = { key, pulses, side, arm }
        let q = saved[i]
        if (!q || (check && (process.argv.includes('--all') || !live || key === 'dropHalf'))) {
          const result = test(spec)
          if (check) assert.deepEqual(result, q.result)
          else {
            q = { spec, result }
            saved.push(q)
            if (!pilot) write(tmp)
          }
        }
        assert.deepEqual(q.spec, spec)
        const r = q.result,
          c = r.counts
        if (live) {
          front ??= r.origin
          assert.equal(r.origin, front)
        }
        if (arm === 'intact') baseline = r
        if (arm === 'restore') assert.deepEqual(baseline, r)
        assert.deepEqual(r.requested, baseline.requested)
        console.log(
          i++,
          key,
          pulses,
          side,
          arm,
          c.inputL,
          c.inputR,
          c.MN9,
          c.MN4a,
          c.MN4b,
          c.MN6,
          c.MN7,
          c.MN8,
          r.peak.proboscis ?? r.peak.MN9,
          r.read?.drawn ?? r.total,
          r.read?.swallowed ?? r.terminal,
        )
        globalThis.gc?.()
      }
    }
}
assert.equal(i, saved.length)
if (!pilot) {
  assert.equal(i, live ? 60 : 45)
  if (!check) write(out)
}
