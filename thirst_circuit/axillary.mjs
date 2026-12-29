// Direct and two-edge projections to the third axillary motor pair. Unlike
// the wing load, the stimulus label and subsequent flight status are never
// available here. Existing cells are sampled once at their owning membrane.
import data from './axillary.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
import { projectors } from '../motor/subgraph.mjs'
const { groups, edges, maps, cells } = data
const { vec, P } = projectors(data)
const { max, tanh } = Math
const types = (k) => groups[k].map((i) => cells[i][1])
const raw = (k) => groups[k].map((i) => cells[i])
const preTypes = types('pre')
const inputs = ['pre', 'iii1', 'iii3']
const named = Object.keys(groups).filter((k) => !inputs.includes(k))
const absent = groups.pc ? vec('pc') : null
const hidden = Object.fromEntries(inputs.map((k) => [k, raw(k)]))
const rows = Object.fromEntries(inputs.map((k) => [k, []]))
const load = Object.fromEntries(inputs.map((k) => [k, vec(k)]))
for (const [name, r] of Object.entries(edges)) {
  const [src, dst] = name.split('>')
  rows[dst].push([src, P[name]])
  for (let j = 0; j < r.length; j += 3) load[dst][r[j]] += r[j + 2]
}
for (const key of inputs) {
  const byType = new Map()
  for (const [i, [, label]] of hidden[key].entries()) {
    const info = byType.get(label) ?? [0, 0]
    info[0] += load[key][i]
    info[1]++
    byType.set(label, info)
  }
  for (const [i, [, label]] of hidden[key].entries()) {
    const [all, n] = byType.get(label)
    load[key][i] = max(1, all / n)
  }
}
export const inhibitoryAxillary = preTypes.flatMap((t, i) => (t === 'IN06B019' ? [i] : []))
export function newAxillary() {
  const buffers = (keys) => Object.fromEntries(keys.map((k) => [k, vec(k)]))
  return { rate: buffers(inputs), input: buffers(inputs), organs: buffers(Object.keys(maps)), intervals: 0 }
}
export function readAxillarySources(a, x, cut, ids) {
  const b = a.brain,
    f = b.wings,
    t = a.thirstCandidate,
    g = t.wingPower,
    s = b.environment.flight
  const src = { pre: x.rate.pre }
  for (const k of named) {
    if (maps[k]) {
      const v = x.organs[k]
      const actuator = k === 'inhibit' || k === 'lower' || k === 'legIN' ? s[k] : f[k]
      if (k === 'haltere' || k === 'legCS') {
        const signal = k === 'haltere' ? f.haltere : b.legs.sense
        for (let i = 0; i < v.length; i++) {
          const cell = cells[groups[k][i]]
          v[i] = cut[k] || ids?.has(cell[0]) || cut[cell[1]] ? 0 : signal[pools[k][maps[k][i]]]
        }
      } else for (let i = 0; i < v.length; i++) v[i] = actuator[maps[k][i]]
      src[k] = v
    } else {
      const z = k === 'pc' ? (t.court?.pc ?? absent) : (g[k] ?? f[k])
      if (z?.length !== groups[k].length) throw Error('Missing axillary input ' + k)
      src[k] = z
    }
  }
  return src
}
export function axillary(a, x, cut = {}) {
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  const src = readAxillarySources(a, x, cut, ids)
  for (const key of inputs) {
    const v = x.rate[key],
      u = x.input[key].fill(0)
    for (const [k, add] of rows[key]) {
      if ((k === 'moon' && cut.moonToAxillary) || (k === 'pre' && cut.axillaryRelays)) continue
      add(src[k], u)
    }
    // Identical scale for the two homologues; no renormalisation on lesions.
    const alpha = key === 'pre' ? 0.4 : 0.71
    for (let j = 0; j < v.length; j++) {
      const [id, label] = hidden[key][j]
      const off = cut[label] || cut[key] || cut.axillary || ids?.has(id)
      u[j] /= load[key][j]
      v[j] = off ? 0 : v[j] + alpha * (max(0, tanh(u[j])) - v[j])
    }
  }
  x.intervals++
  return x
}
