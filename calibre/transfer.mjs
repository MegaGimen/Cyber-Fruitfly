// Area changes a postsynaptic response per unitary event. It never supplies
// drive to a silent cell. Use only the pre-existing sign and adjacency.
import surface from './surface.json' with { type: 'json' }
import { view, indices } from '../sap/domain.mjs'
const g = view()
if (surface.length !== g.n) throw Error('面积图版本错误')
for (const [i, [index, original, body, nt, coeff]] of surface.entries()) {
  if (index !== i || original !== indices[i] || body !== g.ids[i] || (nt === 1 && g.sign[i] !== 1))
    throw Error('形态与神经表不一致')
  for (const q of coeff) if (q !== null && (!(q > 0) || !Number.isFinite(q))) throw Error('面积估计无效')
}
export const families = [{ name: 'unchanged' }, { name: 'input', load: true }]
for (const limit of [true, false])
  for (const adj of [0, 1])
    for (const ach of [true, false]) {
      families.push({
        name: [limit ? 'bounded' : 'transfer', adj ? 'relative' : 'coarse', ach ? 'ACh' : 'all'].join('-'),
        limit,
        adj,
        ach,
      })
    }
export function calibrate(n, profile) {
  if (!families.some((q) => q === profile)) throw Error('未登记的形态模型')
  const local = n.graph.n === surface.length
  const pos = (i) => (local ? i : indices[i])
  const coeff = new Float64Array(g.n).fill(1)
  let assigned = 0
  if (profile.adj === undefined) return { assigned }
  for (const [i, original, body, nt, p, ok] of surface) {
    if (n.graph.ids[pos(i)] !== body) throw Error('个体错配')
    if (g.sensory[i] || !p[profile.adj] || (profile.limit && !ok[profile.adj])) continue
    coeff[i] = p[profile.adj]
    if (n.efficacy[pos(i)] !== 1) throw Error('重复计算传入负荷')
    if (!profile.ach) n.efficacy[pos(i)] = p[profile.adj]
    assigned++
  }
  if (!profile.ach) return { assigned }
  if (!local) throw Error('全图须另查外部受器的递质')
  const masks = n.graph.terminalPolarity?.slice() ?? []
  let contacts = 0,
    edges = 0
  for (const [i, j, body, nt] of surface) {
    if (nt !== 1) continue
    const row = n.graph.links.subarray(g.ptr[i], g.ptr[i + 1])
    let mod
    for (let k = 0; k < row.length; k++) {
      const c = coeff[row[k] & 262143]
      if (c === 1) continue
      mod ??= masks[i] ? Float64Array.from(masks[i]) : new Float64Array(row.length).fill(1)
      mod[k] *= c
      contacts += row[k] >>> 18
      edges++
    }
    if (mod) masks[i] = mod
  }
  n.graph.terminalPolarity = masks
  return { assigned, edges, contacts }
}
