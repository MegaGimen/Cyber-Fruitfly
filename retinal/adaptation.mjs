// Time filters act on local light histories. No position, object identity,
// range, odor, desired route, or time since release enters this layer.
import { W, H, N, mesh } from '../aperture/image.mjs'
import { Retina, attach } from '../aperture/channels.mjs'
import ref from '../results/world/contrast-reference.json' with { type: 'json' }
import contacts from '../steering/inputs.json' with { type: 'json' }
const { floor, abs, max, exp, expm1, PI, E, LN2 } = Math
export const times = [0.056, 0.043]
export const opposite = [-0.261, -0.177]
export const half = ref.medianHalfLifeS
const staticFields = contacts.groups.projection
  .map((i, j) => (contacts.cells[i][1] !== 'LLPC1' ? j : -1))
  .filter((j) => j !== -1)
const vector = () => new Float64Array(N)
export const conditions = {
  fast: { rapid: true, align: true },
  fixed: { rapid: true, align: false },
  slow: { rapid: false, align: true },
  rawSlow: { rapid: false, align: false },
}
// Reproject only over azimuth: there is no roll degree of freedom in
// the long solver and pitch denotes a thrust orientation approximation.
export function rotate(source, dest, shift) {
  const s = ((shift % W) + W) % W,
    base = floor(s),
    d = s - base
  if (base === 0 && d === 0) {
    dest.set(source)
    return
  }
  for (let y = 0; y < H; y++) {
    const start = y * W
    let k = base
    for (let x = 0; x < W; x++) {
      const left = source[start + k]
      if (++k === W) k = 0
      dest[start + x] = left + d * (source[start + k] - left)
    }
  }
}
export class Temporal {
  constructor({ rapid, align }) {
    this.rapid = rapid
    this.align = align
    this.states = Array.from({ length: rapid ? 5 : 1 }, vector)
    this.temp = vector()
    this.signal = vector()
    this.active = false
  }
  measure(pixels, rotation, dt) {
    const result = this.signal
    if (!Number.isFinite(rotation) || !(dt > 0)) throw Error('timing or feedback')
    if (!this.active) {
      this.states[0].set(pixels)
      this.active = true
      return result
    }
    if (this.align && rotation) {
      const shift = (rotation * dt * (180 / PI)) / mesh
      for (let i = 0; i < this.states.length; i++) {
        const x = this.states[i]
        rotate(x, this.temp, shift)
        this.states[i] = this.temp
        this.temp = x
      }
    }
    const [last, a, b, u, v] = this.states
    if (this.rapid) {
      const x = dt / times[0],
        y = dt / times[1]
      const slow = exp(-x),
        fast = exp(-y)
      for (let i = 0; i < N; i++) {
        const edge = pixels[i] - last[i]
        const first = a[i] + (edge >= 0 ? edge : -edge * opposite[0])
        const second = u[i] + (edge >= 0 ? edge : -edge * opposite[1])
        b[i] = slow * (b[i] + x * first)
        v[i] = fast * (v[i] + y * second)
        a[i] = slow * first
        u[i] = fast * second
        result[i] = max(0, E * 0.5 * (b[i] + v[i]))
        last[i] = pixels[i]
      }
    } else {
      const rate = -expm1((-dt * LN2) / half)
      for (let i = 0; i < N; i++) {
        const delta = pixels[i] - last[i]
        result[i] = max(0, delta)
        last[i] += rate * delta
      }
    }
    return result
  }
}
export class Contrast extends Retina {
  constructor(options, angular) {
    super()
    this.time = new Temporal(options)
    this.angular = angular
    this.receptive = new Retina()
    this.level = 0
  }
  update(pixels, dt) {
    const v = super.update(pixels, dt)
    const difference = this.time.measure(pixels, this.angular(), dt)
    // Preserve the previous T4a/T5a motion channel and all its weights.
    const signal = this.receptive.update(difference, dt)
    let maximum = 0
    for (const i of staticFields) {
      v[i] = signal[i]
      maximum = max(maximum, abs(signal[i]))
    }
    this.level = maximum
    return v
  }
}
export function mount(w, mode, lesion = {}, covered = false) {
  if (!conditions[mode]) throw Error('unknown filter')
  attach(w, {}, lesion, covered)
  for (const a of w.flies) a.brain.channels.facet = new Contrast(conditions[mode], () => a.stimulus.rotation)
  return w
}
