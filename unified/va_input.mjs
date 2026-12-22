// Use the event output of the eight anatomically identified VA1v_adPNs.
// Normalization is from a three-second static receptor calibration. The
// existing PA -> pC1 anatomical projection and subsequent gains are retained.
import scale from './va_scale.json' with { type: 'json' }
import ext from '../endocrine/extra.json' with { type: 'json' }
import { channel } from './contact_atlas.mjs'
import { mix } from '../endocrine/brain.mjs'
const projection = ext.male.pheromone
const { src, dst, w } = projection
export const referenceHz = scale.spikes / scale.cells / scale.seconds
if (
  src.length !== scale.cells ||
  !src.every((i) => channel.VA1v_adPN.includes(i)) ||
  !dst.every((i, j) => i === ext.male.social[0].src[j]) ||
  dst.length !== 11
)
  throw Error('VA1v 投射身份不一致')
export function couplePN(a, reference = referenceHz) {
  if (a.scentRelay) {
    a.scentRelay.reference = reference
    return
  }
  const b = a.brain
  const prior = b.chemistry.bind(b)
  const rates = new Float64Array(src.length)
  const state = { rates, reference, active: 0, original: b.chemistry }
  a.scentRelay = state
  b.chemistry = (s, h, cut = {}, dt = 0.01) => {
    const sensed = prior(s, h, cut, dt)
    const n = a.rival.core
    let total = 0
    for (let k = 0; k < src.length; k++) {
      const count = n && !cut.pheromone ? n.spikes[src[k]] : 0
      rates[k] = mix(rates[k], count / (dt * state.reference), 0.055, dt)
      total += count
    }
    state.active = total
    // Convert to the existing reduced model only after the PN output.
    let sum = 0
    for (let j = 0; j < w.length; j++) {
      let v = 0
      for (let i = 0; i < src.length; i++) v += w[j][i] * rates[i]
      sensed.pC[j] = 1.75 * Math.tanh((0.65 * v) / 5)
      sum += sensed.pC[j]
    }
    b.chem = (sum * 2.75) / dst.length
    return sensed
  }
}
