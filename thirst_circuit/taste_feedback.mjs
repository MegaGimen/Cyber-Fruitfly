// Identified feedback to the sweet afferents. DNg103 and AN27X021
// axons contact the same cells whose sensory drive is sampled from the
// wet surface. GNG250 projects to Bluebell via the existing motor graph.
import data from './taste_feedback.json' with { type: 'json' }
export const tasteFeedbackBase = data.base
export const tasteFeedbackEnd = data.base + data.nodes.length
export const tasteFeedbackCells = data.nodes.map((n) => n.idx)
const load = new Map(data.loads)
export function addTasteFeedback(core) {
  if (core.nodes.length !== data.base) throw Error('Gustatory terminal offset changed')
  const nodes = core.nodes.concat(data.nodes)
  for (const key of ['idx', 'bodyId'])
    if (new Set(nodes.map((n) => n[key])).size !== nodes.length) throw Error('Repeated gustatory feedback cell')
  return { ...core, nodes, edges: core.edges.concat(data.edges) }
}
export function installFeedbackLoads(g) {
  for (let j = data.base; j < tasteFeedbackEnd; j++) {
    if (!(load.get(j) >= g.inSum[j] && g.inSum[j] > 0) || g.dendriticLoad[j])
      throw Error('Unexpected feedback load')
    g.dendriticLoad[j] = load.get(j)
  }
  for (const j of data.terminals) {
    if (!load.get(j) || g.inSum[j] > load.get(j)) throw Error('Inconsistent incoming receptor count')
    for (const [i, w] of g.incoming[j])
      if (i >= data.base && w >= 0) throw Error('Unexpected excitatory feedback')
  }
}
// The receptor input continues to come from mechanochemical transduction.
// Presynaptic inhibition changes only terminal release. Divisive occupancy
// uses a weighted fraction of the terminal's measured incoming contacts,
// not a measured GABA-B dose-response. No renormalisation after cutting.
export function terminalRelease(c, old, dst, cut, blocked) {
  if (cut.noTasteReturn || cut.tasteFeedbackCells) return
  const graph = c.g
  for (const j of data.terminals) {
    if (!dst[j]) continue
    let conductance = 0
    const row = graph.incoming[j]
    for (let p = 0; p < row.length; p++) {
      const [i, w] = row[p]
      if (i < data.base || i >= tasteFeedbackEnd || !old[i]) continue
      const name = graph.nodes[i].type
      if (
        cut[name] ||
        blocked(i) ||
        (cut.noDNReturn && name === 'DNg103') ||
        (cut.noANReturn && name === 'AN27X021')
      )
        continue
      conductance -= old[i] * w
    }
    dst[j] /= 1 + conductance / load.get(j)
  }
}
