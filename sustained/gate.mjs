// Test the two identified GABAergic PLP213 cells. Use the existing activity
// of optical and motor populations, without invoking a launch command.
import db from './coupling.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { gain, id } from '../motor/connect.mjs'
const { P, vec, groups } = projectors(db)
const { max, tanh, exp, expm1 } = Math
const movements = ['lift', 'boost', 'takeoff', 'raiseIN']
const inputs = ['loom', ...movements]
export const variants = {
  open: null,
  full: {},
  vision: { noMotor: true },
  motor: { noVision: true },
  direct: { noRelay: true },
  weak: { divisor: 900 },
  phasic: { phasic: true },
  cut: { disconnect: true },
}
if (!id.vertical.every((i, j) => i === groups.vertical[j])) throw Error('DNa10 order')
function scale(target, sources) {
  const sum = vec(target)
  for (const origin of sources) {
    const e = db.edges[origin + '>' + target]
    for (let j = 0; j < e.length; j += 3) sum[e[j]] += e[j + 2]
  }
  const list = Array.from(sum)
    .filter((x) => x > 0)
    .sort((a, b) => a - b)
  const median = list[list.length >> 1]
  return sum.map((x) => 1 / max(median, x))
}
const toMid = scale('middle', movements)
const toGate = scale('plp', [...inputs, 'middle'])
const relu = (x) => (x > 0 ? tanh(x) : 0)
const through = Object.fromEntries(movements.map((key) => [key, [P[key + '>middle'], P[key + '>plp']]]))
export class Attenuation {
  constructor(p = {}) {
    this.params = p
    this.relay = vec('middle')
    this.presyn = vec('middle')
    this.plp = vec('plp')
    this.input = vec('plp')
    this.visual = vec('plp')
    this.motor = vec('plp')
    this.bypass = vec('plp')
    this.brake = vec('vertical')
    if (p.phasic) {
      this.traces = Object.fromEntries(movements.map((k) => [k, vec(k)]))
      this.deltas = Object.fromEntries(movements.map((k) => [k, vec(k)]))
    }
  }
  step(sources, seconds) {
    const k = -expm1(-seconds / 0.025),
      r = this.relay,
      z = this.presyn.fill(0),
      p = this.params
    const v = this.visual.fill(0),
      m = this.motor.fill(0),
      d = this.bypass.fill(0)
    if (!p.noVision) P['loom>plp'](sources.loom, v)
    if (!p.noMotor) {
      for (const name of movements) {
        let u = sources[name]
        if (this.traces) {
          const t = this.traces[name],
            a = this.deltas[name]
          const rate = -expm1(-seconds / 0.155)
          for (let i = 0; i < t.length; i++) {
            a[i] = max(0, u[i] - t[i])
            t[i] += rate * (u[i] - t[i])
          }
          u = a
        }
        const [via, immediate] = through[name]
        if (!p.noRelay) via(u, z)
        immediate(u, d)
      }
    }
    for (let j = 0; j < r.length; j++) r[j] += k * (relu(z[j] * toMid[j]) - r[j])
    P['middle>plp'](r, m)
    for (let i = 0; i < this.plp.length; i++) {
      const x = (this.input[i] = (v[i] + m[i] + d[i]) * toGate[i])
      this.plp[i] += k * (relu(x) - this.plp[i])
    }
    this.brake.fill(0)
    if (!p.disconnect) P['plp>vertical'](this.plp, this.brake, 1 / (p.divisor ?? 238))
    return this.brake
  }
}
const classes = new WeakMap()
function version(base) {
  if (classes.has(base)) return classes.get(base)
  class Regulated extends base {
    afferents(s, legs, cut) {
      super.afferents(s, legs, cut)
      const src = this.motorSource
      // The optical input is calculated in this step. The motor input is
      // the latest available value before the next recruitment update.
      const seconds = s.epochSeconds
      if (!(seconds > 0)) throw Error('unknown sensory update interval')
      const values = {
        loom: this.expanding,
        lift: this.drive,
        boost: this.boost,
        takeoff: src.drive,
        raiseIN: this.raise,
      }
      for (const row of this.tests) row.step(values, seconds)
      if (this.activeGate === null || cut.DNa10 || cut.PLP213) return
      const g = this.tests[this.activeGate]
      // Recompute the change in the original nonlinear synaptic target only.
      // The old target has already gone through the .65 update once.
      const ventral = cut.blind || cut.ventral ? 1 : exp(-2.4 * this.ventral)
      const ascent = s.lower && !cut.padImage ? exp(-1.25 * s.lower) : 1
      for (let j = 0; j < this.vertical.length; j++) {
        const delta = g.brake[j]
        if (delta === 0) continue
        const x = this.buf.vertical[j]
        const factor = ventral * ascent * gain.vertical[j]
        this.vertical[j] += 0.65 * (relu((x + delta) * factor) - relu(x * factor))
        this.buf.vertical[j] += delta
      }
    }
  }
  classes.set(base, Regulated)
  return Regulated
}
export function attachGate(w, modes = ['full'], active = 'full') {
  for (const a of w.flies) {
    const f = a.brain.wings
    if (f.tests) throw Error('already active')
    const cls = version(f.constructor)
    Object.setPrototypeOf(f, cls.prototype)
    f.tests = modes.map((key) => new Attenuation(variants[key]))
    f.installKeys = modes.slice()
    f.motorSource = a.brain.environment.flight
  }
  return switchGate(w, active)
}
export function switchGate(w, key) {
  for (const a of w.flies) {
    const f = a.brain.wings
    if (key === 'open') f.activeGate = null
    else {
      const index = f.installKeys.indexOf(key)
      if (index < 0) throw Error('unknown PLP213 condition')
      f.activeGate = index
    }
  }
  return w
}
