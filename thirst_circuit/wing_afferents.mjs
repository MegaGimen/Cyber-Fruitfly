// Additional wing-campaniform cells chosen by entry nerve and trace status,
// not by a historical set of direct steering targets. Every source keeps
// its own index. The initial approximation of strain is still side-specific.
import data from './wing_afferents.json' with { type: 'json' }
import old from '../motor/projections.json' with { type: 'json' }
import jump from '../motor/jump-map.json' with { type: 'json' }
import power from './wing_power.json' with { type: 'json' }
import landing from './landing_inputs.json' with { type: 'json' }
import ttm from './ttm_inputs.json' with { type: 'json' }
import psi from './psi_inputs.json' with { type: 'json' }
const { cells, archived, targets } = data
export const addedAfferents = cells.slice(archived)
export const priorWingSet = (cut) => !!(cut.priorWingSet || cut.twoJumpPools)
const bank = {
  chin: old.groups.chin,
  upper: jump.groups.upper,
  psi: psi.targets.map((v) => v.idx),
  in13: ttm.targets.in13.map((v) => v.idx),
}
if (
  old.groups.wingCS.length !== archived ||
  !old.groups.wingCS.every(
    (idx, i) =>
      idx === cells[i][0] && old.cells[idx][0] === cells[i][1] && old.cells[idx][2] === cells[i][3] + 1,
  ) ||
  new Set(cells.map((x) => x[0])).size !== cells.length
)
  throw Error('Inconsistent wing receptors')
const seen = new Set()
const matrices = Object.fromEntries(
  Object.entries(data.edges).map(([key, e]) => {
    const posts = bank[key] ?? landing.groups[key] ?? power.groups[key]
    if (posts.length !== targets[key].length || posts.some((x, j) => x !== targets[key][j]))
      throw Error('Wing afferent target ' + key)
    const size = e.length / 3
    const i = new Uint16Array(size),
      j = new Uint16Array(size),
      w = new Float64Array(size),
      counts = new Uint32Array(posts.length)
    let total = 0
    for (let k = 0; k < size; k++) {
      const a = e[3 * k],
        b = e[3 * k + 1],
        n = e[3 * k + 2]
      const pair = cells[b][0] + '/' + posts[a]
      if (b < archived || !(n > 0) || seen.has(pair) || posts[a] == null)
        throw Error('Duplicated or invalid wing afferent')
      seen.add(pair)
      i[k] = b - archived
      j[k] = a
      w[k] = n * cells[b][4]
      total += n
      counts[a] += n
    }
    if (total !== data.loads[key]) throw Error('Wing load mismatch ' + key)
    return [key, { i, j, w, counts }]
  }),
)
export const extraLoad = (key) => matrices[key]?.counts
export function wingTerminals() {
  return { release: new Float64Array(addedAfferents.length), bypass: true, active: false, steps: 0 }
}
export function senseWings(state, f, cut, ids) {
  if (!state) return
  const v = state.release
  state.steps++
  state.bypass = priorWingSet(cut)
  state.active = false
  if (state.bypass || cut.wingCS || cut.missingWingOff || (!f.wingCS[0] && !f.wingCS[1])) {
    v.fill(0)
    return
  }
  for (let i = 0; i < v.length; i++) {
    const [, body, type, side] = addedAfferents[i]
    const closed = ids?.has(body) || cut[type] || (side === 0 ? cut.extraLeft : cut.extraRight)
    v[i] = closed ? 0 : f.wingCS[side]
    if (v[i]) state.active = true
  }
}
// Load terms are fixed by the intact connectivity before any interventions.
// Counts can be individually zeroed; homologous cells are not rescaled.
export function addReceptorCounts(dest, keys) {
  for (const k of keys) {
    const c = extraLoad(k)
    if (!c) continue
    if (dest[k].length !== c.length) throw Error('Input burden misaligned ' + k)
    for (let i = 0; i < c.length; i++) dest[k][i] += c[i]
  }
}
export function wingProjection(state, key, out, cut, scale = 1, open = null, partial = null, map = null) {
  if (!state?.active || state.bypass) return
  const g = matrices[key]
  if (!g) return
  const v = state.release
  for (let k = 0; k < g.i.length; k++) {
    const dst = g.j[k]
    if (key === 'psi' && (dst < 2 ? cut.noAdditionalPSI : cut.noAdditionalRaise)) continue
    const x = v[g.i[k]] * g.w[k] * scale
    const j = map ? map[dst] : dst
    out[j] += x
    if (open) open[j] += Math.abs(x)
    if (partial) partial[j] += x
  }
}
