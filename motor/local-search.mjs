// A translation-sensitive central-complex path. EPG/Delta7 activities come
// from Compass. A fan-shaped-body vector is expressed relative to the
// panorama, never to the simulator's axes. No animal/patch coordinates.
import db from './vector.json' with { type: 'json' }
import compass from './compass.json' with { type: 'json' }
import { Compass, projectCompass } from './compass.mjs'
import { projectors } from './subgraph.mjs'
const { P, vec, groups, cells } = projectors(db)
const { min, max, exp, abs, hypot, cos, sin, PI, tanh, atan2 } = Math
const PM = ['PFNd', 'PFNv']
const coeff = Object.fromEntries(
  Object.entries(db.edges).map(([name, r]) => {
    const [_, to] = name.split('>')
    const n = vec(to)
    for (let i = 0; i < r.length; i += 3) n[r[i]] += r[i + 2]
    return [name, Float64Array.from(n, (x) => 1 / max(1, x))]
  }),
)
const side = Object.fromEntries(PM.map((k) => [k, groups[k].map((j) => (cells[j][2] === 1 ? 1 : -1))]))
function center(xs) {
  let u = 0
  for (let i = 0; i < xs.length; i++) u += xs[i]
  u /= xs.length
  for (let i = 0; i < xs.length; i++) xs[i] -= u
}
export class MotionMap {
  constructor(balance = false) {
    this.balance = balance
    for (const k of Object.keys(groups)) this[k] = vec(k)
    this.tmp = vec('PFNd')
    this.tmp2 = vec('PFNd')
    this.shift = vec('hDeltaB')
    this.x = this.y = 0
  }
  process(c, f, v, cut = {}) {
    const h = this.hDeltaB.fill(0)
    for (const key of PM) {
      const d = key === 'PFNd' ? 1 : -1
      const a = this[key],
        e = 'epg>' + key,
        i = 'delta>' + key,
        edge = key + '>hDeltaB'
      const net = this.tmp.fill(0),
        lat = this.tmp2.fill(0)
      P[e](c.epg, net)
      P[i](c.delta, lat)
      for (let j = 0; j < a.length; j++) a[j] = 0.28 * net[j] * coeff[e][j] + 0.72 * lat[j] * coeff[i][j]
      center(a)
      // PFNd prefers ipsilateral-forward, PFNv contralateral-backward.
      for (let j = 0; j < a.length; j++) {
        const axial = this.balance && d < 0 ? frames.back : 1
        const translation = max(0, d * (f + side[key][j] * v) * Math.SQRT1_2) * axial
        a[j] = cut[key] ? 0 : max(0, 0.1 + a[j]) * translation
      }
      const to = this.shift.fill(0)
      P[edge](a, to)
      for (let j = 0; j < h.length; j++) h[j] += to[j] * coeff[edge][j]
    }
    if (cut.hDeltaB) h.fill(0)
    let x = 0,
      y = 0
    for (const key of ['PFR_a', 'PFR_b']) {
      const edge = 'hDeltaB>' + key,
        post = this[key].fill(0)
      P[edge](h, post)
      for (let i = 0; i < post.length; i++) post[i] *= coeff[edge][i]
      center(post)
      if (cut.PFR) post.fill(0)
      if (!frames) continue
      const { co, si } = frames[key]
      for (let j = 0; j < post.length; j++) {
        x += post[j] * co[j]
        y += post[j] * si[j]
      }
    }
    const g = frames?.gain ?? 1
    this.x = g * x
    this.y = g * y
    return this
  }
}
// Calibrate the population vector basis with a uniform 360 degree visual
// sweep and unit forward self-motion. No trajectories or outcomes are fit.
let frames
function reference() {
  const A = { PFR_a: { co: vec('PFR_a'), si: vec('PFR_a') }, PFR_b: { co: vec('PFR_b'), si: vec('PFR_b') } }
  const raw = []
  const map = new MotionMap()
  for (let i = 0; i < 32; i++) {
    const r = (2 * PI * i) / 32,
      x = cos(r),
      y = sin(r),
      c = new Compass()
    for (let j = 0; j < 26; j++) c.step({ stripe: [x, y] }, 0)
    map.process(c, 1, 0)
    for (const k of ['PFR_a', 'PFR_b'])
      for (let j = 0; j < map[k].length; j++) {
        A[k].co[j] += x * map[k][j]
        A[k].si[j] += y * map[k][j]
      }
    raw.push(c)
  }
  frames = { ...A, gain: 1 }
  let speed = 0
  for (const c of raw) {
    const r = map.process(c, 1, 0)
    speed += hypot(r.x, r.y)
  }
  let back = 0
  for (const c of raw) {
    const r = map.process(c, -1, 0)
    back += hypot(r.x, r.y)
  }
  // Equal-magnitude forward and backward translation in an isolated
  // preparation. No resource location or behavioral score measured.
  frames.back = speed / back
  frames.gain = raw.length / speed
}
reference()

