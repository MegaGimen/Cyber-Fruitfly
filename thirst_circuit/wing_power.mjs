import {installFiber,detachFiber} from './ifm_force.mjs'
import {newHinge, beforeHinge, afterHinge} from './axillary_live.mjs'
import { gateWing, makeWingInhibition } from './wing_inhibition.mjs'
import { senseWings, wingTerminals, priorWingSet, addReceptorCounts, wingProjection } from './wing_afferents.mjs'
import { landingSignals } from './landing_state.mjs'
import {landingState,relayInput} from './landing_ensemble.mjs'
import { bindAirflow, unbindAirflow, publishAntenna, windCurrent, windPool } from './wind_collaterals.mjs'
import { collateralState } from './psi_inputs.mjs'
import { takeoffState } from './takeoff.mjs'
import { liftPool, musclePool } from './elevator.mjs'
import { includeInputLoad, feedbackState, feedbackStep, addFeedback } from './flight_feedback.mjs'
import jump from '../motor/jump-map.json' with { type: 'json' }
// Sensory and descending activity enters each efferent before relaxation.
// No contact flag, desired altitude, landing request, clock, trial name
// or scalar pitch/yaw command is delivered to this preparation.
import thorax from '../motor/projections.json' with { type: 'json' }
import raw from './wing_power.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { pools, project as P, mean, types, gain, settle } from '../motor/connect.mjs'
import { descending } from './direction.mjs'
const { max, tanh } = Math
const { groups, cells, edges, maps } = raw
const { P: link, vec } = projectors(raw)
const targets = ['raise', 'bridge', 'relay', 'drive', 'boost', 'bank', 'saccade', 'ifm']
const afferents = Object.fromEntries(targets.map((k) => [k, []]))
const incoming = Object.fromEntries(targets.map((k) => [k, vec(k)]))
for (const [name, e] of Object.entries(edges)) {
  const [source, target] = name.split('>')
  if (target === 'start') continue
  afferents[target].push([source, link[name]])
  for (let i = 0; i < e.length; i += 3) incoming[target][e[i]] += e[i + 2]
}
// Normalise existing and new inputs together. In particular, preserve
// the sustained visual response of a resting cell without saturating
// the target on background LC10a and AOTU activity. No cut rescales it.
const convergent = [
  'aotu>saccade',
  'swerve>saccade',
  'aotu>bank',
  'glide>bank',
  'swerve>bank',
  'lc>bridge',
  'aotu>bridge',
  'lh>bridge',
  'bridge>drive',
  'bridge>boost',
  'flowIN>drive',
  'flowIN>boost',
]
for (const name of convergent) {
  const target = name.split('>')[1],
    e = thorax.edges[name]
  for (let i = 0; i < e.length; i += 3) incoming[target][e[i]] += e[i + 2]
}
includeInputLoad(incoming)
const metadata = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map((i) => cells[i])]))
function normalize(){
  const average = new Map()
  const counts = new Map()
  for (const key of targets)
    for (const [i, entry] of metadata[key].entries()) {
      const type = entry[1]
      average.set(type, (average.get(type) ?? 0) + incoming[key][i])
      counts.set(type, (counts.get(type) ?? 0) + 1)
    }
  return Object.fromEntries(
    targets.map((k) => [k, Float64Array.from(metadata[k], ([, t]) => max(1, average.get(t) / counts.get(t)))]),
  )
}
const oldNorm=normalize()
addReceptorCounts(incoming,['drive','boost','ifm','relay'])
const updated=normalize()
const useLoad=cut=>priorWingSet(cut)?oldNorm:updated
if (!jump.groups.wingCS.every((id, j) => id === groups.wingCS[j])) throw Error('wing strain alignment')
export const wingContacts = groups.saccade.flatMap((id, j) => {
  const i = thorax.groups.touchIN.indexOf(id)
  return i === -1 ? [] : [[i, j]]
})
const dlm = types.ifm.map((t) => t.startsWith('DLMn'))
const motorType = types.drive.map((t) => t.startsWith('DNg02_'))
const absentPc = vec('pc')
const off = (k, j, cut, ids) => ids?.has(metadata[k][j][0]) || cut[metadata[k][j][1]]
const pool = () => Object.fromEntries(targets.map((k) => [k, vec(k)]))
// Reference to the real per-cell drive array on the current animal. The
// substrate receptor also projects directly onto DNp10 in Flight.afferents.
export function launchContact(a, cut, out) {
  const state = a.thirstCandidate.wingPower
  if (!state) return
  const b = a.brain,
    c = a.thirstCandidate.circuit
  for (let j = 0; j < maps.BB.length; j++) state.BB[j] = c.v[maps.BB[j]]
  if (!cut.haltAxons && !cut.BBtoLaunch) link['BB>start'](state.BB, out, 1 / 110)
  if (!cut.landing && !cut.landToLaunch) link['land>start'](b.wings.land, out, 1 / 110)
}
function strain(a, cut, ids) {
  const f = a.brain.wings,
    q = a.thirstCandidate.wingPower
  for (let j = 0; j < q.contact.length; j++) {
    q.contact[j] = cut.powerTarsi || off('contact', j, cut, ids) ? 0 : f.contact[pools.contact[j]]
  }
  for (let i = 0; i < q.wingCS.length; i++) {
    const v = q.wingInhibition.active ? q.wingInhibition.release[i] : f.wingCS[pools.wingCS[i]]
    q.wingCS[i] = cut.airFeedback || cut.wingCS || off('wingCS', i, cut, ids) ? 0 : v
  }
}
function sample(a) {
  const t = a.thirstCandidate,
    b = a.brain,
    f = b.wings,
    c = t.circuit,
    q = t.wingPower
  for (let j = 0; j < maps.FG.length; j++) q.FG[j] = c.v[maps.FG[j]]
  q.start.set(b.environment.flight.drive)
  const sources = {
    relay: q.relay,
    FG: q.FG,
    BB: q.BB,
    wingCS: q.wingCS,
    contact: q.contact,
    start: q.start,
    pc: t.court?.pc ?? absentPc,
  }
  for (const key of [
    'moon',
    'land',
    'raise',
    'gf',
    'long',
    'swerve',
    'ifm',
    'drive',
    'boost',
    'vertical',
    'bank',
    'flowIN',
    'bridge',
    'saccade',
    'glide',
    'restrict',
    'tect',
  ]) {
    const v = f[key]
    if (v.length !== groups[key].length) throw Error('Unaligned wing source ' + key)
    sources[key] = v
  }
  return sources
}
function receive(key, q, source, cut) {
  const x = q.u[key].fill(0)
  for (const [pre, add] of afferents[key]) {
    if (cut.powerRelay && pre === 'relay') continue
    if (cut.moonAxons && pre === 'moon') continue
    if (cut.startToPower && pre === 'start') continue
    if (cut.landingAxons && pre === 'land') continue
    if (cut.postureFeedback && (pre === 'ifm' || pre === 'drive' || pre === 'boost')) continue
    add(source[pre], x)
  }
  if(!cut.airFeedback && ['drive','boost','ifm','relay'].includes(key))wingProjection(q.wingTerminals,key,x,cut)
  if (key === 'raise' || key === 'relay' || key === 'ifm') addFeedback(q.feedback, key, x)
  return x
}
function advance(q, f, key, mask, cut, ids, alpha) {
  const v = f[key],
    base = f.buf[key],
    extra = q.u[key],
    scale = useLoad(cut)[key]
  for (let i = 0; i < v.length; i++) {
    const inactive =
      cut.flight ||
      mask ||
      off(key, i, cut, ids) ||
      (key === 'drive' && (cut.dn === i || (motorType[i] ? cut.DNg02 : cut.DNa08)))
    const x = windCurrent(q.antenna,key,i,(base[i] + extra[i]) / scale[i])
    base[i] = x
    const value = max(0, tanh(x * (gain[key]?.[i] ?? 1)))
    v[i] = inactive ? 0 : v[i] + alpha * (value - v[i])
  }
}
function recruit(a, b, s, cut = {}) {
  const f = this,
    t = a.thirstCandidate,
    state = t.wingPower
  const { buf } = f
  const norm = useLoad(cut)
  descending(a, cut)
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  P['lc>bridge'](b.lc, buf.bridge.fill(0))
  P['aotu>bridge'](b.v, buf.bridge)
  P['lh>bridge'](f.lh, buf.bridge)
  for (let j = 0; j < buf.bridge.length; j++) buf.bridge[j] /= norm.bridge[j]
  windPool(state.antenna,'bridge',buf.bridge)
  settle(f.bridge, buf.bridge, 0.38, cut.bridge ? 0 : 1, gain.bridge)
  // The previous inferred arrest, readiness and commitment scalars are
  // not state variables in the new path. Legs still recruit the individual
  // Moonlander cells and the visual landing neurons still extend the legs.
  f.arrest = 0
  // Isolated historical fixtures call Flight.afferents directly.
  // Sample the same wing receptors there if no intake occurred this tick.
  if(state.wingTerminals.steps===state.integrations){
    senseWings(state.wingTerminals,f,cut,ids)
    gateWing(a,f,b.legs,cut,ids)
  }
  strain(a, cut, ids)
  const hingeSources=beforeHinge(a,cut,ids)
  feedbackStep(t, f, b.environment.flight, a.clean, cut, ids)
  afterHinge(state,hingeSources,cut,ids)
  const extraRaise = receive(
    'raise',
    state,
    { contact: state.contact, moon: f.moon, land: f.land, relay: state.relay },
    cut,
  )
  for (let j = 0; j < extraRaise.length; j++) extraRaise[j] /= norm.raise[j]
  liftPool.call(b.environment.flight, a, b, s, cut, ids)
  const sources = sample(a)
  const current = receive('relay', state, sources, cut)
  for (let i = 0; i < state.relay.length; i++) {
    const u=windCurrent(state.antenna,'relay',i,current[i]/norm.relay[i])+state.antenna.atRelay[i]
    const v = max(0, tanh(relayInput(state.descent,i,u)))
    state.relay[i] = cut.powerRelay || off('relay', i, cut, ids) ? 0 : state.relay[i] + 0.4 * (v - state.relay[i])
  }
  publishAntenna(a)
  // One-step propagation; all recipient classes read the same presynaptic
  // interval. DNg02 and DNa08 remain distinct and separately removable.
  for (const key of ['drive', 'boost', 'bank', 'saccade', 'ifm']) receive(key, state, sources, cut)
  P['bridge>drive'](f.bridge, buf.drive.fill(0))
  P['bridge>boost'](f.bridge, buf.boost.fill(0))
  P['flowIN>drive'](f.flowIN, buf.drive)
  P['flowIN>boost'](f.flowIN, buf.boost)
  P['aotu>saccade'](b.v, buf.saccade.fill(0))
  P['swerve>saccade'](f.swerve, buf.saccade)
  for (const [i, j] of wingContacts) if (!cut.touchIN) buf.saccade[j] += b.legs.touchCurrent[i] * norm.saccade[j]
  P['aotu>bank'](b.v, buf.bank.fill(0))
  P['glide>bank'](f.glide, buf.bank)
  P['swerve>bank'](f.swerve, buf.bank)
  if (s.windSense) for (let i = 0; i < 2; i++) buf.bank[i] += s.stroke * s.windSense.bank[i] * norm.bank[i]
  advance(state, f, 'drive', false, cut, ids, 0.35)
  advance(state, f, 'boost', cut.DNp31, cut, ids, 0.55)
  advance(state, f, 'saccade', cut.DNa15, cut, ids, 0.63)
  advance(state, f, 'bank', cut.DNa04, cut, ids, 0.58)
  for (let i = 0; i < f.ifm.length; i++)
    state.disabled[i] = +(cut.flight || cut.ifm || off('ifm', i, cut, ids) || (dlm[i] ? cut.DLMn : cut.DVMn))
  f.tonic = mean(f.drive)
  f.pressure = 0
  b.landing = mean(f.land)
  state.integrations++
}
const previous = new WeakMap()
export function bindWingPower(a) {
  const t = a.thirstCandidate,
    f = a.brain.wings
  t.wingPower ??= {
    relay: vec('relay'),
    FG: vec('FG'),
    BB: vec('BB'),
    contact: vec('contact'),
    wingCS: vec('wingCS'),
    start: vec('start'),
    u: pool(),
    raiseAtPower: vec('ifm'),
    feedback: feedbackState(),
    disabled: new Uint8Array(groups.ifm.length),
    integrations: 0,
    efferentSteps: 0,
  }
  t.wingPower.hinge ??= newHinge()
  t.wingPower.takeoff ??= takeoffState()
  t.wingPower.collaterals ??= collateralState()
  t.wingPower.descent ??= landingState()
  t.wingPower.landingState ??= landingSignals()
  t.wingPower.wingTerminals ??= wingTerminals()
  t.wingPower.wingInhibition ??= makeWingInhibition()
  installFiber(a)
  bindAirflow(a)
  f.recruit = recruit.bind(f, a)
  if (!previous.has(f)) previous.set(f, f.thoracic)
  f.thoracic = (cut={})=>musclePool.call(f,a,useLoad(cut).ifm,cut)
}
export function unbindWingPower(a) {
  const f = a.brain.wings
  detachFiber(a)
  unbindAirflow(a)
  delete f.recruit
  if (previous.has(f)) f.thoracic = previous.get(f)
  previous.delete(f)
}
