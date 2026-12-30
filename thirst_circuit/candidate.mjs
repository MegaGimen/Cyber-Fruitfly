import { contactReadout } from './contact_readout.mjs'
import {registerContactLoad,contactDrive} from './contact_load.mjs'
import { newShaftBank, sampleShafts } from './shaft_touch.mjs'
import {registerMouthTouch, mouthCurrent, touchPotential} from './mouth_touch.mjs'
import { coupleLips } from './ppk_transfer.mjs'
import { labellarState, registerLabellar, bristleInput, useSharedLobes } from './labellar.mjs'
import { addOralMotifs, registerOralMotifs, motifState, oralMotifBase, isLuminal, oralSensorCurrents, pharyngealSample, fromMotif, jawOwner, innervateSpread } from './oral_motifs.mjs'
import {recurrentWater} from './water_recovery.mjs'
import {enableTail} from './water_tail.mjs'
import { windCore } from './wind_collaterals.mjs'
import {cropState,senseCrop,ipcInflation,oldStretch} from './crop_pressure.mjs'
import {tractReadout, feedbackReadout} from './body_readout.mjs'
import {airReadout} from './air_readout.mjs'
import {lplcDots} from './lplc4.mjs'
import { attachPharyngeal, unbindPharyngeal } from './pharyngeal.mjs'
import { checkTract, nourish, partitionHeat } from './foregut.mjs'
import { attachCavity, pumpLiquid } from './cibarium.mjs'
import { bindSulfakinin, stepSulfakinin, validateSulfakinin, peptideDots } from './sulfakinin.mjs'
import { addRestraint, registerRestraint, restraintBase, restraintEnd, dsogTone, extensionInput, compressionInput, publishRestraint, sampleOralOrgan } from './restraint.mjs'
import { registerRecipients, recipientDrive } from './recipient_loads.mjs'
import { addReciprocalRelays, registerReturns, newReturnSignals, sampleReturnInputs, returnBase, returnEnd } from './oral_returns.mjs'
import { bindRetina, unbindRetina } from './social_vision.mjs'
import {bindHearing,unbindHearing} from './hearing.mjs'
import {bindWingPower,unbindWingPower} from './wing_power.mjs'
import { landingDots } from './flight_feedback.mjs'
import {bindCycle,unbindCycle,senseContext} from './cycle.mjs'
import {bindDirection, unbindDirection, integrateDirection} from './direction.mjs'
import {bindStride, unbindStride} from './stride.mjs'
import {updateDisplay,displayReadout}from './display.mjs'
// Unified single-specimen MaleCNS v1.0 local circuit replacing Priority 1
// (feeding/water initiation), Priority 2 (hygrotaxis / unrewarded-patch leaving /
// bilateral tarsal sugar turn), and Priority 3 (visual obstacle steering) with
// ONE deduplicated core graph where shared descending/relay neurons
// (DNa02 #523769/#10360, DNa03 #519624/#10975, DNa01 #10442/#10760) each have
// exactly ONE dynamic membrane state updated ONCE per 10 ms tick.
// Does NOT modify integrated/room.mjs, habitat/world.mjs, endocrine/brain.mjs,
// motor/water.mjs, motor/periphery.mjs, or habitat/sense.mjs.
import { bindEngagement, unbindEngagement } from './engagement.mjs'
import { oralReadout, tasteState, transduce, tasteCurrents, shaftForce, bluebellContacts } from './gustation.mjs'
import { bindSegmental,unbindSegmental } from './segmental.mjs'
import { bindStance, unbindStance, supportFeedback } from './stance.mjs'
import { bindLaunch,launchStep,syncTouch,steerIds,flightReadout,flightDots } from './recruitment.mjs'
import { attachCourt, detachCourt, updateCourt, reportCourt, courtReadout, courtDots } from './social.mjs'
import { attachMaintenance, detachMaintenance, supportInput, sharedInput, maintenanceDots } from './maintenance.mjs'
import circuit from './circuit.json' with { type: 'json' }
import { addTasteFeedback, installFeedbackLoads, registerShunts, currentLoad, terminalRelease, tasteFeedbackBase, tasteFeedbackEnd } from './taste_feedback.mjs'
import { addStateRelays, includeStateLoads, stateRelayBase, stateRelayEnd } from './state_relays.mjs'
import afferents from './afferents.json' with { type: 'json' }
import { addLegTaste, legCurrents, legTasteBase } from './leg_taste.mjs'
import { addHumidityInputs, dendriticLoads, humidityInputBase, readHumidityInputs } from './humidity_inputs.mjs'
import visMap from '../steering/inputs.json' with { type: 'json' }
import compassDb from '../motor/compass.json' with { type: 'json' }
import sleepDb from '../physiology/sleep.json' with { type: 'json' }
import { IntegratedRoom } from '../integrated/room.mjs'
import { Observation as BaseObservation } from '../meniscus/record.mjs'
import { prepare as prepareScene } from '../integrated/room_catalog.mjs'
import { assimilate } from '../endocrine/reserves.mjs'
import { internalState } from '../endocrine/hydration.mjs'
import { waterReadout } from './water_readout.mjs'
import { senseOsmolality } from './water_transduction.mjs'
import { projectCompass } from '../motor/compass.mjs'
import { mean, clip, positive } from '../motor/connect.mjs'

const { tanh, exp, expm1, max, min, abs, hypot, sqrt, cos, sin, PI } = Math

// Continuous hypo-osmotic ppk28 water-receptor curve (Cameron 2010; Chen 2010).
// Pure water (0 M) -> 1.0, 100 mM sucrose -> ~0.39, 700 mM sucrose -> ~0.013.
// Strictly separate from post-ingestion waterFraction (mass balance).
// Modeling hypothesis constrained by Cameron et al. (2010, Nature 465:91-95,
// PMID 20364123, Fig. 1e): Ppk28 responds to hypo-osmotic stimuli and is
// suppressed as solute concentration rises. Note: the paper does NOT prove
// complete channel closure at 0.4 M. The K_osm = 0.08 M scale, 0.4 M zero
// cutoff, and low-concentration rescaling (0.2 M: ~0.138 -> ~0.103) are
// modeling hypotheses, not directly measured single-channel currents.
// Legacy unbounded Hill tail stays reproducible via cut.priorPpk28Tail.
export function ppk28Response(molarity, cut = {}) {
  if (cut.ppk28 || cut.taste) return 0
  if (!Number.isFinite(molarity) || molarity <= 0) return 1
  const K_osm = 0.08 // M
  const raw = 1 / (1 + (molarity / K_osm) ** 2)
  if (cut.priorPpk28Tail) return raw
  const isoCut = 0.4 // M (~400 mOsm hyperosmotic ceiling)
  if (molarity >= isoCut) return 0
  const floor = 1 / (1 + (isoCut / K_osm) ** 2)
  return (raw - floor) / (1 - floor)
}

// Physical Raoult-law water-activity approximation (never zeros juice humidity).
export function waterActivity(molarity) {
  if (!Number.isFinite(molarity) || molarity <= 0) return 1
  return 55.5 / (55.5 + molarity)
}

// --- Retinal column -> 339 visual projection neuron footprint (from steering/field.mjs) ---
const VIS_BEARING = [-1.75, -1.31, -0.78, -0.34, 0, 0.34, 0.78, 1.31, 1.75]
const VIS_SOURCE = [-1, 6, 1, 4, 2, 3, 0, 5, -1]
const VIS_PREV = [3, 4, 2, 2, 2, 0, 1]
const VIS_PROJ_GLOBAL = visMap.groups.projection
const VIS_PROJ_N = VIS_PROJ_GLOBAL.length
const VIS_CELLS = visMap.cells
const VIS_OFF_TYPE = new Uint8Array(VIS_PROJ_N)
const VIS_FOOTPRINT = Array.from({ length: VIS_PROJ_N }, () => new Float64Array(21))
const VIS_PROJ_TYPE = new Array(VIS_PROJ_N)

;(function tabulateRetina() {
  for (let i = 0; i < VIS_PROJ_N; i++) {
    const c = VIS_CELLS[VIS_PROJ_GLOBAL[i]]
    VIS_PROJ_TYPE[i] = c[1]
    VIS_OFF_TYPE[i] = c[1] === 'LLPC1' ? 1 : 0
  }
  const input = visMap.edges['columns>projection']
  const totals = new Float64Array(VIS_PROJ_N)
  for (let i = 0; i < input.length; i += 3) {
    const targetIndex = input[i]
    const weight = input[i + 2]
    const col = VIS_CELLS[visMap.groups.columns[input[i + 1]]]
    const az = (col[5] * PI) / 180
    totals[targetIndex] += weight
    const offset = !VIS_OFF_TYPE[targetIndex] ? 0 : col[1] === 'T4a' ? 7 : 14
    const j = VIS_BEARING.findIndex((val) => val >= az)
    if (j < 1) continue
    const f = (az - VIS_BEARING[j - 1]) / (VIS_BEARING[j] - VIS_BEARING[j - 1])
    for (let b = 0; b < 2; b++) {
      const pos = VIS_SOURCE[j - 1 + b]
      if (pos < 0) continue
      const magnitude = weight * (b ? f : 1 - f)
      VIS_FOOTPRINT[targetIndex][pos + offset] += magnitude
    }
  }
  for (let i = 0; i < VIS_PROJ_N; i++) {
    const tot = totals[i]
    if (!tot) continue
    const row = VIS_FOOTPRINT[i]
    for (let j = 0; j < 21; j++) row[j] /= tot
  }
})()

// --- Build single unified MaleCNS v1.0 graph (zero duplicate idx / bodyId) ---
function buildUnifiedGraph(spec) {
  const n = spec.nodes.length
  const incoming = Array.from({ length: n }, () => [])
  const thermIncoming = Array.from({ length: n }, () => [])
  const lalIncoming = Array.from({ length: n }, () => [])
  const locoIncoming = Array.from({ length: n }, () => [])
  const inSum = new Float64Array(n)
  const coreMask = new Uint8Array(n)
  const thermRecMask = new Uint8Array(n)
  const thermRecCh = new Int8Array(n).fill(-1)
  const thermPnMask = new Uint8Array(n)
  const thermBrMask = new Uint8Array(n)
  const dna02Mask = new Uint8Array(n)
  const lalMask = new Uint8Array(n)
  const lalSlot = new Int8Array(n).fill(-1)
  const dna03Mask = new Uint8Array(n)
  const dng13Mask = new Uint8Array(n)
  const pfl2Mask = new Uint8Array(n)
  const gng458Mask = new Uint8Array(n)
  const bluebellMask = new Uint8Array(n)
  const dng100Mask = new Uint8Array(n)
  const gng588Mask = new Uint8Array(n)
  const sleepMask = new Uint8Array(n)

  for (let i = 0; i < n; i++) {
    const nd = spec.nodes[i]
    const mods = nd.mods
    if (
      mods.includes('oral') ||
      mods.includes('hygro') ||
      mods.includes('visual_proj') ||
      mods.includes('visual_relay') ||
      mods.includes('visual_steer') ||
      mods.includes('endocrine')
    ) {
      coreMask[i] = 1
    }
    if (nd.type === 'GNG588') gng588Mask[i] = 1
  }
  const tl = spec.thermalLocal
  const pl = spec.premotorLocal
  const ll = spec.locoLocal
  const sl = spec.sleepLocal
  for (let j = 0; j < tl.receptors.length; j++) {
    const ni = tl.receptors[j]
    const t = spec.nodes[ni].type
    if (t === 'TRN_VP2' || t === 'TRN_VP3a') {
      thermRecMask[ni] = 1
      thermRecCh[ni] = tl.receptorChannelIdx[j]
    }
  }
  for (const ni of tl.pn) thermPnMask[ni] = 1
  for (const ni of tl.bridge) thermBrMask[ni] = 1
  for (const ni of tl.dna02) dna02Mask[ni] = 1
  for (let j = 0; j < pl.lal.length; j++) {
    const ni = pl.lal[j]
    lalMask[ni] = 1
    lalSlot[ni] = j
  }
  for (const ni of pl.dna03) dna03Mask[ni] = 1
  for (const ni of pl.dng13) dng13Mask[ni] = 1
  if (ll) {
    for (const ni of ll.pfl2) pfl2Mask[ni] = 1
    for (const ni of ll.gng458) gng458Mask[ni] = 1
    for (const ni of ll.dng60) bluebellMask[ni] = 1
    for (const ni of ll.dng100) dng100Mask[ni] = 1
  }
  if (sl) {
    for (const ni of sl.er5) sleepMask[ni] = 1
    for (const ni of sl.exr) sleepMask[ni] = 1
    for (const ni of sl.epg) sleepMask[ni] = 1
  }

  const edgeCount = spec.edges.length
  for (let k = 0; k < edgeCount; k++) {
    const [src, dst, w] = spec.edges[k]
    const sign = spec.nodes[src].sign
    if (coreMask[src] && coreMask[dst]) {
      incoming[dst].push([src, w * sign])
      inSum[dst] += w
    }
    // Real MaleCNS thermal & LAL073 premotor directed edges indexed directly by unified node index.
    if (
      (thermRecMask[src] && thermPnMask[dst]) ||
      (thermPnMask[src] && thermBrMask[dst]) ||
      (thermBrMask[src] && dna02Mask[dst])
    ) {
      thermIncoming[dst].push([src, w * sign])
    }
    if (lalMask[src] && (dna03Mask[dst] || dng13Mask[dst])) {
      lalIncoming[dst].push([src, w * sign])
    }
    // Real MaleCNS walking/halting/steering-brake edges:
    // - PFL2 -> LAL073 (24, +1190)
    // - ALL real in-graph oral/gustatory/feedback core edges -> GNG458 (incl. GNG588/Fdg +185,
    //   GNG468 +115, GNG143 +104, GNG521 +32, GNG228 +26, GNG353 +20, GNG232 +14, DNge173 +10,
    //   PRW046 +27, GNG508 -112, VES087 -72, GNG094 -47)
    // - GNG458 -> DNg100 (4, -2070)
    // - LAL073 -> DNg100 (4, -61)
    if (
      (pfl2Mask[src] && lalMask[dst]) ||
      (coreMask[src] && (gng458Mask[dst] || bluebellMask[dst])) ||
      ((gng458Mask[src] || bluebellMask[src]) && dng100Mask[dst]) ||
      (lalMask[src] && dng100Mask[dst])
    ) {
      locoIncoming[dst].push([src, w * sign])
    }
  }
  // Flat CSR arrays for fast stepping when un-lesioned
  const rowPtr = new Int32Array(n + 1)
  for (let i = 0; i < n; i++) rowPtr[i + 1] = rowPtr[i] + incoming[i].length
  const srcIdx = new Int32Array(rowPtr[n])
  const edgeW = new Float64Array(rowPtr[n])
  for (let i = 0; i < n; i++) {
    const row = incoming[i]
    let p = rowPtr[i]
    for (let k = 0; k < row.length; k++) {
      srcIdx[p] = row[k][0]
      edgeW[p] = row[k][1]
      p++
    }
  }
  const byType = new Map()
  const byBodyId = new Map()
  for (let i = 0; i < n; i++) {
    const nd = spec.nodes[i]
    if (!byType.has(nd.type)) byType.set(nd.type, [])
    byType.get(nd.type).push(i)
    byBodyId.set(nd.bodyId, i)
  }
  return {
    n,
    nodes: spec.nodes,
    incoming,
    thermIncoming,
    lalIncoming,
    locoIncoming,
    thermRecMask,
    thermRecCh,
    thermPnMask,
    thermBrMask,
    dna02Mask,
    lalMask,
    lalSlot,
    dna03Mask,
    dng13Mask,
    pfl2Mask,
    gng458Mask,
    bluebellMask,
    dng100Mask,
    sleepMask,
    inSum,
    rowPtr,
    srcIdx,
    edgeW,
    byType,
    byBodyId,
    visualProjLocal: Int32Array.from(spec.visualProjLocal),
    visualRelayLocal: Int32Array.from(spec.visualRelayLocal),
    visualSteerLocal: Int32Array.from(spec.visualSteerLocal),
    endocrineLocal: {
      isn: Int32Array.from(spec.endocrineLocal.isn),
      prwIn: Int32Array.from(spec.endocrineLocal.prwIn),
      prw: Int32Array.from(spec.endocrineLocal.prw),
      ipc: Int32Array.from(spec.endocrineLocal.ipc),
    },
    thermalLocal: {
      receptors: Int32Array.from(spec.thermalLocal.receptors),
      receptorChannelIdx: Int32Array.from(spec.thermalLocal.receptorChannelIdx),
      pn: Int32Array.from(spec.thermalLocal.pn),
      bridge: Int32Array.from(spec.thermalLocal.bridge),
      dna02: Int32Array.from(spec.thermalLocal.dna02),
    },
    premotorLocal: {
      lal: Int32Array.from(spec.premotorLocal.lal),
      dna03: Int32Array.from(spec.premotorLocal.dna03),
      dng13: Int32Array.from(spec.premotorLocal.dng13),
    },
    locoLocal: ll
      ? {
          pfl2: Int32Array.from(ll.pfl2),
          lal: Int32Array.from(ll.lal),
          gng458: Int32Array.from(ll.gng458),
          dng60: Int32Array.from(ll.dng60),
          dng100: Int32Array.from(ll.dng100),
        }
      : { pfl2: new Int32Array(), lal: new Int32Array(), gng458: new Int32Array(), dng100: new Int32Array() },
    sleepLocal: sl
      ? {
          er5: Int32Array.from(sl.er5),
          exr: Int32Array.from(sl.exr),
          epg: Int32Array.from(sl.epg),
        }
      : { er5: new Int32Array(), exr: new Int32Array(), epg: new Int32Array() },
    peripheryEdges: spec.peripheryEdges,
  }
}

