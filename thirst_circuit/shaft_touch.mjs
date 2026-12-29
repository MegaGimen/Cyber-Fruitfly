// Same fixed rank assignment and published surface map as bristle/pores.
// This file imports only marker geometry and the existing local projections.
import { Whiskers, labels } from '../bristle/tips.mjs'
import rates from '../bristle/rates.json' with { type: 'json' }
import m from '../motor/oral.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
const { P } = projectors(m)
const ids = m.groups.bristle
const side = ids.map((i) => m.cells[i][2] - 1)
const { min, max, imul, tanh } = Math
const upper = rates.at(-1)[0]
function permute(i, k) {
  let x = (i ^ k) >>> 0
  x = imul(x ^ (x >>> 16), 0x7feb352d)
  x = imul(x ^ (x >>> 15), 0x846ca68b)
  return (x ^ (x >>> 16)) >>> 0
}
export function sites(map = 0) {
  const key = permute(map, 0x611f230)
  const slot = new Uint8Array(ids.length)
  for (let k = 0; k < 2; k++) {
    const cells = ids.map((_, i) => i).filter((i) => side[i] === k)
    cells.sort((a, b) => permute(ids[a], key) - permute(ids[b], key))
    const tips = labels
      .map((_, i) => i + 31 * k)
      .sort((a, b) => permute(a, key ^ 0x68bc21eb) - permute(b, key ^ 0x68bc21eb))
    for (let j = 0; j < cells.length; j++) slot[cells[j]] = tips[j]
  }
  if (new Set(slot).size !== ids.length || slot.some((v, i) => Math.floor(v / 31) !== side[i]))
    throw Error('Labellar shaft assignment')
  return slot
}
export function responseAt(bend) {
  if (!Number.isFinite(bend) || bend < 0) throw Error('Invalid labellar displacement')
  if (bend >= upper) return rates.at(-1)[1]
  let x = 0,
    y = 0
  for (const [u, v] of rates) {
    if (bend <= u) return y + ((v - y) * (bend - x)) / (u - x)
    x = u
    y = v
  }
}
const fields = new WeakMap()
function instrument(q, cut) {
  const frame = cut.shaftAxis ? 'axis' : 'direct'
  const deg = cut.shaft30 ? 30 : cut.shaft60 ? 60 : 0
  const I = cut.shaftLong ? 'long' : cut.shaftOmit ? 'omit' : 'short'
  const map = cut.shaftMap1 ? 1 : cut.shaftMap2 ? 2 : cut.shaftMap3 ? 3 : 0
  const known = fields.get(q)
  if (
    known &&
    known.map === map &&
    known.tips.deg === deg &&
    known.tips.I === I &&
    known.tips.frame === frame
  )
    return known
  const rec = { map, tips: new Whiskers({ frame, deg, I }), slot: sites(map) }
  fields.set(q, rec)
  return rec
}
export function newShaftBank() {
  return {
    active: 0,
    high: 0,
    frames: 0,
    at: -1,
    current: new Float64Array(ids.length),
    depth: new Float64Array(ids.length),
    hz: new Float64Array(ids.length),
  }
}
export function sampleShafts(w, a, o, cut) {
  if (!o?.bristle || !a?.jaw) return
  const c = a.thirstCandidate?.circuit
  const state = c?.shafts
  if (!state || state.at === w.ms) return
  state.at = w.ms
  state.frames++
  if (cut.bundleBristles) return
  const jaw = a.jaw,
    sample = jaw.last
  if (sample && sample.at !== w.ms - 10) throw Error('Outdated labellar geometry')
  const peer = cut.peerBristles ? null : a.reproductive?.engagement?.terminal?.lipHits
  const quiet = cut.labellarTouch || cut.BM_Taste
  if (
    !state.active &&
    !sample &&
    !peer?.[0] &&
    !peer?.[1] &&
    state.current.every((v) => v === 0) &&
    o.bristle.every((v) => v === 0)
  )
    return
  const atlas = sample && !quiet ? instrument(state, cut) : null
  // The contact sampler already placed the mesh at the pre-movement pose.
  // Its joint transforms are only read, not changed, by the shaft probe.
  if (atlas) atlas.tips.sample(jaw.rig, w.food)
  state.active = state.high = 0
  let changed = false
  for (let i = 0; i < ids.length; i++) {
    const delta = atlas ? atlas.tips.depth[atlas.slot[i]] : 0
    const hz = delta > 0 ? responseAt(delta) : 0
    if (hz) state.active++
    if (delta > upper) state.high++
    state.depth[i] = delta
    state.hz[i] = hz
    // Keep the original mechanosensory normalization (unit at the last
    // measured point) and rise and fall coefficients of OralFeedback.
    const drive = quiet ? 0 : max(hz / rates.at(-1)[1], peer?.[side[i]] ?? 0)
    const old = state.current[i]
    const now = old + (drive > old ? 0.68 : 0.27) * (drive - old)
    state.current[i] = now
    if (o.bristle[i] !== now) changed = true
    o.bristle[i] = now
  }
  if (!changed) return
  P['bristle>spread'](o.bristle, o.spread.fill(0), 1 / 12)
  P['bristle>fill'](o.bristle, o.fill.fill(0), 1 / 54)
  P['pharynx>fill'](o.pharynx, o.fill, 1 / 55)
  o.dilation = o.fill.reduce((s, x) => s + tanh(x), 0) / o.fill.length
}
