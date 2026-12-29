import { wingProjection } from './wing_afferents.mjs'
// Additional MaleCNS inputs to the *existing* two PSI and 12 elevator
// intermediates. Source order, target identities and incoming load do not
// depend on any trial. GF electrical current remains a separate term.
import db from './psi_inputs.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import init from '../motor/initiation.json' with { type: 'json' }
import landing from './landing_inputs.json' with { type: 'json' }
import ttm from './ttm_inputs.json' with { type: 'json' }
import { pools } from '../motor/connect.mjs'
const { targets } = db
const wing = thorax.groups
const ids = wing.psi.concat(wing.raise)
const upper = init.groups.upper.map((i) => wing.raise.indexOf(i))
const owners = {
  ...wing,
  legIN: init.groups.legIN,
  inhibit: init.groups.inhibit,
  lower: init.groups.lower,
  start: init.groups.drive,
  in13: ttm.targets.in13.map((e) => e.idx),
  relay: landing.groups.relay,
  local: landing.groups.local,
  vpre: landing.groups.vpre,
}
if (
  ids.length !== 14 ||
  targets.some(
    ({ idx, body, total, prior, added }, j) =>
      ids[j] !== idx || body !== thorax.cells[idx][0] || total < prior + added,
  )
)
  throw Error('PSI ownership or recipient load')
const seen = new Set()
const counts = new Int32Array(targets.length)
const columns = Object.entries(db.edges).map(([key, rows]) => {
  const rawSlots = [], slots = [],
    dst = [],
    gain = [],
    body = [],
    code = []
  for (const [j, k, count, polarity, idx, b, nt] of rows) {
    const pair = idx + '/' + ids[k]
    if (owners[key][j] !== idx || seen.has(pair) || count <= 0 || idx === ids[k])
      throw Error('Duplicate or unaligned PSI source ' + key)
    seen.add(pair)
    counts[k] += count
    if (!polarity) continue
    rawSlots.push(j)
    slots.push(pools[key]?.[j] ?? j)
    dst.push(k)
    gain.push(count * polarity)
    body.push(b)
    code.push(nt)
  }
  return {
    key,
    rawSlots: Int32Array.from(rawSlots),
    slots: Int32Array.from(slots),
    to: Uint8Array.from(dst),
    gain: Float64Array.from(gain),
    body: Int32Array.from(body),
    nt: Uint8Array.from(code),
  }
})
if (seen.size !== db.pairs || targets.some((o, j) => o.added !== counts[j])) throw Error('PSI contact totals')
const vec = () => new Float64Array(targets.length)
export const collateralState = () => ({
  current: vec(),
  open: vec(),
  wing: vec(),
  fromRelay: vec(),
  pads: vec(),
  lower: vec(),
  before: vec(),
  after: vec(),
  raise: new Float64Array(12),
  steps: 0,
})
function blocked(key, cut) {
  if (cut.noPSISource === key) return true
  switch (key) {
    case 'wingCS':
      return cut.airFeedback || cut.wingCS || cut.wingPSI
    case 'bristles':
      return cut.bristle
    case 'legCS':
      return cut.proprioception
    case 'relay':
      return cut.powerRelay
    case 'contact':
      return cut.powerTarsi
    case 'moon':
      return cut.moonAxons
    case 'land':
      return cut.landingAxons
    case 'start':
      return cut.initiation || cut.voluntary || cut.startToPower
    case 'long':
      return cut.longOutput
    case 'psi':
      return cut.PSI
    case 'local':
      return cut.landingConnections
    default:
      return false
  }
}
export function sampleCollaterals(a, f, legs, cut, bodyIds) {
  const t = a.thirstCandidate,
    m = t.wingPower,
    q = m.collaterals
  const b = a.brain.environment.flight
  q.steps++
  const input = q.current.fill(0),
    open = q.open.fill(0)
  q.wing.fill(0)
  q.fromRelay.fill(0)
  q.pads.fill(0)
  q.lower.fill(0)
  if (cut.noPSIInputs || cut.axLocalLoad || cut.flight) return q
  q.raise.set(f.raise)
  for (let i = 0; i < upper.length; i++) q.raise[upper[i]] = b.upper[i]
  const extra = {
    start: b.drive,
    legIN: b.legIN,
    inhibit: b.inhibit,
    lower: b.lower,
    relay: m.relay,
    local: m.feedback.cells,
    vpre: t.circuit.maintenance.vpre,
    posture: legs.posture,
    touchIN: legs.touchIN,
    bristles: legs.tactile,
    legCS: legs.sense,
    raise: q.raise,
    in13: m.takeoff.interneuron.in13,
  }
  for (const group of columns) {
    const { key, slots, to, gain, body, nt } = group
    if (blocked(key, cut)) continue
    const terminal=key==='wingCS'&&m.wingInhibition?.active
    const rate=terminal?m.wingInhibition.release:(extra[key]??f[key])
    const from=terminal?group.rawSlots:slots
    const subtotal =
      key === 'wingCS'
        ? q.wing
        : key === 'relay'
          ? q.fromRelay
          : key === 'contact' || key === 'legCS'
            ? q.pads
            : key === 'start' || key === 'long' || key === 'gfc'
              ? q.lower
              : null
    for (let z = 0; z < slots.length; z++) {
      const k = to[z]
      if (bodyIds?.has(body[z]) || (cut.noGluPSI && nt[z] === 3)) continue
      if (k < 2 ? cut.noAdditionalPSI : cut.noAdditionalRaise) continue
      const x = rate[from[z]] * gain[z]
      input[k] += x
      open[k] += Math.abs(x)
      if (subtotal) subtotal[k] += x
    }
  }
  if(!blocked('wingCS',cut))wingProjection(m.wingTerminals,'psi',input,cut,1,open,q.wing)
  return q
}
// Call once per cell, including the four exceptional AN19B001 members.
// The earlier upper current is computed in liftPool after the drive update.
export function collateralCurrent(q, j, x) {
  const load = targets[j].total
  const y = q.open[j] ? (x * load + q.current[j]) / (load + q.open[j]) : x
  q.before[j] = x
  q.after[j] = y
  return y
}
export const blockedIntermediate = (j, cut, ids) => cut[targets[j].type] || ids?.has(targets[j].body)
