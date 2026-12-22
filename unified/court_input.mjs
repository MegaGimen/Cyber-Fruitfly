// Paired chemical channels feeding the existing pC1 and pIP10 projection.
// The shared 11 cells must be exactly those in the anatomical projection.
import ext from '../endocrine/extra.json' with { type: 'json' }
import { channel } from './contact_atlas.mjs'
import { membrane } from './nerve_readout.mjs'
import { mix } from '../endocrine/brain.mjs'
const p = ext.male.pheromone
if (
  p.dst.length !== 11 ||
  !p.dst.every((i) => channel.pC1_1a.includes(i) || channel.pC1_2a.includes(i)) ||
  p.src.length !== 8 ||
  !p.src.every((i) => channel.VA1v_adPN.includes(i)) ||
  !p.dst.every((i, k) => ext.male.social[0].src[k] === i)
)
  throw Error('pC1 投射与体编号不一致')
const release = (n, i) => n.spikes[i] + (membrane(n, i) + 52) / 7
export function useInput(a, mode) {
  const b = a.brain
  const chem = b.chemistry.bind(b)
  b.chemistry = (s, h, cut = {}, dt = 0.01) => {
    const previous = b.chem
    const sensed = chem(s, h, cut, dt)
    const n = a.rival.core
    if (!n) return sensed
    let v
    if (mode === 'pn') {
      v = p.w.map(
        (r) => 1.75 * Math.tanh((0.65 * r.reduce((sum, w, i) => sum + w * n.spikes[p.src[i]], 0)) / 5),
      )
    } else if (mode === 'potential') {
      v = p.dst.map((i) => release(n, i))
    } else if (mode === 'spike') {
      v = p.dst.map((i) => n.spikes[i])
    } else throw Error('unknown mode')
    if (cut.pheromone) v.fill(0)
    b.chem = mix(previous, (v.reduce((s, t) => s + t, 0) * 2.75) / 11, 0.055, dt)
    sensed.pC = v
    return sensed
  }
}
