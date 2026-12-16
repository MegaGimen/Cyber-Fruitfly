// Panoramic vertical slip. Each angular strip samples a stationary sinusoidal
// contrast pattern. These are virtual landmarks, not a rendered retina.
// No velocity or absolute altitude is an input to the motion detector.
import graph from './retina.json' with { type: 'json' }
import { types, id, vec, clip, side } from './connect.mjs'
const { sin, cos, atan2, max, tanh, PI } = Math
const sectors = 8,
  tile = 8
const depth = [17, 19, 21, 16, 17, 19, 21, 16]
const spatialFrequency = 14 // cycles per 2π
const phases = Float64Array.from({ length: sectors }, (_, k) => k * 2.399963)
const rowSize = graph.inhibitory.length
if (!id.flow.every((x, i) => x === graph.targets[i])) throw Error('Unexpected LPT order')
function compile(p) {
  const src = [],
    dst = [],
    w = []
  for (let i = 0; i < p.triples.length; i += 3) {
    dst.push(p.triples[i])
    src.push(p.triples[i + 1])
    w.push(p.triples[i + 2])
  }
  const a = Uint8Array.from(src),
    b = Uint8Array.from(dst),
    values = Float64Array.from(w)
  return (x, y) => {
    for (let i = 0; i < a.length; i++) y[b[i]] += values[i] * x[a[i]]
  }
}
const direct = compile(graph.motionToFlow),
  opponent = compile(graph.motionToIN),
  inhibit = compile(graph.inToFlow)
// A ring of textured strips in the visual environment. Units of z are mm.
// Positive image displacement here means downward motion in the eye.
export function verticalImage(z, pixels, offset = 0) {
  const h = 1 / Math.SQRT2
  for (let k = 0; k < sectors; k++) {
    const theta = spatialFrequency * (atan2(z, depth[k]) + offset) + phases[k]
    const a = sin(theta),
      b = cos(theta),
      o = k * tile
    pixels[o] = a
    pixels[o + 1] = (a + b) * h
    pixels[o + 2] = b
    pixels[o + 3] = (b - a) * h
    for (let j = 0; j < 4; j++) pixels[o + j + 4] = -pixels[o + j]
  }
  return pixels
}
export const imageBuffer = () => vec(sectors * tile)
export class MotionVision {
  constructor() {
    this.prev = imageBuffer()
    this.ready = false
    this.motion = vec(128)
    this.inter = vec(rowSize)
    this.out = vec(4)
  }
  update(image, flow, cut) {
    const { prev, motion, inter, out } = this
    if (!image || cut.blind || cut.flow) {
      this.ready = false
      flow.fill(0)
      motion.fill(0)
      inter.fill(0)
      return
    }
    if (!this.ready) {
      prev.set(image)
      this.ready = true
    }
    // Split contrasts into ON/OFF channels. An opponent correlation at
    // neighbouring angles estimates the preferred T4/T5 direction locally.
    const freeze = !!cut.retina
    for (let k = 0; k < sectors; k++) {
      const o = k * tile
      for (let j = 0; j < 4; j++) {
        const a = o + j,
          b = o + j + 2
        const da = prev[b] * image[a] - prev[a] * image[b]
        const on = clip(0.5 + 0.5 * (image[a] + image[b]))
        const speed = freeze ? 0 : tanh(da * 4.5)
        const idx = k * 16 + j * 4
        motion[idx] = cut.T4c ? 0 : max(0, -speed) * on * 2
        motion[idx + 1] = cut.T4d ? 0 : max(0, speed) * on * 2
        motion[idx + 2] = cut.T5c ? 0 : max(0, -speed) * (1 - on) * 2
        motion[idx + 3] = cut.T5d ? 0 : max(0, speed) * (1 - on) * 2
      }
    }
    prev.set(image)
    inter.fill(0)
    opponent(motion, inter)
    for (let j = 0; j < inter.length; j++) inter[j] = cut.LPi34 ? 0 : tanh(inter[j] / 1350)
    out.fill(0)
    direct(motion, out)
    inhibit(inter, out)
    for (let i = 0; i < 4; i++) {
      const k = types.flow[i] === 'LPT27'
      const v = out[i]
      // Different dendritic spans. One scale per type and input polarity.
      // LPT49 is more sensitive to the extent of downward motion than to
      // its speed. Give the positive branch an earlier saturation than LPT27.
      const dep = k ? v / 12600 : 0.56 * tanh(v / 1040)
      const target = clip(0.32 + (v >= 0 ? dep : v / (k ? 2000 : 1250)))
      flow[i] += 0.66 * (target - flow[i])
    }
  }
}

// Fixed lateral receptive fields inferred from the two upstream column
// coordinates, not fitted to the DNp02/11 response. Integrate a broad loom.
// Keep the same mean stimulus per hemisphere as the unlocalized preparation.
const graphSide = side.loom
const fieldBin = Uint8Array.from(graphSide, (_, i) => loomBin(i))
const fields = Array.from({ length: 37 }, (_, i) => {
  const weights = vec(graph.loom.length),
    sum = vec(8),
    n = vec(8)
  for (let j = 0; j < weights.length; j++) {
    const [az, el] = graph.loom[j]
    const bin = loomBin(j)
    const width = bin < 2 ? 33 : 46
    weights[j] = 0.065 + Math.exp(-0.5 * (((Math.abs(az) - i * 5) / width) ** 2 + (el / (1.7 * width)) ** 2))
    sum[bin] += weights[j]
    n[bin]++
  }
  for (let j = 0; j < weights.length; j++) weights[j] *= n[loomBin(j)] / sum[loomBin(j)]
  return weights
})
function loomBin(i) {
  return 2 * ['LC4', 'LPLC2', 'LPLC1', 'LPLC4'].indexOf(types.loom[i]) + graphSide[i]
}
export function localLoom(angle, stimulus, out) {
  const c = Math.min(36, (Math.abs(angle) * 36) / PI),
    k = c | 0,
    t = c - k
  const x = fields[k],
    y = fields[Math.min(k + 1, 36)]
  for (let j = 0; j < out.length; j++) {
    const gain = x[j] + t * (y[j] - x[j])
    out[j] = stimulus[fieldBin[j]] * gain
  }
}
