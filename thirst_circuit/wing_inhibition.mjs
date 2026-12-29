// Testable GABA input to the eight SNpp30 terminals. IN17B006 receives
// actual limb and wing afferents. All other inhibitory cells are sampled
// from the previous completed interval, not re-integrated here.
import data from './wing_inhibition.json' with { type: 'json' }
import sensors from './wing_afferents.json' with { type: 'json' }
import peripheral from '../motor/projections.json' with { type: 'json' }
import wing from './wing_power.json' with { type: 'json' }
import landing from './landing_inputs.json' with { type: 'json' }
import ttm from './ttm_inputs.json' with { type: 'json' }
import { pools, projection, project } from '../motor/connect.mjs'
const { max, min, tanh, expm1 } = Math
const { archived, cells } = sensors
const { inputs, gaba, terminals, inter } = data
const fast = -expm1(-0.01 / 0.02)
const owners = {
  wing: cells.map((v) => v[0]),
  legCS: peripheral.groups.legCS,
  contact: peripheral.groups.contact,
  relay: wing.groups.relay,
  local: landing.groups.local,
  in13: ttm.targets.in13.map((v) => v.idx),
  inter: inter.map((v) => v[0]),
}
const seen = new Set()
function compile(table, receivers) {
  return table.map(([bank, i, j, n, id, body, sign]) => {
    if (bank !== 'foot' && owners[bank]?.[i] !== id) throw Error('Wing inhibitory source identity ' + id)
    const key = id + '/' + receivers[j][0]
    if (n <= 0 || !Number.isFinite(sign) || seen.has(key)) throw Error('Wing inhibitory projection ' + key)
    seen.add(key)
    const slot = bank === 'legCS' || bank === 'contact' ? pools[bank][i] : i
    const group = bank === 'legCS' ? 'leg' : bank === 'contact' || bank === 'foot' ? 'foot' : bank
    return { bank: group, slot, j, w: n * sign, body }
  })
}
const aff = compile(inputs, inter)
const feedback = compile(gaba, terminals)
if (
  feedback.some((r) => r.w >= 0) ||
  terminals.some(([id, body, j]) => cells[j][0] !== id || cells[j][1] !== body || cells[j][2] !== 'SNpp30')
)
  throw Error('Unexpected presynaptic terminal')
const vec = (n) => new Float64Array(n)
export function makeWingInhibition() {
  return {
    v: vec(inter.length),
    current: vec(inter.length),
    fromPads: vec(inter.length),
    fromJoints: vec(inter.length),
    fromWing: vec(inter.length),
    inhibition: vec(terminals.length),
    viaInter: vec(terminals.length),
    incoming: vec(terminals.length),
    outgoing: vec(terminals.length),
    // The 178 existing individual receptors were previously binned by side
    // in some target pools. The 40 additional ones already have live slots.
    release: vec(archived),
    steps: 0,
    active: false,
    changed: false,
  }
}
const sensory = cells.slice(0, archived).map(([id, body, type, side]) => ({ id, body, type, side }))
export function gateWing(a, f, legs, cut, blocked) {
  const q = a.thirstCandidate.wingPower,
    z = q.wingInhibition
  if (!z) return
  const more = q.wingTerminals
  z.steps++
  z.active = !cut.priorWingGate && !more.bypass
  z.changed = false
  if (!z.active) return
  const release = z.release
  if (cut.wingCS || (!f.wingCS[0] && !f.wingCS[1])) release.fill(0)
  else
    for (let j = 0; j < release.length; j++) {
      const r = sensory[j]
      const value = f.wingCS[r.side]
      release[j] = cut[r.type] || blocked?.has(r.body) ? 0 : value
      if (value !== release[j]) z.changed = true
    }
  const x = { inter: z.v, relay: q.relay, local: q.feedback.cells, in13: q.takeoff.interneuron.in13 }
  z.inhibition.fill(0)
  z.viaInter.fill(0)
  for (const r of feedback) {
    const direct = r.bank === 'inter'
    if (blocked?.has(r.body) || (direct ? cut.noIN17Axon || cut.IN17B006 : cut.noOtherWingGABA)) continue
    const amount = -r.w * min(1, max(0, x[r.bank][r.slot]))
    z.inhibition[r.j] += amount
    if (direct) z.viaInter[r.j] += amount
  }
  for (let j = 0; j < terminals.length; j++) {
    const [, , slot, load] = terminals[j],
      base = slot < archived
    const r = base ? release : more.release,
      i = base ? slot : slot - archived
    const raw = (z.incoming[j] = r[i])
    // Divisive terminal inhibition by the fraction of anatomically
    // available inputs, preserving the intact denominator under lesions.
    const fraction = z.inhibition[j] / load
    const x = cut.noWingGABA ? raw : raw / (1 + fraction)
    z.outgoing[j] = r[i] = x
    if (base && x !== raw) z.changed = true
  }
  // Return collaterals receive the same terminal release as all other
  // recipients. These two new membranes are read on the next interval.
  const n = z.current.fill(0)
  z.fromPads.fill(0)
  z.fromJoints.fill(0)
  z.fromWing.fill(0)
  for (const r of aff) {
    if (blocked?.has(r.body)) continue
    const i = r.slot
    if (r.bank === 'wing') {
      if (!cut.airFeedback && !cut.noWingToIN17)
        z.fromWing[r.j] += r.w * (i < archived ? release[i] : more.release[i - archived])
    } else if (r.bank === 'leg') {
      if (!cut.noLegToIN17 && !cut.proprioception) z.fromJoints[r.j] += r.w * legs.sense[i]
    } else if (!cut.noLegToIN17 && !cut.noContactToIN17) z.fromPads[r.j] += r.w * f.contact[i]
  }
  for (let j = 0; j < inter.length; j++) {
    n[j] = (z.fromJoints[j] + z.fromPads[j] + z.fromWing[j]) / inter[j][2]
    const off = cut.IN17B006 || blocked?.has(inter[j][1])
    z.v[j] = off ? 0 : z.v[j] + fast * (max(0, tanh(n[j])) - z.v[j])
  }
}
const unbinned = Object.fromEntries(
  ['tect', 'restrict', 'chin', 'steerMN'].map((name) => {
    const key = 'wingCS>' + name
    return [key, projection(key)]
  }),
)
export function wingTransfer(q, key, side, out, scale) {
  const z = q.wingInhibition
  return z?.active && z.changed ? unbinned[key](z.release, out, scale) : project[key](side, out, scale)
}
