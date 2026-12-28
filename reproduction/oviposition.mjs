// Local female-BANC sensory and premotor preparation. No address from
// the male CNS or FAFB is used for indexing this independent graph.
import graph from './banc.json' with { type: 'json' }
import { clip, vec, mean } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
const { max, min, exp, tanh, abs, cos, sin, hypot } = Math
const { groups, cells, edges } = graph
const logistic = (x) => 1 / (1 + exp(-x))
const nonnegative = (u) => (u > 0 ? tanh(u) : 0)
const pool = (k) => vec(groups[k].length)
const maxCells = max(...Object.values(groups).map((x) => x.length))
function projections(functional) {
  const matrices = {}
  for (const [key, data] of Object.entries(edges)) {
    const source = key.split('>')[0]
    // Verified fast transmitter where available, otherwise a prediction.
    // The named effective excitatory conversions are hypotheses constrained
    // by functional recordings, not relabeling the predicted transmitter.
    const netExcitation = functional && ['spsn', 'sag', 'oviEN', 'pC2l', 'vpoEN'].includes(source)
    const e = Float64Array.from(data)
    for (let k = 0; k < e.length; k += 3) e[k + 2] *= netExcitation ? 1 : cells[groups[source][e[k + 1]]][3]
    matrices[key] = (x, y, scale = 1) => {
      for (let k = 0; k < e.length; k += 3) y[e[k]] += e[k + 2] * x[e[k + 1]] * scale
    }
  }
  return matrices
}
const constraints = projections(true),
  predictions = projections(false)
