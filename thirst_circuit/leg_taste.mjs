// Subset of the MaleCNS sugar-sensitive thoracic afferents. The ascending
// pathway shares ten identified cells with this projection. Activity is
// read from the same membrane vector, including by the walking oscillator.
import model from './segmental_taste.json' with { type: 'json' }
import posture from './maintenance.json' with { type: 'json' }
import stride from './stride.json' with { type: 'json' }

export const legTasteBase = model.base
if (
  model.brake.length !== posture.groups.brk.length ||
  model.brake.some((i, k) => i !== posture.groups.brk[k]) ||
  model.rhythm.length !== stride.units.length ||
  model.rhythm.some((i, k) => i !== stride.units[k][2])
)
  throw Error('VNC effector registry changed')
export function addLegTaste(core) {
  if (core.nodes.length !== legTasteBase || model.known.some(([i, id]) => core.nodes[i].bodyId !== id))
    throw Error('VNC shared cell mismatch')
  const nodes = core.nodes.concat(model.nodes)
  for (const k of ['idx', 'bodyId'])
    if (new Set(nodes.map((n) => n[k])).size !== nodes.length) throw Error('Duplicate thoracic taste cell')
  return { ...core, nodes, edges: core.edges.concat(model.edges) }
}

// The eight site-to-fibre assignments are fixed anatomical alternatives.
// No seed, resource position, motion state or outcome chooses an assignment.
const maps = model.maps.map((list) =>
  list.map(([slot, leg, segment, hz]) => {
    const cell = model.nodes[slot - legTasteBase]
    if (cell.type !== 'LgLG4' || cell.leg !== leg || !(segment === 4 || segment === 5))
      throw Error('Local afferent index mismatch')
    return { slot, channel: leg + (segment - 4) * 6, rate: hz / 100 }
  }),
)
export function legCurrents(c, out, cut, blocked, real) {
  if (cut.stGRN || cut.LgLG4 || cut.taste || cut.tarsus) return
  const signals = c.gustation.segments
  const terms = maps[cut.sensillumMap ?? 0]
  if (!terms) throw RangeError('Unregistered tarsal sensillum map')
  for (let i = 0; i < terms.length; i++) {
    const { slot, channel, rate } = terms[i]
    if (!blocked(slot))
      out[slot] = rate * (real ? signals[channel] : 0.5 * (signals[channel] + signals[channel ^ 1]))
  }
}

// Same gain and solver as other inputs to each post-synaptic population.
// Both signs are retained. Zeroing an axon never changes the denominator.
function project(links, c, sum, scale) {
  for (let i = 0; i < links.length; i++) {
    const row = links[i]
    sum[row[1]] += c.v[row[0]] * c.g.nodes[row[0]].sign * row[2] * scale
  }
}
export function tasteToSupport(c, sum, scale, cut) {
  if (!cut.segmentToBRK) project(model.brk, c, sum, scale)
}
export function tasteToStride(c, sum, scale, cut) {
  if (!cut.segmentToCPG) project(model.walk, c, sum, scale)
}
