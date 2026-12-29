// Previously omitted contacts between the five male AN06B002 and
// the 31 registered cells of the landing circuit. Recurrent charge
// always uses the previous step. The original moon>land, >relay and
// >aSP22 projections remain with their existing owners.
import d from './moon_returns.json' with { type: 'json' }
import landing from './landing_ensemble.json' with { type: 'json' }
import body from '../motor/projections.json' with { type: 'json' }
const { abs } = Math
const pre = new Set()
if (d.moon.length !== body.groups.moon.length || d.landing.length !== landing.cells.length)
  throw Error('Landing registration size')
for (const [k, [idx, id, n]] of d.moon.entries()) {
  const meta = body.cells[idx]
  if (body.groups.moon[k] !== idx || meta[0] !== id || meta[1] !== 'AN06B002' || meta[3] !== -1 || n <= 0)
    throw Error('Landing ascending identity')
}
for (const [k, [idx, id, sign]] of d.landing.entries()) {
  const cell = landing.cells[k]
  if (cell.body !== id || cell.idx !== idx || cell.sign !== sign) throw Error('Landing recipient identity')
}
for (const [i, j, n] of [...d.existing, ...d.edges.dn, ...d.edges.motor]) {
  const code = i * d.landing.length + j
  if (pre.has(code) || n <= 0) throw Error('Duplicate Moonlander current')
  pre.add(code)
}
for (const [k, edges] of Object.entries(d.edges))
  if (d.counts[k] !== edges.reduce((a, r) => a + r[2], 0)) throw Error('Incorrect return count ' + k)
const rows = d.moon.map(() => [])
for (const [src, j, n] of d.edges.recurrent) {
  if (src === j) throw Error('Autaptic return')
  rows[j].push({ i: src, id: d.moon[src][1], w: -n, name: 'AN06B002', lateral: true })
}
for (const [src, j, n] of d.edges.back) {
  const cell = landing.cells[src]
  rows[j].push({ i: src, id: cell.body, w: n * cell.sign, name: cell.type, lateral: false })
}
const ignore = (cut) =>
  cut.noMoonLoop || cut.noLandingEnsemble || cut.oldLegPools || cut.twoJumpPools || cut.axLocalLoad
export function receiveMoonReturns(f, state, cut, ids) {
  if (!state || ignore(cut) || cut.moon || cut.AN06B002) return
  const y = f.buf.moon
  for (let j = 0; j < rows.length; j++) {
    let drive = 0,
      opened = 0
    for (const source of rows[j]) {
      if (cut[source.name] || ids?.has(source.id)) continue
      if (
        source.lateral
          ? cut.moonAxons || cut.noLateralMoon
          : cut.noMoonReturn || cut.flight || cut.landing || state.bypass
      )
        continue
      const q = (source.lateral ? f.moon[source.i] : state.rate[source.i]) * source.w
      drive += q
      opened += abs(q)
    }
    const total = d.moon[j][2]
    if (opened) y[j] = (y[j] * total + drive) / (total + opened)
  }
}
// Direct input precedes these cells' existing membrane integration.
// No readout, contact flag, motion label or wing command is used.
export function sendMoon(q, f, kind, cut) {
  if (
    !f.moon ||
    ignore(cut) ||
    cut.moon ||
    cut.AN06B002 ||
    cut.moonAxons ||
    cut.noMoonDescent ||
    (kind === 'dn' ? cut.noMoonToDn : cut.noMoonToPre)
  )
    return
  const out = kind === 'dn' ? q.input : q.descending
  const edges = d.edges[kind]
  for (let k = 0; k < edges.length; k++) {
    const [i, j, n] = edges[k]
    if (!q.disabled[j]) out[j] -= f.moon[i] * n
  }
}
