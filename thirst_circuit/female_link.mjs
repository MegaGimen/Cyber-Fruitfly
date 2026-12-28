// Species and cell classes are shared, numeric IDs are not. The BANC
// population has its own direct activation and sex peptide feedback.
// A cell with a single matching type and side sends a current to the
// corresponding functional slot in the existing downstream preparation.
import db from './female_link.json' with { type: 'json' }
import banc from '../reproduction/banc.json' with { type: 'json' }
import q from './recruitment.json' with { type: 'json' }
import core from './circuit.json' with { type: 'json' }
if (!banc.groups.pC1.every((k, i) => banc.cells[k][0] === db.sources[i][0])) throw Error('BANC pC1 order')
const absent = new Set(
  db.omitted.map(([slot, id]) => {
    if (q.ids[slot][0] !== id) throw Error('Sex annotation order')
    return slot
  }),
)
export const excludedFemale = (slot) => absent.has(slot)
const sides = db.sources.map(([, type, side]) => db.sources.findIndex(([, k, s]) => type === k && s !== side))
if (sides.some((j) => j < 0)) throw Error('Missing pC1 homologue')
const inputs = db.edges.filter((row) => row[1] === 'relay')
const descending = db.edges.filter((row) => row[1] === 'brain')
if (inputs.length + descending.length !== db.edges.length) throw Error('Unchecked BANC projection')
for (let i = 0; i < db.edges.length; i++) {
  const [pre, type, slot, w] = db.edges[i]
  const [src, , n, , half, proxy] = db.addresses[i]
  if (src !== db.sources[pre][0] || n !== Math.abs(w)) throw Error('Female projection')
  if (type === 'relay' && (q.ids[slot][0] !== proxy || excludedFemale(slot)))
    throw Error('Invalid downstream relay')
  if (type === 'brain' && (core.unified.nodes[slot].bodyId !== proxy || core.unified.nodes[slot].side !== half))
    throw Error('Invalid descending slot')
}
export function femaleAfferents(a, current, cut) {
  const r = a.brain.banc?.pC1
  if (!r || cut.femalePcOutputs) return
  // Same transfer scale as the other long-range sensory input to this
  // receiver class. No male drive, pC1 mean or mate label is used.
  for (const [i, , j, w] of inputs) current[j] += (r[i] * w) / 125
}
export function femaleDescending(a, d, cut) {
  const r = a.brain.banc?.pC1
  if (!r || cut.femalePcOutputs) return
  for (const [i, , j, w] of descending) {
    d.real.synapses[j] += r[i] * w
    d.reference.synapses[j] += 0.5 * (r[i] + r[sides[i]]) * w
  }
}
