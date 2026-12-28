// A new afferent contributes charge and open conductance. Its unit is a
// fraction of the measured input contacts to THAT receiving neuron. Preserve
// the transfer of the previous local pool at rest. Anatomical counts and
// fitted local scales are never recomputed from a response or a lesion.
import { returnedDrive } from './oral_returns.mjs'
import state from './state_relays.json' with { type: 'json' }
import counts from './recipient_loads.json' with { type: 'json' }

export function registerRecipients(g) {
  const sites = Array(g.n).fill(null)
  for (const [i, body, full] of counts.receiver) {
    const shunt = g.gustatoryShunts[i]
    if (
      g.nodes[i].bodyId !== body ||
      sites[i] ||
      !Number.isSafeInteger(full) ||
      full < g.inSum[i] ||
      !g.nodes[i].mods.includes('oral')
    ) throw Error('Invalid receiving cell or anatomical input count ' + i)
    // A measured dendritic scale already includes its additional inputs.
    if (g.dendriticLoad[i]) {
      if (g.dendriticLoad[i] !== full) throw Error('Two input counts for ' + i)
      continue
    }
    sites[i] = {
      full, core: shunt?.baseline ?? g.inSum[i],
      inhibitoryBase: shunt?.baseline ?? 0,
      rows: [], sources: new Set(),
    }
  }
  for (const [pre, i, n] of state.edges) {
    if (i >= state.base || g.dendriticLoad[i]) continue
    const r = sites[i]
    if (!r || r.sources.has(pre)) throw Error('Unregistered state input to ' + i)
    const k = g.incoming[i].findIndex(([j]) => j === pre)
    const p = g.rowPtr[i] + k
    if (k < 0 || g.srcIdx[p] !== pre || g.edgeW[p] !== n * g.nodes[pre].sign)
      throw Error('Missing state current ' + pre + ' to ' + i)
    r.rows.push(p)
    r.sources.add(pre)
    r.core -= n
  }
  for (let i = 0; i < g.n; i++) {
    const r = sites[i]
    if ((g.gustatoryShunts[i] || g.returnRows[i]) && !r) throw Error('Missing oral recipient ' + i)
    if (r && (!r.core || r.core < 0 || !(r.rows.length || r.inhibitoryBase || g.returnRows[i])))
      throw Error('Unknown local input scale ' + i)
  }
  g.recipientLoads = sites
}

// 'current' is the ordinary signed matrix product including state and GABA
// contacts. Separate the newly coupled inputs from the established pool
// before applying their scale. A negative or mixed sign changes the current,
// never the sign of the conductance. The four reciprocal rows are separate
// from the matrix and enter exactly once in returnedDrive.
export function recipientDrive(c, v, i, current, den, fast, cut) {
  const g = c.g
  const r = g.recipientLoads?.[i]
  if (!r)
    return g.returnRows[i] ? returnedDrive(c, v, i, current, den, cut) : den ? current / den : 0
  let open = r.inhibitoryBase ? den - r.inhibitoryBase : 0
  let extra = -open
  if (fast) {
    for (let k = 0; k < r.rows.length; k++) {
      const p = r.rows[k]
      const q = g.edgeW[p] * v[g.srcIdx[p]]
      extra += q
      open += Math.abs(q)
    }
  } else if (r.rows.length) {
    // A lesion preparation can reorder or physically omit individual edges.
    for (const [j, w] of g.incoming[i]) {
      if (!r.sources.has(j)) continue
      const q = w * v[j]
      extra += q
      open += Math.abs(q)
    }
  }
  const original = (current - extra) / r.core
  const total = original * r.full + extra
  if (g.returnRows[i]) return returnedDrive(c, v, i, total, r.full + open, cut)
  return open ? total / (r.full + open) : original
}
