import {motifIds} from './oral_motifs.mjs'
import { peptideCells } from './sulfakinin.mjs'
import { useCourtEvents } from './court_events.mjs'
import { restraintIds } from './restraint.mjs'
import { returnIDs } from './oral_returns.mjs'
import { PeerCord } from './peer_cord.mjs'
import { tasteFeedbackCells } from './taste_feedback.mjs'
import { frontalCells, addFrontal, frontalDots } from './frontal_vision.mjs'
import {attachConvergence,intermediates,converge,convergenceCurrent,projectionDots}from './court_projection.mjs'
import { addLaunchToCourt } from './launch_court.mjs'
import { displayLocal, attachDisplay, displayDots } from './display.mjs'
// MaleCNS v1.0 local courtship circuit. Inputs are LC10a receptive fields,
// upstream spike trains, ascending feedback and the fly's own physiology.
// No sex of a target, distances, chosen action, task or elapsed-bout timer.
import { bindWing, wingLocal, stepWing, showWing } from './wing_song.mjs'
import { terminalCells } from './engagement.mjs'
import social from './social.json' with { type: 'json' }
import wings from '../motor/periphery.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import { clip, mean } from '../motor/connect.mjs'

const { exp, expm1, tanh, max } = Math
const { groups, cells, views } = social
const { P, vec } = projectors(social)
const lobes = ['dc1', 'lc1', 'aspK']
const lobeCut = { dc1: 'DC1', lc1: 'LC1', aspK: 'aspK' }
// Use the independent 50 Hz receptor assay at the room's 10-ms input
// resolution (results/unified/central/PHYSIOLOGY.md), not VA1v_adPN gain.
const daReferenceHz = social.pnScale.referenceHz
const contactHz = 26.75 // Ng et al. Fig. 7, 2 d Tm4c reference
// The glutamatergic afferent hypotheses in unified/contact-plan.md.
// Only flip negative currents in the named projection. Keep the actual
// signs intact in the alternative arm. No spike or contact counts change.
function terminal(key, types) {
  const edges = social.edges['tarsal>' + key]
  const syn = []
  for (let p = 0; p < edges.length; p += 3) {
    const j = edges[p + 1],
      cell = cells[groups.tarsal[j]]
    if (types.includes(cell[1]) && cell[3] < 0) syn.push([edges[p], j, -2 * edges[p + 2] * cell[3]])
  }
  return (input, target, raw) => {
    P['tarsal>' + key](input, target.fill(0))
    if (!raw) for (const [i, j, v] of syn) target[i] += v * input[j]
  }
}
const vabSensory = terminal('vab', ['LgLG5', 'LgLG8'])
const ppnSensory = terminal('ppn', ['LgLG1b'])
// Lee et al. 2003 vs Lee & O'Dowd 1999. Equal peak conductance is
// a hypothesis. Compare area-weighted IPSCs against equal-area currents.
const charge = (z, key) => (key === 'lc1' || key === 'aspK' || key === 'mal' ? z.inhArea : 1)
function olfactory(z, key, out, scale) {
  for (const pre of lobes) P[pre + '>' + key](z[pre], out, scale * charge(z, pre))
}
const anatomical = ['pc', 'relay', 'vab', 'mal', 'ppn', 'dc1', 'lc1', 'aspK', 'vis', 'an', 'engage', 'pip', 'pmp']
const replace = anatomical
  .flatMap((k) => groups[k])
  .concat(intermediates, peptideCells, motifIds, restraintIds, returnIDs, tasteFeedbackCells, frontalCells, displayLocal, terminalCells, wingLocal, ...['tn', 'dpr', 'vpr', 'hg'].map((k) => wings.groups[k]))