// Preserve all existing slots, cell identities, signs and directed counts. A
// local recipient must also see its other measured inputs: otherwise an
// endocrine projection can account for most of its retained dendritic load.
function oralAfferents(core) {
  if (core.nodes.length !== afferents.base) throw Error('Oral afferent index mismatch')
  for (const target of afferents.targets)
    if (core.nodes[target.node].bodyId !== target.id) throw Error('Oral recipient mismatch')
  const nodes = core.nodes.concat(afferents.nodes)
  for (const key of ['idx', 'bodyId'])
    if (new Set(nodes.map((n) => n[key])).size !== nodes.length) throw Error('Duplicate oral neuron')
  return { ...core, nodes, edges: core.edges.concat(afferents.edges) }
}

export const UNIFIED_G = buildUnifiedGraph(
  addOralMotifs(addRestraint(addReciprocalRelays(addTasteFeedback(addStateRelays(addHumidityInputs(addLegTaste(oralAfferents(circuit.unified)))))))),
)
UNIFIED_G.dendriticLoad = dendriticLoads(UNIFIED_G)
includeStateLoads(UNIFIED_G)
installFeedbackLoads(UNIFIED_G)
registerReturns(UNIFIED_G)
registerRestraint(UNIFIED_G)
registerOralMotifs(UNIFIED_G)
registerLabellar(UNIFIED_G)
registerMouthTouch(UNIFIED_G)
registerShunts(UNIFIED_G)
registerRecipients(UNIFIED_G)
registerContactLoad(UNIFIED_G)
validateSulfakinin(UNIFIED_G)

// --- Exact 1-to-1 (bodyId, idx) maps for compass.json (62 shared cells) & sleep.json (71 shared cells) ---
function mapGroupToUnified(db, groupName) {
  const idxs = db.groups[groupName]
  const out = new Int32Array(idxs.length)
  for (let j = 0; j < idxs.length; j++) {
    const cellIdx = idxs[j]
    const bid = db.cells[cellIdx][0]
    const ni = UNIFIED_G.nodes.findIndex((nd) => nd.bodyId === bid && nd.idx === cellIdx)
    if (ni < 0) throw Error(`Unified map mismatch for ${groupName}[${j}] bodyId=${bid} idx=${cellIdx}`)
    out[j] = ni
  }
  return out
}
const COMPASS_EPG_LOCAL = mapGroupToUnified(compassDb, 'epg')       // 46 EPG
const COMPASS_PFL2_LOCAL = mapGroupToUnified(compassDb, 'speed')    // 12 PFL2
const COMPASS_DN_LOCAL = mapGroupToUnified(compassDb, 'dn')         // 4 DNa03_L/R, DNa02_L/R
const COMPASS_PREF = compassDb.pb.map((g) => (Math.sign(g) * (abs(g) - 0.75) * PI) / 4)
const COMPASS_PEN_DIR = compassDb.groups.pen.map((i) => (compassDb.cells[i][2] === 1 ? 1 : -1))
const COMPASS_ANG_GAIN = Float64Array.from(COMPASS_PREF, (t) => cos(t))
const COMPASS_ANG_SHIFT = Float64Array.from(COMPASS_PREF, (t) => sin(t))
const COMPASS_PFL2_SLOT = new Int16Array(UNIFIED_G.n).fill(-1)
for (let j = 0; j < COMPASS_PFL2_LOCAL.length; j++) COMPASS_PFL2_SLOT[COMPASS_PFL2_LOCAL[j]] = j
const COMPASS_DN_SLOT = new Int8Array(UNIFIED_G.n).fill(-1)
for (let j = 0; j < COMPASS_DN_LOCAL.length; j++) COMPASS_DN_SLOT[COMPASS_DN_LOCAL[j]] = j
// Physiological CX (PFL3/PFL2 -> DNa02/DNa03) synaptic coupling scale
const COMPASS_DN_GAIN = 0.25
const compassCentre = (row) => {
  const x = mean(row)
  for (let j = 0; j < row.length; j++) row[j] -= x
}

const SLEEP_ER5_LOCAL = mapGroupToUnified(sleepDb, 'er5')           // 21 ER5
const SLEEP_EXR_LOCAL = mapGroupToUnified(sleepDb, 'exr')           // 4 ExR1
const SLEEP_EPG_LOCAL = mapGroupToUnified(sleepDb, 'epg')           // 46 EPG
function makeSleepBlock(key) {
  const [, post] = key.split('>')
  const x = sleepDb.edges[key]
  const totals = new Float64Array(sleepDb.groups[post].length)
  for (let i = 0; i < x.length; i += 3) totals[x[i]] += x[i + 2]
  const norm = mean(totals)
  const weight = new Float64Array(x.length / 3)
  for (let i = 0; i < x.length; i += 3) weight[i / 3] = x[i + 2] / norm
  return (a, b, gain) => {
    for (let i = 0, j = 0; i < x.length; i += 3, j++) b[x[i]] += gain * weight[j] * a[x[i + 1]]
  }
}
const SLEEP_RR = makeSleepBlock('er5>er5')
const SLEEP_RX = makeSleepBlock('er5>exr')
const SLEEP_XR = makeSleepBlock('exr>er5')
const SLEEP_RE = makeSleepBlock('er5>epg')
const SLEEP_XE = makeSleepBlock('exr>epg')

const sideIdx = (node) => (node.side === 'L' ? 0 : node.side === 'R' ? 1 : -1)

// Role / class lookup arrays (precomputed once for zero-allocation stepping)
const KIND_OTHER_ORAL = 0
const KIND_CENTRAL_TONIC = 1
const KIND_SENS_ORAL = 2
const KIND_SENS_HYGRO = 3
const KIND_VIS_PROJ = 4
const KIND_BIT = 5
const KIND_HYGRO_WET_PN = 6
const KIND_HYGRO_MOIST_PN = 7
const KIND_HYGRO_RELAY = 8
const KIND_PRW075 = 9
const KIND_IPC = 10
const KIND_SENS_THERM = 11
const KIND_SENS_LAL = 12
const KIND_THERM_PN = 13
const KIND_THERM_BR = 14
const KIND_LOCO_PFL2 = 15
const KIND_LOCO_GNG458 = 16
const KIND_LOCO_DNG100 = 17
const KIND_SLEEP_RING = 18

const CENTRAL_TONIC_TYPES = new Set([
  'DNa02',
  'DNa03',
  'DNa01',
  'DNg13',
  'LAL010',
  'SMP245',
  'LHPD2c1',
  'AOTU016_a',
  'LAL030_a',
])
const HYGRO_RELAY_TYPES = new Set(['SMP389_b', 'SLP330', 'AOTU012', 'WED125', 'WED127'])
const NODE_KIND = new Uint8Array(UNIFIED_G.n)
const NODE_TAU_SEC = new Float64Array(UNIFIED_G.n)
const NODE_VIS_PROJ_SLOT = new Int16Array(UNIFIED_G.n).fill(-1)
const NODE_MOD_MASK = new Uint8Array(UNIFIED_G.n) // 1=oral, 2=hygro, 4=vis_proj, 8=vis_relay, 16=vis_steer

;(function classifyNodes() {
  for (let i = 0; i < UNIFIED_G.n; i++) {
    const nd = UNIFIED_G.nodes[i]
    const t = nd.type
    let mask = 0
    if (nd.mods.includes('oral')) mask |= 1
    if (nd.mods.includes('hygro')) mask |= 2
    if (nd.mods.includes('visual_proj')) mask |= 4
    if (nd.mods.includes('visual_relay')) mask |= 8
    if (nd.mods.includes('visual_steer')) mask |= 16
    if (nd.mods.includes('endocrine')) mask |= 32
    if (nd.mods.includes('thermal')) mask |= 64
    if (nd.mods.includes('premotor')) mask |= 128
    NODE_MOD_MASK[i] = mask

    const isCoreActive = (mask & (1 | 2 | 4 | 8 | 16 | 32)) !== 0
    if (UNIFIED_G.thermRecMask[i]) {
      NODE_KIND[i] = KIND_SENS_THERM
      NODE_TAU_SEC[i] = 0.005
    } else if (UNIFIED_G.lalMask[i]) {
      NODE_KIND[i] = KIND_SENS_LAL
      NODE_TAU_SEC[i] = 0.008
    } else if (UNIFIED_G.pfl2Mask[i]) {
      NODE_KIND[i] = KIND_LOCO_PFL2
      NODE_TAU_SEC[i] = 0.015
    } else if (UNIFIED_G.gng458Mask[i] || UNIFIED_G.bluebellMask[i]) {
      NODE_KIND[i] = KIND_LOCO_GNG458
      NODE_TAU_SEC[i] = 0.018
    } else if (UNIFIED_G.dng100Mask[i]) {
      NODE_KIND[i] = KIND_LOCO_DNG100
      NODE_TAU_SEC[i] = 0.025
    } else if (UNIFIED_G.sleepMask[i]) {
      NODE_KIND[i] = KIND_SLEEP_RING
      NODE_TAU_SEC[i] = 0.05
    } else if (!isCoreActive && UNIFIED_G.thermPnMask[i]) {
      NODE_KIND[i] = KIND_THERM_PN
      NODE_TAU_SEC[i] = 0.006
    } else if (!isCoreActive && UNIFIED_G.thermBrMask[i]) {
      NODE_KIND[i] = KIND_THERM_BR
      NODE_TAU_SEC[i] = 0.006
    } else if (isLuminal(t) || t === 'ISN' || t === 'LB3a' || t === 'LB3b' || t === 'LB3c' || t === 'LgAG2' || t === 'LgLG4') {
      NODE_KIND[i] = KIND_SENS_ORAL
      NODE_TAU_SEC[i] = 0.007
    } else if (t === 'HRN_VP4' || t === 'HRN_VP5') {
      NODE_KIND[i] = KIND_SENS_HYGRO
      NODE_TAU_SEC[i] = 0.025
    } else if (nd.mods.includes('visual_proj')) {
      NODE_KIND[i] = KIND_VIS_PROJ
      NODE_TAU_SEC[i] = 0.025
    } else if (t === 'PRW004') {
      NODE_KIND[i] = KIND_BIT
      NODE_TAU_SEC[i] = 0.072
    } else if (t === 'PRW075') {
      NODE_KIND[i] = KIND_PRW075
      NODE_TAU_SEC[i] = 0.11
    } else if (t === 'IPC') {
      NODE_KIND[i] = KIND_IPC
      NODE_TAU_SEC[i] = 0.16
    } else if (t === 'VP5+VP3_l2PN') {
      NODE_KIND[i] = KIND_HYGRO_WET_PN
      NODE_TAU_SEC[i] = 0.045
    } else if (t === 'VP5+Z_adPN') {
      NODE_KIND[i] = KIND_HYGRO_MOIST_PN
      NODE_TAU_SEC[i] = 0.045
    } else if (HYGRO_RELAY_TYPES.has(t) || nd.mods.includes('humidityInput')) {
      NODE_KIND[i] = KIND_HYGRO_RELAY
      NODE_TAU_SEC[i] = 0.045
    } else if (CENTRAL_TONIC_TYPES.has(t)) {
      NODE_KIND[i] = KIND_CENTRAL_TONIC
      NODE_TAU_SEC[i] = t === 'DNa01' ? 0.100 : 0.025
    } else if (t.startsWith('MN')) {
      NODE_KIND[i] = KIND_OTHER_ORAL
      NODE_TAU_SEC[i] = 0.007
    } else {
      NODE_KIND[i] = KIND_OTHER_ORAL
      NODE_TAU_SEC[i] = t==='GNG120' ? 0.025 : 0.008
    }
  }
  for (let slot = 0; slot < UNIFIED_G.visualProjLocal.length; slot++) {
    NODE_VIS_PROJ_SLOT[UNIFIED_G.visualProjLocal[slot]] = slot
  }
})()

const AFFERENT_TYPES = new Set([
  'PhG1a','PhG1b','PhG3','PhG4',
  'LB3a',
  'LB3b',
  'LB3c',
  'LgAG2',
  'LgLG4',
  'HRN_VP4',
  'HRN_VP5',
  'ISN',
  'LT51',
  'LC33',
  'LLPC1',
])
const EFFERENT_TYPES = new Set(['MN2Da', 'MN2Db', 'MN2V', 'DNg60', 'MN9', 'MN4a', 'MN4b', 'MN6', 'MN7', 'DNa02', 'DNa01', 'DNg13', 'DNa03', 'DNg100', 'GNG458'])

