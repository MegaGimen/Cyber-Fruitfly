// A matched intervention on the same reconstructed state. A local file
// from reconstruct.mjs is required. A diagnostic, not a new cohort.
import { environment, sample } from '../habitat/daily.mjs'
import { revision, resume } from '../habitat/checkpoint.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { attach } from './vision.mjs'
import { attachBlank } from './blank.mjs'
import { attachImpulse } from './impact.mjs'
import { attachWind } from './wind.mjs'
import { attachPower } from './power.mjs'
import calibration from '../results/night/currents.json' with { type: 'json' }
import { fileURLToPath } from 'node:url'
const { min, max, sqrt, abs } = Math
const base = new URL('../results/', import.meta.url)
const id = '1-01-normal'
const at = 55200,
  end = 55500
const initial = await readFile(join(tmpdir(), 'cf-night-' + revision.slice(0, 12), 'early.gz'))
const origin = JSON.parse(await readFile(new URL('cohort/' + id + '.json', base)))
const replay = JSON.parse(await readFile(new URL('night/reconstruction.json', base)))
for (const d of [origin, replay]) {
  assert.equal(d.id, id)
  assert.equal(d.revision, revision)
}
const snapshot = (w) => JSON.parse(JSON.stringify(sample(w)))
const count = (m) => m.tdt.spikes[0] + m.tdt.spikes[1]
const wall = (w, a) => min(w.limits.x - abs(a.x), w.limits.y - abs(a.y))
export function incident(mode, setup, params = {}) {
  const w = resume(initial, origin.cfg)
  assert.equal(w.ms, 1000 * at)
  assert.deepEqual(snapshot(w), origin.trace[at / 300])
  assert.equal(w.light, 0)
  if (setup) setup(w, params)
  const a = w.flies[0],
    f = a.brain.wings,
    t = a.thorax,
    u = a.brain.environment.flight,
    m = a.mech
  assert.equal(t.activeFlight ?? null, null)
  const first = t.air.total
  let starts = first,
    landed = t.landed,
    oldTop = t.ceilingHits,
    free = null,
    current = null
  const events = []
  let near = 0,
    aroused = 0,
    awake = 0,
    wing = 0,
    oa = 0,
    air = 0
  const history = [],
    dur = 0.3
  const started = process.cpuUsage()
  while (w.ms < 1000 * end) {
    const before = count(m),
      ms = w.stepUntil(environment(w, 1000 * end)),
      dt = ms / 1000
    assert.equal(w.light, 0)
    const z = wall(w, a)
    if (z < 3) near += dt
    if (u.evidence > u.threshold) aroused += dt
    if (a.sleep.wake > 0.5) awake += dt
    if (a.body.stroke > 0.25) wing += dt
    if (u.oa > 0.5) oa += dt
    if (t.air.airborne) air += dt
    history.push([w.t, before, u.output, u.oa, f.startle, u.evidence, a.brain.environment.arousal])
    while (history.length > 1 && history[0][0] < w.t - dur - 1e-6) history.shift()
    if (t.air.first === w.ms / 10 && t.air.clear === 1 && !a.physical.support) {
      const peak = (k) => max(...history.map((x) => x[k]))
      free = {
        start: w.t,
        x: a.x,
        y: a.y,
        z: a.z,
        border: z,
        spikes: history[0][1],
        before: peak(2),
        oct: peak(3),
        escape: peak(4),
        evidence: peak(5),
        arousal: peak(6),
        high: 0,
        nearWall: 0,
        touchBody: 0,
        drive: 0,
        obstruct: 0,
      }
    }
    if (free) {
      free.high = max(free.high, a.z)
      free.nearWall += dt * +(z < 3)
      free.touchBody += dt * m.strike
      free.drive += t.pulses
      free.obstruct = max(free.obstruct, t.loss)
    }
    if (t.air.total > starts) {
      assert.equal(t.air.total, starts + 1)
      assert.ok(free)
      const ref = t.activeFlight ?? t.events.at(-1)
      assert.ok(abs(ref.start - free.start) < 1e-5)
      current = free
      current.confirm = w.t
      current.jumpPulses = count(m) - current.spikes
      delete current.spikes
      starts++
    }
    if (t.landed > landed) {
      assert.equal(t.landed, landed + 1)
      const e = t.events.at(-1)
      assert.ok(current && e.touch !== null)
      const row = { ...e, ceilingSubsteps: t.ceilingHits - oldTop }
      events.push({ measured: row, pre: current })
      landed++
      oldTop = t.ceilingHits
      current = free = null
    }
  }
  if (!setup) {
    assert.deepEqual(snapshot(w), origin.trace[end / 300])
    assert.deepEqual(
      events.map((x) => x.measured),
      replay.events.filter((x) => x.start >= at && x.touch <= end),
    )
  }
  const cpu = process.cpuUsage(started)
  const out = {
    mode,
    params,
    seconds: { near, aroused, awake, wing, oa, air },
    events,
    ongoing: current,
    starts: starts - first,
    final: snapshot(w),
    cpu: (cpu.user + cpu.system) * 1e-6,
  }
  console.log(
    mode,
    out.starts,
    events.length,
    events.filter((x) => x.measured.extension && x.measured.slowing).length,
    events.filter((x) => x.pre.border < 3).length,
    events.filter((x) => x.pre.jumpPulses > 0).length,
    out.cpu,
  )
  return out
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = new URL('night/incident.json', base)
  const half = { gain: 0.5 }
  const cases = {
    original: [],
    full: [attach],
    half: [attach, half],
    flat: [attachBlank, half],
    reaction: [attachImpulse, half],
    flow: [attachWind, { ...half, windGain: sqrt(calibration.gains[2]) }],
    pressure: [attachPower],
  }
  const rows = process.argv.includes('--resume') ? JSON.parse(await readFile(path)).rows : []
  for (const [name, entry] of Object.entries(cases)) {
    if (rows.some((d) => d.mode === name)) continue
    rows.push(incident(name, ...entry))
    await writeFile(path.pathname + '.part', JSON.stringify({ revision, id, at, end, rows }) + '\n')
    await rename(path.pathname + '.part', path)
  }
}
