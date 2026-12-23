// In this preparation the epoch of the recording starts at actual contact
// of each lip. No scheduled movement or stimulation of interneurons.
import { JointAfferents, sites } from './receptor.mjs'
import { sugar, side } from '../sap/domain.mjs'
import waves from './bins.json' with { type: 'json' }
const perBin = waves.binMs / 10
const positions = sugar.map((i) => (side(i) === 'L' ? 0 : 1))
export class TimedTaste extends JointAfferents {
  constructor(options = {}) {
    super({ ...options, waterHz: 0 })
    this.trace = options.trace
    this.eventClock = [0, 0]
    this.fluid = [0, 0]
    this.bin = [-1, -1]
    this.freq = [0, 0]
    if (!this.trace || this.trace.length !== 10 || !this.trace.every((x) => Number.isFinite(x) && x >= 0))
      throw Error('缺少 200 毫秒实测波形')
  }
  sample(legs, lips, h, cut, wet) {
    for (let k = 0; k < 2; k++) {
      const kind = wet[k] ? 1 : lips[k] > 0 ? 2 : 0
      if (kind === 2 && Math.abs(lips[k] - 40) > 1e-8) throw Error('此处只有 40 mM 的实测糖刺激')
      if (!kind || this.fluid[k] !== kind) this.eventClock[k] = 0
      this.fluid[k] = kind
      this.bin[k] = kind ? Math.floor(this.eventClock[k]++ / perBin) : -1
      if (this.bin[k] >= this.trace.length) throw Error('单侧连续接触超出原数据范围')
      this.freq[k] = kind ? this.trace[this.bin[k]] : 0
    }
    this.cut = cut
    super.sample(legs, lips, h, cut, wet)
  }
  applyTiming() {
    const c = this.cut,
      blocked = c.taste || c.labellar
    for (const [j, [i, h]] of sites.entries()) {
      const ok = this.fluid[h] === 1 && !blocked && !c.ppk28 && !c.LB3a && this.active.includes(i)
      this.rank[this.base + j] = ok ? this.freq[h] : 0
    }
    for (let j = 0; j < sugar.length; j++) {
      const h = positions[j]
      const k = this.foot.length + j
      if (this.rank[k] > 0) this.rank[k] = this.fluid[h] === 2 ? this.freq[h] : 0
    }
  }
  events() {
    this.applyTiming()
    super.events()
  }
  tonic() {
    this.applyTiming()
    super.tonic()
  }
}
export function meanRate(trace) {
  return Array(trace.length).fill(trace.reduce((s, x) => s + x, 0) / trace.length)
}
export const phases = (mode) => (mode === 'events' ? [0.0625, 0.3125, 0.5625, 0.8125] : [0])
