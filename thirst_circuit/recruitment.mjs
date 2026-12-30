import {plpLaunch} from './plp_pair.mjs'
import { addCourtToLaunch } from './launch_court.mjs'
import { settleSulfakinin } from './sulfakinin.mjs'
import { chargeOwner, returnTouch } from './oral_returns.mjs'
import { addFrontal } from './frontal_vision.mjs'
import powerMap from './wing_power.json' with {type:'json'}
import {launchContact,wingContacts} from './wing_power.mjs'
import {excludedFemale,femaleAfferents} from './female_link.mjs'
import {uniqueDirectionCell, ownedDirectionEdge, shareDirection, shareContact} from './direction.mjs'
import {strideTouch,strideRefHz} from './stride.mjs'
import { bluebellContacts } from './gustation.mjs'
import { independentOfDisplay, displaySlots } from './display.mjs'
// Sensorimotor integration upstream of the identified initiation DNs.
// The historical motor solver consumes flight.drive without knowing an
// object identity, destination, elapsed patch time or experiment condition.
import { windCurrent } from './wind_collaterals.mjs'
import data from './recruitment.json' with { type: 'json' }
import social from './social.json' with { type: 'json' }
import native from '../motor/projections.json' with { type: 'json' }
import initiation from '../motor/initiation.json' with { type: 'json' }
import { mean, clip, project } from '../motor/connect.mjs'
const { tanh, max, expm1 } = Math
const { local, ids, maps, inputs, owners, edges } = data
const N = local.length
const vec = (n) => new Float64Array(n)
const relayKeys = ['lcIN', 'lhIN', 'steerIN']
const courtKeys = ['pc', 'relay', 'mal', 'vis', 'aspK']
const oaSet = new Set(maps.oct)
const dnSet = new Set(maps.drive)
const metabolic = Uint8Array.from(maps.oct, (k) => Number(ids[k][1].startsWith('OA-VUMa')))
const quiet = Uint8Array.from(local, (_, i) => Number(oaSet.has(i) || dnSet.has(i)))
const owner = Array(N).fill('')
const slots = Object.fromEntries(
  ['core', 'steer', 'aotu', 'lh', 'bridge', 'filter.ppm', ...courtKeys.map((k) => 'court.' + k)].map((key) => [
    key,
    [],
  ]),
)
for (const [i, key, j] of owners) {
  owner[i] = key
  slots[key].push([i, j])
}
const free = Array.from({ length: N }, (_, i) => i).filter((i) => !quiet[i] && !owner[i] && uniqueDirectionCell(i))
const sharedMale = owners.filter(([, name]) => name.includes('.'))
const freeMale = free.filter(independentOfDisplay)
const freeFemale = free.concat(sharedMale.map(([i]) => i)).filter(i=>!excludedFemale(i))
const cloud = owners
  .filter(([, name]) => name.startsWith('court.'))
  .map(([i, name, j]) => [i, name.split('.')[1], j])
const dx = Uint8Array.from(local, (_, i) => Number(owner[i] === 'core'))
const table = Object.entries(edges).map(([label, e]) => {
  const [src, tag] = label.split('>')
  const [kind, sex] = tag.split('.')
  const n = e.length / 4
  const pre = new Uint16Array(n),
    post = new Uint16Array(n),
    weight = vec(n)
  for (let i = 0; i < n; i++) {
    pre[i] = e[i * 4]
    post[i] = e[4 * i + 1]
    weight[i] = ownedDirectionEdge(label,i) ? 0 : (e[4 * i + 2] * inputs[src][pre[i]]) / e[4 * i + 3]
  }
  return {
    src,
    kind,
    sex,
    add: (x, out) => {
      for (let i = 0; i < n; i++) out[post[i]] += x[pre[i]] * weight[i]
    },
  }
})
const ff = table.filter((t) => t.kind === 'relay'),
  amines = table.filter((t) => t.kind === 'oaInput')
