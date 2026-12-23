// Records refer to a single sensillum. No adaptation curve can be inferred
// by joining intervals from two papers. Use one rate throughout a trial.
import { SweetAfferents } from '../sap/receptor.mjs'
import { water, side, indices } from '../sap/domain.mjs'
import { waterIDs } from '../motor/water.mjs'
export const sites = water.map((i) => [i, side(i) === 'L' ? 0 : 1])
if (sites.length !== 17 || sites.some(([i], j) => indices[i] !== waterIDs[j])) throw Error('水感器编号不一致')
export class JointAfferents extends SweetAfferents {
  constructor(options = {}) {
    super(options)
    this.drivesWater = true
    this.waterHz = options.waterHz
    if (!Number.isFinite(this.waterHz) || this.waterHz < 0) throw Error('缺少水感器频率')
    this.active = options.waterSites ?? water
    if (!this.active.every((j) => water.includes(j))) throw Error('不属于 LB3a')
    const { phase = 0 } = options
    this.base = this.sensory.length
    this.sensory.push(...water)
    this.rank = new Float64Array(this.sensory.length)
    const initial = new Float64Array(this.sensory.length)
    initial.set(this.phase)
    const cells = this.brain.graph
    for (const [j, [i]] of sites.entries()) {
      if (!cells.sensory[i] || cells.motor[i]) throw Error('水感器身份不符')
      initial[this.base + j] = (cells.ids[i] * 0.61803398875 + phase) % 1
    }
    this.phase = initial
    this.records.push(['LB3a', water])
  }
  sample(legs, lips, nutritional, cut, wet) {
    const gone = cut.ppk28 || cut.labellar || cut.taste || cut.LB3a
    for (const [j, [i, h]] of sites.entries()) {
      if (wet[h] !== 0 && wet[h] !== 1) throw Error('只核实了是否接触纯水')
      this.rank[this.base + j] = !gone && this.active.includes(i) ? this.waterHz * wet[h] : 0
    }
    super.sample(legs, lips, nutritional, cut)
  }
}
