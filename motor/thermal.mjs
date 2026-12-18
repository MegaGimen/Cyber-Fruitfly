// A transient, broadly tuned signal about rapid temperature change. The
// reference firing responses are medians of measurements, not trajectories.
import db from './thermal.json' with { type: 'json' }
import measurements from '../results/world/literature.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { min, max, abs, tanh } = Math
const { vec, P, cells, groups } = projectors(db)
const direction = groups.trn.map((i) => (cells[i][1] === 'TRN_VP2' ? 1 : -1))
const side = (k) => groups[k].map((i) => cells[i][2] - 1)
const inputSide = side('trn'),
  outputSide = side('output')
const series = measurements.thermal.groups
const clip = (x) => min(1, max(0, x))
function curve(rows, x) {
  let start = 0,
    rate = 0
  for (const v of rows) {
    const end = v.absoluteRate.median
    if (x <= end) return rate + ((v.hz.median - rate) * (x - start)) / (end - start)
    rate = v.hz.median
    start = end
  }
  return rate
}
export class Thermal {
  constructor() {
    for (const name in groups) this[name] = vec(name)
    this.last = [NaN, NaN]
    this.derivative = [0, 0]
    this.pnRate = [0, 0]
    this.measured = [0, 0]
    this.salience = 0
    this.gain = 2.5
    this.tonic = 0.28
    this.opponent = 3.5
    this.spatial = new Float64Array(8)
  }
  update(input, rates, cut) {
    const mean = 0.5 * (input[0] + input[1])
    for (let i = 0; i < 2; i++) {
      const x = input[i]
      const speed = Number.isFinite(this.last[i]) ? (x - this.last[i]) / 0.01 : 0
      this.last[i] = x
      const inactive = cut.thermo || cut.slowThermal || (i ? cut.rightArista : cut.leftArista)
      const v = inactive || (speed > 0 ? cut.hot : cut.cool) ? 0 : speed
      this.derivative[i] = v
      this.pnRate[i] = curve(v > 0 ? series.TPNIII_warm : series.TPNIII_cool, abs(v))
      this.measured[i] = curve(v > 0 ? series.TLHON_warm : series.TLHON_cool, abs(v))
      // Relative sensitivity about a common operating point. This prevents
      // both sides losing sensitivity when the absolute response saturates.
      const contrast = 0.72 * tanh(this.opponent * (x - mean))
      this.spatial[i] = inactive ? 0 : 0.52 * rates[i] * (1 + contrast)
      this.spatial[i + 2] = inactive ? 0 : 0.52 * rates[i + 2] * (1 - contrast)
    }
    const { pn, lateral, output, relay, dn } = this
    for (let k = 0; k < this.trn.length; k++) {
      const i = inputSide[k]
      this.trn[k] = direction[k] * this.derivative[i] > 0 ? this.pnRate[i] / 20 : 0
    }
    P['trn>pn'](this.trn, pn.fill(0), 1 / 260)
    for (let i = 0; i < pn.length; i++) pn[i] = tanh(pn[i])
    P['pn>lateral'](pn, lateral.fill(0), 1 / 51)
    for (let i = 0; i < lateral.length; i++) lateral[i] = tanh(lateral[i])
    P['pn>output'](pn, output.fill(0), 1 / 105)
    P['lateral>output'](lateral, output, 1 / 105)
    for (let i = 0; i < output.length; i++)
      output[i] = cut.TLHON ? 0 : clip(this.measured[outputSide[i]] / 25 + 0.2 * tanh(output[i]))
    P['output>relay'](output, relay.fill(0), 1 / 126)
    for (let i = 0; i < relay.length; i++) relay[i] = tanh(relay[i])
    P['relay>dn'](relay, dn.fill(0), 1 / 202)
    P['output>dn'](output, dn, 1 / 202)
    // A salience estimate from the magnitude of both inhibition and
    // excitation. It modulates a separate, directional DNa02 input.
    let drive = 0
    for (let i = 0; i < dn.length; i++) {
      dn[i] = tanh(dn[i])
      drive += abs(dn[i])
    }
    this.salience += 0.43 * (tanh(drive / 3) - this.salience)
    return this.tonic + this.salience * this.gain
  }
}
