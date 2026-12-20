// Contact-distance quadrature from the same MuJoCo meshes as the chamber.
// Interpolate the current pose, never the contaminant or the decision.
import surfaces from './surfaces.json' with { type: 'json' }
import { Grooming } from '../motor/grooming.mjs'
import { Notum } from '../motor/notum.mjs'
import { clip } from '../motor/connect.mjs'
const { sin, cos, max, min, hypot, PI, tanh, floor, exp } = Math
const { cycle, amplitude, sweep, anterior, posterior } = surfaces
function row(tab, k, phi) {
  const base = floor(k),
    mix = k - base
  const step = ((phi / (PI * 2) + 1) % 1) * cycle,
    i = floor(step),
    j = (i + 1) % cycle,
    x = step - i
  const near = tab[base],
    far = tab[min(base + 1, amplitude - 1)]
  const y = []
  for (let m = 0; m < 4; m++)
    y.push((1 - mix) * (near[i][m] * (1 - x) + near[j][m] * x) + mix * (far[i][m] * (1 - x) + far[j][m] * x))
  return y
}
export function pose(level, phase, position = null) {
  const k = clip(level) * (amplitude - 1)
  if (position === null) return row(posterior, k, phase)
  const p = clip(position) * (sweep - 1),
    i = floor(p)
  const left = row(anterior[i], k, phase),
    right = row(anterior[min(i + 1, sweep - 1)], k, phase)
  return left.map((x, n) => x + (right[n] - x) * (p - i))
}
const distance = (a, b) => (b ? hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : 0)
export class Cleaning {
  constructor() {
    this.care = new Grooming()
    this.back = new Notum()
    this.head = 0
    this.exposure = [0, 0, 0]
    this.sensitivity = [1, 1, 1]
    this.deposited = [0, 0, 0]
    this.contact = [0, 0, 0]
    this.motion = Array(4).fill(null)
    this.active = false
    this.drive = 0
    this.gain = 1
    this.reach = 0
  }
  add(load) {
    // New particles add fresh deflections. A pure continuation of
    // existing input cannot reset the adapting fraction.
    const old = [this.head, ...this.back.load]
    for (let i = 0; i < 3; i++) if (load[i] > 0) this.exposure[i] *= old[i] / (old[i] + load[i])
    this.head = clip(this.head + load[0])
    this.back.load[0] = clip(this.back.load[0] + load[1])
    this.back.load[1] = clip(this.back.load[1] + load[2])
    for (let i = 0; i < 3; i++) this.deposited[i] += load[i]
    this.active = true
  }
  sense(s, cut, dt) {
    if (!this.active) return
    this.gain = 1 - 0.7 * this.head
    for (const k of ['left', 'right', 'dm5L', 'dm5R']) s[k] *= this.gain
    for (const x of [s.odorL, s.odorR]) for (let i = 0; i < x.length; i++) x[i] *= this.gain
    // Corfas & Dudai: spike frequency of ANP under sustained
    // deflection ~52.16 * t^(-0.51) Hz. The normalization to 40 Hz and
    // extension to other bristles are hypotheses. No expiry of particles.
    for (let i = 0; i < 3; i++) {
      const load = i ? this.back.load[i - 1] : this.head
      this.exposure[i] = load ? this.exposure[i] + dt : this.exposure[i] * exp(-dt / 0.4)
      const rate = 52.16 * max(0.04, min(100, this.exposure[i])) ** -0.51
      this.sensitivity[i] = cut.noAdapt ? 1 : clip(rate / 40)
    }
    s.bristleSensitivity = this.sensitivity
    s.dust = this.head * this.sensitivity[0]
    // The distal reach and drive are well below double precision
    // before omitting an inactive anterior bank. Nonzero input wakes it.
    const first = s.dust <= 0.11 && this.care.strength < 1e-16 ? 0 : this.care.input(s, cut)
    this.drive = max(first, this.back.input(s, first, cut))
  }
  motor(b, s, cut, dt) {
    const x = this.drive
    const tone = cut.groom
      ? 0
      : (s.wake * clip(8 * this.drive)) / (1 + exp(-16 * (1.63 * x - 0.86 - b.food - 2 * b.alarm)))
    b.grooming += (tone - b.grooming) * -Math.expm1(-dt / 0.11)
  }
  step(b, s, cut, dt) {
    if (!this.active) return
    const g = this.care,
      n = this.back
    g.update(b, s)
    n.update(b, s)
    this.reach = max(g.level, ...n.level)
    if (this.reach < 0.001) {
      this.motion.fill(null)
      return
    }
    const sweep = 0.5 + (0.5 * tanh(2.5 * sin(g.slow))) / tanh(2.5)
    let wipe = 0
    for (let i = 0; i < 2; i++) {
      const front = pose(g.level * g.load[i] * 1.49, i ? -g.fast : g.fast, sweep)
      const rear = pose(n.level[i], n.phase)
      const delta = distance(front, this.motion[i])
      const roll = distance(rear, this.motion[2 + i])
      this.motion[i] = front
      this.motion[2 + i] = rear
      g.contact[i] = clip(-front[3] / 0.02) * clip(delta / 0.07)
      wipe = max(wipe, g.contact[i] * g.level)
      const friction = clip(((cut.shortBristle ? 0.07 : 0.275) - rear[3]) / 0.06) * clip(roll / 0.05)
      n.friction[i] = cut.noWipe ? 0 : friction * n.level[i]
      const removed = min(n.load[i], 0.36 * dt * n.friction[i])
      n.load[i] -= removed
      this.contact[i + 1] += removed
    }
    const removed = cut.noWipe ? 0 : min(this.head, 1.25 * dt * wipe)
    this.head -= removed
    this.contact[0] += removed
    this.reach = max(g.level, ...n.level)
  }
}