// The nine FC2 columns bracket eight intervals. The functional phase of a
// column is a convention fixed from the PFL3 projection, not an anatomical
// measurement of a food goal. No stored world position or compass set point.
const co = compass.fc.map((v) => cos(((v - 1) * PI) / 4))
const si = compass.fc.map((v) => sin(((v - 1) * PI) / 4))
const empty = (k) => new Float64Array(compass.groups[k].length)
export class LocalSearch {
  constructor(balance = false) {
    this.travel = new MotionMap(balance)
    this.integral = empty('goal')
    this.bridge = empty('goal')
    this.pfl = empty('steer')
    this.dn = empty('dn')
    this.bearing = [1, 0]
    this.charge = 0
    this.turn = this.span = this.scale = 0
  }
  orient(s, cut, dt) {
    // Angular velocity is from leg or haltere feedback. Absence of a
    // visual landmark prevents correction. Neither term uses absolute yaw.
    const p = this.bearing,
      u = p[0],
      v = p[1]
    const a = cut.PEN ? 0 : -(s.pathRotation ?? s.rotation) * dt
    const x = u * cos(a) - v * sin(a),
      y = v * cos(a) + u * sin(a)
    const wt = cut.blind || cut.compassVision || !s.stripe ? 0 : -Math.expm1(-dt / 0.08)
    p[0] = x + wt * ((s.stripe?.[0] ?? 0) - x)
    p[1] = y + wt * ((s.stripe?.[1] ?? 0) - y)
    const n = hypot(...p) || 1
    p[0] /= n
    p[1] /= n
    s.pathBearing = p
  }
  guide(s, b, cut, dt) {
    const c = b.compass
    const taste = cut.site ? 0 : min(1, 14 * (s.ingestedSugar ?? 0))
    this.charge += -Math.expm1(-dt * (1 / 32 + 4 * taste)) * (taste - this.charge)
    if (this.charge < 1e-6 && !taste) {
      this.integral.fill(0)
      this.dn.fill(0)
      this.span = this.turn = this.scale = 0
      return 0
    }
    const f = cut.odometry ? 0 : s.forward,
      v = cut.odometry ? 0 : s.slip
    const r = this.travel.process(c, f, v, cut)
    const amp = hypot(r.x, r.y)
    // Divisive normalization. Distance uses measured speed. The direction
    // comes solely from the PFR population. FC2 storage is a hypothesis.
    const stride = (hypot(f, v) * dt) / (0.01 + amp)
    const leak = exp(-dt * (1 / 60 + 12 * taste))
    const mem = this.integral
    let power = 0
    for (let i = 0; i < mem.length; i++) {
      const input = stride * (r.x * co[i] + r.y * si[i])
      mem[i] = cut.integrator || cut.FC2 ? 0 : leak * (mem[i] - input)
      power += mem[i] * mem[i]
    }
    this.span = Math.sqrt((2 * power) / mem.length)
    this.scale = (this.charge * this.span * this.span) / (this.span * this.span + 7 ** 2)
    for (let j = 0; j < mem.length; j++) this.bridge[j] = mem[j] / max(0.25, 2 * this.span)
    const p = this.pfl.fill(0)
    projectCompass('goal>steer', this.bridge, p)
    center(p)
    for (let j = 0; j < p.length; j++)
      p[j] = cut.PFL3 ? 0 : max(0, p[j]) * min(1, max(0, 0.2 + 1.8 * c.buf.steer[j]))
    const a = this.dn.fill(0)
    projectCompass('steer>dn', p, a)
    const lateral = a[2] - a[3] + 0.14 * (a[0] - a[1])
    this.turn = cut.DNa02 || cut.pathRead ? 0 : this.scale * 2 * tanh(22 * lateral)
    return this.turn
  }
}
