import {wingProjection} from './wing_afferents.mjs'
// Input load is one anatomical count per target, independent of the
// stimulated subset. No target is renormalised by removing an afferent.
import data from './ttm_inputs.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import initiation from '../motor/initiation.json' with { type: 'json' }
import landing from './landing_inputs.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
const targets = data.targets
const n = targets.in13.length
function source(k) {
  if (targets[k]) return targets[k].map((x) => x.idx)
  if (k === 'local' || k === 'relay' || k === 'vpre') return landing.groups[k]
  if (k === 'inhibit' || k === 'legIN') return initiation.groups[k]
  return thorax.groups[k]
}
const inhibitory = targets.in13.map((x) => x.body)
const mapped = {
  bristles: 'bristles',
  contact: 'contact',
  legCS: 'legCS',
  haltere: 'haltere',
  wingCS: 'wingCS',
}
const names = Object.keys(data.edges)
const seen = new Set()
const incoming = names.map((label) => {
  const [src, dst] = label.split('>')
  const owner = source(src)
  const edge = data.edges[label]
  let contacts = 0
  const rows = edge.map(([i, j, count, sign, id, body, nt]) => {
    const key = id + '/' + targets[dst][j].idx
    if (owner[i] !== id || seen.has(key) || !count || !Number.isFinite(sign))
      throw Error('TTM afferent identity ' + label)
    const slot = mapped[src] ? pools[src][i] : i
    if (slot < 0 || slot == null) throw Error('TTM sensory bin ' + label)
    seen.add(key)
    contacts += count
    return { slot, sensor: i, j, weight: count * sign, body, nt }
  })
  if (contacts !== data.contacts[label]) throw Error('TTM input count ' + label)
  return { label, src, dst, rows }
})
if (
  seen.size !== data.pairs ||
  n !== 8 ||
  targets.in13.some((x) => x.nt !== 2) ||
  targets.gfc.some((x, i) => x.idx !== thorax.groups.gfc[i] || x.nt !== 1) ||
  targets.jump.some((x, i) => x.idx !== thorax.groups.jump[i])
)
  throw Error('TTM recipient map')
const feed = incoming.filter((e) => e.dst === 'in13')
const byLabel = Object.fromEntries(incoming.map((e) => [e.label, e]))
const vec = (k) => new Float64Array(targets[k].length)
export function localInhibition() {
  return {
    in13: vec('in13'),
    charge: vec('in13'),
    conductance: vec('in13'),
    wing: vec('in13'),
    bristles: vec('in13'),
    fromGFC: vec('in13'),
    recurrence: vec('gfc'),
    toGFC: vec('gfc'),
    toTTM: vec('jump'),
    beforeTTM: vec('jump'),
    raise: new Float64Array(thorax.groups.raise.length),
    steps: 0,
  }
}
const upper = initiation.groups.upper.map((id) => thorax.groups.raise.indexOf(id))
function project(edge, v, into, open, cut, ids, part = null, individual = false) {
  const rows = edge.rows
  for (let k = 0; k < rows.length; k++) {
    const row = rows[k]
    if (ids?.has(row.body) || (cut.noGluIN13 && row.nt === 3)) continue
    const x = v[individual ? row.sensor : row.slot] * row.weight
    into[row.j] += x
    if (open) open[row.j] += Math.abs(x)
    if (part) part[row.j] += x
  }
}
function sampleInterneurons(a, f, legs, b, cut, ids) {
  const t = a.thirstCandidate
  const m = t.wingPower
  const launch = a.brain.environment.flight
  // The shared AN19B001 membrane still holds last tick's output. Other
  // members of raise retain the inherited visual pathway's delay.
  b.raise.set(f.raise)
  for (let i = 0; i < upper.length; i++) b.raise[upper[i]] = launch.upper[i]
  const shared = {
    in13: b.in13,
    raise: b.raise,
    legSense: legs.sense,
    legCS: legs.sense,
    bristles: legs.tactile,
    touchIN: legs.touchIN,
    posture: legs.posture,
    legIN: launch.legIN,
    inhibit: launch.inhibit,
    local: m.feedback.cells,
    relay: m.relay,
    vpre: t.circuit.maintenance.vpre,
  }
  for (const e of feed) {
    const k = e.src
    if (
      (k === 'gfc' && (cut.GFC2 || cut.gfcIN13)) ||
      (k === 'wingCS' && (cut.airFeedback || cut.wingIN13)) ||
      (k === 'bristles' && (cut.bristle || cut.bristleIN13)) ||
      (k === 'in13' && cut.in13Return)
    )
      continue
    const part = k === 'wingCS' ? b.wing : k === 'bristles' ? b.bristles : k === 'gfc' ? b.fromGFC : null
    const terminal=k==='wingCS'&&m.wingInhibition?.active
    project(e, terminal?m.wingInhibition.release:(shared[k]??f[k]), b.charge, b.conductance, cut, ids, part, terminal)
  }
  if(!cut.airFeedback && !cut.wingCS && !cut.wingIN13)
    wingProjection(m.wingTerminals,'in13',b.charge,cut,1,b.conductance,b.wing)
}
// A negative current contributes a positive conductance. The fast rate
// relaxation is inherited from GFC2, not a measured IN13A022 time constant.
export function jointCurrent(a, f, legs, q, cut, ids) {
  const b = q.interneuron
  b.charge.fill(0)
  b.conductance.fill(0)
  b.recurrence.fill(0)
  b.toGFC.fill(0)
  b.toTTM.fill(0)
  b.wing.fill(0)
  b.bristles.fill(0)
  b.fromGFC.fill(0)
  if (cut.IN13A022 || cut.flight) b.in13.fill(0)
  else {
    sampleInterneurons(a, f, legs, b, cut, ids)
    for (let j = 0; j < n; j++) {
      const input = b.charge[j] / (targets.in13[j].full + b.conductance[j])
      const rate = input > 0 ? Math.tanh(input) : 0
      b.in13[j] = ids?.has(inhibitory[j]) ? 0 : b.in13[j] + 0.86 * (rate - b.in13[j])
    }
    if (!cut.in13GFC) project(byLabel['in13>gfc'], b.in13, b.toGFC, null, cut, ids)
    if (!cut.in13TTM) project(byLabel['in13>jump'], b.in13, b.toTTM, null, cut, ids)
  }
  if (!cut.noGFCRecurrence && !cut.GFC2) project(byLabel['gfc>gfc'], f.gfc, b.recurrence, null, cut, ids)
  const input = f.buf.gfc
  for (let j = 0; j < input.length; j++) {
    const aff = cut.tdtRelay ? 0 : q.touch[j] + q.elevator[j] + q.proprioception[j]
    const positive = aff + b.recurrence[j],
      negative = b.toGFC[j]
    const load = targets.gfc[j].full
    // Same reference-load convention as recipient_loads.mjs. GF and
    // long-path gains remain the pre-existing approximations.
    input[j] = (input[j] * load + positive + negative) / (load + positive - negative)
  }
  b.steps++
}
export function ttmCurrent(a, buf, cut) {
  if (cut.axLocalLoad) return
  const b = a.thirstCandidate.wingPower.takeoff.interneuron
  b.beforeTTM.set(buf)
  for (let j = 0; j < buf.length; j++) {
    const load = targets.jump[j].full
    const signed = b.toTTM[j]
    if (signed) buf[j] = (buf[j] * load + signed) / (load - signed)
  }
}