const make = (keys) => Object.fromEntries(keys.map((k) => [k, vec(k)]))
const norm = makeNorm()
function makeNorm() {
  const norm = Object.fromEntries(Object.keys(groups).map((k) => [k, vec(k)]))
  for (const [key, edges] of Object.entries(social.edges)) {
    const post = norm[key.split('>')[1]]
    for (let k = 0; k < edges.length; k += 3) post[edges[k]] += edges[k + 2]
  }
  return norm
}
// Recurrence is divided by the intact contact load at the postsynaptic
// cell. Salient afferents keep their measured/calibrated release scales.
function recurrent(z, key, target, edges) {
  const tmp = z.recurrent.subarray(0, target.length).fill(0)
  for (const [name, input] of edges) P[name + '>' + key](input, tmp, charge(z, name))
  for (let j = 0; j < tmp.length; j++) target[j] += tmp[j] / (2 * max(1, norm[key][j]))
}
const bodyMap = new Map(Object.entries(cells).map(([ix, [id]]) => [id, Number(ix)]))
const pcTypes = groups.pc.map((i) => cells[i][1])
const maturePC = pcTypes.map((t, i) => (t.startsWith('pC1_') ? i : -1)).filter((i) => i >= 0)
const ids = Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.map((i) => cells[i][0])]))
const blank = () => ({
  ...make(['pc', 'relay', 'vis', 'vab', 'mal', 'ppn', 'dc1', 'lc1', 'aspK', 'va', 'lc', 'tarsal', 'da']),
  work: make(['pc', 'relay', 'vis', 'vab', 'mal', 'ppn', 'dc1', 'lc1', 'aspK', 'pip', 'pmp', 'engage']),
  recurrent: vec('pc'),
  inhArea: 1,
  modulation: 1,
  active: 0,
  pcActivity: 0,
  songActivity: 0,
  engagement: 0,
})
function silence(key, k, blocked, cut) {
  return Boolean(blocked?.has(ids[key][k]) || cut[cells[groups[key][k]][1]])
}
function stepPool(key, z, I, gain, tau, cut, blocked, off = false, shunt = 1) {
  const delta = -expm1(-0.01 / tau)
  for (let k = 0; k < z.length; k++) {
    if (off || silence(key, k, blocked, cut)) z[k] = 0
    else z[k] += delta * (max(0, tanh((I[k] * shunt) / gain)) - z[k])
  }
}
function rates(key, r, n, ref, blocked, cut, off = false) {
  const alpha = -expm1(-0.01 / 0.055)
  for (let k = 0; k < r.length; k++) {
    const x = n?.spikes[groups[key][k]] ?? 0
    if (off || silence(key, k, blocked, cut)) r[k] = 0
    else r[k] += alpha * (x / (0.01 * ref) - r[k])
  }
}
const mapped = (target, source, index) => {
  for (let j = 0; j < target.length; j++) target[j] = source[index[j]]
}

