// The body supplies 1,771 luminance measurements in anatomical column order.
// No object index, distance, sex of another animal or intended action enters
// these currents. The old LC10a response remains an independent pathway.
import { anatomy, decode } from '../radial/motion.mjs'
import fields from './frontal_fields.json' with { type: 'json' }
import graph from './frontal_network.json' with { type: 'json' }
import motor from './engagement.json' with { type: 'json' }
import { makeBank, integrateRelease, filterReleases } from './release_bank.mjs'

const N = anatomy.left.length,
  n = graph.sizes.local,
  rate = motor.reference.referenceHz
const { abs } = Math
const vec = (n) => new Float64Array(n)
const project = (label, edges) => {
  const [pre, post] = label.split('>')
  const column = new Uint16Array(edges.length),
    row = new Uint16Array(edges.length),
    weight = vec(edges.length)
  for (let q = 0; q < edges.length; q++) {
    const [i, j, w] = edges[q]
    if (i >= graph.sizes[pre] || j >= graph.sizes[post]) throw Error('Frontal axon index')
    column[q] = i
    row[q] = j
    weight[q] = w
  }
  return {
    pre,
    post,
    send(source, out) {
      if (source.length !== graph.sizes[pre] || out.length !== graph.sizes[post])
        throw Error('Frontal vector size ' + label)
      for (let k = 0; k < column.length; k++) out[row[k]] += source[column[k]] * weight[k]
    },
  }
}
const projections = Object.entries(graph.edges).map(([k, t]) => project(k, t))
const incoming = projections.filter((x) => x.post === 'local')
const outgoing = projections.filter((x) => x.post !== 'local')
const modalities = ['middle', 'vis', 'pc', 'engage', 'pmp', 'launch']
export const frontalCells = graph.newCells.map((e) => e[0])
const mcols = fields.eyes.map((eye) => eye.sources.length)
const masks = new Map()
function build(mask) {
  const matrix = fields.eyes.map((eye) => {
    const entries = decode(eye.weights)
    const raw = new Float32Array(entries.buffer, entries.byteOffset, entries.byteLength / 4)
    const count = eye.sources.length * eye.targets.length
    if (raw.length !== 4 * count) throw Error('Visual pathway dimensions')
    const sums = vec(count)
    for (let k = 0; k < count; k++) {
      for (let f = 0; f < 4; f++) if (!(mask & f)) sums[k] += raw[4 * k + f]
    }
    return sums
  })
  masks.set(mask, matrix)
  return matrix
}
const lamina = () => ({ v: vec(N), y: vec(N) })
export function newLaminaState() {
  return {
    fast: lamina(),
    slow: lamina(),
    prev: vec(N),
    older: vec(N),
    delay: vec(N),
    axons: mcols.map(vec),
  }
}
export function frontalState() {
  return {
    ...newLaminaState(),
    transfer: vec(graph.inputs.length),
    local: vec(n),
    current: vec(n),
    spikes: makeBank(n),
    output: Object.fromEntries(modalities.map((k) => [k, vec(graph.sizes[k])])),
    steps: 0,
  }
}
// Pang et al., Figure 3B. See tools/optic_lamina.py for units, sign and
// independent high-luminance amplitude estimates. Two 5-ms Euler steps
// per retinal frame. L3 uses the L2 response as a declared approximation.
function updateLamina(channel, stim, tv, ty, w, g, dark, bright) {
  const { v, y } = channel
  const av = 0.005 / tv,
    ay = 0.005 / ty
  for (let i = 0; i < N; i++) {
    const input = stim[i] * (stim[i] > 0 ? bright : dark)
    const u = v[i],
      f = y[i]
    const a = u - av * (u + w * f + input)
    const b = f + ay * (-f + u * (u > 0 ? 1 - g : g))
    v[i] = a - av * (a + w * b + input)
    y[i] = b + ay * (-b + a * (a > 0 ? 1 - g : g))
  }
}
const facet = fields.eyes.map((eye) =>
  eye.sources.map(([id, type, i]) => ({ id, type, i, fast: type === 'L1' })),
)
export function readLamina(q, pixels, background, ready, cut = {}, ids = null) {
  if (pixels.length !== N || background.length !== N) throw Error('Column count mismatch')
  // Register the same causal contrast reference used by the original
  // optic motion cells, sampled before the reference itself is advanced.
  const off = cut.blind || cut.motionNull || cut.frontalRetina
  // Pang et al. used unit Weber flashes on mid-gray. On the existing
  // 0..1 display intensity axis the full span is two contrast units.
  // The dynamic retinal baseline still tracks the scene illumination.
  const units = cut.rawLuminance ? 1 : 2
  for (let i = 0; i < N; i++) {
    q.delay[i] = 0.33 * q.prev[i] + 0.67 * q.older[i]
    q.older[i] = q.prev[i]
    q.prev[i] = !ready || off ? 0 : units * (pixels[i] - background[i])
  }
  updateLamina(q.fast, q.delay, 0.0127, 0.165, 8, 0.0277, 0.6379487052, 1.3620512948)
  updateLamina(q.slow, q.delay, 0.0131, 0.561, 12.7, 0.169, 0.7504794731, 1.2495205269)
  for (let h = 0; h < 2; h++) {
    const cols=facet[h], src=q.axons[h]
    for (let i = 0; i < cols.length; i++) {
      const r = cols[i]
      src[i] = off || cut[r.type] || ids?.has(r.id) ? 0 : (r.fast ? q.fast : q.slow).v[r.i]
    }
  }
}
export function readColumns(q, pixels, background, ready, cut = {}, ids = null) {
  readLamina(q,pixels,background,ready,cut,ids)
  const pathMask = (cut.Dm3 ? 1 : 0) | (cut.TmY21 ? 2 : 0)
  const matrix = masks.get(pathMask) ?? build(pathMask)
  let slot = 0
  for (let h = 0; h < 2; h++) {
    const src = q.axons[h],
      weights = matrix[h]
    let pos = 0
    for (const t of fields.eyes[h].targets) {
      const aff = graph.inputs[slot]
      if (t[0] !== aff[2] || t[1] !== aff[3]) throw Error('Misregistered frontal neuron')
      let current = 0
      for (let k = 0; k < src.length; k++) current += weights[pos++] * src[k]
      // Undo only the final recipient's denominator. This is still the
      // signed current through mapped lamina paths, with no gain fitted
      // from free movement, mating attempts or success at feeding.
      q.transfer[slot++] = current * aff[5]
    }
  }
  return q.transfer
}
function activity(a, q, k) {
  const z = a.thirstCandidate.court
  switch (k) {
    case 'local':
      return q.local
    case 'middle':
      return z.convergence.membrane
    case 'lc':
      return a.brain.lc
    case 'launch':
      return a.thirstCandidate.launch.rate
    case 'engage':
      return a.reproductive.engagement.engage
    default:
      return z[k]
  }
}
export function advanceFrontal(a, cut = {}, ids = null) {
  const t = a.thirstCandidate,
    z = t.court,
    q = z?.front
  if (!q) return
  const ref = t.objectMotion
  readColumns(q, a.optics.camera.pixels, ref.background, ref.initialised, cut, ids)
  q.current.fill(0)
  for (const key of modalities) q.output[key].fill(0)
  for (let k = 0; k < graph.inputs.length; k++) {
    const aff = graph.inputs[k]
    if (cut[aff[4]] || ids?.has(aff[3])) continue
    const dest = aff[0] === 'middle' ? q.output.middle : q.current
    dest[aff[1]] += q.transfer[k]
  }
  for (const path of incoming) path.send(activity(a, q, path.pre), q.current)
  for (let j = 0; j < n; j++) {
    const c = graph.newCells[j]
    const off = cut.frontalCells || cut[c[2]] || ids?.has(c[1])
    integrateRelease(q.spikes, j, q.current[j], rate, off)
    q.local[j] = off ? 0 : filterReleases(q.spikes, j, q.local[j], 0.035, rate)
  }
  if (!cut.frontalOutputs) for (const path of outgoing) path.send(q.local, q.output[path.post])
  q.steps++
}
export function addFrontal(q, k, out) {
  if (!q) return
  const drive = q.output[k]
  if (!drive) return
  if (drive.length !== out.length) throw Error('Invalid frontal recipient ' + k)
  for (let i = 0; i < drive.length; i++) out[i] += drive[i]
}
export function frontalDots(z, emit) {
  const q = z.front
  if (!q) return
  for (let i = 0; i < n; i++) if (abs(q.local[i]) > 0.02) emit(frontalCells[i], q.local[i], false, false)
}