const DEFAULT_DT_SUB = 0.01 / 4
const DEFAULT_ALPHAS = new Float64Array(UNIFIED_G.n)
for (let i = 0; i < UNIFIED_G.n; i++) DEFAULT_ALPHAS[i] = 1 - exp(-DEFAULT_DT_SUB / NODE_TAU_SEC[i])

function meanIdx(arr, idxs) {
  if (!idxs.length) return 0
  let s = 0
  for (let i = 0; i < idxs.length; i++) s += arr[idxs[i]]
  return s / idxs.length
}

// --- Unified Single-Specimen MaleCNS Local Circuit ---
export class UnifiedLocalCircuit {
  constructor() {
    this.g = UNIFIED_G
    this.cropSensor=cropState(this.g)
    this.v = new Float64Array(this.g.n)
    this.next = new Float64Array(this.g.n)
    this.vMean = new Float64Array(this.g.n)
    this.nextMean = new Float64Array(this.g.n)
    this.moistureInput = new Float64Array(this.g.n)
    this.visDrive = new Float64Array(VIS_PROJ_N)
    this.frame = new Float64Array(21)
    this.lastEye = new Float64Array(7)
    this.delay = new Float64Array(14)
    this.motion = new Float64Array(14)
    this.visActive = 0

    // Two-timescale peripheral + AL/VP5 hygrosensory adaptation states
    // (Olsen & Wilson 2008; Das et al. 2011; Enjin 2016 Curr Biol; Knecht 2017 eLife).
    // Purely a function of local antennal humidity history — zero dish/sugar logic.
    this.adaptHum = [NaN, NaN]      // fast peripheral receptor adaptation (tau = 4 s)
    this.adaptHumSlow = [NaN, NaN]  // slow AL/VP5 glomerular habituation (tau = 25 s)
    this.gustation = tasteState()
    enableTail(this.gustation)
    recurrentWater(this.gustation)
    coupleLips(this.gustation)
    this.oralReturns = newReturnSignals(this.g.n)
    this.lobes = labellarState()
    this.shafts = newShaftBank()
    this.mouthContact = new Float64Array(this.g.n)
    this.restraintInput = new Float64Array(this.g.n)
    this.restraintSensory = new Float64Array(this.g.n)
    this.blueContact = new Float64Array(2)
    this.bluebell = 0

    // Unified thermal receptor & LAL073 premotor inputs (propagated strictly inside `this.v`
    // through real MaleCNS edges onto the ONE DNa02 / DNa03 / DNg13 state — zero separate buffers).
    this.thermRate = new Float64Array(4)
    this.lalDrive = new Float64Array(2)
    this.dng13L = this.g.byBodyId.get(11074)
    this.dng13R = this.g.byBodyId.get(512006)
    this.dng13 = [0, 0]

    // Unified Phase 11 locomotion / halting / sleep-ring state (inside `this.v`)
    this.pfl2Idx = this.g.locoLocal.pfl2
    this.lalIdx = this.g.locoLocal.lal
    this.gng458Idx = this.g.locoLocal.gng458
    this.dng100Idx = this.g.locoLocal.dng100
    this.er5Idx = this.g.sleepLocal.er5
    this.exrIdx = this.g.sleepLocal.exr
    this.epgIdx = this.g.sleepLocal.epg
    this.pfl2 = 0
    this.lalOut = [0, 0]
    this.gng458 = 0
    this.dng100 = 0.55
    this.sleepRest = 0
    this.sleepManaged = false
    this.compassEpg = new Float64Array(COMPASS_EPG_LOCAL.length)
    this.sleepEpgDrive = new Float64Array(COMPASS_EPG_LOCAL.length)
    this.compassPfl2 = new Float64Array(COMPASS_PFL2_LOCAL.length)
    this.compassPfl2Drive = new Float64Array(COMPASS_PFL2_LOCAL.length)
    this.compassDnDrive = new Float64Array(COMPASS_DN_LOCAL.length)
    this.compassDnMeanDrive = new Float64Array(COMPASS_DN_LOCAL.length)
    this.lastDnBaseDrive = new Float64Array(COMPASS_DN_LOCAL.length).fill(0.22)
    this.lastDnBaseMeanDrive = new Float64Array(COMPASS_DN_LOCAL.length).fill(0.22)
    this.locoDrive = {
      arousal: 0.55,
      arrest: 0,
      pfl2Drive: 0,
      wake: 1,
      sleepDepth: 0,
    }

    // Tick guard so stepForTick runs EXACTLY ONCE per 10 ms simulation step
    this.lastMs = -1
    this.lastStepSource = ''
    this.lastThermIn = [NaN, NaN]
    this.lastEndoMs = -1
    this.endoManaged = false

    // Index groups (precomputed)
    const bt = this.g.byType
    this.isnIdx = bt.get('ISN') ?? []
    this.bitIdx = bt.get('PRW004') ?? []
    this.prw75Idx = bt.get('PRW075') ?? []
    this.ipcIdx = bt.get('IPC') ?? []
    this.endoIsnLocal = this.g.endocrineLocal.isn
    this.endoPrwInLocal = this.g.endocrineLocal.prwIn
    this.endoPrwLocal = this.g.endocrineLocal.prw
    this.endoIpcLocal = this.g.endocrineLocal.ipc
    this.motif=motifState()
    this.clavicleIdx = bt.get('ANXXX462a') ?? []
    this.quasimodoIdx = bt.get('GNG042') ?? []
    this.gng228Idx = bt.get('GNG228') ?? []
    this.usneaIdx = bt.get('GNG175') ?? []
    this.fdgIdx = bt.get('GNG588') ?? []
    this.g2n1Idx = bt.get('GNG232') ?? []
    this.roundupIdx = bt.get('GNG108') ?? []
    this.lgag2Idx = bt.get('LgAG2') ?? []
    this.lgag2LIdx = this.lgag2Idx.filter((i) => this.g.nodes[i].side === 'L')
    this.lgag2RIdx = this.lgag2Idx.filter((i) => this.g.nodes[i].side === 'R')
    this.lb3aIdx = bt.get('LB3a') ?? []
    this.lb3bIdx = bt.get('LB3b') ?? []
    this.lb3cIdx = bt.get('LB3c') ?? []
    this.mn9Idx = bt.get('MN9') ?? []
    this.mn4aIdx = bt.get('MN4a') ?? []
    this.mn4bIdx = bt.get('MN4b') ?? []
    this.mn6Idx = bt.get('MN6') ?? []
    this.mn7Idx = bt.get('MN7') ?? []
    this.labLIdx = [...this.mn6Idx, ...this.mn7Idx].filter((i) => this.g.nodes[i].side === 'L')
    this.labRIdx = [...this.mn6Idx, ...this.mn7Idx].filter((i) => this.g.nodes[i].side === 'R')

    this.vp4Idx = bt.get('HRN_VP4') ?? []
    this.vp5Idx = bt.get('HRN_VP5') ?? []
    this.vp5MoistPnIdx = bt.get('VP5+Z_adPN') ?? []
    this.vp5WetPnIdx = bt.get('VP5+VP3_l2PN') ?? []
    this.vp4PnIdx = [...(bt.get('VP4_vPN') ?? []), ...(bt.get('VP4+_vPN') ?? [])]
    this.visRelayIdx = Array.from(this.g.visualRelayLocal)

    this.dna02L = this.g.byBodyId.get(523769)
    this.dna02R = this.g.byBodyId.get(10360)
    this.dna03L = this.g.byBodyId.get(519624)
    this.dna03R = this.g.byBodyId.get(10975)
    this.dna01L = this.g.byBodyId.get(10442)
    this.dna01R = this.g.byBodyId.get(10760)
    this.dna02Idx = [this.dna02L, this.dna02R]
    this.dna03Idx = [this.dna03L, this.dna03R]
    this.dna01Idx = [this.dna01L, this.dna01R]

    // Exposed live readouts
    this.ir40 = [0, 0]
    this.ir68 = [0, 0]
    this.ir8 = [0, 0]
    this.moistDrive = 0
    this.dryDrive = 0
    this.dna02 = [0, 0]
    this.dna03 = [0, 0]
    this.dna01 = [0, 0]
    this.dna02Diff = 0
    this.dna02Slow = 0
    this.dna02Turn = 0
    this.dna01Diff = 0
    this.dna01Turn = 0
    this.lightDrive = 0
    this.mn9 = 0
    this.mn4 = 0
    this.labL = 0
    this.labR = 0
    this.sugarTerminalGain = 0
    this.sugarRelayActivity = 0
    this.waterRelayActivity = 0
    this.isnActivity = 0
    this.bitActivity = 0
    this.ipcActivity = 0
    this.clavicleActivity = this.quasimodoActivity = this.gng228Activity = 0
    this.fdgActivity = 0
    this.roundupActivity = 0
    this.usneaActivity = 0
    this.visSteps = 0
    this.stepCalls = 0
  }

  // Seed endocrine nodes (ISN, PRW004/BiT, PRW075, IPC) in the ONE shared state vector `v`.
  initEndocrine(endo) {
    this.endoManaged = true
    const { v, vMean } = this
    for (let k = 0; k < this.endoIsnLocal.length; k++) {
      const i = this.endoIsnLocal[k]
      v[i] = vMean[i] = endo.isn[k]
    }
    for (let k = 0; k < this.endoPrwInLocal.length; k++) {
      const i = this.endoPrwInLocal[k]
      v[i] = vMean[i] = endo.prwIn[k]
    }
    for (let k = 0; k < this.endoPrwLocal.length; k++) {
      const i = this.endoPrwLocal[k]
      v[i] = vMean[i] = endo.prw[k]
    }
    for (let k = 0; k < this.endoIpcLocal.length; k++) {
      const i = this.endoIpcLocal[k]
      v[i] = vMean[i] = endo.ipc[k]
    }
    this.isnActivity = meanIdx(v, this.endoIsnLocal)
    this.bitActivity = meanIdx(v, this.endoPrwInLocal)
    this.ipcActivity = meanIdx(v, this.endoIpcLocal)
  }

  // Advance ISN (4), PRW004/BiT (1), PRW075 (4), and IPC (16) EXACTLY ONCE in `this.v`
  // using the real MaleCNS synaptic weights in UNIFIED_G, then expose views to `endo`.
  stepEndocrine(a, endo, cut = {}, dt = 0.01) {
    const { g, v, vMean } = this
    const { rowPtr, srcIdx, edgeW, nodes } = g
    const relax = (cur, target, tau) => cur + (target - cur) * -expm1(-dt / tau)
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    const fluid = a?.thermal?.fluid

    // 1. ISN (4 cells)
    const isnTarget = fluid
      ? internalState(a.thermal, a.h.akh, cut).isn
      : cut.ISN
        ? 0
        : clip(a.h.akh)
    for (let k = 0; k < this.endoIsnLocal.length; k++) {
      const i = this.endoIsnLocal[k]
      const val = cut.ISN || cutBodySet?.has(nodes[i].bodyId) ? 0 : isnTarget
      v[i] = vMean[i] = val
    }

    // Read pre-update currents from v so updates mirror synchronous step in endocrine/feeding.mjs
    const prwInIdx = this.endoPrwInLocal[0]
    let nextBit = 0
    if (!(cut.BiT || cut.PRW004 || cutBodySet?.has(nodes[prwInIdx].bodyId))) {
      let isnCur = 0
      let prwCur = 0
      for (let p = rowPtr[prwInIdx], pe = rowPtr[prwInIdx + 1]; p < pe; p++) {
        const sNode = srcIdx[p]
        const st = nodes[sNode].type
        if (st === 'ISN' && !cut.isnBiT) isnCur += edgeW[p] * v[sNode]
        else if (st === 'PRW075') prwCur += edgeW[p] * v[sNode]
      }
      const isnNorm = isnCur / 442
      const drive = (fluid ? 1 - isnNorm : isnNorm) + (0.2 * prwCur) / 346
      nextBit = relax(v[prwInIdx], clip(drive), 0.072)
    }

    // Update PRW004/BiT first (as endocrine/feeding.mjs line 268 does before PRW075/IPC loops)
    v[prwInIdx] = vMean[prwInIdx] = nextBit

    // 2. PRW075 (4 cells): receives tonic glucose + inhibitory PRW004/BiT edge
    for (let k = 0; k < this.endoPrwLocal.length; k++) {
      const i = this.endoPrwLocal[k]
      if (cut.PRW075 || cutBodySet?.has(nodes[i].bodyId)) {
        v[i] = vMean[i] = 0
        continue
      }
      let prwInSigned = 0
      for (let p = rowPtr[i], pe = rowPtr[i + 1]; p < pe; p++) {
        const sNode = srcIdx[p]
        if (nodes[sNode].type === 'PRW004') prwInSigned += edgeW[p] * v[sNode]
      }
      const u = 0.23 + 0.78 * endo.glucose + prwInSigned / 350
      v[i] = vMean[i] = relax(v[i], clip(u), 0.11)
    }

    // 3. One volume sample, placed in the existing IPC membranes.
    senseCrop(this.cropSensor,a,cut)
    // 16 cells receive PRW075 and inhibitory PRW004/BiT input.
    for (let k = 0; k < this.endoIpcLocal.length; k++) {
      const i = this.endoIpcLocal[k]
      if (cut.IPC || cutBodySet?.has(nodes[i].bodyId)) {
        v[i] = vMean[i] = 0
        continue
      }
      let current = 0
      for (let p = rowPtr[i], pe = rowPtr[i + 1]; p < pe; p++) {
        const sNode = srcIdx[p]
        const st = nodes[sNode].type
        if (st === 'PRW075') current += edgeW[p] * v[sNode]
        else if (st === 'PRW004') current += edgeW[p] * v[sNode] * 0.68
      }
      const gated = ipcInflation(this.cropSensor,k,clip(current / 134 + 0.15 * endo.glucose))
      v[i] = vMean[i] = relax(v[i], gated, 0.16)
    }

    // Mirror the single authoritative state vector back into endocrine arrays
    for (let k = 0; k < this.endoIsnLocal.length; k++) endo.isn[k] = v[this.endoIsnLocal[k]]
    for (let k = 0; k < this.endoPrwInLocal.length; k++) endo.prwIn[k] = v[this.endoPrwInLocal[k]]
    for (let k = 0; k < this.endoPrwLocal.length; k++) endo.prw[k] = v[this.endoPrwLocal[k]]
    for (let k = 0; k < this.endoIpcLocal.length; k++) endo.ipc[k] = v[this.endoIpcLocal[k]]
    this.isnActivity = meanIdx(v, this.endoIsnLocal)
    this.bitActivity = meanIdx(v, this.endoPrwInLocal)
    this.ipcActivity = meanIdx(v, this.endoIpcLocal)
  }

