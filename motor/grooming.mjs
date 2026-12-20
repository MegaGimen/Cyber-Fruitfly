// Antennal mechanoreceptors to front leg motor pools. The detailed chain
// is a structural hypothesis. A fast sweep and a slow alternation oscillator
// reproduce the *time scales* in Ravbar et al., not measured interneuron phases.
import data from './grooming.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { P, vec, groups, cells, relax } = projectors(data)
const { min, max, tanh, cos, sin, PI, hypot } = Math
const clip = (x) => min(1, max(0, x))
const side = (k) => groups[k].map((i) => cells[i][2] - 1)
const type = (k) => groups[k].map((i) => cells[i][1])
const sensoryType = type('sensory'),
  sideS = side('sensory'),
  dn = type('dn'),
  muscle = side('motor')
const pre = type('premotor')
const relative = (y, v, gain) => {
  for (let i = 0; i < y.length; i++) y[i] += gain * (tanh(v[i]) - y[i])
}
export class Grooming {
  constructor() {
    this.buf = {}
    for (const k of Object.keys(groups)) {
      this[k] = vec(k)
      this.buf[k] = vec(k)
    }
    this.fast = this.slow = this.adaptation = 0
    this.level = this.strength = this.proximity = 0
    this.last = [null, null]
    this.contact = [0, 0]
    this.pool = [0, 0]
    this.load = [0, 0]
  }
  // BM, JO-C/E and JO-F cells are sampled separately. Particle-mediated
  // distortion of the antennal joint is inferred, not a measured tuning curve.
  input(s, cut) {
    const dust = cut.groom ? 0 : clip((s.dust - 0.11) / 0.84 - 0.58 * this.adaptation)
    if (!dust && !this.strength) return 0
    const { buf, sensory, central, premotor, motor } = this
    for (let i = 0; i < sensory.length; i++) {
      const bristle = sensoryType[i] === 'BM'
      sensory[i] = bristle ? (cut.bristle ? 0 : dust) : 0.52 * dust * (1 - 0.13 * this.contact[sideS[i]])
    }
    P['sensory>central'](sensory, buf.central.fill(0), 1 / 180)
    relax(central, buf.central, 0.42)
    P['sensory>dn'](sensory, buf.dn.fill(0), 1 / 73)
    P['central>dn'](central, buf.dn, 0.25 / 73)
    relax(this.dn, buf.dn, 0.37, cut.groom)
    for (let i = 0; i < dn.length; i++) if (cut[dn[i]]) this.dn[i] = 0
    P['dn>premotor'](this.dn, buf.premotor.fill(0), 1 / 19)
    // Signed deviations from tonic activity preserve disinhibition.
    relative(premotor, buf.premotor, 0.49)
    P['premotor>inter'](premotor, buf.inter.fill(0), 1 / 24)
    P['inter>inter'](this.inter, buf.inter, 1 / 220)
    relative(this.inter, buf.inter, 0.51)
    if (cut.hemi13) {
      for (let i = 0; i < pre.length; i++) if (pre[i].startsWith('IN13')) premotor[i] = 0
      this.inter.fill(0)
    }
    P['premotor>motor'](premotor, buf.motor.fill(0), 1 / 30)
    P['inter>motor'](this.inter, buf.motor, 1 / 30)
    relative(motor, buf.motor, 0.55)
    const y = this.pool.fill(0)
    for (let i = 0; i < motor.length; i++) y[muscle[i]] += max(0, motor[i])
    for (let i = 0; i < 2; i++) this.load[i] = cut.legMN ? 0 : tanh(y[i] / 7.8)
    this.strength = (this.load[0] + this.load[1]) * 0.5
    return this.strength
  }
  update(brain, s) {
    const x = brain.grooming
    this.adaptation += 0.008 * (this.level - this.adaptation)
    this.level += 0.34 * (clip((x - 0.1) * this.strength * 3.35) - this.level)
    const temperature = s.tempo || 1
    this.fast = (this.fast + 2 * PI * 0.061 * temperature) % (2 * PI)
    this.slow = (this.slow + 2 * PI * 0.0044 * temperature) % (2 * PI)
  }
  // Geometry-based muscle synergies for sweep and rub. Only the seven
  // actuators of each front leg are addressed. Each real joint still has
  // its spring, pose limits, inertia and contact force.
  reach(target, pads) {
    if (this.level < 0.001) return
    const sweep = 0.5 + 0.5 * tanh(2.5 * sin(this.slow))
    for (let i = 0; i < 2; i++) {
      const x = clip(this.level * this.load[i] * 1.49)
      const a = sin(this.fast) * (i ? -1 : 1),
        p = cos(this.fast)
      const y = [
        0.11 + 0.09 * a,
        -0.19 - 0.115 * a,
        0.428 + 0.09 * p,
        -0.135,
        -0.53 - 0.125 * a,
        -0.07 - 0.08 * p,
        0.02,
      ]
      const z = [
        0.23 + 0.24 * a,
        -0.74 - 0.14 * a,
        0.22 + 0.11 * p,
        -0.13,
        -0.94 - 0.06 * a,
        -0.26 + 0.17 * a,
        -0.33 + 0.3 * a,
      ]
      for (let k = 0; k < 7; k++) {
        const j = i * 7 + k
        const angle = (1 - sweep) * y[k] + sweep * z[k]
        target[j] += x * (angle - target[j])
      }
      pads[i] *= 1 - x
    }
  }
  measure(ph) {
    for (let i = 0; i < 2; i++) {
      // Use real self-contacts (distal T1 on head/antenna). An
      // immobile leg resting against the head removes no particles.
      const tip = ph.senses.pads[i],
        last = this.last[i]
      const relative = tip.map((x, j) => x - ph.head[j])
      if(ph.localFrame){
        const [a,b,c]=relative,R=ph.localFrame
        for(let j=0;j<3;j++)relative[j]=a*R[j]+b*R[j+3]+c*R[j+6]
      }
      const motion = last ? hypot(...relative.map((x, j) => x - last[j])) : 0
      this.contact[i] = ph.brush[i] * clip(motion / 0.07)
      this.last[i] = relative
    }
    this.proximity += 0.2 * (max(...this.contact) * this.level - this.proximity)
    return this.proximity
  }
}
