import data from './contacts.json' with { type: 'json' }
import { id } from '../motor/connect.mjs'
const { cells, links } = data
const { atan2, expm1, max, tanh } = Math
const zeros = (k) => new Float64Array(cells[k].length)
const edges = {}
for (const [key, rows] of Object.entries(links)) {
  const [src, dst] = key.split('>')
  const by = cells[dst].map(() => new Map())
  for (const [i, j, n] of rows) {
    const [, , kind, side, sign] = cells[src][i]
    const k = src === 'motion' ? (kind.endsWith('b') ? 2 : 0) + side - 1 : i
    if (k < 0 || (src === 'motion' && ![1, 2].includes(side))) throw Error('unknown side')
    by[j].set(k, (by[j].get(k) ?? 0) + sign * n)
  }
  edges[key] = by.map((row) => Array.from(row))
}
for (const k of ['chin', 'steerMN'])
  if (!cells[k].every(([i], j) => id[k][j] === i)) throw Error('cell order')
function project(key, x, y, gain = 1) {
  const list = edges[key]
  for (let j = 0; j < list.length; j++) {
    let total = 0
    for (const [i, n] of list[j]) total += x[i] * n
    y[j] += total * gain
  }
}
function norm(key) {
  const [src, dst] = key.split('>')
  const n = zeros(dst)
  for (const [i, j, c] of links[key]) n[j] += c
  return n
}
const optical = norm('motion>optic'),
  direct = norm('optic>dn')
const hidden = norm('optic>brain'),
  thoracic = norm('dn>cord')
function activate(state, x, n, alpha) {
  for (let i = 0; i < x.length; i++) {
    const drive = tanh(max(0, x[i]) / max(1, n[i]))
    state[i] += alpha * (drive - state[i])
  }
}
export class Slip {
  constructor() {
    this.input = new Float64Array(4)
    this.buf = {}
    for (const k of ['optic', 'dn', 'brain', 'cord', 'chin', 'steerMN']) {
      this[k] = zeros(k)
      this.buf[k] = zeros(k)
    }
    this.last = null
  }
  image(stripe, dt, cut = {}) {
    let slip = 0
    if (stripe && !cut.blind && this.last && dt > 0) {
      const [x, y] = this.last,
        [u, v] = stripe
      slip = atan2(x * v - y * u, x * u + y * v) / dt
    }
    this.last = !stripe || cut.blind ? null : [...stripe]
    this.step(slip, -slip, dt, cut)
  }
  step(left, right, dt, cut = {}) {
    const { input, buf, optic, dn, brain, cord } = this
    input[0] = max(0, tanh(left / 5))
    input[1] = max(0, tanh(right / 5))
    input[2] = max(0, tanh(-left / 5))
    input[3] = max(0, tanh(-right / 5))
    const alpha = -expm1(-dt / 0.02)
    project('motion>optic', input, buf.optic.fill(0))
    project('optic>optic', optic, buf.optic)
    activate(optic, buf.optic, optical, alpha)
    for (let i = 0; i < optic.length; i++) if (cells.optic[i][2] === 'H2' ? cut.H2 : cut.HS) optic[i] = 0
    project('optic>brain', optic, buf.brain.fill(0))
    activate(brain, buf.brain, hidden, alpha)
    project('optic>dn', optic, buf.dn.fill(0))
    if (!cut.directOnly && !cut.noBrain) project('brain>dn', brain, buf.dn)
    activate(dn, buf.dn, direct, alpha)
    if (cut.DNp15) dn.fill(0)
    project('dn>cord', dn, buf.cord.fill(0))
    activate(cord, buf.cord, thoracic, alpha)
    if (cut.DNp15 || cut.directOnly || cut.noCord) cord.fill(0)
    for (const [k, scale] of [
      ['chin', 32],
      ['steerMN', 65],
    ]) {
      project('dn>' + k, dn, this[k].fill(0), 1 / scale)
      project('cord>' + k, cord, this[k], 1 / scale)
    }
  }
}
// Preserve the frozen motor solver. Only its two per-step accumulation
// buffers start with additional synaptic current before the other afferents.
class Sum extends Float64Array {
  fill(x, ...rest) {
    super.fill(x, ...rest)
    if (x !== 0 || rest.length !== 0) throw Error('unexpected motor reset')
    this.set(this.current)
    return this
  }
}
export function connect(flight, slip) {
  for (const k of ['chin', 'steerMN']) {
    const v = flight.buf[k]
    if (v instanceof Sum || v.length !== slip[k].length) throw Error('unexpected wing buffer')
    flight.buf[k] = Object.assign(new Sum(v), { current: slip[k] })
  }
}
export function attach(w, blocks = {}) {
  const a = w.flies[0],
    f = a.brain.wings
  const slip = new Slip(),
    read = f.afferents.bind(f)
  connect(f, slip)
  let prev = w.ms
  f.afferents = (s, l, cut) => {
    slip.image(s.stripe, (w.ms - prev) * 0.001, { ...blocks, blind: cut.blind || w.light === 0 })
    prev = w.ms
    read(s, l, cut)
  }
  return slip
}