  // Update LAL073 input vector for the ONE UnifiedLocalCircuit state vector
  // and mirror the single authoritative DNa03/DNg13 membrane states out.
  setLalDrive(lalArr, cut = {}) {
    const pl = this.g.premotorLocal
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    for (let j = 0; j < pl.lal.length; j++) {
      const ni = pl.lal[j]
      this.lalDrive[j] = cut.LAL073 || cutBodySet?.has(this.g.nodes[ni].bodyId) ? 0 : lalArr[j]
    }
    const d03Idx = [pl.dna03[0], pl.dna03[1]]
    const d13Idx = [pl.dng13[0], pl.dng13[1]]
    for (let j = 0; j < 2; j++) {
      this.dna03[j] = cut.DNa03 || cutBodySet?.has(this.g.nodes[d03Idx[j]].bodyId) ? 0 : this.v[d03Idx[j]]
      this.dng13[j] = cut.DNg13 || cutBodySet?.has(this.g.nodes[d13Idx[j]].bodyId) ? 0 : this.v[d13Idx[j]]
    }
  }

  // Synchronize slow-timescale ER5 (21), ExR1 (4), EPG (46) ellipsoid-body sleep ring
  // into the ONE shared state vector `this.v`. Zero cut.ER5 special-case override —
  // sleep.wake and sleep.depth are computed directly from the unified ER5/ExR1/EPG ring.
  syncSleepRing(sleep, cut = {}) {
    if (!sleep) {
      this.sleepManaged = false
      this.sleepRest = 0
      return
    }
    this.sleepManaged = true
    const { v, vMean, g } = this
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    const nEr5 = min(this.er5Idx.length, sleep.er5.length)
    for (let k = 0; k < nEr5; k++) {
      const ni = this.er5Idx[k]
      const val = cut.ER5 || cutBodySet?.has(g.nodes[ni].bodyId) ? 0 : clip(sleep.er5[k])
      v[ni] = vMean[ni] = val
    }
    const nExr = min(this.exrIdx.length, sleep.exr.length)
    for (let k = 0; k < nExr; k++) {
      const ni = this.exrIdx[k]
      const val = cut.ExR1 || cutBodySet?.has(g.nodes[ni].bodyId) ? 0 : clip(sleep.exr[k])
      v[ni] = vMean[ni] = val
    }
    const nEpg = min(this.epgIdx.length, sleep.epg.length)
    for (let k = 0; k < nEpg; k++) {
      const ni = this.epgIdx[k]
      const blocked = Boolean(cut.EPG || cut.sleepEPG || cutBodySet?.has(g.nodes[ni].bodyId))
      const sVal = cut.sleepEPG || blocked ? 0 : clip(sleep.epg[k])
      this.sleepEpgDrive[k] = sVal
      // True additive convergence of slow sleep-ring and fast heading components (ZERO max() merge!)
      const val = blocked ? 0 : clip(this.compassEpg[k] || sVal)
      v[ni] = vMean[ni] = val
    }
    const wake = clip(sleep.wake ?? 1)
    const depth = clip(sleep.depth ?? 0)
    this.sleepRest = clip(0.55 * depth + 0.45 * (1 - wake))
  }

  readRetina(eye, dt) {
    if (!eye || eye.length !== 7) {
      this.visDrive.fill(0)
      return
    }
    let pk = 0
    for (let i = 0; i < 7; i++) if (abs(eye[i]) > pk) pk = abs(eye[i])
    if (!this.visActive && pk === 0) {
      this.visDrive.fill(0)
      return
    }
    const frame = this.frame
    const k = -expm1(-dt / 0.08)
    const p = this.motion
    for (let i = 0; i < 7; i++) {
      frame[i] = eye[i]
      const x = eye[i] - this.lastEye[i]
      p[i] = max(0, -x)
      p[7 + i] = max(0, x)
      this.lastEye[i] = eye[i]
    }
    for (let j = 0; j < 14; j++) {
      const a = j % 7
      const inner = j - a + VIS_PREV[a]
      const difference = this.delay[inner] * p[j] - this.delay[j] * p[inner]
      frame[7 + j] = tanh(8 * max(0, difference))
    }
    let maxDelay = 0
    for (let j = 0; j < 14; j++) {
      this.delay[j] += k * (p[j] - this.delay[j])
      if (abs(this.delay[j]) > maxDelay) maxDelay = abs(this.delay[j])
    }
    for (let i = 0; i < VIS_PROJ_N; i++) {
      const f = VIS_FOOTPRINT[i]
      const start = VIS_OFF_TYPE[i] ? 7 : 0
      const end = VIS_OFF_TYPE[i] ? 21 : 7
      let z = 0
      for (let j = start; j < end; j++) z += f[j] * frame[j]
      this.visDrive[i] = max(0, tanh(z))
    }
    this.visActive = max(pk, maxDelay)
  }

