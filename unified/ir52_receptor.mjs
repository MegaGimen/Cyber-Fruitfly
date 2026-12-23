// Ir52 stimulus protocol. Effective rates are an *assay* parameter. All
// transduced cells are sensory; they can still receive recurrent feedback.
import inputs from './ir52_ids.json' with { type: 'json' }
import { receptorCurrent } from './antenna.mjs'
export const fields = inputs.regions
export const organs = inputs.indices
export function verifyInput(g) {
  const seen = new Set()
  for (const [j, a] of organs.entries()) {
    if (a.length !== fields[j].ids.length) throw Error('受器数量不符')
    for (const [k, i] of a.entries()) {
      if (g.ids[i] !== fields[j].ids[k] || !g.sensory[i] || g.motor[i] || seen.has(i))
        throw Error('受器归属错误')
      seen.add(i)
    }
  }
  if (seen.size !== 226) throw Error('Ir52 受器重复')
}
export class Ir52 {
  constructor(hz, offset = 0) {
    if (!Number.isFinite(hz) || hz < 0 || hz > 100) throw Error('受器刺激超出范围')
    this.hz = hz
    this.phase = organs.map((v) => Float64Array.from(v, (i) => (i * 0.61803398875 + offset) % 1))
    this.events = new Uint32Array(8)
  }
  drive(n, dose, cut = {}, dt = 0.01) {
    const current = receptorCurrent(dt)
    if (dt * this.hz > 1 || dose.length !== 8) throw Error('受器时间步或部位不符')
    for (let k = 0; k < 8; k++) {
      const h = dose[k]
      if (!(h >= 0 && h <= 1 + 1e-12)) throw Error('接触量异常')
      const step = cut.taste || cut.IR52 || (k < 6 ? cut.LgLG2 : cut.WG1) ? 0 : Math.min(1, h) * dt * this.hz
      for (let j = 0; j < organs[k].length; j++) {
        const phase = this.phase[k][j] + step
        const trigger = +(phase >= 1)
        this.phase[k][j] = phase - trigger
        this.events[k] += trigger
        n.inject(organs[k][j], trigger * current)
      }
    }
  }
}
