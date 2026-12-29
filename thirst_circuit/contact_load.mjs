// One presynaptic contact has one current scale at a given recipient,
// independently of which extraction produced it. The open-conductance
// estimate follows the existing T1 and taste-feedback shunts. Never
// recompute counts after silencing a cell or removing a row.
import mechanoreceptors from './mouth_touch.json' with { type: 'json' }
import returns from './oral_returns.json' with { type: 'json' }
const { abs } = Math
export function registerContactLoad(g) {
  const local = (g.touchLocal = new Int32Array(g.n))
  for (const rows of Object.values(mechanoreceptors.rows)) for (const [, i, n] of rows) local[i] += n
  for (const [i, id, total] of mechanoreceptors.loads) {
    const r = g.nodes[i]
    if (g.extensionRows[i] || r.bodyId !== id || total !== g.touchLoads[i])
      throw Error('Mouth charge recipient ' + id)
    let known = g.inSum[i] + local[i]
    const ids = new Set(g.incoming[i].map(([j]) => g.nodes[j].bodyId))
    function append(src, n) {
      if (ids.has(src) || Math.abs(n - Math.round(n)) > 1e-8 || n < 1)
        throw Error('Invalid repeated mouth current ' + src + ' to ' + id)
      known += Math.round(n)
      ids.add(src)
    }
    for (const [j, w] of g.motifRows[i] ?? []) append(g.nodes[j].bodyId, w / g.nodes[j].sign)
    for (const [j, w] of g.returnRows[i] ?? []) append(g.nodes[j].bodyId, w / g.nodes[j].sign)
    for (const owner of returns.registeredElsewhere)
      for (const [post, n] of owner.outgoing) if (post === i) append(owner.bodyId, n)
    if (known > total || !Number.isSafeInteger(known) || !known)
      throw Error('Mouth charge exceeded recipient input ' + id)
    local[i] = known
  }
}
export function contactDrive(c, state, i, raw, den, fast, cut) {
  const g = c.g,
    r = g.recipientLoads[i],
    u = c.mouthContact[i]
  let net = raw + u
  const complete = g.dendriticLoad[i]
  const fixed = cut.fullConductance ? g.touchLoads[i] : cut.localConductance ? g.touchLocal[i] : complete
  let open = fixed ? 0 : abs(u)
  // State and terminal GABA projections are *already included* in raw.
  // Count only their active load here. The stored resting pool explicitly
  // excludes them, including the effect of any cut preparation.
  if (!fixed && r) {
    if (r.inhibitoryBase) open += den - r.inhibitoryBase
    if (fast) {
      for (let k = 0; k < r.rows.length; k++) {
        const p = r.rows[k]
        open += abs(g.edgeW[p] * state[g.srcIdx[p]])
      }
    } else if (r.rows.length) {
      for (const [j, w] of g.incoming[i]) if (r.sources.has(j)) open += abs(w * state[j])
    }
  }
  // Other motif and registered return rows are outside the original CSR.
  if (g.motifRows[i] && !cut.priorOralMotifs && !cut.noMotifOutput) {
    const row = g.motifRows[i]
    for (let k = 0; k < row.length; k++) {
      const x = row[k][1] * state[row[k][0]]
      net += x
      if (!fixed) open += abs(x)
    }
  }
  if (g.returnRows[i] && !cut.reciprocalTaste && !cut.noOralReturn) {
    net += c.oralReturns.extra[i]
    if (!fixed) open += c.oralReturns.load[i]
    const row = g.returnRows[i]
    for (let k = 0; k < row.length; k++) {
      if (row[k][2] === cut.returnTransmitter) continue
      const x = row[k][1] * state[row[k][0]]
      net += x
      if (!fixed) open += abs(x)
    }
  }
  return net / (fixed || (r ? r.core : den) + open)
}