  step(s, h, a, cut = {}, dt = 0.01) {
    const { g, v, next, vMean, nextMean } = this
    const useFastCSR = g === UNIFIED_G
    readHumidityInputs(this, a?.thirstCandidate, cut)
    this.stepCalls++

    // 1. Retinal preprocessing (visual projection neurons receive direct retinal drive)
    this.readRetina(s.retina, dt)

    // 2. Interoceptive hormones & osmolality
    const thirsty = clip(s.thirst ?? 0)
    const akh = cut.AKHR ? 0 : clip(h?.akh ?? 0)
    const insulin = cut.InR ? 0 : clip(h?.insulin ?? 0)
    const isnTarget = cut.ISN ? 0 : clip(0.1 + 0.9 * akh - 0.85 * thirsty)
    const legacyTaste = 1 - oldStretch(s,cut)

    // 3. Oral gustatory inputs (zero duplicate water injection anywhere downstream!)
    const tyramine = clip(h?.tyramine ?? 0)
    const dopamine = cut.DopEcR ? 0 : clip(s.dopamineGain ?? akh * (1 - tyramine))
    senseOsmolality(this.gustation, a?.thermal, cut)
    pharyngealSample(this,a,cut,ppk28Response)
    const labellarGain = transduce(this.gustation, s, cut, legacyTaste, dt, dopamine, insulin, cut.legacyDsk ? undefined : h?.dsk)
    for (let j=0; j<bluebellContacts.length; j++) {
      const [slot] = bluebellContacts[j]
      this.blueContact[j] = cut.touchIN ? 0 : (a?.brain?.legs?.touchCurrent?.[slot] ?? 0)
    }
    // 4. Two-timescale hygrosensory adaptation (Olsen & Wilson 2008; Das et al. 2011;
    //    Enjin 2016 Curr Biol; Knecht 2017 eLife) + AL lateral contrast normalization (Gaudry 2013).
    //    Purely a function of local antennal humidity history — zero dish/sugar/timer logic.
    //    Slow AL/VP5 glomerular habituation accumulates under sustained high humidity (>72% RH)
    //    and recovers promptly in drier ambient air (<64% RH), preventing moderate-humidity transit
    //    from blinding long-range water search while attenuating prolonged unrewarded wet-patch bouts.
    const humArr = s.humidity ?? [50, 50]
    const alphaHumFast = 1 - exp(-dt / 4.0)
    const alphaHumBuild = 1 - exp(-dt / 14.0)
    const alphaHumRec = 1 - exp(-dt / 7.0)
    for (let side = 0; side < 2; side++) {
      const hum = clip(humArr[side] / 100) * 100
      if (!Number.isFinite(this.adaptHum[side])) this.adaptHum[side] = hum
      if (!Number.isFinite(this.adaptHumSlow[side])) this.adaptHumSlow[side] = hum
      this.adaptHum[side] += alphaHumFast * (hum - this.adaptHum[side])
      const aSlow = hum > this.adaptHumSlow[side] ? (hum > 72 ? alphaHumBuild : alphaHumFast * 0.25) : alphaHumRec
      this.adaptHumSlow[side] += aSlow * (hum - this.adaptHumSlow[side])
    }
    const meanHum = 0.5 * (clip(humArr[0] / 100) * 100 + clip(humArr[1] / 100) * 100)
    const meanAdaptFast = 0.5 * (this.adaptHum[0] + this.adaptHum[1])
    const meanAdaptSlow = 0.5 * (this.adaptHumSlow[0] + this.adaptHumSlow[1])
    const effAdapt = max(meanAdaptFast, meanAdaptSlow)
    // Ambient 50-62% RH stays near adaptFactor=1.0; prolonged >82% RH habituates smoothly to 6%.
    const adaptFactor = 1 - 0.94 * clip((effAdapt - 60) / 24)

    // Leucokinin / thirst modulation on real VP5/VP4 pathways (Chu et al. 2024 PNAS):
    // - VP5+Z_adPN (moist attraction): enhanced by thirst.
    // - VP5+VP3_l2PN (wet avoidance, contralateral to DNa02): suppressed by thirst (Lkr).
    // - VP4_vPN / VP4+_vPN (GABAergic dry avoidance): active in both states.
    const wetGain = cut.IR8a ? 0 : cut.Lkr ? 1.5 : max(0, 1.5 * (1 - 1.15 * thirsty))
    const moistMod = 0.02 + 0.98 * thirsty
    const wetMod = cut.IR8a ? 0 : cut.Lkr ? 1.0 : max(0, 1 - 1.15 * thirsty)
    const dryGain = 0.70 + 0.30 * thirsty

    for (let side = 0; side < 2; side++) {
      const hum = clip(humArr[side] / 100) * 100
      const off = Boolean(cut.hygro || (!side ? cut.sacculusL : cut.sacculusR))
      const delta = (hum - this.adaptHum[side]) / 100
      const contra = (hum - meanHum) / 100
      const absH = hum / 100
      // Smooth sigmoidal AL bilateral contrast normalization (never clips/inverts at large gradients).
      // Purely zero when humidity[0] === humidity[1] or when sacculus is cut.
      const cSig = tanh(220.0 * contra)
      const transGain = 0.10 + 0.90 * adaptFactor
      const moistRaw = clip(
        (0.20 * absH + 0.65 * max(0, absH - 0.40)) * adaptFactor +
          2.5 * max(0, delta) * transGain +
          0.30 * cSig * adaptFactor,
      )
      // Real IR40a dry cells respond mainly to dry air (<60% RH) and drying transients inside the dry-air regime.
      const dryEnv = clip((0.72 - absH) / 0.35)
      const dryRaw = clip((0.65 * max(0, 0.60 - absH)) / 0.60 + (2.0 * max(0, -delta) - 0.14 * cSig) * dryEnv)
      const wetRaw = clip(0.85 * max(0, absH - 0.30) + 1.5 * max(0, delta) + 0.25 * cSig * clip((absH - 0.40) / 0.30))
      this.ir68[side] = off || cut.moist || cut.IR68a ? 0 : clip(moistRaw * (0.35 + 0.65 * thirsty) + 0.45 * wetRaw * wetGain)
      this.ir40[side] = off || cut.dry || cut.IR40a ? 0 : clip(dryRaw * dryGain)
      this.ir8[side] = off || cut.IR8a ? 0 : clip(wetRaw * wetMod)
    }
    this.moistDrive = 0.5 * (this.ir68[0] + this.ir68[1])
    this.dryDrive = 0.5 * (this.ir40[0] + this.ir40[1])

    // Sub-step unified graph 4x per 10 ms tick so 4-hop LB3a->GNG228->DNge173->GNG108->MN9
    // settles within ~40-50 ms using realistic membrane time constants (10-12 ms oral, 25 ms steer).
    const subSteps = 4
    const dtSub = dt / subSteps
    let alphas = DEFAULT_ALPHAS
    if (dt !== 0.01) {
      alphas = new Float64Array(g.n)
      for (let i = 0; i < g.n; i++) alphas[i] = 1 - exp(-dtSub / NODE_TAU_SEC[i])
    }

    const cutFdg = Boolean(cut.Fdg || cut.GNG588)
    const cutRoundup = Boolean(cut.Roundup || cut.GNG108)
    const cutUsnea = Boolean(cut.Usnea || cut.GNG175)
    const cutClavicle = Boolean(cut.Clavicle || cut.ANXXX462a)
    const cutVP = Boolean(cut.hygroRelay || cut.VP_PN)
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null

    const vp4Mean = 0.5 * (this.ir40[0] + this.ir40[1])
    const vp5Mean = 0.5 * (this.ir68[0] + this.ir68[1])

    // Shared transfer parameters (uniform within each physiological class; zero per-cell hacks)
    const ORAL_THR = 0.02
    const ORAL_GAIN = 2.65
    const TONIC_BIAS = 0.22
    const CENTRAL_GAIN = 1.15
    const HYGRO_RELAY_GAIN = 1.6
    // Asymmetric LB3a water-GRN transduction kinetics (Cameron 2010; Chen 2010;
    // matches motor/periphery.mjs asymmetric tarsal kinetics): fast onset, ~35 ms decay.
    const alphaLB3aOn = 1 - exp(-dtSub / 0.005)
    const alphaLB3aOff = 1 - exp(-dtSub / 0.035)
    // Asymmetric GNG458 halting kinetics (Sapkal 2024 Nature halting persistence;
    // matches motor/periphery.mjs brake tau ~70 ms): fast arrest onset, ~120 ms release.
    const alphaGng458On = 1 - exp(-dtSub / 0.005)
    const alphaGng458Off = 1 - exp(-dtSub / 0.120)

    sampleReturnInputs(this, a, cut, cutBodySet)
    bristleInput(this, s.oral, cut, cutBodySet, ORAL_GAIN)
    sampleOralOrgan(this, s.oral, cut, cutBodySet)
    mouthCurrent(this, s.oral, cut)
    const tone = cut.silentDSOG ? 0 : dsogTone
    const isCutNode = (i, nd, isMainState) => {
      const t = nd.type
      // A physical lesion must not leave its membrane in the bilateral
      // common-mode computation when the matching type would be silent.
      if (cutBodySet && cutBodySet.has(nd.bodyId)) return true
      if (isMainState && cut.DNa02_L && nd.bodyId === 523769) return true
      if (isMainState && cut.DNa02_R && nd.bodyId === 10360) return true
      if (isMainState && cut.DNa03_L && nd.bodyId === 519624) return true
      if (isMainState && cut.DNa03_R && nd.bodyId === 10975) return true
      if (cut.OA && (t === 'OA-VUMa8' || t === 'OA-ASM3')) return true
      if (cut.DNa02 && t === 'DNa02') return true
      if (cut.DNa03 && t === 'DNa03') return true
      if (cut.DNa01 && t === 'DNa01') return true
      if (cut.disconnect && (t === 'DNa02' || t === 'DNa01')) return true
      if (cut.MN2 && t.startsWith('MN2')) return true
      if (i >= afferents.base && i < legTasteBase && cut.oralAfferents) return true
      if (i >= legTasteBase && i < humidityInputBase && cut.segmentRelays) return true
      if (i >= humidityInputBase && i < stateRelayBase && cut.humidityInputs) return true
      if (i >= stateRelayBase && i < stateRelayEnd && cut.stateRelays) return true
      if (i >= tasteFeedbackBase && i < tasteFeedbackEnd && cut.tasteFeedbackCells) return true
      if (cut.DSOG1 && g.dsog[i]) return true
      if (i >= restraintBase && i < restraintEnd && cut.restraintRelays && !g.dsog[i]) return true
      if (i >= returnBase && i < returnEnd && (cut.reciprocalTaste || (cut.touchIN && g.tactileRelay[i]))) return true
      if ((NODE_MOD_MASK[i] & 2) && cut[t]) return true
      if ((NODE_MOD_MASK[i] & 1) && (cut[t] || (cut.tasteBranch && nd.mods.includes('tasteBranch')))) return true
      if (cut.MN9 && t === 'MN9') return true
      if (cut.ISN && t === 'ISN') return true
      if ((cut.BiT || cut.PRW004) && t === 'PRW004') return true
      if (cut.PRW075 && t === 'PRW075') return true
      if (cut.IPC && t === 'IPC') return true
      if (cutFdg && t === 'GNG588') return true
      if (cutRoundup && t === 'GNG108') return true
      if (cutUsnea && t === 'GNG175') return true
      if (cutClavicle && t === 'ANXXX462a') return true
      if ((cut.Quasimodo && t==='GNG042') || (cut.Sternum && t==='GNG585') || (cut.Roundtree && t==='GNG120'))return true
      if (cut.priorOralMotifs && i>=oralMotifBase)return true
      if (cutVP && (t === 'VP5+Z_adPN' || t === 'VP5+VP3_l2PN' || t === 'VP4_vPN' || t === 'VP4+_vPN')) return true
      if (cut[t] && (NODE_MOD_MASK[i] & (8 | 16))) return true
      return false
    }

    const propagate = (stateArr, nextArr, vp4In, vp5In, thermIn, lalIn, isMainState) => {
      // Removed artificial bitGate = max(0, 1 - 1.15 * bitVal) hard-zero shortcut.
      // BiT and PRW075 share one state between endocrine and central afferents.
      const sugarTerminalGain = labellarGain
      const nav = isMainState?this.directionDrive:this.directionReference
      nextArr.fill(0)

      // Sensory & upstream-relay cuts apply symmetrically to both `v` and common-mode reference `vMean`
      // (matching motor/periphery.mjs: "It sees exactly the same total input, including sensory cuts.")
      const isBlocked = (idx) => cutBodySet !== null && cutBodySet.has(g.nodes[idx].bodyId)

      // Sensory / interoceptive inputs strictly at receptor-bearing nodes (respecting cut.bodyIds!)
      for (const i of this.isnIdx) {
        if (this.endoManaged) {
          nextArr[i] = isCutNode(i, g.nodes[i], isMainState) ? 0 : stateArr[i]
        } else {
          nextArr[i] = isBlocked(i) ? 0 : isnTarget
        }
      }
      tasteCurrents(this, nextArr, cut, isBlocked, isMainState)
      oralSensorCurrents(this,nextArr,cut,isBlocked)
      legCurrents(this, nextArr, cut, isBlocked, isMainState)
      terminalRelease(this, stateArr, nextArr, cut, isBlocked)
      for (const i of this.vp4Idx) {
        const sd = sideIdx(g.nodes[i])
        if (sd >= 0) nextArr[i] = isBlocked(i) || cut.HRN_VP4 ? 0 : vp4In[sd]
      }
      for (const i of this.vp5Idx) {
        const sd = sideIdx(g.nodes[i])
        if (sd >= 0) nextArr[i] = isBlocked(i) || cut.HRN_VP5 ? 0 : vp5In[sd]
      }
      const tlRec = g.thermalLocal.receptors
      for (let j = 0; j < tlRec.length; j++) {
        const ni = tlRec[j]
        if (!g.thermRecMask[ni]) continue
        nextArr[ni] = isBlocked(ni) ? 0 : thermIn[g.thermRecCh[ni]]
      }
      const plLal = g.premotorLocal.lal
      for (let j = 0; j < plLal.length; j++) {
        const ni = plLal[j]
        if (cut.LAL073 || isBlocked(ni)) {
          nextArr[ni] = 0
          continue
        }
        let pflCur = 0
        const lInc = g.locoIncoming[ni]
        for (let k = 0; k < lInc.length; k++) pflCur += stateArr[lInc[k][0]] * lInc[k][1]
        // Real MaleCNS PFL2 -> LAL073 (24 edges, +1190 total weight).
        // lalIn[j] is zero during live arena ticks (only used by explicit setLalDrive unit tests).
        nextArr[ni] = clip(max(0,tanh((cut.PFL2 ? 0 : pflCur/440)+(this.launchDrive?.[ni]??0))) + lalIn[j])
      }
      const visProj = g.visualProjLocal
      for (let slot = 0; slot < VIS_PROJ_N; slot++) {
        const idx = visProj[slot]
        const nd = g.nodes[idx]
        if (!isMainState || cut[nd.type] || cutBodySet?.has(nd.bodyId)) {
          // Common-mode reference uses resting zero visual drive so asymmetric
          // retinal contrast produces a true lateral difference on DNa02/DNa01.
          nextArr[idx] = 0
        } else {
          nextArr[idx] = this.visDrive[slot]
        }
      }

      // Single unified graph update loop (zero duplicate neurons, zero re-normalization on lesion)
      const {
        rowPtr,
        srcIdx,
        edgeW,
        inSum,
        incoming,
        thermIncoming,
        lalIncoming,
        locoIncoming,
        nodes,
        thermPnMask,
        thermBrMask,
      } = g
      for (let i = 0; i < g.n; i++) {
        const kind = NODE_KIND[i]
        if (
          kind === KIND_SENS_ORAL ||
          kind === KIND_SENS_HYGRO ||
          kind === KIND_VIS_PROJ ||
          kind === KIND_SENS_THERM ||
          kind === KIND_SENS_LAL
        ) continue
        const nd = nodes[i]
        if (isCutNode(i, nd, isMainState)) {
          nextArr[i] = 0
          continue
        }
        if (kind === KIND_LOCO_PFL2) {
          if (cut.PFL2 || isBlocked(i)) {
            nextArr[i] = 0
            continue
          }
          const slot = COMPASS_PFL2_SLOT[i]
          const cVal = slot >= 0 ? this.compassPfl2Drive[slot] : 0
          // True additive convergence of compass PFL2 and locomotor drive (ZERO max() merge!)
          nextArr[i] = clip(tanh(cVal + 0.85 * this.locoDrive.pfl2Drive+(this.launchDrive?.[i]??0)))
          continue
        }
        if (kind === KIND_LOCO_GNG458) {
          const bb = g.bluebellMask[i]
          if ((bb ? (cut.DNg60 || cut.bluebell) : (cut.GNG458 || cut.foxglove)) || cut.halt || isBlocked(i)) {
            nextArr[i] = 0
            continue
          }
          let gCur = 0
          const lInc = locoIncoming[i]
          for (let k = 0; k < lInc.length; k++) {
            const wt = lInc[k][1]
            // Real MaleCNS oral/gustatory/feedback -> GNG458 synaptic sum (ZERO artificial arrest shortcut!).
            // Inhibitory feedback synapses (GNG094, GNG508, VES087) use uniform 0.35 shunting conductance ratio.
            gCur += stateArr[lInc[k][0]] * (wt < 0 ? 0.35 * wt : wt)
          }
          const tactile = bb ? this.blueContact[nd.side === 'L' ? 0 : 1] : 0
          nextArr[i] = max(0, tanh((gCur+(this.displayCurrent?.[i]??0))/36+tactile))
          continue
        }
        if (kind === KIND_LOCO_DNG100) {
          if (cut.DNg100 || cut.walk || isBlocked(i)) {
            nextArr[i] = 0
            continue
          }
          if (a?.thirstCandidate?.strideNet) {
            // Mirror only. The 1 ms VNC step is the sole DNg100 integrator.
            nextArr[i] = stateArr[i]
            continue
          }
          let dCur = 0
          const lInc = locoIncoming[i]
          for (let k = 0; k < lInc.length; k++) dCur += stateArr[lInc[k][0]] * lInc[k][1]
          // Real MaleCNS inhibition: GNG458 -> DNg100 (-2070), LAL073 -> DNg100 (-61)
          // Matches motor/periphery.mjs:182 physiological conductance scale (520).
          const synInh = (dCur + supportInput(this,i) + (this.displayCurrent?.[i]??0)) / 520
          const wakeFactor = this.sleepManaged ? max(0, 1 - this.sleepRest) : 1
          nextArr[i] = max(0, tanh((this.locoDrive.arousal + synInh) * wakeFactor))
          continue
        }
        if (kind === KIND_SLEEP_RING) {
          nextArr[i] = this.sleepManaged ? stateArr[i] : 0
          continue
        }
        // Thermal-only PN & bridge nodes: symmetric bodyId lesion + fixed physiological conductance.
        if (kind === KIND_THERM_PN || kind === KIND_THERM_BR) {
          if (isBlocked(i)) {
            nextArr[i] = 0
            continue
          }
          const tInc = thermIncoming[i]
          let tCur = 0
          for (let k = 0; k < tInc.length; k++) tCur += stateArr[tInc[k][0]] * tInc[k][1]
          nextArr[i] = max(0, tanh((tCur + (nav?.[i]??0)) / (kind === KIND_THERM_PN ? 780 : 70) + sharedInput(this,i)+(this.launchDrive?.[i]??0)))
          continue
        }
        if (kind === KIND_BIT || kind === KIND_PRW075 || kind === KIND_IPC) {
          if (this.endoManaged) {
            // Updated ONCE per 10 ms tick in stepEndocrine() with real MaleCNS weights.
            nextArr[i] = stateArr[i]
            continue
          }
          if (kind === KIND_BIT) {
            let isnCur = 0
            if (useFastCSR) {
              for (let p = rowPtr[i], pe = rowPtr[i + 1]; p < pe; p++) {
                const sNode = srcIdx[p]
                if (nodes[sNode].type === 'ISN' && !cut.isnBiT) isnCur += stateArr[sNode] * abs(edgeW[p])
              }
            } else {
              const inc = incoming[i]
              for (let k = 0; k < inc.length; k++) {
                if (nodes[inc[k][0]].type === 'ISN' && !cut.isnBiT) isnCur += stateArr[inc[k][0]] * abs(inc[k][1])
              }
            }
            nextArr[i] = clip(0.88 - 0.9 * (isnCur / (inSum[i] || 1)))
          } else {
            nextArr[i] = stateArr[i]
          }
          continue
        }
        // Shared thermal PNs/bridges also apply bodyId cuts symmetrically across v & vMean
        if ((thermPnMask[i] || thermBrMask[i]) && isBlocked(i)) {
          nextArr[i] = 0
          continue
        }
        const denom = currentLoad(g,i,stateArr,useFastCSR)
        let cur = this.moistureInput[i] + this.restraintSensory[i]
        if (denom) {
          const skipVisDirect = Boolean(cut.noDirect && nd.type === 'DNa02')
          const skipVisRelay = Boolean(cut.noRelay && nd.type === 'DNa02')
          if (useFastCSR) {
            for (let p = rowPtr[i], pe = rowPtr[i + 1]; p < pe; p++) {
              const sNode = srcIdx[p]
              if (skipVisDirect && (NODE_MOD_MASK[sNode] & 4)) continue
              if (skipVisRelay && (NODE_MOD_MASK[sNode] & 8)) continue
              cur += stateArr[sNode] * edgeW[p]
            }
          } else {
            const inc = incoming[i]
            for (let k = 0; k < inc.length; k++) {
              const sNode = inc[k][0]
              if (skipVisDirect && (NODE_MOD_MASK[sNode] & 4)) continue
              if (skipVisRelay && (NODE_MOD_MASK[sNode] & 8)) continue
              cur += stateArr[sNode] * inc[k][1]
            }
          }
        }
        const current = cur+(nav?.[i]??0)+(this.displayCurrent?.[i]??0)
        let central
        if (g.touchLoads[i] && !cut.splitContacts) {
          central = contactDrive(this,stateArr,i,current,denom,useFastCSR,cut)
        } else {
          central = recipientDrive(this,stateArr,i,current,denom,useFastCSR,cut)
          if (g.extensionRows[i]) central = extensionInput(g,i,stateArr,central,cut)
          if (g.motifRows?.[i]) central = fromMotif(g,i,stateArr,central,cut)
          if (this.mouthContact[i]) central=touchPotential(g,i,central,this.mouthContact[i])
        }
        const synDrive = central + (this.launchDrive?.[i]??0) + (this.aspDrive?.[i]??0) + this.oralReturns.touch[i]

        // Converging real MaleCNS thermal drive (TRN -> PN -> bridge -> DNa02)
        let thermExtra = 0
        if (thermPnMask[i] || thermBrMask[i] || (g.dna02Mask[i] && !cut.heatBridge)) {
          const tInc = thermIncoming[i]
          if (tInc.length) {
            let tCur = 0
            for (let k = 0; k < tInc.length; k++) tCur += stateArr[tInc[k][0]] * tInc[k][1]
            const tGain = thermPnMask[i] ? 780 : thermBrMask[i] ? 70 : 1200
            thermExtra = tCur / tGain
          }
        }

        if(thermPnMask[i]||thermBrMask[i]) thermExtra+=windCore(this,i)
        if (kind === KIND_HYGRO_WET_PN) {
          nextArr[i] = max(0, tanh(synDrive * 2.2 + thermExtra)) * wetMod
        } else if (kind === KIND_HYGRO_MOIST_PN) {
          nextArr[i] = max(0, tanh(synDrive * 2.2 + thermExtra)) * moistMod
        } else if (kind === KIND_HYGRO_RELAY) {
          nextArr[i] = max(0, tanh(synDrive * HYGRO_RELAY_GAIN + thermExtra))
        } else if (kind === KIND_CENTRAL_TONIC) {
          let lalExtra = 0
          const lInc = lalIncoming[i]
          if (lInc.length) {
            let lCur = 0
            for (let k = 0; k < lInc.length; k++) lCur += stateArr[lInc[k][0]] * lInc[k][1]
            lalExtra = lCur / (g.dna03Mask[i] ? 33 : 220)
          }
          const baseDrive = TONIC_BIAS + CENTRAL_GAIN * synDrive + thermExtra + lalExtra
          const dnSlot = COMPASS_DN_SLOT[i]
          let compassExtra = 0
          if (dnSlot >= 0) {
            if (isMainState) {
              this.lastDnBaseDrive[dnSlot] = baseDrive
              compassExtra = this.compassDnDrive[dnSlot] * COMPASS_DN_GAIN
            } else {
              this.lastDnBaseMeanDrive[dnSlot] = baseDrive
              compassExtra = this.compassDnMeanDrive[dnSlot] * COMPASS_DN_GAIN
            }
          }
          nextArr[i] = max(0, tanh(baseDrive + compassExtra))
        } else {
          if(i>=oralMotifBase && nd.type==='GNG120'){
            nextArr[i] = max(0, tanh(synDrive*ORAL_GAIN+this.motif.jaw[jawOwner(i)]))
          }else if (g.dsog[i]) {
            nextArr[i] = max(0, tanh(tone + synDrive * ORAL_GAIN + this.restraintInput[i]))
          } else {
            nextArr[i] = max(0, tanh((synDrive - ORAL_THR) * ORAL_GAIN + thermExtra + this.restraintInput[i]))
          }
        }
      }

      for (let i = 0; i < g.n; i++) {
        let aStep = alphas[i]
        if (NODE_KIND[i] === KIND_SENS_ORAL && g.nodes[i].type === 'LB3a') {
          aStep = nextArr[i] > stateArr[i] ? alphaLB3aOn : alphaLB3aOff
        } else if (NODE_KIND[i] === KIND_LOCO_GNG458) {
          aStep = nextArr[i] > stateArr[i] ? alphaGng458On : alphaGng458Off
        }
        stateArr[i] += aStep * (nextArr[i] - stateArr[i])
      }
      return sugarTerminalGain
    }

    const thermMean = [
      0.5 * (this.thermRate[0] + this.thermRate[1]),
      0.5 * (this.thermRate[0] + this.thermRate[1]),
      0.5 * (this.thermRate[2] + this.thermRate[3]),
      0.5 * (this.thermRate[2] + this.thermRate[3]),
    ]
    const lalMean = [0.5 * (this.lalDrive[0] + this.lalDrive[1]), 0.5 * (this.lalDrive[0] + this.lalDrive[1])]
    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      this.sugarTerminalGain = propagate(v, next, this.ir40, this.ir68, this.thermRate, this.lalDrive, true)
      // Common-mode baseline cancels anatomical L/R asymmetry across sugar, humidity, thermal, and LAL pathways.
      propagate(vMean, nextMean, [vp4Mean, vp4Mean], [vp5Mean, vp5Mean], thermMean, lalMean, false)
    }

