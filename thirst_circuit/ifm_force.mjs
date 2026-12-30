// Wang, Zhao & Swank (2011), Table 2. Values are normalized tension,
// not instantaneous power. Opt-in experimental conversion (cut.hillIFMForce).
// Default main retains the verified reference implementation motor/body.mjs.
import { family } from '../motor/flight.mjs'
const { exp, cos, sin, PI, hypot, tanh, sqrt } = Math
export const forceReference = {
  source: '10.1016/j.bpj.2011.09.034',
  referenceHz: 5,
  assumedPCa: [5.4, 5.55, 5.7],
  static: [6.1, 2.62],
  stretchOne: [6.02, 2.53],
  stretchLarge: [5.88, 1.87],
  retainedTauSeconds: 0.155,
}
export const remaining = exp(-0.001 / forceReference.retainedTauSeconds)
export const calciumAtFive = (forceReference.referenceHz * 0.001) / (1 - remaining)
const tension = ([half, slope]) => ({ half: 10 ** (6 - half), slope })
const rest = tension(forceReference.static),
  short = tension(forceReference.stretchOne),
  long = tension(forceReference.stretchLarge)
const scales = forceReference.assumedPCa.map((v) => 10 ** (6 - v) / calciumAtFive)
const count = [5, 7, 5, 7]
const area = PI * 0.551 * 1.14
const moment2 = 0.263 ** 2 + 1.48 ** 2 + 0.289 ** 2 + 1.14 ** 2 / 4
const amplitude = 2.247772 / 2
const liftCoefficient = 1.23
const liftFactor = 0.25 * 1.28 * area * moment2 * (2 * PI * 0.001 * amplitude) ** 2 * liftCoefficient
export function hillForce(x, law) {
  if (x <= 0) return 0
  return 1 / (1 + (law.half / x) ** law.slope)
}
export const tensionAt = (microM, form = 'stretchOne') => hillForce(microM, tension(forceReference[form]))
export function muscleState() {
  return {
    isometric: new Float64Array(4),
    stretch: new Float64Array(4),
    readiness: 0,
    difference: 0,
    scale: 0,
    steps: 0,
  }
}
// A single motor impulse increments its own pool. Mean concentration
// across a train of independent action potentials follows the geometric
// series of the historical 155 ms removal rate.
export function muscleResponse(s, calcium, groups, mask, cut) {
  const active = s.stretch,
    iso = s.isometric,
    law = cut.longStretch ? long : short
  const scale = scales[cut.lowFreeCalcium ? 2 : cut.highFreeCalcium ? 0 : 1]
  s.scale = scale
  s.steps++
  groups.fill(0)
  active.fill(0)
  iso.fill(0)
  for (let i = 0; i < 24; i++) {
    const c = (calcium[i] = calcium[i] * remaining + ((mask >> i) & 1))
    const j = family[i]
    groups[j] += c
    if (c && !cut.meanCalcium) {
      active[j] += hillForce(scale * c, law)
      iso[j] += hillForce(scale * c, rest)
    }
  }
  for (let j = 0; j < 4; j++) {
    groups[j] /= count[j]
    if (cut.meanCalcium) {
      active[j] = hillForce(groups[j] * scale, law)
      iso[j] = hillForce(groups[j] * scale, rest)
    } else {
      active[j] /= count[j]
      iso[j] /= count[j]
    }
  }
  const dlm = 0.5 * (active[0] + active[2]),
    dvm = 0.5 * (active[1] + active[3])
  s.readiness = cut.stretch ? 0 : sqrt(dlm * dvm)
  const z = cut.oldTensionDifference ? groups : iso
  s.difference = 0.5 * (z[0] + z[2]) - 0.5 * (z[1] + z[3])
}
// Same resonator, passive load and fluid forces as motor/body.mjs.
// No access to foot support, neural choice variables or a flight state.
function tick(m, mask, u, rho, cut, thermalFrequency = 1) {
  if (!cut.hillIFMForce || cut.priorIFMForce)
    return Object.getPrototypeOf(this).millisecond.call(this, mask, u, rho, cut, thermalFrequency)
  muscleResponse(m, this.calcium, this.groups, mask, cut)
  const readiness = m.readiness * exp(-6 * (u.wingBrake || 0))
  const stiffness = 0.5 * ((u.ps1L || 0) + (u.ps1R || 0)) - 0.55
  const natural = (187 + (32 + stiffness * 54) * readiness) * thermalFrequency
  const angle = 2 * PI * natural * 0.001
  const co = cos(angle),
    si = sin(angle)
  const e = this.x * this.x + this.v * this.v
  const v = this.v * exp(0.29 * (1.34 * readiness - 0.18 - e)) + 0.022 * tanh(m.difference * 3)
  const x = this.x
  this.x = co * x + si * v
  this.v = co * v - si * x
  const stroke = hypot(this.x, this.v)
  this.stroke = stroke
  this.frequency = stroke > 0.01 ? natural : 0
  this.beats += this.frequency * 0.001
  const l = this.modulation(u, 0),
    r = this.modulation(u, 1)
  this.left = stroke * l
  this.right = stroke * r
  const k = liftFactor * natural * natural * rho
  this.fl = k * this.left ** 2
  this.fr = k * this.right ** 2
}
export function installFiber(a) {
  const q = a.thirstCandidate.wingPower
  q.fiber ??= muscleState()
  if (typeof Object.getPrototypeOf(a.body).millisecond !== 'function')
    throw Error('No thorax reference oscillator')
  a.body.millisecond = tick.bind(a.body, q.fiber)
}
export function detachFiber(a) {
  delete a.body.millisecond
}
