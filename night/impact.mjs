// Contact with a swept wing acts on the moving animal and on its oscillator.
// It gives no speed command to the legs, brain or aerial controller.
import table from './impulse.json' with { type: 'json' }
import { attachBlank } from './blank.mjs'
import { conduct } from './assay.mjs'
import { fileURLToPath } from 'node:url'
import { clip } from '../motor/connect.mjs'
const { min, max, abs, atan2, PI, hypot, cos, sin, floor, exp, expm1, log1p, sqrt } = Math
const { train, massMG: M } = table
const { values, referenceHz: F, yawInertia: I, wingEnergy: E } = train
const range = table.distanceMM.at(-1)
const count = values.length - 1
const increment = table.distanceMM[1] - table.distanceMM[0]
export class WingImpact {
  constructor() {
    this.dissipated = this.pulses = this.peak = this.positive = this.hinge = 0
    this.answer = new Float64Array(4)
    this.clipCount = 0
  }
  sample(theta, d, over) {
    const x = over ? count : ((((theta / (2 * PI)) * count) % count) + count) % count
    const k = floor(x),
      u = x - k
    const i = clip((d - table.distanceMM[0]) / increment, 0, table.distanceMM.length - 1.000001)
    const j = floor(i),
      v = i - j
    const a = values[k],
      b = values[(k + 1) % count],
      out = this.answer
    for (let q = 0; q < 4; q++) {
      const lower = a[j][q] * (1 - v) + a[j + 1][q] * v
      const upper = b[j][q] * (1 - v) + b[j + 1][q] * v
      out[q] = (1 - u) * lower + u * upper
    }
    return out
  }
  step(world, a, dt, opt, cut) {
    const m = a.body,
      t = a.thorax
    const rate = m.frequency / F,
      amp = clip(m.stroke)
    if (cut.freeSweep) return
    const loss = this.hinge * exp(-dt / 0.04)
    const scale = dt * amp * rate ** 2
    let dx = 0,
      dy = 0,
      dz = 0,
      yaw = 0,
      energy = 0,
      hits = 0
    if (amp >= 0.05 && rate > 0) {
      const force = (x, y, z, d) => {
        if (d >= range * amp) return
        const q = this.sample(atan2(y, x) - a.yaw, d / amp, z > 0)
        const pressure = max(q[1], 0) * scale
        dx -= x * pressure
        dy -= y * pressure
        dz -= z * pressure
        yaw += q[2] * scale
        energy += max(0, q[3])
        hits += max(0, q[0]) * dt * rate
      }
      const w = world.limits
      force(1, 0, 0, w.x - a.x)
      force(-1, 0, 0, w.x + a.x)
      force(0, 1, 0, w.y - a.y)
      force(0, -1, 0, w.y + a.y)
      force(0, 0, 1, w.z - a.z + 0.68)
      for (const b of world.boxes) {
        if (b.height <= a.z + 0.45) continue
        const x = clip(a.x, b.left, b.right) - a.x,
          y = clip(a.y, b.bottom, b.top) - a.y
        const d = hypot(x, y)
        if (d > 0 && d < range * amp) force(x / d, y / d, 0, d)
      }
    }
    this.pulses += hits
    // A sinusoidal oscillator reaches twice its mean kinetic energy twice
    // per cycle. Compare lost work with this estimate of cycle turnover.
    const ratio = clip(energy / 4, 0, 0.98)
    const activeBudget = 4 * E * amp ** 2 * rate ** 2 * m.frequency * dt
    const cost = ratio * activeBudget
    this.dissipated += cost
    // No more positive body work may be supplied than incident kinetic
    // energy associated with the measured sweeps. Use a collinear
    // quadratic bound on the whole impulse, including the yaw component.
    const B = M * (m.vx * dx + m.vy * dy + a.vz * dz) + I * m.rot * yaw
    const A = 0.5 * (M * (dx * dx + dy * dy + dz * dz) + I * yaw * yaw)
    let f = opt.noReaction ? 0 : 1
    if (f && A + B > cost && A > 0) {
      f = clip((sqrt(B * B + 4 * A * cost) - B) / (2 * A))
      this.clipCount++
    }
    const work = A * f * f + B * f
    if (work > cost + 1e-6) throw Error('excess kinetic energy')
    this.positive += max(work, 0)
    m.vx += f * dx
    m.vy += f * dy
    a.vz += f * dz
    m.rot += f * yaw
    this.peak = max(this.peak, f * hypot(dx, dy, dz))
    if (opt.originalLoss) return
    // Express the remaining work on the same scale as the existing
    // thoracic factor exp(-6*load). Apply it only once.
    this.hinge = energy > 0 ? loss + (-log1p(-ratio) / 6 - loss) * -expm1(-dt * m.frequency) : loss
    t.loss = this.hinge
    t.obstruction = 0
  }
}
export function attachImpulse(w, params = {}) {
  attachBlank(w, params)
  for (const a of w.flies) {
    const original = a.thorax.activate.bind(a.thorax),
      contact = new WingImpact()
    a.mechanical = contact
    a.thorax.activate = (fly, drive, dt, cut) => {
      contact.step(w, fly, dt, params, cut)
      original(fly, drive, dt, cut)
    }
  }
  return w
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, params] of Object.entries({
      impulse: { gain: 0.5 },
      previousLoss: { gain: 0.5, originalLoss: true },
      energyOnly: { gain: 0.5, noReaction: true },
      bright: { gain: 0.5 },
      highGate: { gain: 1 },
    }))
      cases.push({ mode, params, seed, light: +(mode === 'bright'), gust: 0, seconds: 75 })
  }
  await conduct('impacts', cases, attachImpulse)
}