const output = table.filter((t) => t.kind !== 'oaInput' && t.kind !== 'relay')
const orient = new Set(['steer', 'convergent'])
const read = (name, src, values) => {
  for (const [i, j] of slots[name]) values[i] = src[j]
}
const store = (map, src, dest) => {
  for (let j = 0; j < dest.length; j++) dest[j] = src[map[j]]
}
const disabled = (k, cut, block) => block?.has(ids[k][0]) || cut[ids[k][1]]
const pos = (x) => (x > 0 ? tanh(x) : 0)
const alpha = -expm1(-0.01 / 0.055)
const relax = -expm1(-0.01 / 1.8)
export const steerIds = initiation.groups.steer.map((i) => initiation.cells[i][0])
const socialBlocked = initiation.groups.lc.map((i) => native.cells[i][0])
export function bindLaunch(a) {
  const t = a.thirstCandidate,
    c = t.circuit
  const q = (t.launch ??= {
    rate: vec(N),
    current: vec(N),
    slow: vec(N),
    noise: vec(maps.oct.length),
    cDrive: vec(c.v.length),
    compass: vec(inputs.steer.length),
    court: t.court ? Object.fromEntries(courtKeys.map((k) => [k, vec(social.groups[k].length)])) : null,
    ppm: t.court ? vec(a.reproductive.filter.ppm.length) : null,
    contact: vec(N),
    scrub: vec(N),
    temp: new Float64Array(a.brain.legs.touchIN.length),
    correction: new Float64Array(a.brain.legs.tangent.length),
    silentLC: new Float64Array(initiation.groups.lc.length),
    afferents: 0,
    transferred: 0,
  })
  c.launchDrive = q.cDrive
  if (t.court) {
    t.court.afferent = q.court
    a.reproductive.filter.sensory = q.ppm
  }
  if (a.clean) a.clean.care.launch = { scrub: q.scrub, rate: q.rate }
  return q
}
// The compartment with established dynamics is the owner. Other fields
// are sampled views, never independently integrated copies.
function sample(a, q) {
  const b = a.brain,
    t = a.thirstCandidate,
    z = t.court,
    v = q.rate
  read('core', t.circuit.v, v)
  read('steer', b.compass.steer, v)
  read('aotu', b.v, v)
  read('lh', b.wings.lh, v)
  read('bridge', b.wings.bridge, v)
  if (z) {
    read('filter.ppm', a.reproductive.filter.ppm, v)
    for (const [i, k, j] of cloud) v[i] = z[k][j]
  }
}
export function launchStep(a, s, cut) {
  const b = a.brain,
    env = b.environment,
    f = env.flight,
    tc = a.thirstCandidate,
    q = tc.launch
  const z = tc.court,
    core = tc.circuit
  const v = q.rate,
    u = q.current.fill(0)
  const blocked = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  sample(a, q)
  let lc = b.lc
  if (blocked || cut.LC10a || cut.blind) {
    lc = q.silentLC.fill(0)
    if (!cut.blind && !cut.LC10a)
      for (let k = 0; k < lc.length; k++) if (!blocked.has(socialBlocked[k])) lc[k] = b.lc[k]
  }
  const src = {
    lc,
    lh: b.wings.lh,
    steer: b.compass.steer,
    upper: f.upper,
    lower: f.lower,
    inhibit: f.inhibit,
    core: core.v,
    local: v,
  }
  if (!cut.orientationIN) for (const p of ff) if (!(p.sex && z)) p.add(src[p.src], u)
  addFrontal(z?.front, 'launch', u)
  chargeOwner(core, u, 'launch', cut, blocked)
  for (const [, k] of data.touch) u[k] += q.contact[k]
  for (const [, k] of data.groom) u[k] += q.scrub[k]
  if (z?.display)
    for (const [key, j, i] of displaySlots) {
      z.display.shared[key][j] = u[i]
      v[i] = z.display[key][j]
    }
  if(!z)femaleAfferents(a,u,cut)
  addCourtToLaunch(a, u, cut, blocked)
  shareDirection(a,q,u,cut,blocked)
  const air=tc.wingPower?.antenna
  for (const k of z?.display ? freeMale : z ? free : freeFemale) {
    u[k]=windCurrent(air,'launch',k,u[k])
    if(k===plpLaunch && z?.convergence?.plp?.enabled)continue
    v[k] = disabled(k, cut, blocked) ? 0 : v[k] + 0.33 * (pos(u[k]) - v[k])
  }
  // Postsynaptic potentials in the 37 OA neurons. The shared fluctuations
  // come from the room's ongoing noise process, without drawing another RNG.
  // Receptor identity among VUM neurons and these transfer constants are
  // candidate assumptions. All arousal/AKHR effects enter before release.
  if (!cut.oaAfferents) for (const p of amines) p.add(src[p.src], u)
  const wake = s.wake ?? 1
  const arousal = cut.quietOA ? 0 : env.arousal
  const noise = cut.quietOA ? 0 : s.noise
  const akh = cut.AKHR || cut.oaAKHR ? 0 : b.akhr
  let measured = 0
  for (let j = 0; j < maps.oct.length; j++) {
    const k = maps.oct[j]
    q.noise[j] += alpha * (noise - q.noise[j])
    const bias = 0.04 + metabolic[j] * 0.28 * akh
    u[k]=windCurrent(air,'launch',k,u[k])
    const soma = (u[k] + bias + arousal + 0.9 * q.noise[j]) * wake - 0.85 * q.slow[k]
    const stop = cut.OA || disabled(k, cut, blocked)
    u[k] = stop ? 0 : soma
    if (!dx[k]) v[k] = stop ? 0 : v[k] + alpha * (pos(soma) - v[k])
    q.slow[k] += relax * (v[k] - q.slow[k])
    measured += u[k]
  }
  // Delay inter-preparation signals by one sensorimotor step. Each target
  // sums the new currents with its other afferents before rectification.
  for (const [i, j] of slots.core) q.cDrive[j] = u[i]
  for (const [i, j] of slots.steer) q.compass[j] = u[i]
  let magnitude = 0
  if (z) {
    for (const [i, k, j] of cloud) {
      q.court[k][j] = u[i]
      magnitude += Math.abs(u[i])
    }
    for (const [i, j] of slots['filter.ppm']) q.ppm[j] = u[i]
    z.extraActive = magnitude
  }
  if (blocked) for (let i = 0; i < N; i++) if (blocked.has(ids[i][0])) v[i] = 0
  for (const key of relayKeys) store(maps[key], v, f[key])
  store(maps.oct, v, f.oct)
  if (cut.OA) f.oct.fill(0)
  // All chemical inputs to each initiation DN converge on one membrane.
  // Duplicated paths across visual/olfactory/heading banks use one CSR edge.
  for (const p of output) {
    if (cut.orientationIN && orient.has(p.kind)) continue
    if (cut.noAscendingFeedback && ['upper', 'lower', 'inhibit'].includes(p.kind)) continue
    if (cut.noAN05Return && p.kind === 'inhibit') continue
    if ((cut.OA || cut.oaAxons) && p.kind === 'oct') continue
    if (cut.halt && p.kind === 'halt') continue
    if (cut.lal && p.kind === 'lal') continue
    p.add(src[p.src], u)
  }
  const current = f.buf.drive
  for (let j = 0; j < maps.drive.length; j++) current[j] = u[maps.drive[j]]
  launchContact(a,cut,current)
  if (f.maintenance) {
    f.maintenance.block = cut.PAM ? 'PAM' : cut.OAMB ? 'OAMB' : cut.MBON ? 'MBON' : null
    f.maintenance.add(current, b.wings.unloaded)
  }
  for(let j=0;j<maps.drive.length;j++)current[j]=windCurrent(air,'launch',maps.drive[j],current[j])
  const off = cut.voluntary || cut.flight || cut.initiation
  const threshold = 0.18
  for (let j = 0; j < maps.drive.length; j++) {
    const k = maps.drive[j]
    v[k] = off || disabled(k, cut, blocked) ? 0 : v[k] + 0.4 * (pos(current[j] - threshold) - v[k])
    f.drive[j] = v[k]
  }
  // Readouts. No downstream unit reads a scalar launch score.
  f.oa = mean(f.oct)
  f.driveMean = mean(f.drive)
  f.threshold = threshold
  f.evidence = measured / maps.oct.length
  f.habituation = maps.oct.reduce((v, k) => v + q.slow[k], 0) / maps.oct.length
  env.evidence = env.salience = f.evidence
  env.habituation = f.habituation
  env.tendency = f.driveMean
  env.appetitive = f.oa
  q.afferents++
}
// Weighted state correction for the historical leg solver. touchDrive
// has already propagated tactile signals up to the segmental afferents.
// Insert the shared cell before the only downstream readout (walkDN).
export function syncTouch(a, cut) {
  const q = a.thirstCandidate.launch,
    l = a.brain.legs
  if (!q) return
  for (const [j, k] of data.touch) q.contact[k] = cut.touchIN ? 0 : l.touchCurrent[j]
}
export function settleTouch(a) {
  const q = a.thirstCandidate.launch,
    l = a.brain.legs
  const d = q.temp.fill(0)
  for (const [j, k] of data.touch) {
    const shared = q.rate[k]
    d[j] = shared - l.touchIN[j]
    l.touchIN[j] = shared
  }
  // The same DNg60 receives touch and taste. Use its authoritative
  // membrane in both the locomotor and steering projections.
  for (const [j, i] of bluebellContacts) {
    const shared = a.thirstCandidate.circuit.v[i]
    d[j] = shared - l.touchIN[j]
    l.touchIN[j] = shared
  }
  if (a.thirstCandidate.strideNet) for (const [j,k] of strideTouch) {
    const shared=clip(l.state[k]/strideRefHz)
    d[j]=shared-l.touchIN[j]
    l.touchIN[j]=shared
  }
  shareContact(a,d)
  for(const [i,j] of wingContacts){
    const shared=a.brain.wings.saccade[j]
    d[i]+=shared-l.touchIN[i]
    l.touchIN[i]=shared
  }
  for (const [j, i] of returnTouch) {
    const shared = a.thirstCandidate.circuit.v[i]
    d[j] += shared - l.touchIN[j]
    l.touchIN[j] = shared
  }
  settleSulfakinin(a,d)
  const corrected = q.correction.fill(0)
  project['touchIN>walkDN'](d, corrected)
  const control = l.control.fill(0)
  project['tla>walkDN'](l.tla, control)
  project['mdn>walkDN'](l.mdn, control)
  project['touchIN>walkDN'](l.touchIN, control)
  for (let j = 0; j < l.tangent.length; j++) {
    l.tangent[j] +=
      0.34 * (tanh(control[j] / 52) - (l.touchActive ? tanh((control[j] - corrected[j]) / 52) : l.tangent[j]))
  }
  q.transferred++
}
export const cleanCopies = data.groom
export const launchState = data