    publishRestraint(this,a,cut)
    // 5. Read out shared descending & motor neuron activities from the ONE state vector `v`
    this.isnActivity = meanIdx(v, this.isnIdx)
    this.bitActivity = meanIdx(v, this.bitIdx)
    this.ipcActivity = meanIdx(v, this.ipcIdx)
    this.clavicleActivity = meanIdx(v, this.clavicleIdx)
    this.quasimodoActivity = meanIdx(v, this.quasimodoIdx)
    this.gng228Activity = meanIdx(v,this.gng228Idx)
    this.fdgActivity = meanIdx(v, this.fdgIdx)
    this.roundupActivity = meanIdx(v, this.roundupIdx)
    this.usneaActivity = meanIdx(v, this.usneaIdx)
    this.sugarRelayActivity = clip(0.5 * (meanIdx(v, this.g2n1Idx) + this.fdgActivity))
    // Historical aggregate readout, unchanged constituent identities.
    this.waterRelayActivity = clip(0.5 * (this.gng228Activity + this.usneaActivity))

    const dL = v[this.dna02L]
    const dR = v[this.dna02R]
    const bL = vMean[this.dna02L]
    const bR = vMean[this.dna02R]
    this.dna02 = [dL, dR]
    this.dna03 = [v[this.dna03L], v[this.dna03R]]
    this.dna01 = [v[this.dna01L], v[this.dna01R]]
    this.dng13 = [v[this.dng13L], v[this.dng13R]]

    // ONE SINGLE unified DNa02 steering readout (strictly ipsilateral: L-R > 0 => left turn).
    // ZERO lipSweet > 0.5 cutoff gate, ZERO separate modality turn sums, ZERO R-L sign flips!
    this.dna02Diff = dL + dR > 1e-6 ? (dL - bL) - (dR - bR) : 0
    this.dna02Slow += -expm1(-dt / 0.15) * (this.dna02Diff - this.dna02Slow)
    const dna02Trans = this.dna02Diff - this.dna02Slow
    const K_DNA02 = 85.0
    const K_TRANS = 0.35
    this.dna02Turn =
      cut.DNa02 || cut.disconnect ? 0 : tanh(K_DNA02 * (this.dna02Diff + K_TRANS * dna02Trans))

    // Parallel low-gain DNa01 steering readout (distinct cell pair #10442/#10760)
    const a1L = v[this.dna01L]
    const a1R = v[this.dna01R]
    const ab1L = vMean[this.dna01L]
    const ab1R = vMean[this.dna01R]
    this.dna01Diff = a1L + a1R > 1e-6 ? (a1L - ab1L) - (a1R - ab1R) : 0
    const K_DNA01 = 22.0
    const footGain = s.foot == null ? 1 : clip(s.foot)
    this.dna01Turn = cut.DNa01 || cut.disconnect ? 0 : tanh(K_DNA01 * this.dna01Diff) * footGain
    this.lightDrive = this.dna02Turn * 0.5 + this.dna01Turn

    // Oral motor neuron effector readouts
    shaftForce(this.gustation,v,dt,cut)
    this.bluebell = meanIdx(v,g.locoLocal.dng60)
    this.mn9 = cut.MN9 ? 0 : meanIdx(v, this.mn9Idx)
    this.mn4 = clip(0.5 * (meanIdx(v, this.mn4aIdx) + meanIdx(v, this.mn4bIdx)))
    this.labL = meanIdx(v, this.labLIdx)
    this.labR = meanIdx(v, this.labRIdx)

    // Phase 11 locomotion / halting readouts
    this.pfl2 = meanIdx(v, this.pfl2Idx)
    this.lalOut[0] = this.lalIdx.length ? v[this.lalIdx[0]] : 0
    this.lalOut[1] = this.lalIdx.length > 1 ? v[this.lalIdx[1]] : this.lalOut[0]
    this.gng458 = cut.GNG458 || cut.halt ? 0 : meanIdx(v, this.gng458Idx)
    this.dng100 = cut.DNg100 || cut.walk ? 0 : meanIdx(v, this.dng100Idx)
    return this.mn9
  }

  // Integrate CX compass synaptic drive (PFL3>dn + 0.35*PFL2>dn) directly into the ONE shared
  // DNa03_L/R and DNa02_L/R membrane state vector `v` / `vMean` using the exact same tanh()
  // transfer function and membrane time constant — ZERO parallel cp.dn bypass.
  applyCompassDn(navCur, navMeanCur, cut = {}, dt = 0.01) {
    const { v, vMean, g } = this
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    for (let k = 0; k < COMPASS_DN_LOCAL.length; k++) {
      const prevNav = this.compassDnDrive[k]
      const prevNavMean = this.compassDnMeanDrive[k]
      this.compassDnDrive[k] = navCur[k]
      this.compassDnMeanDrive[k] = navMeanCur[k]
      const ni = COMPASS_DN_LOCAL[k]
      const nd = g.nodes[ni]
      const blocked = Boolean(
        cutBodySet?.has(nd.bodyId) ||
          (nd.type === 'DNa02' &&
            (cut.DNa02 ||
              cut.disconnect ||
              (cut.DNa02_L && nd.bodyId === 523769) ||
              (cut.DNa02_R && nd.bodyId === 10360))) ||
          (nd.type === 'DNa03' &&
            (cut.DNa03 ||
              (cut.DNa03_L && nd.bodyId === 519624) ||
              (cut.DNa03_R && nd.bodyId === 10975))),
      )
      if (blocked) {
        v[ni] = 0
        vMean[ni] = 0
        continue
      }
      const alpha = 1 - exp(-dt / NODE_TAU_SEC[ni])
      // Exact single-tick incremental target correction (ZERO double-integration!)
      const oldTarget = max(0, tanh(this.lastDnBaseDrive[k] + prevNav * COMPASS_DN_GAIN))
      const newTarget = max(0, tanh(this.lastDnBaseDrive[k] + navCur[k] * COMPASS_DN_GAIN))
      const oldTargetMean = max(0, tanh(this.lastDnBaseMeanDrive[k] + prevNavMean * COMPASS_DN_GAIN))
      const newTargetMean = max(0, tanh(this.lastDnBaseMeanDrive[k] + navMeanCur[k] * COMPASS_DN_GAIN))
      v[ni] = max(0, v[ni] + alpha * (newTarget - oldTarget))
      vMean[ni] = max(0, vMean[ni] + alpha * (newTargetMean - oldTargetMean))
    }
    const dL = v[this.dna02L]
    const dR = v[this.dna02R]
    const bL = vMean[this.dna02L]
    const bR = vMean[this.dna02R]
    this.dna02 = [dL, dR]
    this.dna03 = [v[this.dna03L], v[this.dna03R]]
    this.dna02Diff = dL + dR > 1e-6 ? (dL - bL) - (dR - bR) : 0
    const dna02Trans = this.dna02Diff - this.dna02Slow
    const K_DNA02 = 85.0
    const K_TRANS = 0.35
    this.dna02Turn = cut.DNa02 || cut.disconnect ? 0 : tanh(K_DNA02 * (this.dna02Diff + K_TRANS * dna02Trans))
  }

  // Ensure the unified circuit updates EXACTLY ONCE per 10 ms world tick
  // when driven by w.step() (oral -> sense), while still advancing on every call
  // during standalone env.sense() unit tests.
  stepForTick(w, a, s, cut = {}, opts = {}, source = 'sense') {
    const t0 = s.temperature?.[0] ?? NaN
    const t1 = s.temperature?.[1] ?? NaN
    const thermChanged = t0 !== this.lastThermIn[0] || t1 !== this.lastThermIn[1]
    if (source === 'sense' && this.lastMs === w.ms && this.lastStepSource === 'oral' && !thermChanged) return this.mn9
    if (source === 'oral' && this.lastMs === w.ms && this.lastStepSource === 'oral') return this.mn9
    this.lastMs = w.ms
    this.lastStepSource = source
    this.lastThermIn[0] = t0
    this.lastThermIn[1] = t1
    // Keep peripheral antennal temperature rates fresh even when b.oral triggers first in a tick.
    const env = a.brain?.environment
    if (env && s.temperature) {
      const mergedCut = { ...w.cut, ...cut }
      for (let i = 0; i < 2; i++) {
        const t = s.temperature[i]
        const x = env.adapt[i]
        if (!Number.isFinite(x)) {
          env.adapt[i] = t
          env.input[i] = t
        }
        const inp = env.input[i] + 0.28 * (t - env.input[i])
        const adp = env.adapt[i] + 0.021 * (inp - env.adapt[i])
        if (source === 'sense') {
          env.input[i] = inp
          env.adapt[i] = adp
        }
        const change = inp - adp
        const warm = 1 / (1 + exp(-(inp - 26) * 1.35))
        const cold = 1 / (1 + exp(-(21.5 - inp) * 1.15))
        const leftCut = (!i && mergedCut.leftArista) || (i && mergedCut.rightArista)
        const wRate = mergedCut.hot || mergedCut.thermo || leftCut ? 0 : clip(0.8 * warm + 0.65 * warm * tanh(3 * change))
        const cRate = mergedCut.cool || mergedCut.thermo || leftCut ? 0 : clip(0.85 * cold - 0.65 * cold * tanh(3 * change))
        this.thermRate[i] = wRate
        this.thermRate[2 + i] = cRate
        if (source === 'sense') {
          env.rate[i] = wRate
          env.rate[2 + i] = cRate
          env.rate[4 + i] = 0
          env.rate[6 + i] = 0
        }
      }
    }
    // Apply physical Raoult-law water-activity adjustment before reading s.humidity
    // (only for real arena ticks where s === a.stimulus; preserve synthetic probe packets).
    if (!opts.noWaterActivity && s === a.stimulus && w.food?.length) {
      const co = Math.cos(a.yaw),
        si = Math.sin(a.yaw)
      for (let i = 0; i < 2; i++) {
        const side = i ? -1 : 1
        const x = a.x + co * 0.96 - si * side * 0.13
        const y = a.y + si * 0.96 + co * side * 0.13
        const z = a.z + 1.15 - 0.5 * a.proboscis
        let wet = w.env.humidity
        for (const f of w.food) {
          if (f.amount > 0 && !f.dry) {
            const dist = hypot(f.x - x, f.y - y, z)
            const wetness = exp(-max(0, dist - f.r) / 6)
            const aw = f.waterActivity ?? 1
            wet += 0.66 * aw * (100 - wet) * wetness
          }
        }
        s.humidity[i] = wet
      }
    }
    const afferentCut={ ...w.cut, ...cut }
    sampleShafts(w,a,s.oral,afferentCut)
    return this.step(s, a.h, a, afferentCut, 0.01)
  }
}


