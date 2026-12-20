// Dense optical sampling with the original transfer coefficients and
// original steering synapses. The pressurized body is not modified here.
import { sight } from './axes.mjs'
import { Locations, ImagePlane } from './image.mjs'
import data from '../steering/inputs.json' with { type: 'json' }
import { reference } from '../steering/field.mjs'
import { installDrive } from '../steering/transfer.mjs'
import { projectors } from '../motor/subgraph.mjs'
const { P, groups, cells, vec } = projectors(data)
const { max, min, tanh, expm1 } = Math
const list = (key) => groups[key].map((i) => cells[i])
const source = list('columns'),
  target = list('projection'),
  bridge = list('relay'),
  terminal = list('steer')
const order = (name) => [1, 2].map((i) => terminal.findIndex((row) => row[1] === name && row[2] === i))
const low = order('DNa01'),
  high = order('DNa02')
function normalizer(keys, layer) {
  const result = vec(layer)
  for (const k of keys) {
    const e = data.edges[k + '>' + layer]
    for (let i = 0; i < e.length; i += 3) result[e[i]] += e[i + 2]
  }
  return result.map((x) => 1 / max(1, x))
}
const normIn = normalizer(['columns'], 'projection')
const normR = normalizer(['projection'], 'relay'),
  normOut = normalizer(['projection', 'relay'], 'steer')
// A presynaptic cell may contribute to both the static receptive field
// estimate and a direction-selective input. Only LLPC1 uses motion here.
function matrix(motion) {
  const e = data.edges['columns>projection']
  const pre = [],
    post = [],
    w = []
  for (let j = 0; j < e.length; j += 3) {
    if ((target[e[j]][1] === 'LLPC1') !== motion) continue
    pre.push(e[j + 1])
    post.push(e[j])
    w.push(normIn[e[j]] * e[j + 2])
  }
  const a = new Uint32Array(pre),
    b = new Uint32Array(post),
    c = new Float64Array(w)
  return (x, out) => {
    for (let i = 0; i < a.length; i++) out[b[i]] += c[i] * x[a[i]]
  }
}
const fixed = matrix(false),
  speed = matrix(true)
const direction = Int8Array.from(source, (x) => (x[1] === 'T5a' ? 1 : x[1] === 'T4a' ? -1 : 0))
const positions = new Map()
export function footprint(old = false, shift = 0) {
  const key = old + '-' + shift
  if (!positions.has(key)) {
    const coords = source.map((row) => sight(row, old, shift))
    const inner = source.map((row, i) => (direction[i] ? sight(row, old, shift, true) : coords[i]))
    const n = coords.filter((v) => v[2] < 1 - 1e-8).length
    positions.set(key, { field: new Locations(coords), adjacent: new Locations(inner), n })
  }
  return positions.get(key)
}
export class Retina {
  constructor({ old = false, shift = 0, width = 7.7 } = {}) {
    this.plane = new ImagePlane(width)
    this.location = footprint(old, shift)
    this.drive = vec('projection')
    this.outer = vec('columns')
    this.inner = vec('columns')
    this.last = vec('columns')
    this.prev = vec('columns')
    this.lag = vec('columns')
    this.delayed = vec('columns')
    this.motion = vec('columns')
  }
  update(pixels, dt) {
    this.location.field.measure(pixels, this.outer)
    this.location.adjacent.measure(pixels, this.inner)
    const k = -expm1(-dt / 0.08)
    for (let s = 0; s < direction.length; s++) {
      if (!direction[s]) continue
      const m = max(0, direction[s] * (this.outer[s] - this.last[s]))
      const n = max(0, direction[s] * (this.inner[s] - this.prev[s]))
      this.motion[s] = tanh(8 * max(0, this.delayed[s] * m - this.lag[s] * n))
      this.lag[s] += k * (m - this.lag[s])
      this.delayed[s] += k * (n - this.delayed[s])
      this.last[s] = this.outer[s]
      this.prev[s] = this.inner[s]
    }
    fixed(this.outer, this.drive.fill(0))
    speed(this.motion, this.drive)
    return this.drive
  }
}
// This is also tested directly against the locked seven-ray implementation
// using an identical visual population trajectory, including its deactivations.
export function propagate(c, dt, cut = {}) {
  const v = c.projection,
    r = c.relay,
    d = c.drives.fill(0),
    o = c.output,
    b = c.inter.fill(0)
  const alpha = -expm1(-dt / 0.025)
  P['projection>relay'](v, b)
  for (let i = 0; i < r.length; i++) {
    const y = cut[bridge[i][1]] ? 0 : tanh(b[i] * normR[i])
    r[i] += alpha * (y - r[i])
  }
  if (!cut.noDirect) P['projection>steer'](v, d)
  if (!cut.noRelay) P['relay>steer'](r, d)
  const a1 = -expm1(-dt / 0.1)
  for (let i = 0; i < o.length; i++) {
    const y = cut[terminal[i][1]] || cut.disconnect ? 0 : tanh(d[i] * normOut[i])
    o[i] += (terminal[i][1] === 'DNa01' ? a1 : alpha) * (y - o[i])
  }
  c.low = o[low[0]] - o[low[1]]
  c.high = o[high[0]] - o[high[1]]
  c.slow += -expm1(-dt / 0.15) * (c.high - c.slow)
  c.delta = c.high - c.slow
  c.current = c.high + c.delta + 0.5 * c.low
  return 1.55 * min(1, max(-1, c.current / reference))
}
export function vision(c, drive, dt, cut = {}) {
  const alpha = -expm1(-dt / 0.025)
  for (let i = 0; i < target.length; i++) {
    const y = cut[target[i][1]] ? 0 : max(0, tanh(drive[i]))
    c.projection[i] += alpha * (y - c.projection[i])
  }
  return propagate(c, dt, cut)
}
export function attach(w, params = {}, cut = {}, covered = false) {
  installDrive(w, {}, cut)
  for (const a of w.flies) {
    const c = a.brain.channels
    c.facet = new Retina(params)
    c.signal = (_, dt, cut) => {
      const eye = c.facet
      const pixels = eye.plane.screen(w, a, covered)
      const v = eye.update(pixels, dt)
      return vision(c, v, dt, cut)
    }
  }
  return w
}
export function benchMean(c) {
  const values = []
  for (const name of ['LT51', 'LC33', 'LLPC1']) {
    for (const side of [1, 2]) {
      let n = 0,
        v = 0
      for (let k = 0; k < target.length; k++)
        if (target[k][1] === name && target[k][2] === side) {
          v += c.projection[k]
          n++
        }
      values.push(v / n)
    }
  }
  return values
}
