// Shared conductance proxies for separately extracted candidate circuits.
// All edge counts and the original CSR indices stay in their source tables.
export function projectors(db) {
  const { groups, cells, edges } = db
  const vec = (k) => new Float64Array(groups[k].length)
  function projector(name) {
    const [src] = name.split('>')
    const e = edges[name]
    const w = Float64Array.from(e)
    for (let i = 0; i < e.length; i += 3) w[i + 2] *= cells[groups[src][e[i + 1]]][3]
    return (x, y, scale = 1) => {
      for (let j = 0; j < w.length; j += 3) y[w[j]] += x[w[j + 1]] * w[j + 2] * scale
    }
  }
  const P = Object.fromEntries(Object.keys(edges).map((k) => [k, projector(k)]))
  function relax(y, b, step, off = false, threshold = 0) {
    for (let i = 0; i < b.length; i++) y[i] += step * ((off ? 0 : max(0, tanh(b[i] - threshold))) - y[i])
  }
  return { P, vec, relax, groups, cells }
}
const { max, tanh } = Math
