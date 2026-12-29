// Reuse peripheral currents from OralFeedback. This projection only
// feeds already present oral neurons. In particular GNG089 and GNG015
// receive the same BM_Taste sample before any central computation.
import d from './mouth_touch.json' with { type: 'json' }
import m from '../motor/oral.json' with { type: 'json' }
import legacy from './restraint.json' with { type: 'json' }
const { abs } = Math
const sources = ['bristle', 'pharynx']
export function registerMouthTouch(g) {
  if (g.n < d.size) throw Error('Mouth contact graph incomplete')
  const load = (g.touchLoads = new Int32Array(g.n))
  const rows = (g.touchSynapses = [])
  const used = new Set()
  for (const [i, id, n] of d.loads) {
    const r = g.nodes[i]
    if (r.bodyId !== id || load[i] || !r.mods.includes('oral') || n <= 0 || g.inSum[i] > n)
      throw Error('Incorrect touch recipient ' + id)
    if (g.dendriticLoad[i] && g.dendriticLoad[i] !== n) throw Error('Conflicting input count ' + id)
    load[i] = n
  }
  for (const group of sources) {
    const check = d.sources[group]
    if (check.length !== m.groups[group].length) throw Error('Contact source count')
    for (const [slot, [idx, id, t, side, sign]] of check.entries()) {
      const cell = m.cells[idx]
      if (
        m.groups[group][slot] !== idx ||
        cell[0] !== id ||
        cell[1] !== t ||
        cell[2] !== side + 1 ||
        cell[3] !== sign ||
        g.byBodyId.has(id)
      )
        throw Error('Contact source identity ' + id)
    }
    for (const [, id, post] of legacy.organ[group]) used.add(id * g.n + post)
    if (group === 'bristle')
      for (const row of g.labellarRows)
        for (const [slot] of row.afferents) used.add(check[slot][1] * g.n + row.i)
    const edges = d.rows[group]
    const slot = new Uint16Array(edges.length),
      to = new Uint16Array(edges.length),
      w = new Float64Array(edges.length)
    for (const [k, [src, j, n]] of edges.entries()) {
      const [, id, , , sign] = check[src],
        key = id * g.n + j
      if (!load[j] || used.has(key) || !Number.isSafeInteger(n) || n <= 0 || sign !== 1)
        throw Error('Invalid touch projection ' + key)
      used.add(key)
      slot[k] = src
      to[k] = j
      w[k] = sign * n
    }
    rows.push({ group, slot, to, w })
  }
}
export function mouthCurrent(c, s, cut) {
  const charge = c.mouthContact
  charge.fill(0)
  if (!s || cut.priorMouthTouch) return
  for (const { group, slot, to, w } of c.g.touchSynapses) {
    const signal = s[group]
    if (!signal) continue
    if (group === 'bristle') {
      if (cut.noLabellarCollaterals || cut.BM_Taste || cut.labellarTouch) continue
    } else if (cut.noPharynxCollaterals || cut.aPhM) continue
    // The peripheral model uses a common pharyngeal distension signal
    // and two lateral touch channels. Skip a completely quiet organ.
    let active = false
    for (let j = 0; j < signal.length; j++)
      if (signal[j]) {
        active = true
        break
      }
    if (!active) continue
    for (let k = 0; k < w.length; k++) {
      const u = signal[slot[k]]
      if (u) charge[to[k]] += u * w[k]
    }
  }
  if (cut.touchWithout) for (const j of c.g.byType.get(cut.touchWithout) ?? []) charge[j] = 0
  if (cut.noTouch089) for (const j of c.g.byType.get('GNG089')) charge[j] = 0
  if (cut.noTouch015) for (const j of c.g.byType.get('GNG015')) charge[j] = 0
}
export function touchPotential(g, i, current, u) {
  // For recipients already normalized by the whole dendrite, add only
  // charge. Older local scales retain their resting input even on a cut.
  const total = g.touchLoads[i]
  if (g.dendriticLoad[i]) return current + u / total
  return (current * total + u) / (total + abs(u))
}
