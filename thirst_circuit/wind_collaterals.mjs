// One Johnston's organ measurement. The two AMMC classes and WED cells
// appearing in other circuits use the latter's membranes. Samples of the
// central rates are supplied to the peripheral motor pools one step later.
import raw from './wind_collaterals.json' with { type: 'json' }
import per from '../motor/periphery.json' with { type: 'json' }
import geo from '../night/arista.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import wings from './wing_power.json' with { type: 'json' }
import launch from './recruitment.json' with { type: 'json' }
import { induced } from '../wake/feedback.mjs'
const { max, abs, cos, sin, tanh, expm1 } = Math
const { groups: g, cells } = per
const common = raw.shared
const owned = new Set(common.relay.concat(common.core).map((r) => r[0]))
const sensory = g.jo.map((i) => cells[i])
const side = Int8Array.from(sensory, (x) => x[2] - 1)
const polarity = Int8Array.from(sensory, (x) => (x[1].startsWith('JO-E') ? 1 : -1))
const hemisphere = Int8Array.from(g.ant, (id) => cells[id][2] - 1)
for (const [k, v] of Object.entries(common))
  for (const [j, i, idx, body] of v) {
    if (g.windIN[j] !== idx || cells[idx][0] !== body || (k === 'relay' && wings.groups.relay[i] !== idx))
      throw Error('Shared airborne afferent ' + idx)
  }
const sources = { ...thorax.groups, relay: wings.groups.relay, launch: launch.local }
const count = raw.targets.length
const index = {}
const full = new Float64Array(count)
for (const [r, [key, slot, id, , total, added]] of raw.targets.entries()) {
  if (sources[key][slot] !== id || !total || total < added) throw Error('Wind recipient ' + key)
  index[key] ??= new Int32Array(sources[key].length).fill(-1)
  if (index[key][slot] >= 0) throw Error('Duplicate wind target')
  index[key][slot] = r
  full[r] = total
}
const rows = {}
for (const name of ['jo', 'windIN']) {
  const selected = raw.rows.filter(([key]) => key === name)
  rows[name] = {
    i: Uint16Array.from(selected, (r) => r[1]),
    j: Uint16Array.from(selected, (r) => r[2]),
    w: Float64Array.from(selected, (r) => r[3] * r[4]),
    body: Float64Array.from(selected, (r) => r[5]),
  }
  for (const [, k, , , , body] of selected)
    if (cells[g[name][k]][0] !== body) throw Error('Antenna body identity')
}
function make(name) {
  const [key] = name.split('>')
  const src = g[key],
    e = per.edges[name]
  const v = []
  for (let k = 0; k < e.length; k += 3) {
    const i = e[k + 1]
    if (name === 'windIN>bank' && owned.has(i) && common.relay.some((r) => r[0] === i)) continue
    v.push(e[k], i, e[k + 2] * cells[src[i]][3])
  }
  return (x, y, scale, unbounded = null) => {
    y.fill(0)
    for (let k = 0; k < v.length; k += 3) y[v[k]] += x[v[k + 1]] * v[k + 2]
    for (let i = 0; i < y.length; i++) {
      if (unbounded) unbounded[i] = y[i] / scale
      y[i] = tanh(y[i] / scale)
    }
  }
}
const direct = make('jo>windIN'),
  motor = make('jo>ant'),
  descending = make('windIN>ant'),
  ascend = make('jo>vertical'),
  lift = make('windIN>vertical'),
  tilt = make('windIN>bank')
