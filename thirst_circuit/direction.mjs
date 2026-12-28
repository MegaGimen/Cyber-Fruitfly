import {excludedFemale, femaleDescending} from './female_link.mjs'
// Chemical, visual, learned and internal signals converge before the
// shared descending membrane transfer. The caller never supplies an
// object identity, target coordinate, desired direction or chosen task.
import { bindAntennae, unbindAntennae } from './antennae.mjs'
import db from './direction.json' with { type: 'json' }
import graph from './circuit.json' with { type: 'json' }
import tactile from '../motor/projections.json' with { type: 'json' }
import launch from './recruitment.json' with { type: 'json' }
import mushroom from '../learning/mushroom.json' with { type: 'json' }
import dm5 from '../motor/dm5.json' with { type: 'json' }
import { project as P, leg, clip } from '../motor/connect.mjs'
const { tanh, max, min, expm1, abs } = Math
const { core, groups, cells, local, layer1 } = db
const nodes = graph.unified.nodes
const slot = (key) => new Float64Array(groups[key].length)
const vec = (n) => new Float64Array(n)
const endpoints = Object.keys(core)
const buffers = () =>
  Object.fromEntries(
    Object.keys(groups)
      .filter((k) => k !== 'kc')
      .map((k) => [k, slot(k)]),
  )
const state = () => ({
  rate: buffers(),
  current: buffers(),
  kcDrive: slot('MBON32'),
  synapses: vec(nodes.length),
})
export const uniqueDirectionCell = (k) => !taken.has(k)
const taken = new Set(db.launch.map((a) => a[2]))
const skip = new Set(db.skip.map(([key, i]) => key + '/' + i))
export const ownedDirectionEdge = (key, i) => skip.has(key + '/' + i)
const label = (key, j) => cells[key][j][1]
const blocked = (key, j, cut, ids) => cut[label(key, j)] || ids?.has(cells[key][j][0])
const dm5Weights = dm5.w.map((r) => {
  let left = 0,
    right = 0
  for (let j = 0; j < r.length; j++) {
    const t = dm5.side[j]
    left += r[j] * (t === null ? 0.5 : 1 - t)
    right += r[j] * (t === null ? 0.5 : t)
  }
  return [left, right]
})
const dm5Scale = max(...dm5Weights.map(([l, r]) => l + r))
const receivers = Object.fromEntries([...endpoints, ...local, 'lh'].map((key) => [key, []]))
const totals = new Map()
const cardinal = new Map()
for (const key of Object.keys(receivers)) {
  for (const entry of cells[key]) {
    const t = entry[1]
    cardinal.set(t, (cardinal.get(t) ?? 0) + 1)
  }
}
function proj(flat, info) {
  const n = flat.length / 3
  const pre = new Uint16Array(n),
    post = new Uint16Array(n),
    weights = vec(n)
  for (let i = 0; i < n; i++) {
    pre[i] = flat[3 * i]
    post[i] = flat[3 * i + 1]
    weights[i] = flat[3 * i + 2] * (info?.[pre[i]][3] ?? 1)
  }
  return (a, b, scale = 1) => {
    for (let j = 0; j < n; j++) b[post[j]] += a[pre[j]] * weights[j] * scale
  }
}
for (const [name, flat] of Object.entries(db.edges)) {
  const [src, dst] = name.split('>')
  for (let j = 0; j < flat.length; j += 3) {
    const t = label(dst, flat[j + 1])
    totals.set(t, (totals.get(t) ?? 0) + flat[j + 2])
  }
  receivers[dst].push([src, proj(flat, cells[src])])
}
const norm = Object.fromEntries(
  [...local, 'lh'].map((key) => [key, cells[key].map(([, t]) => max(1, (totals.get(t) ?? 0) / cardinal.get(t)))]),
)
const coreIndex = new Map(nodes.map((v, j) => [v.idx, j]))
const contactIndex = tactile.groups.touchIN
const wingContacts = tactile.groups.saccade.flatMap((k,j)=>{
 const i=contactIndex.indexOf(k)
 return i<0?[]:[[i,j]]
})
const contactShared = contactIndex.flatMap((i, j) => (coreIndex.has(i) ? [[j, coreIndex.get(i)]] : []))
const walkSlots = tactile.groups.walkDN.map((i) => coreIndex.get(i))
const tactileSkip = contactIndex.flatMap((i, j) =>
  db.touch.some(([, , k]) => j === k) || coreIndex.has(i) ? [j] : [],
)
// Many touch interneurons are also sensory or steering relays. Their
// activity at the bilateral mean belongs in the reference projection.
// All contacts to their real membranes remain intact.
const commonContact = launch.touch.filter(([j]) => !tactileSkip.includes(j))
const slotSet = new Set(commonContact.map(([j, i]) => i))
const contactLh = []
for (let j = 0, e = launch.edges['lh>relay']; j < e.length; j += 4) {
  const [pre, post, raw, den] = e.slice(j, j + 4)
  if (slotSet.has(post) && !ownedDirectionEdge('lh>relay', j / 4))
    contactLh.push([pre, post, (raw * launch.inputs.lh[pre]) / den])
}
const ratesForApl = mushroom.ka.map((row) => [row, row.reduce((s, [i, w]) => s + abs(w), 0)])
const slowPre = proj(db.slow.pre, cells.DNa01),
  slowMotor = proj(db.slow.legMN, cells.DNa01)
