// Bristle input on the two sides of the thorax. Only a candidate MGT
// correspondence. See the audit of Table S3 in thoracic-groom.py.
import db from './thoracic-groom.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { P, groups, vec, cells, relax } = projectors(db)
const { abs, min, max, hypot, tanh, cos, sin, PI } = Math
const clip = (x) => min(1, max(0, x))
const side = (k) => groups[k].map((i) => cells[i][2] - 1)
const touchSide = side('notum'),
  motorSide = side('motor')
export const posteriorAfferents = groups.notum
export class Notum {
  constructor(load = [0, 0]) {
    this.buf = {}
    for (const k in groups) {
      this[k] = vec(k)
      this.buf[k] = vec(k)
    }
    this.load = [...load]
    this.level = [0, 0]
    this.friction = [0, 0]
    this.efferent = [0, 0]
    this.dist = [2, 2]
    this.prev = Array(2).fill(null)
    this.phase = 0
    this.sweep = 0
    this.inhibition = 0
    this.stimulus = 0
  }
  input(s, head, cut) {
    for (let j = 0; j < this.notum.length; j++)
      this.notum[j] =
        cut.groom || cut.notum ? 0 : this.load[touchSide[j]] * (s.bristleSensitivity?.[1 + touchSide[j]] ?? 1)
    this.wing.fill(cut.UMGT ? 0 : clip(max(s.stroke, s.wingDeflection ?? 0)))
    const { buf } = this
    P['wing>inh'](this.wing, buf.inh.fill(0), 1 / 160)
    relax(this.inh, buf.inh, 0.33, cut.UMGT)
    P['notum>mgt'](this.notum, buf.mgt.fill(0), 1 / 90)
    P['inh>mgt'](this.inh, buf.mgt, 1 / 25)
    // Competition is driven by remaining afferent activity. No body-site
    // order or timer. Inhibition from the anterior pathway is inferred.
    this.inhibition = clip(head)
    for (let j = 0; j < 2; j++) buf.mgt[j] -= 1.4 * this.inhibition
    relax(this.mgt, buf.mgt, 0.35, cut.MGT, 0.15)
    P['mgt>one'](this.mgt, buf.one.fill(0), 1 / 105)
    P['inh>one'](this.inh, buf.one, 1 / 22)
    P['two>one'](this.two, buf.one, 1 / 50)
    P['three>one'](this.three, buf.one, 1 / 50)
    relax(this.one, buf.one, 0.5, cut.DMGT)
    P['one>two'](this.one, buf.two.fill(0), 1 / 130)
    relax(this.two, buf.two, 0.35)
    P['one>three'](this.one, buf.three.fill(0), 1 / 110)
    P['two>three'](this.two, buf.three, 1 / 200)
    relax(this.three, buf.three, 0.3)
    P['one>motor'](this.one, buf.motor.fill(0), 1 / 36)
    P['two>motor'](this.two, buf.motor, 1 / 90)
    P['three>motor'](this.three, buf.motor, 1 / 160)
    relax(this.motor, buf.motor, 0.45, cut.legMN || cut.groom)
    this.efferent.fill(0)
    for (let j = 0; j < this.motor.length; j++) this.efferent[motorSide[j]] += this.motor[j]
    for (let j = 0; j < 2; j++) this.efferent[j] = tanh(this.efferent[j] / 4)
    this.stimulus = max(...this.mgt)
    return this.stimulus
  }
  update(b, s) {
    const k = b.grooming * (1 - b.alarm) * (s.wake ?? 1)
    for (let j = 0; j < 2; j++) {
      const input = clip(1.8 * this.efferent[j] * this.mgt[j] - 0.25 * this.mgt[1 - j])
      this.level[j] += 0.22 * (k * input - this.level[j])
    }
    this.phase = (this.phase + 2 * PI * 0.01 * 5 * (s.tempo ?? 1)) % (2 * PI)
  }
  reach(target, pads) {
    // Inverse-kinematic lever approximation. No root transform is changed.
    const x = sin(this.phase),
      y = cos(this.phase)
    const q = [0.98 + 0.06 * x, -0.9, 0.8, -0.35 - 0.07 * y, -1, -1.32 - 0.03 * x, 1.2]
    for (let j = 0; j < 2; j++) {
      const k = this.level[j]
      for (let i = 0; i < 7; i++) target[28 + 7 * j + i] += k * (q[i] - target[28 + 7 * j + i])
      pads[4 + j] *= 1 - k
    }
  }
  measure(solver, fly, cut) {
    const {
      d,
      m,
      runtime: { mj },
    } = solver
    const G = fly.rig,
      R = fly.d.xmat,
      o = G.bodyID * 9
    const xyz = fly.d.geom_xpos
    // Approximate the outer row of thoracic macrochaetes by a compressible
    // 0.275 mm envelope. Require distal-leg contact and relative motion in
    // body coordinates. No removal by an immobile leg or by translation.
    this.sweep = 0
    for (let j = 0; j < 2; j++) {
      const from = G.midLegGeom + 16 + 8 * j
      let closest = 2
      const points = []
      let rub = 0
      for (let i = 3; i < 8; i++) {
        const part = from + i
        const v = [0, 1, 2].map((a) => 10 * (xyz[part * 3 + a] - fly.d.qpos[a]))
        const t = [0, 1, 2].map((a) => R[o + a] * v[0] + R[o + a + 3] * v[1] + R[o + a + 6] * v[2])
        points.push(t)
        const l = this.prev[j]?.[i - 3]
        if (t[2] < -0.05 || t[0] > 0.4 || t[0] < -0.63 || t[1] * (j ? -1 : 1) < 0) continue
        const delta = 10 * mj.mj_geomDistance(m, d, fly.offG + 1, fly.offG + part, 0.05, null)
        closest = min(closest, delta)
        if (l) {
          const motion = hypot(t[0] - l[0], t[2] - l[2])
          const reach = cut.shortBristle ? 0.07 : 0.275
          rub = max(rub, clip((reach - delta) / 0.06) * clip(motion / 0.05))
        }
      }
      this.dist[j] = closest
      this.prev[j] = points
      this.friction[j] = cut.noWipe ? 0 : rub * this.level[j]
      this.load[j] = max(0, this.load[j] - 0.008 * this.friction[j])
      this.sweep = max(this.sweep, this.friction[j])
    }
    return this.sweep
  }
}
