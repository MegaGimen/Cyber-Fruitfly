// Type-level candidates linking a measured state signal to actual central
// taste relays. Neurons already in the circuit keep their slots. Silencing
// does not alter anatomical input loads or rescale remaining projections.
import table from './state_relays.json' with { type: 'json' }

export const stateRelayBase = table.base
export const stateRelayEnd = stateRelayBase + table.nodes.length
export function addStateRelays(core) {
  if (core.nodes.length !== stateRelayBase) throw Error('State input offsets changed')
  const nodes = core.nodes.concat(table.nodes)
  for (const key of ['bodyId', 'idx'])
    if (new Set(nodes.map((n) => n[key])).size !== nodes.length) throw Error('Duplicate state relay')
  const seen = new Set(core.edges.map(([i, j]) => i * nodes.length + j))
  for (const [i, j, n] of table.edges) {
    const key = i * nodes.length + j
    if (!nodes[i] || !nodes[j] || i === j || n <= 0 || seen.has(key)) throw Error('Invalid state projection')
    seen.add(key)
  }
  return { ...core, nodes, edges: core.edges.concat(table.edges) }
}
export function includeStateLoads(g) {
  for (const [i, n] of table.loads) {
    if (!g.nodes[i].mods.includes('stateRelay') || n < g.inSum[i] || g.dendriticLoad[i])
      throw Error('Unregistered state input load')
    g.dendriticLoad[i] = n
  }
}