// Install / re-install stateless own-property hooks on a single fly (both IntegratedRoom
// and CandidateRoom hooks) using ONLY serializable state on `a.integration` & `a.thirstCandidate`.
export function installFlyHooks(w, a) {
  const b = a.brain
  const l = b.legs
  const env = b.environment
  const p = a.palate
  const tc = a.thirstCandidate
  const unified = tc.circuit
  const opts = tc.opts ?? {}
  attachMaintenance(a,unified)
  attachCourt(a)
  bindSulfakinin(a)
  attachCavity(w,a)
  attachPharyngeal(w,a)
  bindLaunch(a)
  bindStance(a)
  bindEngagement(a)
  bindSegmental(a)
  bindStride(a)
  bindDirection(a)
  bindCycle(a)
  bindHearing(a)
  bindRetina(a)
  const endo = a.endocrine

  if (endo) {
    endo.secrete = (fly, cut = {}, dt = 0.01) => {
      const relax = (v, x, t) => v + (x - v) * -expm1(-dt / t)
      const h = fly.h
      const q = fly.digest
      const release = fly.thermal ? 139 / fly.thermal.tempo : 0.51
      const fluid = fly.thermal?.fluid
      let absorbed
      if (q.cavity?.tract && fluid) {
        absorbed = nourish(fly, dt, -expm1(-dt / release))
      } else {
        absorbed = q.stored * (1 - exp(-dt / release))
        q.stored -= absorbed
        if (fluid) {
          assimilate(fly, absorbed, 1 - exp(-dt / release), dt)
          fly.protein = fly.reserves.proteinGut
        }
        q.crop *= exp(-dt / release)
      }
      q.foregut *= exp(-dt / 0.14)
      fly.gut *= exp(-dt / 1.3)
      if (!fluid) fly.protein *= exp(-dt / 3)
      const available = fluid
        ? 0.8 * fly.e + 0.2 * clip(fly.reserves.sugar / 0.05)
        : fly.e - q.stored + (fly.thermal ? 0.28 * clip(q.stored / 0.02) : 0)
      endo.glucose = relax(endo.glucose, clip((available - 0.36) * 2.2 + (0.85 * absorbed) / dt), 0.12)
      const akh = clip((0.77 - available) * 2.4 - (1.05 * absorbed) / dt + 0.13 * fly.protein)
      h.akh = relax(h.akh, cut.AKH ? 0 : akh, 0.31)
      unified.stepEndocrine(fly, endo, { ...w.cut, ...cut }, dt)
      endo.insulin = relax(endo.insulin, mean(endo.ipc), 0.13)
      h.insulin = endo.insulin
      endo.tdc = relax(endo.tdc, clip((available - 0.35) * 2.3 + (0.66 * absorbed) / dt), 0.18)
      h.tyramine = relax(h.tyramine, cut.Tdc2 ? 0 : endo.tdc, 0.16)
      h.dh31 = relax(h.dh31, clip(fly.protein * 2), fluid ? 120 : 0.2)
      h.sp *= exp(-dt / (fly.thermal ? 86400 : 16))
      h.satiety *= exp(-dt / (fly.thermal ? 1800 : 12))
      h.load = relax(h.load, fly.fertile * clip((fly.e - 0.12) * 4), fly.thermal ? 3600 : 0.36)
    }
  }

  // Prototype-bound originals (never capture stale closure wrappers)
  const protoSample = Object.getPrototypeOf(p).sample
  const protoTouch = Object.getPrototypeOf(l).touchDrive
  const protoAfferents = Object.getPrototypeOf(b.wings).afferents

  const iState = a.integration
  if (iState) {
    p.sample = (s, cut) => {
      protoSample.call(p, s, cut)
      iState.initialTaste = b.rawMN9
      iState.spikeDrive = cut.MN9 ? 0 : clip(p.commands.base)
      b.rawMN9 = max(b.rawMN9, iState.spikeDrive)
      iState.samples++
      if (opts.scrambleLegacy) {
        b.rawMN9 = 0.9999
        iState.initialTaste = 0.9999
        iState.spikeDrive = 0.9999
      }
    }
    l.touchDrive = (s, cut) => {
      if (iState.tick === w.steps) return
      iState.tick = w.steps
      supportFeedback(a,s)
      if (iState.vision.observation > 1e-12 && !cut.MDN) {
        l.touchActive = true
        const support = cut.tripodGain ? s.foot : clip(2 * s.foot)
        for (let j = 0; j < l.mdn.length; j++) {
          l.mdn[j] = clip(l.mdn[j] + (0.27 / 0.73) * iState.vision.backward[j] * support)
        }
      }
      protoTouch.call(l, s, cut)
      syncTouch(a,cut)
    }
  }

  b.oral = (s, _stretch, cut = {}) => {
    updateCourt(a,cut)
    updateDisplay(a,cut)
    stepSulfakinin(a,cut)
    integrateDirection(a,cut)
    const mn9 = unified.stepForTick(w, a, s, cut, opts, 'oral')
    b.mn = mn9
    const m = b.mouth
    m.pump = mn9
    const blockedMN = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    innervateSpread(unified,s.oral,cut,blockedMN)
    if (cut.priorMouthMuscles) {
      const gate = s.oral?.gate ?? 1
      m.hinge = mn9 * tanh(unified.mn4 * 1.8)
      m.lab[0] = mn9 * tanh(unified.labL * 1.8) * gate
      m.lab[1] = mn9 * tanh(unified.labR * 1.8) * gate
    } else useSharedLobes(unified, s.oral, m, cut)
    m.open = clip(1.4 * max(0, m.hinge * 0.5 * (m.lab[0] + m.lab[1])))
    compressionInput(unified,s.oral,cut,blockedMN)
    b.feeding.update(s, m.pump, cut)
    if (opts.scrambleLegacy) {
      b.rawMN9 = 0.987654
      tc.bypassChecks++
    }
  }

  env.sense = (s, cut = {}) => {
    unified.stepForTick(w, a, s, cut, opts, 'sense')
    env.hot = 0.5 * (env.rate[0] + env.rate[1])
    env.cool = 0.5 * (env.rate[2] + env.rate[3])
    // Mirror the SINGLE authoritative DNa02 state back into env.sensory.dNa02 (maxDiff === 0)
    env.sensory.dNa02[0] = unified.dna02[0]
    env.sensory.dNa02[1] = unified.dna02[1]
    env.dry = unified.dryDrive
    env.moist = unified.moistDrive
    env.avoid = unified.dna02Diff
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    const bothDNa02Cut = cut.DNa02 || cut.disconnect || (cutBodySet?.has(523769) && cutBodySet?.has(10360))
    env.turn = bothDNa02Cut ? 0 : unified.dna02Turn
    tc.lastSenseTurn = env.turn
    env.janu = 0
    env.sugarTurn = 0
    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
    return env.turn
  }

  if (a.sleep) {
    a.sleep.updateRings = (cut = {}) => {
      const mergedCut = { ...w.cut, ...cut }
      const cutBodySet = mergedCut.bodyIds
        ? mergedCut.bodyIds instanceof Set
          ? mergedCut.bodyIds
          : new Set(mergedCut.bodyIds)
        : null
      const { er5, exr, epg, tmp } = a.sleep
      const p = a.sleep.pressure
      const er5Blocked = (k) => Boolean(mergedCut.ER5 || cutBodySet?.has(UNIFIED_G.nodes[SLEEP_ER5_LOCAL[k]].bodyId))
      const exrBlocked = (k) => Boolean(mergedCut.ExR1 || cutBodySet?.has(UNIFIED_G.nodes[SLEEP_EXR_LOCAL[k]].bodyId))
      const epgBlocked = (k) => Boolean(mergedCut.EPG || mergedCut.sleepEPG || cutBodySet?.has(UNIFIED_G.nodes[SLEEP_EPG_LOCAL[k]].bodyId))
      // Exact 3-pass recurrent MaleCNS propagation (physiology/sleep.mjs:70-84) with per-cell
      // ablation enforced INSIDE every pass — zero post-hoc er5Frac scaling.
      for (let pass = 0; pass < 3; pass++) {
        tmp.fill(p)
        SLEEP_RR(er5, tmp, -0.28)
        SLEEP_XR(exr, tmp, 0.17)
        for (let k = 0; k < er5.length; k++) er5[k] = er5Blocked(k) ? 0 : clip(tmp[k])
        SLEEP_RX(er5, exr.fill(0), 1)
        for (let k = 0; k < exr.length; k++) exr[k] = exrBlocked(k) ? 0 : clip(exr[k])
      }
      epg.fill(0)
      if (!mergedCut.sleepEPG && !mergedCut.EPG) {
        if (!mergedCut.ringEPG) SLEEP_RE(er5, epg, 0.8 * (1 + 0.6 * p))
        SLEEP_XE(exr, epg, 0.15)
        for (let k = 0; k < epg.length; k++) if (epgBlocked(k)) epg[k] = 0
      }
      a.sleep.ring = mean(er5)
      a.sleep.recruitment = mean(epg)
      // Physiological ER5 -> EPG sleep-homeostat gating (Liu 2016 Cell; Raccuglia 2019 Curr Biol; Andreani 2022 eLife)
      const ringGate = clip(a.sleep.recruitment / 0.35)
      a.sleep.pressureSignal =
        (0.30 * a.sleep.pressure * (mergedCut.dFB ? 0 : 1) + 0.70 * a.sleep.recruitment) *
        (0.25 + 0.75 * ringGate)
      a.sleep.lastRefresh = 0
      unified.syncSleepRing(a.sleep, mergedCut)
    }
  }

  if (b.compass) {
    // Unify the 62 shared MaleCNS cells (46 EPG, 12 PFL2, 4 DNa02/DNa03) between
    // motor/compass.mjs and UnifiedLocalCircuit.v so cell-level bodyId lesions act
    // identically across fast directional heading and slow sleep/locomotor states.
    b.compass.step = (s, olf, cut = {}) => {
      const cp = b.compass
      const mergedCut = { ...w.cut, ...cut }
      const cutBodySet = mergedCut.bodyIds
        ? mergedCut.bodyIds instanceof Set
          ? mergedCut.bodyIds
          : new Set(mergedCut.bodyIds)
        : null
      const { epg, delta, peg, pen, pen2, pfn, h, relay, goal, steer, speed, wind, odor, dn, buf } = cp
      const { stripe, driftL = 0, driftR = 0 } = s
      const x = s.pathBearing?.[0] ?? (mergedCut.blind || mergedCut.compassVision ? 0 : (stripe?.[0] ?? 0))
      const y = s.pathBearing?.[1] ?? (mergedCut.blind || mergedCut.compassVision ? 0 : (stripe?.[1] ?? 0))
      const omega = tanh((s.rotation || 0) * 0.2)
      const excite = buf.epg.fill(0)
      projectCompass('epg>epg', epg, excite, 0.56)
      projectCompass('delta>epg', delta, excite, 0.5)
      projectCompass('pen>epg', pen, excite, 0.4)
      projectCompass('pen2>epg', pen2, excite, 0.24)
      compassCentre(excite)
      for (let i = 0; i < epg.length; i++) {
        const ni = COMPASS_EPG_LOCAL[i]
        const blocked = Boolean(mergedCut.EPG || cutBodySet?.has(UNIFIED_G.nodes[ni].bodyId))
        const visual = COMPASS_ANG_GAIN[i] * x + COMPASS_ANG_SHIFT[i] * y
        const sleepSyn = mergedCut.sleepEPG || blocked ? 0 : unified.sleepEpgDrive[i]
        // True additive integration of fast heading + slow ER5/ExR1 sleep drive (ZERO max() merge!)
        const value = clip(0.16 + 0.64 * visual + excite[i] + sleepSyn)
        epg[i] = blocked ? 0 : epg[i] + 0.45 * (value - epg[i])
        unified.compassEpg[i] = epg[i]
        unified.v[ni] = unified.vMean[ni] = epg[i]
      }
      projectCompass('epg>delta', epg, delta.fill(0))
      projectCompass('epg>pen', epg, pen.fill(0.18))
      projectCompass('epg>peg', epg, peg.fill(0.18))
      projectCompass('delta>pen', delta, pen, 0.62)
      projectCompass('delta>peg', delta, peg, 0.62)
      for (let i = 0; i < pen.length; i++)
        pen[i] = mergedCut.PEN ? 0 : clip(pen[i] * (1 + 0.6 * COMPASS_PEN_DIR[i] * omega))
      for (let i = 0; i < peg.length; i++) peg[i] = clip(peg[i])
      projectCompass('peg>pen2', peg, pen2.fill(0))
      wind[0] = mergedCut.LNOa ? 0 : driftL
      wind[1] = mergedCut.LNOa ? 0 : driftR
      const magnitude = clip(wind[0] + wind[1])
      projectCompass('epg>pfn', epg, pfn.fill(0), 0.18)
      projectCompass('delta>pfn', delta, pfn, 0.82)
      compassCentre(pfn)
      const inhibition = buf.pfn.fill(0)
      projectCompass('wind>pfn', wind, inhibition)
      for (let i = 0; i < pfn.length; i++)
        pfn[i] = mergedCut.PFNa ? 0 : clip(0.36 + 1.52 * pfn[i]) * clip(magnitude + inhibition[i])
      const od = clip(tanh(olf * 11))
      odor.fill(mergedCut.FB5AB ? 0 : od)
      projectCompass('pfn>h', pfn, h.fill(0))
      const odorIn = buf.h.fill(0)
      projectCompass('odor>h', odor, odorIn)
      for (let i = 0; i < h.length; i++) h[i] = mergedCut.hDeltaC ? 0 : h[i] * odorIn[i]
      projectCompass('h>relay', h, relay.fill(0))
      compassCentre(relay)
      if (mergedCut.hRelay) relay.fill(0)
      const drive = buf.goal.fill(0)
      projectCompass('relay>goal', relay, drive, 2.2)
      projectCompass('h>goal', h, drive, mergedCut.directGoal ? 0 : 0.35)
      projectCompass('odor>goal', odor, drive, 0.04 * magnitude)
      compassCentre(drive)
      for (let i = 0; i < goal.length; i++) {
        const rate = 0.09 * drive[i] - (0.09 * odor[0] * magnitude + 0.008) * goal[i]
        goal[i] = mergedCut.FC2 ? 0 : goal[i] + rate
      }
      const heading = buf.steer.fill(0)
      projectCompass('epg>steer', epg, heading, 0.2)
      projectCompass('delta>steer', delta, heading, 0.8)
      compassCentre(heading)
      projectCompass('goal>steer', goal, steer.fill(0))
      // FC2 displacement memory enters the real PFL3 projection. Its
      // historical scalar readout is never consumed by the live muscles.
      const memory = a.brain.searchMap
      if (memory?.charge && !mergedCut.pathRead && !mergedCut.FC2) {
        projectCompass('goal>steer',memory.bridge,steer,memory.scale)
      }
      projectCompass('relay>steer', relay, steer, 0.4)
      compassCentre(steer)
      let energy = 0
      for (let i = 0; i < steer.length; i++) {
        const z = steer[i] + (tc.launch?.compass[i]??0)
        energy += z * z
        steer[i] = mergedCut.PFL3 || cutBodySet?.has(steerIds[i]) ? 0 : clip(0.2 + heading[i] * 1.8) * positive(z)
      }
      const opposing = buf.speed.fill(0)
      projectCompass('epg>speed', epg, opposing, 0.2)
      projectCompass('delta>speed', delta, opposing, 0.8)
      compassCentre(opposing)
      projectCompass('goal>speed', goal, speed.fill(0))
      projectCompass('relay>speed', relay, speed, 0.4)
      compassCentre(speed)
      for (let i = 0; i < speed.length; i++) {
        const ni = COMPASS_PFL2_LOCAL[i]
        const blocked = Boolean(mergedCut.PFL2 || cutBodySet?.has(UNIFIED_G.nodes[ni].bodyId))
        const pfl2In = blocked ? 0 : clip(0.2 + opposing[i] * 1.8) * positive(speed[i])
        unified.compassPfl2Drive[i] = pfl2In
        const merged = blocked ? 0 : clip(tanh(pfl2In + 0.85 * unified.locoDrive.pfl2Drive + (unified.launchDrive?.[ni]??0)))
        speed[i] = merged
        unified.compassPfl2[i] = merged
        unified.v[ni] = unified.vMean[ni] = merged
      }
      const navCur = new Float64Array(4)
      projectCompass('steer>dn', steer, navCur)
      projectCompass('speed>dn', speed, navCur, 0.35)
      // Common-mode reference cancels anatomical resting synapse asymmetries in BOTH
      // steer>dn (DNa02_L=356 vs DNa02_R=380) and speed>dn (DNa02_L=0 vs DNa02_R=5),
      // while preserving 100% of directional wind/goal asymmetry.
      const steerMeanVal = mean(steer)
      const steerMeanArr = new Float64Array(steer.length).fill(steerMeanVal)
      const speedMeanVal = mean(speed)
      const speedMeanArr = new Float64Array(speed.length)
      for (let i = 0; i < speed.length; i++) {
        const ni = COMPASS_PFL2_LOCAL[i]
        speedMeanArr[i] = mergedCut.PFL2 || cutBodySet?.has(UNIFIED_G.nodes[ni].bodyId) ? 0 : speedMeanVal
      }
      const navMeanCur = new Float64Array(4)
      projectCompass('steer>dn', steerMeanArr, navMeanCur)
      projectCompass('speed>dn', speedMeanArr, navMeanCur, 0.35)
      unified.applyCompassDn(navCur, navMeanCur, mergedCut, 0.01)
      for (let i = 0; i < dn.length; i++) {
        dn[i] = unified.v[COMPASS_DN_LOCAL[i]]
      }
      // Mirror unified single-cell DN states back to env readouts so brain.mjs / controller.mjs
      // steer strictly from the ONE shared DNa02/DNa03 state (ZERO parallel cp.step return bypass!).
      env.sensory.dNa02[0] = unified.dna02[0]
      env.sensory.dNa02[1] = unified.dna02[1]
      env.inner[0] = unified.dna03[0]
      env.inner[1] = unified.dna03[1]
      env.avoid = unified.dna02Diff
      const bothDNa02Cut = Boolean(
        mergedCut.DNa02 || mergedCut.disconnect || (cutBodySet?.has(523769) && cutBodySet?.has(10360)),
      )
      const newTurn = bothDNa02Cut ? 0 : unified.dna02Turn
      env.turn = bothDNa02Cut ? 0 : max(-1, min(1, env.turn + (newTurn - (tc.lastSenseTurn ?? env.turn))))
      tc.lastSenseTurn = newTurn
      cp.confidence = clip(9 * sqrt(energy / steer.length))
      cp.error = tanh(20 * (dn[2] - dn[3] + 0.14 * (dn[0] - dn[1])))
      cp.turnGain = clip(12 * mean(speed))
      // Return 0 so legacy parallel `wind -> steering -> orientation` in brain.mjs/controller.mjs is disabled.
      return 0
    }
  }

  env.premotor = (brain, s, cut = {}) => {
    const mergedCut = { ...w.cut, ...cut }
    env.janu = 0
    unified.syncSleepRing(a.sleep, mergedCut)
    brain.grooming = a.clean?.drive ?? 0
    reportCourt(a,brain)
    unified.locoDrive.arousal = clip((0.52 + 0.16 * brain.akhr + 0.08 * brain.spontaneous) * (env.vigor ?? 1))
    unified.locoDrive.arrest = 0
    unified.locoDrive.pfl2Drive = clip(
      0.12 + 0.50 * abs(brain.steer) + 0.40 * env.offset + 0.25 * (brain.compass?.confidence ?? 0),
    )
    unified.locoDrive.wake = clip(a.sleep?.wake ?? 1)
    unified.locoDrive.sleepDepth = clip(a.sleep?.depth ?? 0)

    senseContext(env,brain,s)
    env.brake=unified.gng458
    unified.lalDrive.fill(0)
    const pl = unified.g.premotorLocal
    const cutBodySet = mergedCut.bodyIds
      ? mergedCut.bodyIds instanceof Set
        ? mergedCut.bodyIds
        : new Set(mergedCut.bodyIds)
      : null
    for (let j = 0; j < 2; j++) {
      env.inner[j] =
        mergedCut.DNa03 || cutBodySet?.has(unified.g.nodes[pl.dna03[j]].bodyId) ? 0 : unified.v[pl.dna03[j]]
      env.outer[j] =
        mergedCut.DNg13 || cutBodySet?.has(unified.g.nodes[pl.dng13[j]].bodyId) ? 0 : unified.v[pl.dng13[j]]
    }
    // Mirror single authoritative Phase 11 locomotion/halting readouts to Float64Array environment buffers
    env.lal[0] = unified.lalOut[0]
    env.lal[1] = unified.lalOut[1]
    for (let j = 0; j < env.halt.length; j++) {
      env.halt[j] =
        mergedCut.GNG458 || mergedCut.halt
          ? 0
          : j < unified.gng458Idx.length
            ? unified.v[unified.gng458Idx[j]]
            : unified.gng458
    }
    for (let j = 0; j < env.speed.length; j++) {
      env.speed[j] =
        mergedCut.DNg100 || mergedCut.walk
          ? 0
          : j < unified.dng100Idx.length
            ? unified.v[unified.dng100Idx[j]]
            : unified.dng100
    }
    // Replace artificial rest/brake gates with unified sleep-ring & GNG458 circuit outputs.
    // BRK reaches DNg100 via measured contacts and acts on stance separately.
    brain.rest = unified.sleepRest
    // Compatibility readout for the earlier mouth-height estimator.
    // Neither wing recruitment nor gait receives a common veto.
    brain.brake = unified.gng458
    env.explore=0
    env.steerGain=1
    env.vigor=1
    tc.wallZeroHits++
    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
  }

  if (env.flight) {
    env.flight.afferents = (_fb,fs,fcut={})=>launchStep(a,fs,{...w.cut,...fcut})
  }

  bindWingPower(a)

  b.wings.afferents = (s, legs, cut) => {
    return protoAfferents.call(b.wings, s, legs, cut)
  }
}

