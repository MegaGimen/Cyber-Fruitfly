// Anatomical input load for a previously truncated route from the
// hygrosensory network to SMP550. Both effects of an added axon are
// explicit: its current and the anatomical denominator. Silencing a
// presynaptic terminal never rescales the ones that are left.
import anatomy from './dendrite.json' with { type: 'json' }
import launch from './recruitment.json' with { type: 'json' }
import court from './court_inputs.json' with { type: 'json' }

const { base, nodes, edges, cross, loads } = anatomy.convergence
export const humidityInputBase = base
export function addHumidityInputs(core) {
  if (core.nodes.length !== base) throw Error('Humidity input offsets changed')
  const joined = core.nodes.concat(nodes)
  for (const k of ['bodyId', 'idx'])
    if (new Set(joined.map((n) => n[k])).size !== joined.length) throw Error('Duplicate humidity input cell')
  for (const [key, j, id] of cross) {
    const x = key === 'launch' ? launch.ids[j] : court.cells[court.groups.middle[j]]
    if (!x || x[0] !== id) throw Error('Humidity afferent changed owner')
  }
  for (const [i] of loads) if (i < base && joined[i].type !== 'SMP389_b') throw Error('Humidity recipient changed')
  return { ...core, nodes: joined, edges: core.edges.concat(edges) }
}
export function dendriticLoads(graph) {
  const load = new Float64Array(graph.n)
  for (const [i, n] of loads) {
    const external = cross.reduce((s, row) => s + (row[3] === i ? row[5] : 0), 0)
    if (n < graph.inSum[i] + external) throw Error('Duplicate incoming contacts')
    load[i] = n
  }
  return load
}
export function readHumidityInputs(c, t, cut) {
  // One sample from each already integrated membrane. These
  // currents are common to both sides of the receptor comparison.
  const v = c.moistureInput
  for (const [i] of loads) v[i] = 0
  if (!t || cut.humidityCross) return
  const coarse = t.launch?.rate
  const recurrent = t.court?.convergence?.membrane
  for (let k = 0; k < cross.length; k++) {
    const edge = cross[k]
    const rates = edge[0] === 'launch' ? coarse : recurrent
    if (rates) v[edge[3]] += rates[edge[1]] * edge[4] * edge[5]
  }
}
