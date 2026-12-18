// Direct sensory increments from the male specimen. The older swallowing
// circuit uses another specimen. Only the dimensionless muscle drive is
// combined across the two. No neuron IDs are equated across animals.
import network from './oral.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
const { vec, cells, groups, P } = projectors(network)
const { tanh, exp, min, max } = Math
const side = groups.bristle.map((i) => cells[i][2] - 1)
const mean = (v) => v.reduce((a, b) => a + tanh(b), 0) / v.length

export class OralFeedback {
  constructor() {
    for (const key of Object.keys(groups)) this[key] = vec(key)
    this.touch = [0, 0]
    this.gate = this.dilation = this.compression = this.inlet = 0
  }
  input(s, cut) {
    for (let i = 0; i < 2; i++) {
      const x = cut.labellarTouch ? 0 : s.lipTouch[i]
      this.touch[i] += (x > this.touch[i] ? 0.68 : 0.27) * (x - this.touch[i])
    }
    for (let i = 0; i < this.bristle.length; i++) this.bristle[i] = this.touch[side[i]]
    // Common distension signal. Receptive fields within the pharynx and
    // the identity of each of the aPhM subtypes are incompletely known.
    this.pharynx.fill(cut.aPhM ? 0 : tanh(1.5 * (s.bolus || 0)))
    P['bristle>spread'](this.bristle, this.spread.fill(0), 1 / 12)
    P['bristle>fill'](this.bristle, this.fill.fill(0), 1 / 54)
    P['pharynx>fill'](this.pharynx, this.fill, 1 / 55)
    P['pharynx>empty'](this.pharynx, this.empty.fill(0), 1 / 35)
    P['pharynx>valve'](this.pharynx, this.valve.fill(0), 1 / 32)
    // The labellar abductor projections in this animal are asymmetric.
    // The fluid seal uses a common conductance across the two lobes.
    const conductance = this.spread.reduce((s, x) => s + max(0, x), 0)
    this.gate = 1 - exp(-min(12, conductance))
    this.inlet = mean(this.valve)
    this.dilation = mean(this.fill)
    this.compression = mean(this.empty)
  }
}