export class ReproductiveCircuit {
  constructor() {
    for (const k in groups) this[k] = pool(k)
    this.u = vec(maxCells)
    this.load = this.receptor = this.variable = this.urge = this.quality = 0
    this.decision = this.expected = this.familiarity = 0
    this.bend = this.contraction = this.aperture = this.extrusion = this.veto = 0
    this.peakCurrent = 0
  }
  step(s, h, cut, dt = 0.01) {
    const P = cut.ntOnly ? predictions : constraints
    const {
      spsn,
      sag,
      pC1,
      vpoEN,
      pC2l,
      vpo,
      reject,
      oviIN,
      oviEN,
      oviDN,
      interneuron,
      ppk,
      bristle,
      cmu,
      u,
    } = this
    function activate(x, tau, off, fn = nonnegative) {
      const k = -Math.expm1(-dt / tau)
      for (let j = 0; j < x.length; j++) x[j] += k * ((off ? 0 : fn(u[j])) - x[j])
    }
    const receptor = cut.SPR ? 0 : h.sp ** 3 / (0.26 ** 3 + h.sp ** 3)
    this.receptor = mix(this.receptor, receptor, 0.04, dt)
    spsn.fill(cut.SPSN ? 0 : 1 - this.receptor)
    P['spsn>sag'](spsn, u.fill(0), 1 / 64)
    activate(sag, 0.08, cut.SAG)
    P['sag>pC1'](sag, u.fill(0), 1 / 88)
    P['pC1>pC1'](pC1, u, 1 / 119)
    activate(pC1, 0.065, cut.pC1)
    // Acoustic and mechanosensory signals are measured before any motor
    // update. Extrusion can coexist with an acoustic response in virgins.
    if (this.receiveSound) {
      this.receiveSound(s, cut, dt)
    } else {
      const sound = cut.hearing ? 0 : clip(s.sound ?? 0)
      this.envelope = mix(this.envelope ?? 0, sound, 0.108, dt)
      pC2l.fill(cut.pC2 ? 0 : this.envelope)
      vpoEN.fill(cut.vpoEN ? 0 : this.envelope)
      P['pC1>vpo'](pC1, u.fill(0), 0.82 / 155)
      P['vpoEN>vpo'](vpoEN, u, 2.1 / 35)
      P['pC2l>vpo'](pC2l, u, 0.48 / 44)
      const open = (x) => logistic(13 * (x - 0.92 - 0.39 * (s.hunger ?? 0) - 0.91 * (s.pressure ?? 0)))
      activate(vpo, 0.19, cut.vpoDN || cut.reject, open)
      P['pC2l>reject'](pC2l, u.fill(0), 1 / 460)
      P['vpoEN>reject'](vpoEN, u, 1 / 136)
      activate(reject, 0.07, cut.DNp13)
    }
    this.extrusion = mix(
      this.extrusion,
      mean(reject) * clip(0.08 + 0.85 * this.receptor + 0.9 * h.load),
      0.12,
      dt,
    )
    this.aperture = mix(this.aperture, mean(vpo) * (1 - this.extrusion), 0.075, dt)

    // Contact-dependent relative value: soft material and the recent
    // history of sugar stimulation. No substrate class is available.
    const tactile = cut.substrate ? 0 : clip(s.compliance ?? 0)
    const sweet = cut.siteTaste ? 0 : clip(s.siteSugar ?? 0)
    this.expected = mix(this.expected, sweet, 10, dt * tactile)
    this.familiarity = mix(this.familiarity, tactile, 3, dt)
    const relative = cut.comparison ? 0 : this.expected - sweet
    this.quality = clip(tactile * (0.78 + 0.55 * relative - 0.37 * sweet))
    this.load = mix(this.load, cut.ductSense ? 0 : h.load, 0.16, dt)
    this.urge = mix(this.urge, this.load ** 5, 2.5, dt)
    this.variable = mix(this.variable, this.quality, 0.22, dt)
    P['pC1>oviIN'](pC1, u.fill(0), 1 / 92)
    P['oviEN>oviIN'](oviEN, u, 1 / 780)
    P['oviDN>oviIN'](oviDN, u, 1 / 114)
    activate(oviIN, 0.1, cut.oviIN)
    // Ramp on the sensory and internal excitatory afferents, counteracted
    // by the identified inhibitory projection in each individual cell.
    const stimulus = this.variable * (0.21 + 1.23 * this.urge) + 0.31 * this.urge
    P['oviIN>oviEN'](oviIN, u.fill(0), 1 / 156)
    for (let i = 0; i < oviEN.length; i++) u[i] += stimulus
    activate(oviEN, 0.28, cut.oviEN)
    P['oviEN>oviDN'](oviEN, u.fill(0), 1 / 139)
    P['oviIN>oviDN'](oviIN, u, 1 / 89)
    P['pC1>oviDN'](pC1, u, 1 / 211)
    activate(oviDN, 0.33, cut.oviDN)
    this.decision = mean(oviDN)
    const veto = clip((s.pressure ?? 0) + (s.alarm ?? 0))
    const bend = logistic(31 * (this.decision - 0.39)) * (1 - veto)
    this.bend = mix(this.bend, bend, 0.134, dt)

    const pressure = cut.tractAfferents ? 0 : clip(s.uterinePressure ?? 0)
    ppk.fill(pressure)
    bristle.fill(cut.ATB ? 0 : clip(s.terminalTouch ?? 0))
    u.fill(0)
    if (!cut.descendingBridge) P['oviDN>interneuron'](oviDN, u, 1 / 27)
    P['bristle>interneuron'](bristle, u, 1 / 59)
    P['ppk>interneuron'](ppk, u, 1 / 79)
    const k = -Math.expm1(-dt / 0.042)
    for (let j = 0; j < interneuron.length; j++) {
      const block = cut.relay || cut.blockType === cells[groups.interneuron[j]][1]
      interneuron[j] += k * ((block ? 0 : nonnegative(u[j])) - interneuron[j])
    }
    u.fill(0)
    if (!cut.premotorBridge) P['interneuron>cmu'](interneuron, u, 1 / 175)
    P['bristle>cmu'](bristle, u, 1 / 48)
    P['ppk>cmu'](ppk, u, 1 / 37)
    this.peakCurrent = max(this.peakCurrent, mean(u.subarray(0, 2)))
    activate(cmu, 0.09, cut.CMU, (x) => logistic((x - 0.89) * 8))
    this.contraction = mix(this.contraction, mean(cmu), 0.16, dt)
    return this
  }
}
// A compliant posterior appendage. Distal pressure, anterior substrate
// contact and uterine load are separate measured boundary conditions.
export class Ovipositor {
  constructor() {
    this.angle = this.indent = 0
    this.x = this.y = this.z = 0
    this.sensed = { compliance: 0, siteSugar: 0, uterinePressure: 0, terminalTouch: 0 }
    this.contactSeconds = this.peakBend = 0
  }
  sense(a, substrates, c, tract, dt = 0.01) {
    const co = cos(a.yaw),
      si = sin(a.yaw)
    const s = this.sensed
    s.compliance = s.siteSugar = 0
    for (const side of [-1, 1]) {
      const foot = patch(substrates, a.x + 1.05 * co - 0.54 * side * si, a.y + 1.05 * si + 0.54 * side * co)
      if (!foot) continue
      const grip = clip(1 - a.z / 0.22)
      s.compliance += 0.5 * grip * foot.compliance
      s.siteSugar += (0.5 * grip * foot.sucrose) / 500
    }
    this.angle = mix(this.angle, c.bend, 0.126, dt)
    const behind = 1.85 - 0.32 * this.angle
    this.x = a.x - co * behind
    this.y = a.y - si * behind
    this.z = a.z + 0.59 - 0.83 * this.angle
    const ground = patch(substrates, this.x, this.y)
    const pressure = clip(-this.z / 0.22)
    const compliance = ground?.compliance ?? 0
    s.terminalTouch = pressure * (1 - 0.45 * compliance)
    this.indent = mix(this.indent, pressure * compliance, 0.16, dt)
    s.uterinePressure = tract.tension * (0.21 + 0.79 * this.angle)
    this.peakBend = max(this.angle, this.peakBend)
    if (ground && pressure > 0) this.contactSeconds += dt
    this.contact =
      ground && pressure > 0 ? { x: this.x, y: this.y, index: ground.index, compliance: this.indent } : null
    return s
  }
}
function patch(xs, x, y) {
  for (const p of xs) if ((x - p.x) ** 2 + (y - p.y) ** 2 <= p.r ** 2) return p
  return null
}