// Slow population currents update synchronously on the 10-ms body clock.
// Pre-existing VA1v calibration is retained. Magnitudes are raw contact counts
// times presynaptic polarity. Divisors are estimated population conductances.
function extra(z, key, v, scale = 1) {
  const ext = z.afferent?.[key]
  if (ext) for (let j = 0; j < ext.length; j++) v[j] += scale * ext[j]
}
export function updateCourt(a, cut) {
  const b = a.brain,
    z = a.thirstCandidate.court
  if (!z) return
  const r = a.reproductive,
    w = r.song,
    an = r.engagement.an,
    I = z.work
  const blocked = cut.bodyIds ? new Set(cut.bodyIds) : null
  const n = a.rival.core
  const co = a.scentRelay
  // The new input also receives ordinary mechanical and optic flow
  // signals. A neighbouring body is not a prerequisite for integration.
  z.active = 1
  z.wing.beforeMotorWrite = true
  z.inhArea = cut.equalArea ? 1 : 5.4 / 2
  for (let i = 0; i < z.va.length; i++)
    z.va[i] = cut.pheromone || cut.Or47b || cut.smell || silence('va', i, blocked, cut) ? 0 : co.rates[i]
  for (let i = 0; i < z.lc.length; i++) z.lc[i] = cut.blind || silence('lc', i, blocked, cut) ? 0 : b.lc[i]
  rates('da', z.da, n, daReferenceHz, blocked, cut, cut.cVA || cut.Or67d || cut.smell)
  rates('tarsal', z.tarsal, n, contactHz, blocked, cut, cut.taste || cut.ppk23)
  P['lc>vis'](z.lc, I.vis.fill(0))
  extra(z, 'vis', I.vis, 85)
  addFrontal(z.front, 'vis', I.vis)
  stepPool('vis', z.vis, I.vis, 85, 0.025, cut, blocked)
  ppnSensory(z.tarsal, I.ppn, cut.predictedPpnSign || cut.predictedTasteSign)
  stepPool('ppn', z.ppn, I.ppn, 800, 0.035, cut, blocked, cut.PPN1)
  vabSensory(z.tarsal, I.vab, cut.predictedForelegSign || cut.predictedTasteSign)
  stepPool('vab', z.vab, I.vab, 700, 0.035, cut, blocked, cut.vAB3)
  // Glutamate sign is unresolved at these synapses. Functional excitatory
  // hypothesis for vAB3 recruitment, with the raw predicted-sign arm intact.
  const rawVab = cut.predictedVabSign || cut.predictedTasteSign
  const vabSign = rawVab || cut.predictedPcSign ? 1 : -1
  P['vab>mal'](z.vab, I.mal.fill(0), rawVab || cut.predictedMalSign ? 1 : -1)
  P['ppn>mal'](z.ppn, I.mal)
  olfactory(z, 'mal', I.mal, 1)
  extra(z, 'mal', I.mal, 120)
  stepPool('mal', z.mal, I.mal, 120, 0.035, cut, blocked, cut.mAL)
  // DC1 and LC1 both receive DA1_lPN axons, including silencing of
  // some pC1 targets by LC1. Recurrence uses previous-step activity.
  for (const key of lobes) {
    const drive = I[key].fill(0)
    // Only DC1 is covered by male-cell registration with cVA recordings.
    const scale = !cut.flatPN && (key === 'dc1' || cut.extrapolateDC1) ? social.pnScale.dc1 : 85
    P['da>' + key](z.da, drive, 1 / scale)
    P['vab>' + key](z.vab, drive, 1 / 120)
    P['mal>' + key](z.mal, drive, z.inhArea / 120)
    recurrent(z, key, drive, [
      ['pc', z.pc],
      ['dc1', z.dc1],
      ['lc1', z.lc1],
      ['aspK', z.aspK],
    ])
  }
  extra(z, 'aspK', I.aspK)
  for (const key of lobes) stepPool(key, z[key], I[key], 1, 0.035, cut, blocked, cut[lobeCut[key]])
  const extension=converge(a,cut,blocked)
  const current = I.pc.fill(0)
  for(let j=0;j<current.length;j++)current[j]+=convergenceCurrent('pc',j,extension.pc)
  extra(z, 'pc', current)
  P['va>pc'](z.va, current, 0.65 / 5)
  P['lc>pc'](z.lc, current, 1 / 85)
  P['da>pc'](z.da, current, 1 / 85)
  olfactory(z, 'pc', current, 1 / 130)
  P['mal>pc'](z.mal, current, z.inhArea / 120)
  P['vab>pc'](z.vab, current, vabSign / 38)
  P['ppn>pc'](z.ppn, current, 1 / 5)
  recurrent(
    z,
    'pc',
    current,
    cut.songAN
      ? [
          ['pc', z.pc],
          ['relay', z.relay],
        ]
      : [
          ['pc', z.pc],
          ['relay', z.relay],
          ['an', an],
        ],
  )
  const inhibition = a.maturation?.inhibition ?? 0
  const g = (1 + b.dopamine) / (1 + b.tyrR + a.h.satiety)
  const inputs = z.display?.output
  if (inputs) for (let i = 0; i < current.length; i++) current[i] += inputs.pc[i] / 130
  addLaunchToCourt(a, 'pc', current, cut, blocked)
  z.modulation = g * exp(-0.01 * (inhibition / 0.005 + r.filter.inhibition / 0.042))
  stepPool('pc', z.pc, current, 1, 0.055, cut, blocked, cut.P1, z.modulation)
  if (cut.pc16) for (const j of views.pc16) z.pc[j] = 0
  let sum = 0
  for (const j of maturePC) sum += z.pc[j]
  z.pcActivity = b.P1 = sum / maturePC.length
  mapped(r.song.pcSong, z.pc, views.pcSong)
  mapped(r.engagement.pc, z.pc, views.pc16)
  P['pc>relay'](z.pc, I.relay.fill(0))
  P['mal>relay'](z.mal, I.relay, z.inhArea)
  olfactory(z, 'relay', I.relay, 1)
  for (let j = 0; j < I.relay.length; j++) I.relay[j] /= 38
  recurrent(z, 'relay', I.relay, [['an', an]])
  extra(z, 'relay', I.relay, 1)
  stepPool('relay', z.relay, I.relay, 1, 0.035, cut, blocked)
  for (const key of ['pip', 'pmp']) {
    const target = I[key].fill(0)
    for (const pre of ['pc', 'relay', 'mal', 'vis', ...lobes]) P[pre + '>' + key](z[pre], target, charge(z, pre))
    if (inputs) for (let j = 0; j < target.length; j++) target[j] += inputs[key][j]
    const other = key === 'pip' ? 'pmp' : 'pip'
    for (let j = 0; j < target.length; j++) target[j] /= key === 'pip' ? 466 : 980
    for(let i=0;i<target.length;i++)target[i]+=convergenceCurrent(key,i,extension[key])
    addLaunchToCourt(a, key, target, cut, blocked)
    recurrent(z, key, target, [
      [other, w[other]],
      ['an', an],
    ])
  }
  stepPool('pip', w.pip, I.pip, 1, 0.064, cut, blocked, cut.song || cut.pIP10)
  stepPool('pmp', w.pmp, I.pmp, 1, 0.064, cut, blocked, cut.song || cut.pMP2)
  b.pip = mean(w.pip)
  z.songActivity = b.songMotor = w.pressure
  const e = I.engage
  // The measured middle and frontal contacts reach DNa12 through the
  // delayed spike queue when their source timing is available. Never
  // add the same contacts a second time as a graded projection.
  if (useCourtEvents(cut)) e.fill(0)
  else e.set(extension.engage)
  P['pc>engage'](z.pc, e)
  P['relay>engage'](z.relay, e)
  P['mal>engage'](z.mal, e, z.inhArea)
  olfactory(z, 'engage', e, 1)
  if (inputs) for (let j = 0; j < e.length; j++) e[j] += inputs.engage[j]
  addLaunchToCourt(a, 'engage', e, cut, blocked)
  z.engagement = b.mate = r.engagement.current
}