// Observation uses individual values, never an inferred action label.
const integratedIndices = new Set(data.owners.filter(([, key]) => key === 'core').map(([slot]) => slot))
export function flightDots(a, emit) {
  const q = a.thirstCandidate.launch
  for (const k of ['oct', 'drive'])
    for (const i of maps[k])
      if (!integratedIndices.has(i) && q.rate[i] > 0.02) emit(local[i], q.rate[i], false, k === 'drive')
  const wings=a.brain.wings
  const r=a.thirstCandidate.wingPower.relay
  for(let j=0;j<r.length;j++)if(r[j]>.02)emit(powerMap.groups.relay[j],r[j],false,false)
  for(const k of ['long','gf','moon','drive','boost','ifm']){
    const v=k==='ifm'?wings.power.rate:wings[k]
    for(let j=0;j<v.length;j++)if(v[j]>.02)emit(native.groups[k][j],v[j],false,k==='ifm')
  }
  const units = a.brain.legs.mn
  for (let j = 0; j < units.length; j++) {
    const v = units[j] / 60
    if (v > 0.02) emit(native.groups.legMN[j], v, false, true)
  }
}
export function flightReadout(a) {
  const b = a.brain,
    f = b.environment.flight
  return [
    mean(f.oct),
    Math.max(...f.oct),
    f.maintenance ? mean(f.maintenance.pam) : 0,
    mean(f.drive),
    mean(f.upper),
    mean(f.lower),
    mean(b.wings.jump),
    a.body.stroke,
    a.mech.foot,
    ...b.legs.impulse,
    a.thorax.air?.total ?? a.stats.flights,
    Math.max(...b.wings.gf),
    Math.max(...b.wings.long),
    mean(b.wings.moon),
    mean(b.wings.drive),
    mean(a.thirstCandidate.wingPower.relay),
    a.thorax.pulses ?? 0,
    a.body.frequency ?? 0,
    a.thorax.force,

  ]
}
