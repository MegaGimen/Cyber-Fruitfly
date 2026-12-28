// One membrane per descending cell and one rate vector for the entire
// walking CPG. GNG458 / BB, grooming, sight, contact and the display
// projections all terminate *before* the same rate nonlinearity.
import db from './stride.json' with { type: 'json' }
import core from './circuit.json' with { type: 'json' }
import clean from './maintenance.json' with { type: 'json' }
import raw from '../motor/projections.json' with { type: 'json' }
import { Legs } from '../motor/legs.mjs'
import { clip } from '../motor/connect.mjs'
import { tasteToStride } from './leg_taste.mjs'
const { max, tanh } = Math
const slots = core.unified.locoLocal.dng100
const { units, edges, sources } = db
const { size, w } = raw.rhythm
const N = size.length
const gain = 0.03,
  timeConstant = 20
// 400 was measured separately as the input nearest 10 Hz for this
// oscillator with proprioception. No cue, axis, seed or task enters this
// tonic drive. Normalized afferent activity 0.5 is about 20 Hz in the
// same assay. Absolute spike-rate calibration is unresolved.
export const strideTonic = 400
export const strideRefHz = 40
export const strideTouch = db.touch
const weight = w.map((row) => Float64Array.from(row, (n) => gain * n))
const cols = w.map((row) => Uint8Array.from(row.flatMap((n, i) => (n ? [i] : []))))
const byRoute = new Map()
const identity = new Set()
for (const [id, k, n] of edges) {
  const [body, label, sign, key, i] = sources[id]
  const code = body + '>' + units[k][0]
  if (identity.has(code)) throw Error('duplicate stride projection ' + code)
  identity.add(code)
  if (!byRoute.has(key)) byRoute.set(key, [])
  byRoute.get(key).push([i, k, n * sign])
}
const bridges = Array.from(byRoute, ([name, list]) => ({
  name,
  key: name.split('.')[1],
  post: Uint8Array.from(list, (row) => row[1]),
  pre: Uint16Array.from(list, (row) => row[0]),
  scale: Float64Array.from(list, (row) => row[2] * gain * strideRefHz),
}))
for (let j = 0; j < 2; j++) {
  const n = core.unified.nodes[slots[j]]
  if (
    n.idx !== units[j][2] ||
    n.bodyId !== units[j][0] ||
    n.idx !== clean.groups.walk[j] ||
    n.idx !== raw.groups.cpg[j]
  )
    throw Error('Locomotor alignment')
}
function crossing(a, q, cut) {
  const t = a.thirstCandidate,
    c = t.circuit,
    l = a.brain.legs
  const sum = q.current.fill(0)
  if (!cut.strideCrossings) tasteToStride(c, sum, strideRefHz * gain, cut)
  const display = t.court?.display
  if (!cut.strideCrossings)
    for (const group of bridges) {
      const { pre, post, scale, name, key } = group
      const v = key
        ? cut.noLegDisplay
          ? null
          : display?.[key]
        : name === 'brain'
          ? c.v
          : name === 'init'
            ? t.launch.rate
            : name === 'brk'
              ? c.maintenance.brk
              : l[name]
      if (!v) continue
      if (cut.reverseDrive && (name === 'mdn' || name === 'lbl' || name === 'cross')) continue
      for (let j = 0; j < pre.length; j++) sum[post[j]] += v[pre[j]] * scale[j]
    }
  for (let j = 0; j < 2; j++) {
    const i = slots[j]
    let net = 0
    for (const [src, n] of c.g.locoIncoming[i]) net += c.v[src] * n
    net += c.maintenance.walk[j] + (c.displayCurrent?.[i] ?? 0)
    sum[j] += net * strideRefHz * gain
  }
  // A loss of waking input removes tonic excitation, not all afferents.
  // In particular no leg state or next movement is prescribed here.
  const tonic = strideTonic * (1 - c.sleepRest)
  sum[0] += tonic
  sum[1] += tonic
}
function slope(r, ext, k) {
  for (let i = 0; i < N; i++) {
    const col = cols[i],
      row = weight[i]
    let x = ext[i]
    for (let p = 0; p < col.length; p++) x += r[col[p]] * row[col[p]]
    const v = x / size[i] - 7.5
    k[i] = ((v > 0 ? 200 * tanh(v / 200) : 0) - r[i]) / timeConstant
  }
}
function silenced(cut, mask) {
  const block = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  let any = 0
  for (let i = 0; i < N; i++) {
    const [id, type] = units[i]
    const off =
      cut.walk ||
      cut[type] ||
      block?.has(id) ||
      (cut.E2 && i >= 3 && i < 20 && (i - 3) % 3 === 0) ||
      (cut.E1 && i >= 2 && i < 20 && (i - 2) % 3 === 0) ||
      (cut.aux && i >= 24) ||
      (cut.I2 && i >= 30 && i < 36) ||
      (cut.E3 && i >= 36 && i < 42)
    if (off) mask[any++] = i
  }
  return any
}
function central(a, unused, cut) {
  const q = a.thirstCandidate.strideNet
  if (!q.masked) {
    for (let j = 0; j < N; j++) this.ext[j] += q.current[j]
    // No high-level command enters the oscillator. Reuse its integrator.
    Legs.prototype.central.call(this, 0, cut)
    return
  }
  const { state: r, tmp, ext, k } = this,
    tempo = this.tempo ?? 1
  for (let j = 0; j < N; j++) ext[j] += q.current[j]
  // Same five midpoint steps, with a targeted clamp before every read.
  for (let j = 0; j < q.masked; j++) r[q.mask[j]] = 0
  for (let step = 0; step < 5; step++) {
    slope(r, ext, k)
    for (let j = 0; j < N; j++) tmp[j] = r[j] + k[j] * 0.5 * tempo
    for (let j = 0; j < q.masked; j++) tmp[q.mask[j]] = 0
    slope(tmp, ext, k)
    for (let j = 0; j < N; j++) r[j] += k[j] * tempo
    for (let j = 0; j < q.masked; j++) r[q.mask[j]] = 0
  }
}
function reflect(a) {
  const b = a.brain,
    l = b.legs,
    c = a.thirstCandidate.circuit
  for (let j = 0; j < 2; j++) {
    const v = clip(l.state[j] / strideRefHz)
    c.v[slots[j]] = v
    c.vMean[slots[j]] = v
    b.environment.speed[j] = v
  }
  c.dng100 = 0.5 * (c.v[slots[0]] + c.v[slots[1]])
  b.advance = c.dng100
  for (const [j, k] of strideTouch) l.touchIN[j] = clip(l.state[k] / strideRefHz)
}
function update(a, unused, left, right, ground, cut = {}) {
  const q = a.thirstCandidate.strideNet
  crossing(a, q, cut)
  q.masked = silenced(cut, q.mask)
  // The first argument is deliberately zero. The two independent input
  // currents are delivered only in central(), after proprioception.
  Legs.prototype.update.call(this, 0, left, right, ground, cut)
  reflect(a)
  return this
}
export function bindStride(a) {
  const t = a.thirstCandidate,
    l = a.brain.legs
  if (!t.strideNet) {
    t.strideNet = { current: new Float64Array(N), mask: new Uint8Array(N), masked: 0 }
    reflect(a)
  }
  l.update = update.bind(l, a)
  l.central = central.bind(l, a)
}
export function unbindStride(a) {
  const l = a.brain.legs
  delete l.central
  delete l.update
}