// Signed per-cell recruitment of the previously traced VNC song network.
// Reuse the same arrays as the ascending projections; no synthetic intention.
const W = projectors(wings).P
function excite(name, out, sources, alpha, disabled, blocked) {
  const input = sources[0][2]
  input.fill(0)
  for (const [edge, values, , scale] of sources) W[edge](values, input, 1 / scale)
  const ix = wings.groups[name]
  for (let j = 0; j < out.length; j++) {
    if (disabled || blocked?.has(wings.cells[ix[j]][0])) out[j] = 0
    else out[j] += alpha * (max(0, tanh(input[j])) - out[j])
  }
}
function sing(a, b, cut) {
  const { pip, pmp, dpr, tn, vpr, hg, u } = this
  const z = a.thirstCandidate.court
  if (!z.active) return
  const blocked = cut.bodyIds ? new Set(cut.bodyIds) : null
  excite(
    'dpr',
    dpr,
    [
      ['pip>dpr', pip, u, 1300],
      ['pmp>dpr', pmp, u, 805],
    ],
    0.25,
    cut.dPR1,
    blocked,
  )
  excite(
    'tn',
    tn,
    [
      ['pip>tn', pip, u, 180],
      ['pmp>tn', pmp, u, 450],
      ['dpr>tn', dpr, u, 120],
      ['tn>tn', tn, u, 670],
    ],
    0.23,
    cut.TN1a,
    blocked,
  )
  excite(
    'vpr',
    vpr,
    [
      ['pip>vpr', pip, u, 12],
      ['pmp>vpr', pmp, u, 12],
      ['dpr>vpr', dpr, u, 17],
      ['vpr>vpr', vpr, u, 420],
    ],
    0.34,
    cut.vPR6,
    blocked,
  )
  W['tn>hg'](tn, u.fill(0), 1 / 740)
  W['vpr>hg'](vpr, u, 1 / 470)
  W['dpr>hg'](dpr, u, 1 / 285)
  stepWing(b, this, z, a.thirstCandidate.circuit.maintenance, cut, blocked, u)
}
export function attachCourt(a) {
  if (a.sex !== 'M') return
  const tc = a.thirstCandidate
  // The same input preparation is present even when the room starts
  // with one animal. The full event graph is an explicit comparison only.
  if (!tc.opts?.legacySensory) a.rival.core ??= new PeerCord()
  tc.court ??= blank()
  attachConvergence(tc)
  a.brain.pursuit.corticalInput = tc.court.pc
  attachDisplay(a)
  bindWing(a)
  a.reproductive.song.update = sing.bind(a.reproductive.song, a)
  a.reproductive.engagement.p1Current = tc.court.work.engage
  a.reproductive.filter.pcSource = tc.court.pc
  a.reproductive.filter.pcIndices = views.pcAll
  a.rival.sensoryStep = (n, s, cut, dt) => {
    // Restrict the spiking preparation to upstream sensory drive for these
    // populations. Do not run duplicate P1 or DN outputs in the pulse layer.
    for (const i of replace) n.silent[i] = 1
    const temporary = []
    if (cut.bodyIds)
      for (const id of cut.bodyIds) {
        const ix = bodyMap.get(id)
        if (ix !== undefined && !n.silent[ix]) {
          n.silent[ix] = 1
          temporary.push(ix)
        }
      }
    n.advance(Math.round(dt * 10000))
    for (const ix of temporary) n.silent[ix] = 0
  }
}
export function detachCourt(a) {
  if (a.sex !== 'M') return
  delete a.brain.wings.write
  delete a.reproductive.song.update
  delete a.rival.sensoryStep
}
export function reportCourt(a, b) {
  const z = a.thirstCandidate.court
  if (!z) return
  b.songMotor = z.songActivity
  b.mate = z.engagement
}

