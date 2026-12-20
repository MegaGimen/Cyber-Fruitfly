// An osmotic sensitivity hypothesis, not a winner-take-all switch.
// NPFL1-I is the reconstruction label for L1-l. Receptor expression,
// extrasynaptic release and effective gains are not given by the EM counts.
import data from './thirst.json' with { type: 'json' }
import { projectors } from './subgraph.mjs'
import { mean, clip } from './connect.mjs'
const { P, vec } = projectors(data)
const { tanh, max, min, expm1 } = Math
export class WaterDemand {
  constructor() {
    this.itp = vec('itp')
    this.npf = vec('npf')
    this.smp = vec('smp')
    this.beta = vec('beta')
    this.gamma = vec('gamma')
    this.mbon = vec('mbon')
    this.stim = vec('npf')
    this.expression = this.value = this.reward = 0
    this.elapsed = 0
  }
  step(s, h, dt, cut) {
    // The reported 6 h perturbation measures transcript upregulation.
    // A 2 h relaxation toward osmotic drive is a sensitivity assumption.
    const osm = clip(s.thirst)
    this.itp.fill(cut.ITP ? 0 : osm)
    this.expression += -expm1(-dt / 7200) * (mean(this.itp) - this.expression)
    h.itp = this.expression
    const u = this.stim.fill(0)
    P['mbon>npf'](this.mbon, u, 0.018)
    const gate = cut.NPF || cut.NPFR ? 0 : osm * (0.58 + 0.42 * this.expression)
    for (let i = 0; i < this.npf.length; i++) {
      const activation = cut.L1l ? 0 : max(0, tanh(1.6 * gate + u[i]))
      this.npf[i] += -expm1(-dt / 0.6) * (activation - this.npf[i])
    }
    P['npf>mbon'](this.npf, this.mbon.fill(0), 1 / 35)
    for (let i = 0; i < this.mbon.length; i++) this.mbon[i] = cut.MBON35 ? 0 : tanh(this.mbon[i])
    P['npf>smp'](this.npf, this.smp.fill(0), 1 / 30)
    for (let i = 0; i < this.smp.length; i++) this.smp[i] = cut.SMP108 || cut.npfSMP ? 0 : tanh(this.smp[i])
    // Valuation and the water-taste response are distinct branches.
    // Gamma4 is only recorded, never used as a sugar reward.
    P['smp>beta'](this.smp, this.beta.fill(0), 1 / 5)
    P['npf>beta'](this.npf, this.beta, 1 / 5)
    for (let i = 0; i < this.beta.length; i++) this.beta[i] = cut.betaPAM ? 0 : tanh(this.beta[i])
    P['smp>gamma'](this.smp, this.gamma.fill(0), 1 / 3)
    const taste = cut.ppk28 || cut.taste ? 0 : max(...s.waterLips)
    for (let i = 0; i < this.gamma.length; i++) this.gamma[i] = cut.gammaPAM ? 0 : taste * tanh(this.gamma[i])
    this.reward = mean(this.gamma)
    this.value = clip(2.4 * mean(this.beta))
    // A diffuse modulation of the existing humidity-sensitive pathways.
    // Neither the source composition nor its location is available here.
    s.waterValue = this.value
    return this.value
  }
}
