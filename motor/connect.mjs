// Structural connectivity is read once per worker. In particular, lesions never
// cause a renormalization of the remaining inputs. Rows are postsynaptic cells.
import graph from './projections.json' with { type: 'json' }
const { cells, groups, edges } = graph
export const clip = (x, l = 0, h = 1) => (x < l ? l : x > h ? h : x)
export const positive = (x) => (x > 0 ? x : 0)
export const vec = (n) => new Float64Array(n)
export const vector = (key) => vec(groups[key].length)
export const id = groups
export const types = {},
  side = {},
  gain = {},
  leg = {},
  subclass = {}
export const sum = (v) => {
  let s = 0
  for (let i = 0; i < v.length; i++) s += v[i]
  return s
}
export const mean = (v) => sum(v) / v.length
for (const [name, ids] of Object.entries(groups)) {
  const c = ids.map((i) => cells[i])
  types[name] = c.map((row) => row[1])
  side[name] = Int8Array.from(c.map((row) => row[2] - 1))
  // Relative input conductance proxy. Partial size compensation, not a measured PSP.
  const size = c.map((row) => Math.max(0.1, row[4])),
    median = size.slice().sort((a, b) => a - b)[size.length >> 1]
  gain[name] = Float64Array.from(size.map((s) => clip(Math.sqrt(median / s), 0.5, 2)))
  leg[name] = Int8Array.from(c.map((row) => row[5] * 2 + row[2] - 1))
  subclass[name] = c.map((row) => row[6])
}
// Group identical afferent signals once. This is exact for any prescribed
// binning, including inhibitory and uncertain transmitter assignments.
export function projection(key, bins = null, overrideSign = null) {
  const [a, b] = key.split('>')
  const t = edges[key],
    src = groups[a],
    dst = groups[b],
    n = dst.length
  if (!t) throw Error('Missing contact data for ' + key)
  const rows = Array.from({ length: n }, () => new Map())
  for (let k = 0; k < t.length; k += 3) {
    const post = t[k],
      pre = t[k + 1],
      j = bins ? bins[pre] : pre
    if (j < 0) throw Error('Missing afferent bin ' + key)
    const w = t[k + 2] * (overrideSign ?? cells[src[pre]][3])
    rows[post].set(j, (rows[post].get(j) || 0) + w)
  }
  const ps = [0],
    js = [],
    ws = []
  for (const row of rows) {
    for (const [j, w] of row) {
      js.push(j)
      ws.push(w)
    }
    ps.push(js.length)
  }
  const ptr = Uint32Array.from(ps),
    col = Uint16Array.from(js),
    weight = Float64Array.from(ws)
  // Accumulate into a caller-owned buffer. scale is fixed for a whole projection.
  if (n >= 60 && js.length < 2 * n) {
    const connected = Uint16Array.from(rows.flatMap((row, i) => (row.size ? [i] : [])))
    return (x, y, scale = 1) => {
      for (let c = 0; c < connected.length; c++) {
        const i = connected[c]
        let v = 0
        for (let k = ptr[i], p = ptr[i + 1]; k < p; k++) v += x[col[k]] * weight[k]
        y[i] += v * scale
      }
      return y
    }
  }
  const add = (x, y, scale = 1) => {
    for (let i = 0; i < n; i++) {
      let v = 0
      for (let k = ptr[i], p = ptr[i + 1]; k < p; k++) v += x[col[k]] * weight[k]
      y[i] += v * scale
    }
    return y
  }
  return add
}
export const pools = Object.fromEntries(
  ['legCS', 'contact', 'haltere', 'wingCS', 'bristles'].map((key) => {
    const bin = types[key].map((t, i) => {
      if (key === 'contact') return leg[key][i] + (subclass[key][i] === 'mechanosensory bristle' ? 0 : 6)
      if (key === 'legCS')
        return (
          leg[key][i] +
          ['chordotonal organ', 'campaniform sensilla', 'hair plate'].indexOf(subclass[key][i]) * 6
        )
      return side[key][i]
    })
    return [key, bin]
  }),
)
export const project = Object.fromEntries(
  Object.keys(edges).map((k) => {
    // PSI is the excitatory chemical relay to the DLMns. Low-confidence central
    // transmitter scores (-0.053, 0.109) are a poor predictor for this synapse.
    const src = k.split('>')[0]
    return [k, projection(k, pools[src], src === 'psi' ? 1 : null)]
  }),
)
export function settle(state, input, step, scale = 1, sensitivity = null) {
  for (let i = 0; i < state.length; i++) {
    const u = input[i] * scale * (sensitivity ? sensitivity[i] : 1)
    state[i] += step * ((u > 0 ? Math.tanh(u) : 0) - state[i])
  }
  return state
}