const cellSets = ['pC1_1a', 'pC1_3c', 'pC1_14a', 'pC1_16a', 'pC1_16b'].map((t) =>
  pcTypes.flatMap((v, i) => (v === t ? [i] : [])),
)
const average = (a, idx) => idx.reduce((s, i) => s + a[i], 0) / idx.length
export function courtReadout(a) {
  const z = a.thirstCandidate?.court
  if (!z) return null
  const r = a.reproductive,
    w = r.song,
    e = r.engagement
  return [
    mean(z.va),
    mean(z.vab),
    mean(z.mal),
    ...cellSets.map((ix) => average(z.pc, ix)),
    ...w.pip,
    ...w.pmp,
    mean(w.dpr),
    mean(w.tn),
    mean(w.hg),
    e.current,
    e.unit,
    e.curl,
    w.left,
    w.right,
    a.nextSong ?? 0,
    mean(e.terminal.firing),
    mean(e.terminal.weighted.jaw),
    mean(e.terminal.weighted.abd),
    mean(e.terminal.weighted.arm),
    a.proboscis,
    ...e.terminal.foreForce,
    ...e.terminal.lipHits,
    a.socialPressure ?? 0,
  ]
}
export function courtDots(a, emit) {
  const z = a.thirstCandidate?.court
  if (!z?.active) return
  projectionDots(z,emit)
  frontalDots(z,emit)
  const r = a.reproductive
  displayDots(a, emit)
  showWing(a, emit)
  for (const key of anatomical) {
    const layer = z[key] ?? r.song[key] ?? r.engagement[key]
    for (let j = 0; j < layer.length; j++)
      if (layer[j] > 0.02)
        emit(groups[key][j], layer[j], false, key === 'pip' || key === 'pmp' || key === 'engage')
  }
}
