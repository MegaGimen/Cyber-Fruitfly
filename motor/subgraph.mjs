// Shared conductance proxies for separately extracted candidate circuits.
// All edge counts and the original CSR indices stay in their source tables.
export function projectors(db) {
  const { groups, cells, edges } = db
  const vec = (k) => new Float64Array(groups[k].length)
  function projector(name) {
    const [src] = name.split('>')
    const e = edges[name]
    // Keep the original order of additions. Integer indexing avoids
    // converting an IEEE coefficient to a subscript for every synapse.
    const n = e.length / 3
    const pre = new Uint32Array(n),
      post = new Uint32Array(n),
      w = new Float64Array(n)
    for (let k = 0; k < n; k++) {
      post[k] = e[3 * k]
      pre[k] = e[3 * k + 1]
      w[k] = e[3 * k + 2] * cells[groups[src][pre[k]]][3]
    }
    return (x, y, scale = 1) => {
      for (let j = 0; j < n; j++) y[post[j]] += x[pre[j]] * w[j] * scale
    }
  }
  const P = Object.fromEntries(Object.keys(edges).map((k) => [k, projector(k)]))
  function relax(y, b, step, off = false, threshold = 0) {
    for (let i = 0; i < b.length; i++) y[i] += step * ((off ? 0 : max(0, tanh(b[i] - threshold))) - y[i])
  }
  return { P, vec, relax, groups, cells }
}
const { max, tanh } = Math
