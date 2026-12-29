// Third axillary motor cells, read directly from one live set of
// presynaptic states. Only unresolved synapses are added to shared cells.
// A measured membrane is not a clutch command or a wing angle.
import d from './axillary_owners.json' with { type: 'json' }
import old from './axillary.json' with { type: 'json' }
import core from './landing_inputs.json' with { type: 'json' }
import wing from './wing_afferents.json' with { type: 'json' }
import { newAxillary, readAxillarySources } from './axillary.mjs'
const { abs, max, tanh } = Math
const { groups, cells } = old
const targets = ['pre', 'iii1', 'iii3']
const side = (k) => new Float64Array(groups[k].length)
const shared = new Map(),
  full = new Int32Array(core.groups.local.length)
for (const [pre, site, index, body, total] of d.shared) {
  if (
    groups.pre[pre] !== index ||
    core.groups.local[site] !== index ||
    cells[index][0] !== body ||
    shared.has(pre) ||
    full[site] ||
    total <= 0
  )
    throw Error('Axillary owner ' + body)
  shared.set(pre, site)
  full[site] = total
}
const extra = wing.cells.slice(wing.archived)
const supplementary = { local: new Map(), vpre: new Map(), extraWing: new Map() }
for (const [name, slot, index, body, sign] of d.sourceSlots) {
  const raw = name === 'extraWing' ? extra[slot][0] : core.groups[name][slot]
  if (
    raw !== index ||
    (name === 'extraWing' ? extra[slot][1] : core.cells[index][0]) !== body ||
    supplementary[name].has(slot)
  )
    throw Error('Auxiliary input ' + body)
  supplementary[name].set(slot, [index, body, sign])
}
const privateSlots = Object.fromEntries(
  targets.map((k) => [k, Array.from(groups[k].keys()).filter((j) => k !== 'pre' || !shared.has(j))]),
)
const denom = Object.fromEntries(targets.map((k) => [k, side(k)]))
const sourceCells = Object.fromEntries(targets.map((k) => [k, groups[k].map((i) => cells[i])]))
const matrices = { pre: [], iii1: [], iii3: [] }
const incoming = new Set()
function matrix(name, key, edges, additional) {
  const from = [],
    to = [],
    weights = [],
    ids = []
  for (const [j, i, n] of edges) {
    if (key === 'pre' && shared.has(j)) continue
    let index, body, sign
    if (additional) {
      ;[index, body, sign] = supplementary[name].get(i)
    } else {
      index = groups[name][i]
      ;[body, , , sign] = cells[index]
    }
    const dst = groups[key][j],
      pair = index * 200000 + dst
    if (incoming.has(pair) || dst === index || !Number.isInteger(n) || n <= 0)
      throw Error('Axillary contact repeated')
    incoming.add(pair)
    from.push(i)
    to.push(j)
    weights.push(sign * n)
    ids.push(body)
    denom[key][j] += n
  }
  if (!from.length) return
  const I = Uint16Array.from(from),
    J = Uint16Array.from(to),
    W = Float64Array.from(weights)
  matrices[key].push({
    name,
    additional,
    sum(src, y, blocked) {
      const x = src[name]
      if (!x) throw Error('Axillary current ' + name)
      if (!blocked) {
        for (let p = 0; p < I.length; p++) y[J[p]] += x[I[p]] * W[p]
      } else {
        for (let p = 0; p < I.length; p++) if (!blocked.has(ids[p])) y[J[p]] += x[I[p]] * W[p]
      }
    },
  })
}
for (const [key, rows] of Object.entries(old.edges)) {
  const [name, t] = key.split('>'),
    r = []
  for (let i = 0; i < rows.length; i += 3) r.push([rows[i], rows[i + 1], rows[i + 2]])
  matrix(name, t, r, false)
}
for (const [key, rows] of Object.entries(d.direct)) {
  const [name, t] = key.split('>')
  matrix(
    name,
    t,
    rows.map(([i, j, n]) => [j, i, n]),
    true,
  )
}
for (const key of targets) {
  const population = new Map()
  for (const i of privateSlots[key]) {
    const type = sourceCells[key][i][1],
      g = population.get(type) ?? [0, 0]
    g[0] += denom[key][i]
    g[1]++
    population.set(type, g)
  }
  for (const i of privateSlots[key]) {
    const [n, count] = population.get(sourceCells[key][i][1])
    denom[key][i] = max(1, n / count)
  }
}
const additions = []
for (const [name, rows] of Object.entries(d.toShared)) {
  for (const [i, j, n] of rows) {
    const [body, type, , sign] = cells[groups[name][i]]
    const target = shared.get(j)
    if (target == null) throw Error('No shared landing cell')
    additions.push({ name, i, target, body, type, w: n * sign })
  }
}
export const hingeCensus = {
  private: d.private,
  shared: shared.size,
  unsharedPairs: incoming.size,
  sharedInputPairs: additions.length,
}
if (
  shared.size !== 26 ||
  d.previousPairs !==
    incoming.size +
      d.reusedPairs +
      additions.length -
      Object.values(d.direct).reduce((s, a) => s + a.length, 0)
)
  throw Error('Inconsistent hinge projection')
export function newHinge() {
  const n = full.length
  return { ...newAxillary(), active: false, extra: new Float64Array(n), opened: new Float64Array(n) }
}
function integrate(x, key, src, cut, ids) {
  const v = x.rate[key],
    y = x.input[key].fill(0)
  for (const row of matrices[key]) {
    if (
      (row.additional && cut.noNewAxillaryInputs) ||
      (row.name === 'moon' && (cut.moonAxons || cut.moonToAxillary)) ||
      (row.name === 'pre' && cut.axillaryRelays)
    )
      continue
    row.sum(src, y, ids)
  }
  const speed = key === 'pre' ? 0.4 : 0.71
  for (const i of privateSlots[key]) {
    const [body, type] = sourceCells[key][i]
    y[i] /= denom[key][i]
    v[i] =
      cut[type] || cut[key] || ids?.has(body) || (key === 'pre' && cut.axillaryRelays)
        ? 0
        : v[i] + speed * (max(0, tanh(y[i])) - v[i])
  }
}
export function beforeHinge(a, cut, ids) {
  const t = a.thirstCandidate,
    p = t.wingPower,
    x = p.hinge
  if (!x) return null
  x.active = !cut.priorHinge && !cut.axillary
  if (!x.active) {
    for (const k of targets) {
      x.rate[k].fill(0)
      x.input[k].fill(0)
    }
    return null
  }
  const src = readAxillarySources(a, x, cut, ids)
  src.local = p.feedback.cells
  src.vpre = t.circuit.maintenance.vpre
  src.extraWing = p.wingTerminals.release
  x.extra.fill(0)
  x.opened.fill(0)
  if (!cut.noSharedHinge)
    for (const r of additions) {
      if (ids?.has(r.body) || cut[r.type]) continue
      const u = src[r.name][r.i] * r.w
      x.extra[r.target] += u
      x.opened[r.target] += abs(u)
    }
  integrate(x, 'pre', src, cut, ids)
  return src
}
export function hingeContribution(x, i, original) {
  if (!x?.active || !x.opened[i]) return original
  return (original * full[i] + x.extra[i]) / (full[i] + x.opened[i])
}
export function afterHinge(q, src, cut, ids) {
  if (!src) return
  const x = q.hinge
  for (const [j, i] of shared) x.rate.pre[j] = q.feedback.cells[i]
  integrate(x, 'iii1', src, cut, ids)
  integrate(x, 'iii3', src, cut, ids)
  x.intervals++
}