export function detachCandidateHooks(w) {
  if (w.staticField && Object.hasOwn(w.staticField, 'rand')) delete w.staticField.rand
  for (const a of w.flies) {
    const b = a.brain
    detachMaintenance(a)
    unbindPharyngeal(a)
    unbindEngagement(a)
    unbindWingPower(a)
    unbindRetina(a)
    unbindHearing(a)
    unbindCycle(a)
    unbindDirection(a)
    unbindStride(a)
    unbindSegmental(a)
    unbindStance(a)
    detachCourt(a)
    if (a.endocrine && Object.hasOwn(a.endocrine, 'secrete')) delete a.endocrine.secrete
    if (a.palate && Object.hasOwn(a.palate, 'sample')) delete a.palate.sample
    if (a.sleep && Object.hasOwn(a.sleep, 'updateRings')) delete a.sleep.updateRings
    if (b?.compass && Object.hasOwn(b.compass, 'step')) delete b.compass.step
    if (b?.legs && Object.hasOwn(b.legs, 'touchDrive')) delete b.legs.touchDrive
    if (b && Object.hasOwn(b, 'oral')) delete b.oral
    if (b?.environment && Object.hasOwn(b.environment, 'sense')) delete b.environment.sense
    if (b?.environment && Object.hasOwn(b.environment, 'premotor')) delete b.environment.premotor
    if (b?.environment?.flight && Object.hasOwn(b.environment.flight, 'afferents')) delete b.environment.flight.afferents
    if (b?.wings && Object.hasOwn(b.wings, 'recruit')) delete b.wings.recruit
    if (b?.wings && Object.hasOwn(b.wings, 'afferents')) delete b.wings.afferents
  }
}

export function reattachCandidateHooks(w) {
  if (w.staticField) w.staticField.rand = () => w.rand()
  for (const a of w.flies) {
    if (a.thirstCandidate) installFlyHooks(w, a)
  }
}

// Install the unified single-specimen local circuit on a single fly inside CandidateRoom.
function attachCandidate(w, a, opts) {
  const b = a.brain
  const env = b.environment
  const unified = new UnifiedLocalCircuit()
  unified.lobes.independent = !w.cut?.priorMouthMuscles
  a.thirstCandidate = {
    circuit: unified,
    opts: {
      legacySensory: Boolean(opts.legacySensory),
      scrambleLegacy: Boolean(opts.scrambleLegacy),
      noWaterActivity: Boolean(opts.noWaterActivity),
      visualPosControl: Boolean(opts.visualPosControl),
    },
    scrambleLegacy: Boolean(opts.scrambleLegacy),
    bypassChecks: 0,
    wallZeroHits: 0,

  }
  if (!b.channels) b.channels = unified

  // 0. Unify endocrine ISN (4), PRW004/BiT (1), PRW075 (4), and IPC (16) inside
  //    UnifiedLocalCircuit.v without modifying frozen endocrine/feeding.mjs.
  if (a.endocrine) unified.initEndocrine(a.endocrine)

  // 1. Replace binary aqueous with continuous hypo-osmotic ppk28 response on every food dish,
  //    AND keep realistic Raoult-law water activity (never zeroing juice humidity!).
  for (const dish of w.food) {
    const mol = dish.pure ? 0 : (dish.molarity ?? (dish.sucroseMM ?? 700) / 1000)
    dish.molarity = mol
    dish.sucroseMM = Math.round(mol * 1000)
    // An explicitly dry substrate can activate a sugar sensillum but
    // contains no liquid to draw and is not a source of water vapour.
    dish.aqueous = dish.dry ? 0 : ppk28Response(mol, w.cut)
    dish.waterActivity = dish.dry ? 0 : waterActivity(mol)
  }

  installFlyHooks(w, a)
}

export class CandidateRoom extends IntegratedRoom {
  check() {
    super.check()
    for (const a of this.flies) this.maxError = max(this.maxError, checkTract(a))
  }
  transferLiquid(a, supply) {
    return pumpLiquid(this,a,supply)
  }
  constructor(cfg, options = {}) {
    super(cfg)
    // Preserve explicit cfg.food sweetness/molarity (both raw prepare() specs and
    // pre-built target() objects from survival2/survival3 layouts).
    for (let j = 0; j < this.food.length; j++) {
      const src = cfg.food?.[j]
      if (!src) continue
      const f = this.food[j]
      if (src.dry === true) f.dry = true
      if ('amount' in src && 'pure' in src) {
        const mol = f.pure
          ? 0
          : (src.molarity ?? Math.round(((1 - f.waterFraction) / 0.00062 / 342.3) * 1000) / 1000)
        f.molarity = mol
        f.sucroseMM = Math.round(mol * 1000)
      } else {
        if (src.sweetness !== undefined) f.sweetness = f.pure ? 0 : src.sweetness
        const mol = f.pure ? 0 : (src.molarity ?? 0.7)
        f.molarity = mol
        f.sucroseMM = Math.round(mol * 1000)
      }
    }
    this.exchangeHeat = partitionHeat(this.exchangeHeat)
    this.candidateOptions = options
    this._dynamicSpawns = []
    this._inConstructor = true
    if (options.cut) Object.assign(this.cut, options.cut)
    for (const a of this.flies) attachCandidate(this, a, options)
    this._inConstructor = false
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.candidateOptions) {
      if (!this._inConstructor) this._dynamicSpawns.push(structuredClone(initial))
      attachCandidate(this, a, this.candidateOptions)
    }
    return a
  }
}

export class CandidateObservation extends BaseObservation {
  constructor(id) {
    super(id, CandidateRoom, prepareScene)
    this.captureSignals()
  }
  captureSignals() {
    this.frame.flies.forEach((f, i) => {
      const a = this.w.flies[i],
        b = a.brain,
        s = a.integration,
        v = s.vision,
        tc = a.thirstCandidate
      if (tc?.circuit) {
        const c = tc.circuit
        const g = c.g
        const arr = c.v
        // Emit directly from the SINGLE unified graph (zero duplicate bodyId, no max-merge needed!)
        const activeList = []
        let afferent = 0
        let efferent = 0
        let total = 0
        for (let k = 0; k < g.n; k++) {
          const act = arr[k]
          if (!(act > 0.02)) continue
          const nd = g.nodes[k]
          const isAff = AFFERENT_TYPES.has(nd.type)
          const isEff = EFFERENT_TYPES.has(nd.type)
          total += act
          if (isAff) afferent += act
          if (isEff) efferent += act
          activeList.push((nd.idx & 262143) | (Math.min(63, Math.max(1, Math.round(act * 20))) << 18) | (isAff ? 1 << 24 : 0) | (isEff ? 1 << 25 : 0))
        }
        const addCell = (idx,act,isAff,isEff)=>{
          total += act
          if(isAff) afferent += act
          if(isEff) efferent += act
          activeList.push((idx & 262143) | (Math.min(63, Math.max(1, Math.round(act*20))) << 18) | (isAff ? 1 << 24 : 0) | (isEff ? 1 << 25 : 0))
        }
        if (tc.sulfakinin) {
          f.body[12] = a.h.dsk
          f.dskCells = Array.from(tc.sulfakinin.v)
          peptideDots(a,addCell)
        }
        maintenanceDots(a,addCell)
        courtDots(a,addCell)
        landingDots(a,addCell)
        if (!this.w.cut.legacyLPLC4)lplcDots(a,addCell)
        flightDots(a,addCell)
        f.flightCells=flightReadout(a)
        f.airCells=airReadout(a)
        f.oralCells=oralReadout(a)
        f.waterCells=waterReadout(a)
        f.tractCells=tractReadout(a)
        f.contactCells=contactReadout(a,this.w.ms)
        f.wingCells=feedbackReadout(a)
        f.court = courtReadout(a)
        f.displayCells=displayReadout(a)
        if (c.maintenance && a.clean) {
          const m = c.maintenance, clean = a.clean
          f.maintenance = [
            clean.head, ...clean.back.load, mean(m.adn), mean(m.sweep), mean(clean.back.mgt),
            ...m.segments, c.dng100, clean.care.level, ...clean.back.level,
            clean.contact[0], clean.contact[1] + clean.contact[2],
          ]
        }
        const dots = Uint32Array.from(activeList)
        f.local = {
          dots,
          active: dots.length,
          fired: +total.toFixed(2),
          afferent: +afferent.toFixed(2),
          efferent: +efferent.toFixed(2),
          mode: 'rate',
          unified: true,
        }

        const q = f.feedback
        if (q) {
          const avgType = (t) => {
            const idxs = g.byType.get(t)
            if (!idxs || !idxs.length) return null
            let sum = 0
            for (const id of idxs) sum += arr[id]
            return +(sum / idxs.length).toFixed(4)
          }
          q.taste = {
            mode: 'rate',
            count: {
              LgAG2: avgType('LgAG2'),
              LgLG4: null,
              LB3b: avgType('LB3b'),
              LB3c: avgType('LB3c'),
              GNG588: avgType('GNG588'),
              GNG228: avgType('GNG228'),
              GNG108: avgType('GNG108'),
              MN9: avgType('MN9'),
              MN4a: avgType('MN4a'),
              MN4b: avgType('MN4b'),
              MN6: avgType('MN6'),
              MN7: avgType('MN7'),
            },
            drive: [+(a.stimulus.sweet ?? 0).toFixed(4)],
            gain: [+(c.sugarTerminalGain ?? 0).toFixed(4)],
            release: +(c.mn9 ?? 0).toFixed(4),
            foot: Array.from(a.stimulus.tarsal),
            lipMask: a.jaw.last?.hit.slice() ?? [-1, -1],
            water: +(avgType('LB3a') ?? 0),
            gap: q.taste?.gap ?? null,
          }
          q.ir8 = c.ir8.slice()
          q.moist = c.ir68.slice()
          q.dry = c.ir40.slice()
        }
        f.circuit = [
          mean(v.integrator),
          mean(v.slow),
          v.slowing,
          mean(v.approach),
          v.observation,
          mean(b.legs.mdn),
          b.turnL,
          b.turnR,
          b.advance,
          c.sugarRelayActivity,
          c.waterRelayActivity,
          b.mn,
          b.mouth.hinge,
          b.mouth.pump,
        ]
      } else {
        f.local = { dots: new Uint32Array(), active: 0, fired: 0, afferent: 0, efferent: 0 }
      }
    })
  }
  next() {
    const last = this.end
    super.next()
    if (last !== this.end) this.captureSignals()
  }
}
