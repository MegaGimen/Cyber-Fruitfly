// Flight controls are chosen once per preparation. Accumulate only from
// physical measurements; all post hoc labels stay outside the model.
import { Habitat } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { weather, ambient } from '../observe/world/weather.mjs'
import { mean } from '../motor/connect.mjs'
import { attach } from './vision.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
const { max, min, abs } = Math,
  r = (x) => +x.toFixed(6)
const forcedLight = (q, t) => (q.edge == null ? q.light : +(t < q.edge))
export const columns =
  't x y z vz speed support stroke wingForce flex extension padLoad landDN flow off oa evidence flight startle energy wake pressure rim alive'.split(
    ' ',
  )
export function trial(q, instrument = attach, observe = null) {
  const { seed, gust, temperature = 25, cut = {}, energy = 0.49, water = 0.94, params = {}, seconds } = q
  const env = ambient({ windX: gust ? -6 : 0, gust: gust ? 12 : 0, temperature })
  const cfg = integrate({ seed, env, cut, food: [], flies: [{ x: -12, y: 0, energy, water }] })
  const w = new Habitat(cfg)
  if (!q.prior) instrument(w, params)
  const a = w.flies[0],
    f = a.brain.wings,
    t = a.thorax,
    m = a.mech,
    u = a.brain.environment.flight
  const history = [],
    events = []
  let prev = 0,
    pre = 0,
    altitude = 0,
    onset = null,
    edge = null
  let held = 0,
    hold = 0,
    top = 0,
    wall = 0,
    wingLoss = 0,
    fastest = 0
  let next = 0,
    triggered = 0,
    reached = 0
  const start = performance.now()
  const end = 1000 * seconds
  while (w.ms < end) {
    w.env = weather(env, w.t)
    w.light = forcedLight(q, w.t)
    if (w.ms === q.edge * 1000 && q.edge != null) {
      const b = events.at(-1)
      edge = {
        t: w.t,
        z: a.z,
        flight: t.air.airborne,
        reach: t.flex,
        stroke: a.body.stroke,
        speed: a.speed,
        firstAfter: null,
      }
    }
    const barrier = q.edge && w.ms < q.edge * 1000 ? q.edge * 1000 : end
    const dt = 0.001 * w.stepUntil(barrier)
    observe?.(w, dt)
    const occupied = a.physical.support
    if (edge && t.flex > 0.025 && !edge.firstAfter) edge.firstAfter = r(w.t - edge.t)
    hold = m.strike ? hold + dt : 0
    held = max(held, hold)
    if (a.z >= w.limits.z - 1e-4) top += dt
    if (m.strike) wall += dt
    if (u.oa > 0.5) triggered += dt
    wingLoss = max(wingLoss, t.loss)
    altitude = max(altitude, a.z)
    fastest = max(fastest, a.speed)
    if (t.air.total > prev) {
      const e = t.activeFlight ?? t.events.at(-1)
      events.push(e)
      if (onset === null) onset = w.t
      prev = t.air.total
    }
    if (t.landed > pre) {
      const e = t.events.at(-1)
      assert.ok(e.touch !== null)
      if (e.extension && e.slowing) reached++
      pre = t.landed
    }
    if (w.t >= next - 1e-8 || (q.edge && w.t >= q.edge - 0.02 && w.t <= q.edge + 0.25)) {
      if (w.t >= next - 1e-8) next += 0.1
      const point = [
        w.t,
        a.x,
        a.y,
        a.z,
        a.vz,
        a.speed,
        +!!occupied,
        a.body.stroke,
        m.wingForce,
        t.flex,
        t.extension,
        m.foot,
        mean(f.land),
        mean(f.flow),
        a.stimulus.dim ?? 0,
        u.oa,
        u.evidence,
        f.tonic,
        f.startle,
        a.e,
        a.sleep.wake,
        a.sleep.pressure,
        +m.strike,
        +a.alive,
      ]
      assert.equal(point.length, columns.length)
      assert.ok(point.every(Number.isFinite))
      history.push(point.map(r))
    }
  }
  assert.equal(t.resolved, reached)
  assert.equal(t.air.total, events.length)
  const contactModel = a.mechanical ? { ...a.mechanical, answer: undefined } : undefined
  return {
    contactModel,
    excursion: t.maxGain != null ? { peak: t.maxGain, integral: t.integratedGain } : undefined,
    peak: r(altitude),
    started: t.air.total,
    repeat: t.repeat,
    air: r(t.air.air * 0.01),
    landed: t.landed,
    leg: t.legsOut,
    slowing: t.decelerating,
    resolved: t.resolved,
    longest: r(t.maxDuration),
    clear: r(max(0, ...events.map((e) => e.clear))),
    contact: r(wall),
    top: r(top),
    hold: r(held),
    first: onset,
    edge,
    armed: r(triggered),
    wingLoss: r(wingLoss),
    maxSpeed: r(fastest),
    maxImpact: t.preImpact,
    spikes: t.spikes,
    error: w.maxError,
    events,
    history,
    elapsed: r((performance.now() - start) / 1000),
    peakKiB: process.resourceUsage().maxRSS,
  }
}
export async function conduct(label, cases, instrument = attach) {
  const file = new URL('../results/night/' + label + '.json', import.meta.url)
  let rows = []
  if (process.argv.includes('--resume')) {
    const prev = JSON.parse(await readFile(file))
    assert.deepEqual(cases, prev.cases)
    assert.deepEqual(columns, prev.columns)
    rows = prev.rows
  }
  for (let i = rows.length; i < cases.length; i++) {
    const q = cases[i],
      d = trial(q, instrument)
    if (q.mode === 'day') {
      const at = cases.findIndex((z) => z.mode === 'legacyDay' && z.seed === q.seed && z.gust === q.gust)
      if (at >= 0) {
        assert.deepEqual(rows[at].history, d.history)
        assert.deepEqual(rows[at].events, d.events)
      }
    }
    rows.push(d)
    const tmp = new URL(file + '.tmp')
    await writeFile(tmp, JSON.stringify({ label, cases, columns, rows }) + '\n')
    await rename(tmp, file)
    console.log(
      i,
      q.seed,
      q.gust,
      q.mode,
      d.started,
      d.repeat,
      d.landed,
      d.leg,
      d.resolved,
      d.longest,
      d.clear,
      d.top,
      d.peak,
      r(d.maxImpact),
      d.armed,
      d.edge?.flight,
      d.edge?.firstAfter,
    )
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    const base = { seed, gust: 0, seconds: 75, light: 0 }
    for (const [mode, branch] of Object.entries({
      legacyDay: { prior: true, light: 1 },
      day: { light: 1 },
      legacyDark: { prior: true },
      dark: {},
      missingFlow: { cut: { duskLeg: true, illuminationGate: true } },
      oldFlow: { cut: { legacyLift: true } },
      duskLeg: { cut: { duskLeg: true } },
      illuminationGate: { cut: { illuminationGate: true } },
    }))
      cases.push({ ...base, mode, ...branch })
  }
  await conduct('development', cases)
}
