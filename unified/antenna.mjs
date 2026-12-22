// Peripheral transduction only. An event injects current into the annotated
// receptor soma. It neither sets its spike flag nor bypasses its feedback.
import table from './antenna_response.json' with { type: 'json' }
import atlas from './antenna_ids.json' with { type: 'json' }
const { min, max, log, expm1, sqrt } = Math
export const territory = atlas.indices
const afferent = ['L', 'R', 'unknown'].map((s) => territory['ORN_DA1_' + s])
const high = table[0][1]
const [end, last] = table.at(-1),
  [previous, value] = table.at(-2)
const tail = log(last / value) / log(end / previous)
export function evoked(distance) {
  if (distance <= table[0][0]) return high
  if (distance >= end) return last * (distance / end) ** tail
  for (let k = 1; k < table.length; k++) {
    const [d, b] = table[k]
    if (distance <= d) {
      const [origin, a] = table[k - 1]
      return a + ((b - a) * log(distance / origin)) / log(d / origin)
    }
  }
  throw Error('无效触角距离')
}
export function distance(site, source) {
  return max(0, sqrt(site.distanceToSquared(source.center)) - source.size[0])
}
// 10 ms is the time between body samples. The isolated LIF cell reaches
// threshold at dt - 0.1 ms. No particular interneuron is a target.
export const receptorCurrent = (dt) => 7 / -expm1(-(dt * 1000 - 0.1) / 20)
export class Antennae {
  constructor(offset = 0) {
    this.phase = afferent.map((ids) => Float64Array.from(ids, (i) => (i * 0.61803398875 + offset) % 1))
    this.reset()
  }
  reset() {
    this.left = this.right = 0
  }
  sample(recipient, donor, coat) {
    if (!coat.cva) return
    const source = donor.abdomen
    this.left = min(high, this.left + coat.cva * evoked(distance(recipient.left, source)))
    this.right = min(high, this.right + coat.cva * evoked(distance(recipient.right, source)))
  }
  get level() {
    return (this.left + this.right) / (2 * high)
  }
  drive(n, dt, cut) {
    const disable = cut.cVA || cut.Or67d || cut.smell
    const l = disable || cut.antennaL ? 0 : this.left
    const r = disable || cut.antennaR ? 0 : this.right
    this.transduce(n, dt, l, r, (l + r) / 2)
  }
  transduce(n, dt, l, r, missing) {
    const current = receptorCurrent(dt)
    for (let k = 0; k < afferent.length; k++) {
      const step = (k === 0 ? l : k === 1 ? r : missing) * dt
      const phase = this.phase[k],
        cells = afferent[k]
      for (let j = 0; j < phase.length; j++) {
        phase[j] += step
        const on = phase[j] >= 1
        if (on) phase[j]--
        n.inject(cells[j], on ? current : 0)
      }
    }
  }
}