function vector(n) {
  return new Float64Array(n)
}
function state() {
  return {
    current: vector(count),
    open: vector(count),
    jo: vector(count),
    central: vector(count),
    afferent: vector(g.windIN.length),
    atRelay: vector(wings.groups.relay.length),
    atCore: vector(common.core.length),
    clock: 0,
    bypass: false,
  }
}
function charge(q, key, activity, out, blocked) {
  const { i, j, w, body } = rows[key]
  for (let k = 0; k < i.length; k++) {
    if (blocked?.has(body[k])) continue
    const x = activity[i[k]] * w[k]
    q.open[j[k]] += abs(x)
    q.current[j[k]] += x
    out[j[k]] += x
  }
}
// Identical normalization to the registered takeoff collaterals.
export function windCurrent(q, key, i, x) {
  if (!q || q.bypass) return x
  const j = index[key]?.[i]
  if (!(j >= 0) || !q.open[j]) return x
  return (x * full[j] + q.current[j]) / (full[j] + q.open[j])
}
export function windPool(q, key, v) {
  if (!q || q.bypass) return
  for (let i = 0; i < v.length; i++) v[i] = windCurrent(q, key, i, v[i])
}
export function windCore(c, i) {
  const q = c.antennaInput
  if (!q || q.bypass) return 0
  for (let j = 0; j < common.core.length; j++) if (common.core[j][1] === i) return q.atCore[j]
  return 0
}
export function publishAntenna(a) {
  const t = a.thirstCandidate,
    m = t.wingPower,
    q = m.antenna
  if (!q || q.bypass) return
  const v = a.thorax.airflow.windIN
  for (const [j, i] of common.relay) v[j] = m.relay[i]
  for (const [j, i] of common.core) v[j] = t.circuit.v[i]
}
function sense(a, env, s, cut) {
  const m = a.thirstCandidate.wingPower,
    q = m.antenna
  q.clock++
  q.bypass = !!(cut.noWindCollaterals || cut.axLocalLoad || cut.twoJumpPools)
  q.atRelay.fill(0)
  q.atCore.fill(0)
  q.current.fill(0)
  q.open.fill(0)
  q.jo.fill(0)
  q.central.fill(0)
  if (q.bypass) return original.get(this).call(this, a, env, s, cut)
  const blocked = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  // Same force and geometry model as RelativeFlow / GustSensor. No
  // locomotor mode, sensory class, cue heading or target is inferred.
  let z = env.windZ ?? 0
  if (this.reflection) {
    const field = a.mech.floorField,
      p = this.reflection
    const rise = induced(field.wingForce, field.bodyForce, env.rho)
    const delta = rise - (p.adapt ? this.average : 0)
    this.average += -expm1(-s.epochSeconds / 0.5) * (rise - this.average)
    const up = cut.surfaceWind ? 0 : (p.gain ?? 1) * delta
    this.perturbation = up
    this.peak = max(this.peak, up)
    z += up
  }
  const x = a.body.vx - env.windX,
    y = a.body.vy - env.windY,
    c = cos(a.yaw),
    h = sin(a.yaw)
  const fore = c * x + h * y,
    lateral = -h * x + c * y
  for (let i = 0; i < 2; i++) {
    const [u, v, w] = geo.ensemble.unit[i][this.axis]
    this.signal[i] = fore * u + lateral * v + (a.vz - z) * w
    const d = cut.JOwind ? 0 : tanh(this.signal[i] / 260)
    this.deflection[i] += 0.62 * (d - this.deflection[i])
  }
  const { jo, windIN, ant, mid } = this
  for (let i = 0; i < jo.length; i++)
    jo[i] = blocked?.has(sensory[i][0]) ? 0 : max(0, polarity[i] * this.deflection[side[i]])
  direct(jo, mid, 350, q.afferent)
  for (let i = 0; i < mid.length; i++)
    if (!owned.has(i)) {
      const row = cells[g.windIN[i]]
      windIN[i] =
        cut.windIN || cut[row[1]] || blocked?.has(row[0])
          ? 0
          : windIN[i] + 0.54 * (max(0, mid[i]) - windIN[i])
    }
  // Place the full JO input on the shared membrane and never rectify a
  // provisional rate as a second neuron. The other afferents retain their
  // original weights. Use the signed input before rectification.
  publishAntenna(a)
  for (const [j, i, , body] of common.relay) {
    if (cut.windIN || blocked?.has(body)) windIN[j] = 0
    else if (!cut.noWindPeripheral) q.atRelay[i] = q.afferent[j]
  }
  for (let k = 0; k < common.core.length; k++) {
    const [j, , , body] = common.core[k]
    if (cut.windIN || blocked?.has(body)) windIN[j] = 0
    else if (!cut.noWindPeripheral) q.atCore[k] = q.afferent[j]
  }
  if (!cut.noWindPeripheral) charge(q, 'jo', jo, q.jo, blocked)
  if (!cut.noWindCentral) charge(q, 'windIN', windIN, q.central, blocked)
  motor(jo, ant, 58)
  descending(windIN, this.motor, 33)
  let left = 0,
    right = 0
  for (let i = 0; i < ant.length; i++) {
    ant[i] = cut.antennaMN || blocked?.has(cells[g.ant[i]][0]) ? 0 : max(0, tanh(ant[i] + this.motor[i]))
    if (hemisphere[i]) right += ant[i]
    else left += ant[i]
  }
  this.position[0] += 0.19 * (0.12 * left - this.position[0])
  this.position[1] += 0.19 * (0.12 * right - this.position[1])
  ascend(jo, this.base, 400)
  lift(windIN, this.central, 390)
  tilt(windIN, this.bank, 490)
  for (let i = 0; i < 2; i++) {
    this.vertical[i] = s.stroke * (this.base[i] + this.central[i]) * (s.dim * this.power)
    this.bank[i] *= s.dim
  }
  this.speed += 0.6 * (max(0, (this.deflection[0] + this.deflection[1]) / 2) - this.speed)
  s.windSense = this
}
const original = new WeakMap()
export function bindAirflow(a) {
  const t = a.thirstCandidate,
    o = a.thorax.airflow
  for (const [, i, idx, body] of common.core)
    if (t.circuit.g.nodes[i].idx !== idx || t.circuit.g.nodes[i].bodyId !== body)
      throw Error('Wind receiver / WED mismatch')
  if (!o) throw Error('No bilateral airflow measurement')
  t.wingPower.antenna ??= state()
  t.circuit.antennaInput = t.wingPower.antenna
  if (!original.has(o)) original.set(o, o.sense)
  o.sense = sense
}
export function unbindAirflow(a) {
  const o = a.thorax.airflow
  if (!o || !original.has(o)) return
  delete o.sense
  original.delete(o)
}
