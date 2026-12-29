import { hingeContribution } from './axillary_live.mjs'
import { priorWingSet, addReceptorCounts, wingProjection } from './wing_afferents.mjs'
// Mechanosensory projections are sampled on the same interval as the
// existing wing currents. This module has no access to height, collisions,
// a flight label or the time of a trial.
import model from './landing_inputs.json' with { type: 'json' }
import wing from './wing_power.json' with { type: 'json' }
import grooming from './maintenance.json' with { type: 'json' }
import init from '../motor/initiation.json' with { type: 'json' }
import thorax from '../motor/projections.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
const { groups, cells, P, vec } = projectors(model)
const { max, tanh } = Math
for (const [key, pool] of Object.entries(groups)) {
  if (key === 'local') continue
  const ref =
    key === 'vpre'
      ? grooming.groups.vpre
      : key === 'inhibit'
        ? init.groups.inhibit
        : (wing.groups[key] ?? thorax.groups[key])
  if (ref?.length !== pool.length || pool.some((u, k) => ref[k] !== u))
    throw Error('Incorrect projection owner: ' + key)
}
const presynaptic = new Set(model.fore)
export const sharedFlightCell = (j) => presynaptic.has(j)
export function blockFlightCells(key, activity, cut, ids) {
  const pool = groups[key]
  for (let j = 0; j < activity.length; j++) {
    const cell = cells[pool[j]]
    if (cut[cell[1]] || ids?.has(cell[0])) activity[j] = 0
  }
}
const targets = ['local', 'vpre', 'relay', 'raise', 'ifm', 'tect', 'restrict', 'wingsIN', 'inhibit']
const vectors = () => Object.fromEntries(targets.map((k) => [k, vec(k)]))
const counts = vectors()
const rows = Object.entries(model.edges).map(([k, e]) => {
  const [pre, post] = k.split('>')
  for (let i = 0; i < e.length; i += 3) counts[post][e[i]] += e[i + 2]
  return [pre, post, P[k]]
})
// All members of a new type share the same nominal input load, as do
// their homologues in the previous wing network. No cut rescales a row.
const types = (key, j) => cells[groups[key][j]]
const fore = model.fore
const local = groups.local.map((_, j) => j)
const hidden = [
  ['local', local],
  ['vpre', fore],
]
function normalize(){
  const population = new Map()
  for (const [key, list] of hidden)
    for (const j of list) {
      const type = types(key, j)[1]
      const p = population.get(type) ?? [0, 0]
      p[0] += counts[key][j]
      p[1]++
      population.set(type, p)
    }
  const scale = { local: vec('local'), vpre: vec('vpre') }
  for (const [key, list] of hidden)
    for (const j of list) {
      const [load, n] = population.get(types(key, j)[1])
      scale[key][j] = max(1, load / n)
    }
  return scale
}
const oldScale=normalize()
addReceptorCounts(counts,['local','vpre','wingsIN'])
const fullScale=normalize()
export function includeInputLoad(incoming) {
  for (const key of ['raise', 'relay', 'ifm']) {
    const v = incoming[key]
    for (let j = 0; j < v.length; j++) v[j] += counts[key][j]
  }
}
export function feedbackState() {
  return { cells: vec('local'), u: vectors(), steps: 0 }
}
export function feedbackStep(t, f, flight, clean, cut, ids) {
  const q = t.wingPower,
    m = t.circuit.maintenance,
    extra = q.feedback
  const out = extra.u
  const scale=priorWingSet(cut)?oldScale:fullScale
  for (const k of targets) out[k].fill(0)
  const src = {
    local: extra.cells,
    vpre: m.vpre,
    contact: q.contact,
    wingCS: q.wingCS,
    relay: q.relay,
    start: flight.drive,
    inhibit: flight.inhibit,
  }
  if (!cut.landingConnections)
    for (const [from, to, forward] of rows) {
      if (
        (cut.moonAxons && from === 'moon') ||
        (cut.landingAxons && from === 'land') ||
        (cut.powerRelay && from === 'relay')
      )
        continue
      if (
        cut.localRecurrence &&
        ['local', 'vpre', 'relay'].includes(from) &&
        ['local', 'vpre', 'relay'].includes(to)
      )
        continue
      forward(src[from] ?? f[from], out[to])
    }
  if(!cut.landingConnections && !cut.airFeedback)
    for(const key of ['local','vpre','wingsIN'])wingProjection(q.wingTerminals,key,out[key],cut)
  for (const [k, slots] of hidden) {
    const x = src[k]
    for (let h = 0; h < slots.length; h++) {
      const j = slots[h],
        meta = types(k, j)
      const off =
        ids?.has(meta[0]) ||
        cut[meta[1]] ||
        (cut.landingHidden && k === 'local') ||
        (cut.hemi13 && meta[1].startsWith('IN13'))
      const central = k === 'vpre' && clean?.active ? m.sum.vpre[j] : 0
      const base=central + out[k][j] / scale[k][j]
      const amplitude = max(0, tanh(k==='local'?hingeContribution(q.hinge,j,base):base))
      const step = k === 'local' ? 0.4 : 0.49
      x[j] = off ? 0 : x[j] + step * (amplitude - x[j])
    }
  }
  extra.steps++
}
export function addFeedback(feedback, key, output, factor = 1) {
  const v = feedback.u[key]
  for (let i = 0; i < v.length; i++) output[i] += v[i] * factor
}
export function landingDots(a, emit) {
  const q = a.thirstCandidate?.wingPower?.feedback
  if (!q) return
  for (let i = 0; i < q.cells.length; i++) if (q.cells[i] > 0.02) emit(groups.local[i], q.cells[i], false, false)
}

// Source silencing must precede the first read, including feedback that
// uses the previous interval and the PSI collateral projector. Filtering
// only at integration left one sample of activity after a type cut.
export function maskPreviousFlightInputs(state,cut,ids){
  if(!state?.feedback?.cells)return
  if(!ids&&!Object.keys(cut).length)return
  if(cut.landingHidden)state.feedback.cells.fill(0)
  else blockFlightCells('local',state.feedback.cells,cut,ids)
  if(cut.powerRelay)state.relay.fill(0)
  else if(state.relay)blockFlightCells('relay',state.relay,cut,ids)
}
