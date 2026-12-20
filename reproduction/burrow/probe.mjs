// Physical loading and an independent ascending branch for the female v888 circuit.
// The organism can detect pressure, deformation and stretching. No site ID,
// z coordinate, successful-outcome flag, trial clock or grade enters the circuit.
import { ReproductiveCircuit, Ovipositor } from '../oviposition.mjs'
import { projectors } from '../../motor/subgraph.mjs'
import { clip, mean } from '../../motor/connect.mjs'
import { mix } from '../../endocrine/brain.mjs'
import net from './afferents.json' with { type: 'json' }
import reference from '../../results/reproduction/surface-reference.json' with { type: 'json' }
import base from '../banc.json' with { type: 'json' }
const { P, vec } = projectors(net)
const { max, exp, expm1, tanh, cos, PI } = Math
for (const group of ['bristle', 'ppk', 'oviIN', 'oviEN'])
  if (JSON.stringify(net.groups[group]) !== JSON.stringify(base.groups[group]))
    throw Error('Incompatible BANC indices')
const types = net.groups.ascending.map((i) => net.cells[i][1])
const seconds = reference.behavior.completeBurrowing.median
const cycleSeconds = seconds / 5
const recoilTime = reference.behavior.toFirstMotionWithinGap.median
const frequency = 1 / cycleSeconds
// A separate bounded conductance increment precedes the baseline
// antennal, reproductive and recurrent updates. It ages on the same
// step as other synaptic input to this population.
function conduct(target, input, dt, off) {
  if (off) return
  for (let i = 0; i < target.length; i++) {
    const x = input[i]
    target[i] += (x >= 0 ? 1 - target[i] : target[i]) * -expm1(-dt * Math.abs(x)) * Math.sign(x)
  }
}
export class ProbeCircuit extends ReproductiveCircuit {
  constructor(option = {}) {
    super()
    this.ascending = vec('ascending')
    this.up = vec('ascending')
    this.feedback = vec('oviIN')
    this.facilitate = vec('oviEN')
    this.overload = vec('ppk')
    this.slow = option.slow ?? reference.behavior.earlierBurrowing.median
    this.gain = option.gain ?? 3
    this.biasI = this.biasE = this.phase = this.stroke = this.movement = this.amplitude = 0
  }
  step(s, h, cut, dt = 0.01) {
    // Rectifying the high-pressure component is an input nonlinearity,
    // not evidence of a particular channel or exact PU identity.
    for (let i = 0; i < this.ppk.length; i++) this.overload[i] = clip((this.ppk[i] - 0.42) / 0.48)
    P['ppk>ascending'](this.overload, this.up.fill(0), 1 / 16)
    P['bristle>ascending'](this.bristle, this.up, 1 / 135)
    for (let j = 0; j < this.up.length; j++) {
      const current = cut.ascending || cut[types[j]] ? 0 : tanh(max(0, this.up[j]))
      const tau = current > this.ascending[j] ? this.slow : recoilTime
      this.ascending[j] = mix(this.ascending[j], current, tau, dt)
    }
    P['ascending>oviIN'](this.ascending, this.feedback.fill(0), (this.gain * 10) / 16)
    P['ascending>oviEN'](this.ascending, this.facilitate.fill(0), (this.gain * 3) / 35)
    this.biasI = mean(this.feedback)
    this.biasE = mean(this.facilitate)
    conduct(this.oviIN, this.feedback, dt, cut.oviIN || cut.upIN)
    conduct(this.oviEN, this.facilitate, dt, cut.oviEN || cut.upEN)
    super.step(s, h, cut, dt)
    // A phase approximation to the rhythmic terminal motor output.
    // It has no action transition, no stroke counter used as a command.
    const drive = this.bend * clip(mean(this.bristle) * 2.5)
    this.amplitude = mix(this.amplitude, cut.rhythm ? 0 : drive, 0.17, dt)
    this.phase += frequency * dt * this.amplitude
    this.stroke = 0.5 - 0.5 * cos(2 * PI * this.phase)
    this.movement = this.bend * (1 - 0.17 * this.amplitude * this.stroke)
    return this
  }
}
export class CompliantTip extends Ovipositor {
  constructor(option = {}) {
    super()
    this.tipDrive = { bend: 0 }
    this.penetration = this.strain = this.thrust = 0
    this.resistance = option.resistance ?? 0.8 * seconds
    this.early = option.early ?? false
    this.coupling = option.coupling ?? 0.77
  }
  sense(a, substrates, c, t, dt = 0.01) {
    this.tipDrive.bend = c.movement
    const s = super.sense(a, substrates, this.tipDrive, t, dt)
    // A hard surface resists extension. Local yielding reduces the
    // opposing force before it reaches the candidate duct afferents.
    const pressure = clip(-this.z / 0.22)
    const back = clip(pressure - this.indent)
    this.strain = mix(this.strain, back, 0.12, dt)
    if (this.early) s.uterinePressure *= 1 - this.coupling * clip(pressure - this.strain)
    else
      s.uterinePressure =
        t.tension * (0.21 + 0.79 * this.angle * (1 - this.coupling + this.coupling * this.strain))
    // A stroke advances the elastic contact. A retracting, unsupported
    // appendage releases it. The transfer itself stays in Ovaries.deposit.
    const motor = clip((c.contraction - 0.32) / 0.52)
    this.thrust = motor * this.indent * (0.28 + 1.44 * this.amplitudeDrive(c))
    const retract = clip(1 - 3 * pressure * +(this.contact !== null))
    const damping = exp((-retract * dt) / recoilTime)
    this.penetration = clip(this.penetration * damping + (this.thrust * dt) / this.resistance)
    if (this.contact) this.contact.compliance = Math.min(this.indent, this.penetration)
    return s
  }
  amplitudeDrive(c) {
    return c.amplitude * (1 - c.stroke)
  }
}
export function install(w, option = {}) {
  const f = w.female
  f.brain.banc = new ProbeCircuit(option)
  f.reproductive.sensor = new CompliantTip(option)
  return w
}
