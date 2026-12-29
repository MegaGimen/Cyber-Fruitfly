import { relayInput, relayReserve, recordRelayRelease } from './relay_feedback.mjs'
import { plpState, beginPair, plpInput, integratePair, publishPair } from './plp_pair.mjs'
import plpTable from './plp_pair.json' with {type:'json'}
const launchCell=plpTable.sites[0][0]
import { addFrontal } from './frontal_vision.mjs'
import { makeBank, integrateRelease, filterReleases } from './release_bank.mjs'
import motorData from './engagement.json' with { type: 'json' }
// Female, rival, food, moving contrast and self-generated inputs are
// represented only by their sensory or local neural activity here.
// One state per previously missing MaleCNS relay.
import db from './court_inputs.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
const { P, vec, groups, cells } = projectors(db)
const { max, tanh, expm1 } = Math
const target = ['pc', 'engage', 'pip', 'pmp']
const pre = Object.keys(groups).filter((k) => k !== 'middle')
const remap = Object.keys(db.maps)
const blank = (keys) => Object.fromEntries(keys.map((k) => [k, vec(k)]))
const receiver = [...target, 'middle']
const input = blank(receiver)
const catalog = Object.fromEntries(receiver.map((k) => [k, groups[k].map((i) => cells[i])]))
for (const [key, edge] of Object.entries(db.edges)) {
  const v = input[key.split('>')[1]]
  for (let i = 0; i < edge.length; i += 3) v[edge[i]] += edge[i + 2]
}
const denom = blank(receiver)
for (const k of receiver) {
  const byType = new Map()
  for (const [i, cell] of catalog[k].entries()) {
    const t = cell[1],
      r = byType.get(t) ?? [0, 0]
    r[0] += input[k][i]
    r[1]++
    byType.set(t, r)
  }
  for (const [i, cell] of catalog[k].entries()) {
    const [load, count] = byType.get(cell[1])
    denom[k][i] = max(1, load / count)
  }
}
const alpha = -expm1(-0.01 / 0.035)
export const intermediates = groups.middle
export function attachConvergence(t) {
  const z = t.court
  z.convergence ??= {
    spikes: makeBank(groups.middle.length),
    reserve: relayReserve(),
    plp: plpState(),
    membrane: vec('middle'),
    u: vec('middle'),
    mapped: blank(remap),
    output: blank(target),
    steps: 0,
  }
}
export function readCourtPool(a, k) {
  const t = a.thirstCandidate,
    z = t.court,
    r = a.reproductive,
    b = a.brain
  switch (k) {
    case 'engage':
      return r.engagement.engage
    case 'an':
      return r.engagement.an
    case 'pip':
    case 'pmp':
    case 'dpr':
    case 'tn':
    case 'vpr':
      return r.song[k]
    case 'touchIN':
    case 'mdn':
      return b.legs[k]
    case 'head':
      return t.circuit.v
    case 'launch':
      return t.launch.rate
    case 'power':
      return t.wingPower.relay
    case 'aotu':
      return b.v
    case 'loom':
      return b.wings.expanding
    default:
      return z[k] ?? b.wings[k]
  }
}
export function converge(a, cut, ids) {
  const d = a.thirstCandidate.court.convergence
  const u = d.u.fill(0),
    v = d.membrane
  beginPair(d,cut)
  addFrontal(a.thirstCandidate.court.front, 'middle', u)
  for (const k of pre) {
    if (!P[k + '>middle'] || cut['courtFrom_' + k]) continue
    let x = readCourtPool(a, k)
    if (db.maps[k]) {
      const t = d.mapped[k],
        at = db.maps[k]
      for (let j = 0; j < at.length; j++) t[j] = x[at[j]]
      x = t
    }
    if (x?.length !== groups[k].length) throw Error('Misregistered input ' + k)
    // The sign of new glutamatergic contacts is not established. Retain
    // the prediction, and provide a separate terminal-sign intervention.
    const sign=k === 'vab' && cut.vabPositiveIN ? -1 : 1
    P[k + '>middle'](x, u, sign)
    plpInput(d.plp,k,x,sign)
  }
  integratePair(a,d,cut,ids)
  relayInput(v,u,cut,ids,d.reserve)
  for (let i = 0; i < v.length; i++) {
    const cell = catalog.middle[i]
    const off = cut.courtRelays || ids?.has(cell[0]) || cut[cell[1]]
    if (cut.gradedIntermediates) {
      const current = u[i] / denom.middle[i]
      v[i] = off ? 0 : v[i] + alpha * (max(0, tanh(current)) - v[i])
    } else {
      const rate = motorData.reference.referenceHz
      integrateRelease(d.spikes, i, u[i], rate, off)
      v[i] = off ? 0 : filterReleases(d.spikes, i, v[i], 0.035, rate)
    }
  }
  if(!cut.gradedIntermediates)recordRelayRelease(d.reserve,d.spikes,cut)
  for (const k of target) {
    const dest = d.output[k].fill(0)
    if (cut['courtTo_' + k]) continue
    P['middle>' + k](v, dest)
    if(k==='engage')publishPair(d.plp,dest,cut)
    addFrontal(a.thirstCandidate.court.front, k, dest)
  }
  d.steps++
  return d.output
}
export function convergenceCurrent(key, i, current) {
  // Relative contact loading on the new afferents, analogous to the
  // earlier recurrent projections. No post-lesion renormalisation.
  return current[i] / denom[key][i]
}
export function projectionDots(z, emit) {
  if(z.convergence.plp.enabled && z.convergence.plp.rate>.02)emit(launchCell,z.convergence.plp.rate,false,false)
  const v = z.convergence.membrane
  for (let j = 0; j < v.length; j++) if (v[j] > 0.02) emit(groups.middle[j], v[j], false, false)
}
