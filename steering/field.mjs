// Reduced visual steering experiment. An interface takes seven local visual
// samples and the preceding step duration, never a surface or a target.
import map from './inputs.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
const { P, vec, groups, cells } = projectors(map)
const { tanh, expm1, abs, min, max, PI } = Math
const target = (name) => groups[name].map((i) => cells[i])
const terminals = target('steer'),
  visual = target('projection'),
  inter = target('relay')
const pair = (name) => [1, 2].map((side) => terminals.findIndex((d) => d[1] === name && d[2] === side))
const low = pair('DNa01'),
  fast = pair('DNa02')
if (low.concat(fast).includes(-1)) throw Error('Incomplete steering pair')
// Ray order in habitat/sense.mjs, in radians. Each median heading sample
// represents the same angular aperture in both eyes.
export const angles = [0.78, -0.78, 0, 0.34, -0.34, 1.31, -1.31]
const bearing = [-1.75, -1.31, -0.78, -0.34, 0, 0.34, 0.78, 1.31, 1.75]
const source = [-1, 6, 1, 4, 2, 3, 0, 5, -1]
const offType = visual.map((x) => x[1] === 'LLPC1')
const footprint = Array.from(visual, () => new Float64Array(21))
const signed = footprint.map((x) => x.slice())
function tabulate() {
  const input = map.edges['columns>projection']
  const totals = vec('projection')
  for (let i = 0; i < input.length; i += 3) {
    const targetIndex = input[i]
    const weight = input[i + 2]
    const col = cells[groups.columns[input[i + 1]]]
    const az = (col[5] * PI) / 180
    totals[targetIndex] += weight
    const offset = !offType[targetIndex] ? 0 : col[1] === 'T4a' ? 7 : 14
    // The angular estimate has uncertainty near the frontal seam. Preserve
    // all azimuths as extracted, including those that straddle the midline.
    const j = bearing.findIndex((v) => v >= az)
    if (j < 1) continue
    const f = (az - bearing[j - 1]) / (bearing[j] - bearing[j - 1])
    for (let b = 0; b < 2; b++) {
      const pos = source[j - 1 + b]
      if (pos < 0) continue
      const magnitude = weight * (b ? f : 1 - f)
      footprint[targetIndex][pos + offset] += magnitude
      signed[targetIndex][pos + offset] += magnitude * col[3]
    }
  }
  for (let i = 0; i < visual.length; i++) {
    if (!totals[i]) throw Error('Unmapped population')
    for (let j = 0; j < 21; j++) {
      footprint[i][j] /= totals[i]
      signed[i][j] /= totals[i]
    }
  }
}
tabulate()
function inverse(layer, keys) {
  const v = vec(layer)
  for (const key of keys) {
    const edges = map.edges[key + '>' + layer]
    for (let i = 0; i < edges.length; i += 3) v[edges[i]] += edges[i + 2]
  }
  return v.map((x) => 1 / max(1, x))
}
const relayScale = inverse('relay', ['projection'])
const dnScale = inverse('steer', ['projection', 'relay'])
const fbScale = inverse('projection', ['projection', 'relay', 'steer'])
const prev = [3, 4, 2, 2, 2, 0, 1]
const sat = (x) => min(1, max(-1, x))
const peak = (v) => {
  let z = 0
  for (const x of v) z = max(z, abs(x))
  return z
}
export class VisualDrive {
  constructor(p = {}) {
    this.settings = p
    this.frame = new Float64Array(21)
    this.last = new Float64Array(7)
    this.delay = new Float64Array(14)
    this.motion = new Float64Array(14)
    this.projection = vec('projection')
    this.relay = vec('relay')
    this.output = vec('steer')
    this.pre = vec('projection')
    this.inter = vec('relay')
    this.drives = vec('steer')
    this.delta = this.low = this.high = this.slow = this.current = 0
    this.vigor = 0
  }
  read(eye, dt) {
    const frame = this.frame
    const k = -expm1(-dt / 0.08)
    const p = this.motion
    for (let i = 0; i < 7; i++) {
      frame[i] = eye[i]
      const x = eye[i] - this.last[i]
      p[i] = max(0, -x)
      p[7 + i] = max(0, x)
      this.last[i] = eye[i]
    }
    for (let j = 0; j < 14; j++) {
      const a = j % 7
      const inner = j - a + prev[a]
      const difference = this.delay[inner] * p[j] - this.delay[j] * p[inner]
      frame[7 + j] = tanh(8 * max(0, difference))
    }
    for (let j = 0; j < 14; j++) this.delay[j] += k * (p[j] - this.delay[j])
  }
  step(eye, dt, cut = {}) {
    const p = this.settings
    if (!(dt > 0 && eye.length === 7)) throw Error('Retinal time or population')
    // A resting visual pathway has exactly zero baseline. Avoid repeated
    // projections while the field is uniformly empty.
    if (!this.vigor && !peak(eye)) return 0
    this.read(eye, dt)
    const u = this.pre.fill(0),
      v = this.projection
    const b = this.inter.fill(0),
      r = this.relay
    const d = this.drives.fill(0),
      o = this.output
    if (p.feedback) {
      P['projection>projection'](v, u)
      P['relay>projection'](r, u)
      P['steer>projection'](o, u)
      P['relay>relay'](r, b)
      P['steer>relay'](o, b)
      P['steer>steer'](o, d)
    }
    const field = p.signed ? signed : footprint
    const alpha = -expm1(-dt / 0.025)
    const flip = p.positiveGlut ? -1 : 1
    for (let i = 0; i < v.length; i++) {
      const f = field[i]
      let z = u[i] * fbScale[i]
      const start = offType[i] ? 7 : 0,
        end = offType[i] ? 21 : 7
      for (let j = start; j < end; j++) z += f[j] * this.frame[j]
      const response = cut[visual[i][1]] ? 0 : max(0, tanh(z))
      // Glutamatergic polarity sensitivity is a block at the connection.
      // Store the same emitted signal, with the alternative sign encoded
      // once before it enters the fixed signed projection matrix.
      v[i] += alpha * (response * (offType[i] ? 1 : flip) - v[i])
    }
    P['projection>relay'](v, b)
    for (let i = 0; i < r.length; i++) {
      const y = cut[inter[i][1]] ? 0 : tanh(b[i] * relayScale[i])
      r[i] += alpha * (y - r[i])
    }
    if (!cut.noDirect) P['projection>steer'](v, d)
    if (!cut.noRelay) P['relay>steer'](r, d)
    const a1 = -expm1(-dt / 0.1)
    for (let i = 0; i < o.length; i++) {
      const y = cut[terminals[i][1]] || cut.disconnect ? 0 : tanh(d[i] * dnScale[i])
      o[i] += (terminals[i][1] === 'DNa01' ? a1 : alpha) * (y - o[i])
    }
    this.low = o[low[0]] - o[low[1]]
    this.high = o[fast[0]] - o[fast[1]]
    this.slow += -expm1(-dt / 0.15) * (this.high - this.slow)
    this.delta = this.high - this.slow
    this.current = this.high + this.delta + 0.5 * this.low
    this.vigor = max(peak(v), peak(r), peak(o), peak(this.delay), peak(eye), abs(this.slow))
    return this.current
  }
  signal(eye, dt, cut) {
    return 1.55 * sat(this.step(eye, dt, cut) / reference)
  }
}
export function uniform(side) {
  return angles.map((x) => (side ? +(side * x > 0) : 1))
}
function probe(side) {
  const a = new VisualDrive()
  const blank = angles.map(() => 0)
  for (let i = 0; i < 40; i++) a.step(blank, 0.01)
  const v = uniform(side)
  for (let i = 0; i < 15; i++) a.step(v, 0.01)
  return a.current
}
export const reference = (abs(probe(1)) + abs(probe(-1))) / 2
if (!(reference > 1e-8)) throw Error('No lateral response to calibration')