const routeKeys = [...layer1, 'lh', ...local.filter((k) => !layer1.includes(k)), ...endpoints]
const olAlpha = -expm1(-0.01 / 0.022),
  tau = -expm1(-0.01 / 0.025)
export function bindDirection(a) {
  const t = a.thirstCandidate,
    c = t.circuit
  if (!t.direction) {
    t.direction = {
      real: state(),
      reference: state(),
      shared: buffers(),
      touch: vec(4),
      contact: vec(contactIndex.length),
      afferentBias: vec(launch.local.length),
      touchNeutral: vec(contactIndex.length),
      neutral: vec(4),
      generation: -1,
      lastRead: false,
      memoryMask: '',
      raw: vec(6),
      rate: vec(6),
      slow: vec(2),
      heading: 0,
    }
  }
  bindAntennae(a.memory)
  c.directionDrive = t.direction.real.synapses
  c.directionReference = t.direction.reference.synapses
  a.brain.legs.steerDrive = steer.bind(a.brain.legs, a)
}
export function unbindDirection(a) {
  unbindAntennae(a.memory)
  delete a.brain.legs.steerDrive
}
export function shareDirection(a, q, u, cut, ids) {
  const x = a.thirstCandidate.direction
  const correction = x.afferentBias.fill(0)
  if (!cut.orientationIN)
    for (const [i, k, w] of contactLh) correction[k] += w * (x.reference.rate.lh[i] - x.real.rate.lh[i])
  for (const [j, k] of commonContact) {
    const r = x.touchNeutral
    const [id, type] = launch.ids[k]
    const scalar = u[k] + correction[k] - q.contact[k]
    r[j] = (!a.thirstCandidate.court && excludedFemale(k)) || cut[type] || ids?.has(id) ? 0 : r[j] + 0.33 * (max(0, tanh(scalar)) - r[j])
  }
  for (const [name, j, k] of db.launch) {
    x.shared[name][j] = u[k]
    q.rate[k] = x.real.rate[name][j]
  }
}
export function shareContact(a, d) {
  const l = a.brain.legs,
    v = l.touchIN
  const z = a.thirstCandidate.direction.real.rate
  for (const [name, j, i] of db.touch) {
    d[i] += z[name][j] - v[i]
    v[i] = z[name][j]
  }
  const c = a.thirstCandidate.circuit
  for (const [i, k] of contactShared) {
    d[i] += c.v[k] - v[i]
    v[i] = c.v[k]
  }
}
// Normalize synaptic conductance by type, identical for both sides. No
// sign is assigned on the basis of approach or avoidance. APL is driven
// by the same KCs that supply the individual MBON synapses.
// The antennae provide a new KC sample at their own cadence. A lesion
// elsewhere in the animal must not turn the MBON readout into a different
// integrator. Cache only by masks that can change this read, including
// their removal, even when the caller mutates a Set in place.
const memoryAddresses = new Set([...mushroom.ids.kc, ...cells.learnt.map(c=>c[0]), ...cells.apl.map(c=>c[0])])
const memoryTypes = [...new Set([...cells.learnt, ...cells.apl].map(c=>c[1]))]
function memoryMask(cut, ids) {
  let key = cut.KCtoMBON32 ? 'K' : ''
  for (const type of memoryTypes) if(cut[type]) key += '/' + type
  if (ids?.size) {
    const local = []
    for (const id of ids) if (memoryAddresses.has(id)) local.push(id)
    if(local.length) key += ':' + local.sort((a,b)=>a-b).join(',')
  }
  return key
}
function memoryInput(x, kc, mb, cut, ids) {
  const y = x.rate.learnt
  if (!kc || cut.smell || cut.read || cut.MB) {
    y.fill(0)
    x.rate.apl.fill(0)
    x.kcDrive.fill(0)
    return
  }
  const blockedKC = ids ? kc.slice() : kc
  if (ids) for (let i = 0; i < kc.length; i++) if (ids.has(mushroom.ids.kc[i])) blockedKC[i] = 0
  y.set(mb.read(blockedKC, cut).y)
  for (let j = 0; j < y.length; j++) if (blocked('learnt', j, cut, ids)) y[j] = 0
  for (let i = 0; i < ratesForApl.length; i++) {
    const [row, total] = ratesForApl[i]
    let sum = 0
    for (let j = 0; j < row.length; j++) sum += blockedKC[row[j][0]] * row[j][1]
    x.rate.apl[i] = blocked('apl', i, cut, ids) ? 0 : sum / total
  }
  x.kcDrive.fill(0)
  if (!cut.KCtoMBON32) for (const [k, add] of receivers.MBON32) if (k === 'kc') add(blockedKC, x.kcDrive)
}
function sensory(x, b, mean, cut, ids) {
  const r = x.rate
  const olf = (b.senseL + b.senseR) * 0.5
  for (let j = 0; j < 2; j++)
    r.dm1[j] = cut.smell || cut.DM1 || blocked('dm1', j, cut, ids) ? 0 : mean ? olf : j === 0 ? b.senseL : b.senseR
  let A = b.dm5?.left ?? 0,
    B = b.dm5?.right ?? 0
  if (mean) A = B = 0.5 * (A + B)
  for (let j = 0; j < r.dm5.length; j++) {
    const [l, h] = dm5Weights[j]
    r.dm5[j] =
      cut.DM5 || cut.smell || cut.localDM5 || blocked('dm5', j, cut, ids) ? 0 : tanh((l * A + h * B) / dm5Scale)
  }
  for (let j = 0; j < 4; j++)
    r.visual[j] =
      cut.blind || cut.track || blocked('visual', j, cut, ids) ? 0 : mean ? (b.v[j] + b.v[j ^ 1]) * 0.5 : b.v[j]
}
function run(a, x, mean, cut, ids) {
  const t = a.thirstCandidate,
    c = t.circuit,
    b = a.brain
  const d = t.direction,
    r = x.rate
  sensory(x, b, mean, cut, ids)
  for (const dst of routeKeys) {
    const cur = x.current[dst].fill(0)
    const y = r[dst]
    if (dst === 'MBON32') cur.set(x.kcDrive)
    for (const [src, add] of receivers[dst]) {
      if (src === 'kc') continue
      if (cut.MBON32outputs && src === 'MBON32') continue
      if (cut.LHoutputs && src === 'lh' && dst !== 'lh') continue
      if (cut.ocularRelay && src === 'visual') continue
      if (cut.directMBON && src === 'MBON32' && core[dst]) continue
      if (cut.learnedPath && src === 'learnt') continue
      if (cut.lalOutput && src.startsWith('LAL') && core[dst]) continue
      add(r[src], cur)
    }
    const coreSlots = core[dst]
    if (coreSlots) {
      for (let j = 0; j < cur.length; j++) x.synapses[coreSlots[j]] = cur[j]
      continue
    }
    const tonic = dst === 'MBON32' || dst.startsWith('LAL') ? 0.22 : 0
    for (let j = 0; j < cur.length; j++) {
      const silence = blocked(dst, j, cut, ids) || (dst === 'lh' && (j < 8 ? cut.olfA : cut.olfB))
      const input = cur[j] / norm[dst][j] + d.shared[dst][j] + tonic
      y[j] = silence ? 0 : y[j] + (dst === 'lh' ? olAlpha : tau) * (max(0, tanh(input)) - y[j])
    }
  }
  // Four measured touch projections. A receiver already represented in
  // the shared graph is suppressed here only when the same edge is present.
  for (let j = 0; j < 4; j++) x.synapses[walkSlots[j]] += mean ? d.neutral[j] : d.touch[j]
  // Use each PFL3 neuron's own descending footprint. The old scalar
  // random steering signal is neither consumed nor reconstructed.
  const drift = b.tonicNoise?.dn
  if (drift && !cut.fluctuation && !cut.PFL3) {
    const m = [c.dna03L, c.dna03R, c.dna02L, c.dna02R]
    for (let j = 0; j < 4; j++) x.synapses[m[j]] += mean ? 0.5 * (drift[j] + drift[j ^ 1]) : drift[j]
  }
}
export function integrateDirection(a, cut) {
  const b = a.brain,
    t = a.thirstCandidate,
    d = t.direction,
    l = b.legs,
    c = t.circuit
  const ids = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
  const m = a.memory,
    ant = m?.antennae,
    active = !(cut.smell || cut.read || cut.MB)
  const mask = memoryMask(cut, ids)
  if (ant && (d.generation !== ant.generation || active !== d.lastRead || mask !== d.memoryMask)) {
    d.memoryMask = mask
    d.generation = ant.generation
    d.lastRead = active
    memoryInput(d.real, m.kc, m.mb, cut, ids)
    memoryInput(d.reference, ant.common, m.mb, cut, ids)
  }
  for (const [k, j, i] of db.touch) if (k !== 'visual') d.shared[k][j] = cut.touchIN ? 0 : l.touchCurrent[i]
  const touch = d.touch.fill(0)
  d.contact.set(l.touchIN)
  // DNa15 is shared with the wing steering preparation. Read the last
  // common membrane before this interval's wing/leg convergence.
  for (const [i,j] of wingContacts) d.contact[i]=b.wings.saccade[j]
  for (const [j, k] of launch.touch) d.contact[j] = t.launch.rate[k]
  for (const j of tactileSkip) d.contact[j] = 0
  d.neutral.fill(0)
  if (!cut.touchIN) {
    P['touchIN>walkDN'](d.contact, touch)
    P['touchIN>walkDN'](d.touchNeutral, d.neutral)
  }
  if (!cut.TLA) P['tla>walkDN'](l.tla, touch)
  if (!cut.MDN) P['mdn>walkDN'](l.mdn, touch)
  run(a, d.real, false, cut, ids)
  // The pre-existing visual positive control is a small current on
  // the shared cell, never an additive motor command.
  if (t.opts?.visualPosControl) d.real.synapses[c.dna02L] += 1e-4
  run(a, d.reference, true, cut, ids)
  femaleDescending(a,d,cut)
  b.wings.lh.set(d.real.rate.lh)
  for (let j = 0; j < 4; j++) b.v[j] = d.real.rate.visual[j]
  for (const [key, j, k] of db.launch) t.launch.rate[k] = d.real.rate[key][j]
}
export function descending(a, cut) {
  const b = a.brain,
    t = a.thirstCandidate,
    d = t.direction,
    c = t.circuit
  const dn02 = c.dna02,
    dn03 = c.dna03
  b.v[4] = dn03[0]
  b.v[5] = dn03[1]
  b.v[6] = dn02[0]
  b.v[7] = dn02[1]
  // DNa02 and DNa01 rates already include every convergent current.
  // A single relaxer from the old 28 ms neuromuscular model. The muscle
  // asymmetry is carried by actual premotor projection fingerprints.
  const angle = c.dna02Turn,
    slow = c.dna01Turn
  const extra = c.v[c.dng13L] - c.vMean[c.dng13L] - (c.v[c.dng13R] - c.vMean[c.dng13R])
  const far = cut.DNg13 || cut.disconnect ? 0 : tanh(22 * extra)
  const commands = [angle, slow, far]
  const alpha = -expm1(-0.01 / 0.028)
  for (let i = 0; i < 6; i++) {
    const active = commands[i >> 1] * (i % 2 ? -1 : 1)
    d.raw[i] = max(0, active)
    d.rate[i] += alpha * (d.raw[i] - d.rate[i])
  }
  b.turnL = d.rate[0] + d.rate[2]
  b.turnR = d.rate[1] + d.rate[3]
  b.steer = tanh(b.turnL - b.turnR)
  d.heading = b.steer
}
function steer(a, unusedL, unusedR, cut) {
  const r = a.thirstCandidate.direction,
    l = this
  const wake = a.stimulus.wake ?? 1
  for (let k = 0; k < 2; k++) {
    const v = l.steer.fill(0)
    v[k * 2] = wake * r.rate[4 * k]
    v[k * 2 + 1] = wake * r.rate[4 * k + 1]
    const out = k ? l.long : l.short
    const mn = k ? l.outer : l.inner
    P['walkDN>pre'](v, l.pIn.fill(0), 0.005)
    if (k === 0) {
      r.slow[0] = wake * r.rate[2]
      r.slow[1] = wake * r.rate[3]
      slowPre(r.slow, l.pIn, 0.005)
    }
    for (let i = 0; i < l.pIn.length; i++) l.pIn[i] = tanh(l.pIn[i])
    P['pre>legMN'](l.pIn, mn.fill(0))
    P['walkDN>legMN'](v, mn)
    if (k === 0) slowMotor(r.slow, mn)
    out.fill(0)
    for (let i = 0; i < mn.length; i++) out[leg.legMN[i]] -= mn[i]
  }
  for (let j = 0; j < 6; j++)
    l.stride[j] = clip(1 - 0.67 * tanh(l.short[j] / 820) + 0.24 * tanh(l.long[j] / 440), 0.23, 1.5)
}
