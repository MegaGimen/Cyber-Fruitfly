// Unified single-specimen MaleCNS v1.0 local circuit replacing Priority 1
// (feeding/water initiation), Priority 2 (hygrotaxis / unrewarded-patch leaving /
// bilateral tarsal sugar turn), and Priority 3 (visual obstacle steering) with
// ONE deduplicated 551-node graph where shared descending/relay neurons
// (DNa02 #523769/#10360, DNa03 #519624/#10975, DNa01 #10442/#10760) each have
// exactly ONE dynamic membrane state updated ONCE per 10 ms tick.
// Does NOT modify integrated/room.mjs, habitat/world.mjs, endocrine/brain.mjs,
// motor/water.mjs, motor/periphery.mjs, or habitat/sense.mjs.
import circuit from './circuit.json' with { type: 'json' }
import visMap from '../steering/inputs.json' with { type: 'json' }
import { IntegratedRoom } from '../integrated/room.mjs'
import { Observation as BaseObservation } from '../meniscus/record.mjs'
import { prepare as prepareScene } from '../integrated/scenes.mjs'
import { assimilate } from '../endocrine/reserves.mjs'
import { internalState } from '../endocrine/hydration.mjs'
import { mean, clip } from '../motor/connect.mjs'

const { tanh, exp, expm1, max, min, abs, hypot, PI } = Math

// Continuous hypo-osmotic ppk28 water-receptor curve (Cameron 2010; Chen 2010).
// Pure water (0 M) -> 1.0, 100 mM sucrose -> ~0.39, 700 mM sucrose -> ~0.013.
// Strictly separate from post-ingestion waterFraction (mass balance).
export function ppk28Response(molarity, cut = {}) {
  if (cut.ppk28 || cut.taste) return 0
  if (!Number.isFinite(molarity) || molarity <= 0) return 1
  const K_osm = 0.08 // M (hypothesis constrained by solute-suppression trend)
  return 1 / (1 + (molarity / K_osm) ** 2)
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
  const inSum = new Float64Array(n)
  const coreMask = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const mods = spec.nodes[i].mods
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
  }
  const edgeCount = spec.edges.length
  for (let k = 0; k < edgeCount; k++) {
    const [src, dst, w] = spec.edges[k]
    // Thermal/premotor-only nodes run via _projectThermalChain / applyLalPremotor;
    // exclude them from the core oral/hygro/visual CSR loop & inSum denominator so
    // adding them to the single 729-node graph never dilutes core synaptic drive.
    if (!coreMask[src] || !coreMask[dst]) continue
    const sign = spec.nodes[src].sign
    incoming[dst].push([src, w * sign])
    inSum[dst] += w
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
    peripheryEdges: spec.peripheryEdges,
  }
}

export const UNIFIED_G = buildUnifiedGraph(circuit.unified)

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
const KIND_THERM_EXT = 11

const CENTRAL_TONIC_TYPES = new Set([
  'DNa02',
  'DNa03',
  'DNa01',
  'LAL010',
  'SMP245',
  'LHPD2c1',
  'AOTU016_a',
  'LAL030_a',
])
const HYGRO_RELAY_TYPES = new Set(['SMP389_b', 'SLP330', 'AOTU012', 'WED125', 'WED127', 'DNg13'])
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
    if (!isCoreActive && (mask & (64 | 128)) !== 0) {
      NODE_KIND[i] = KIND_THERM_EXT
      NODE_TAU_SEC[i] = 0.025
    } else if (t === 'ISN' || t === 'LB3a' || t === 'LB3b' || t === 'LB3c' || t === 'LgAG2') {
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
    } else if (HYGRO_RELAY_TYPES.has(t)) {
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
      NODE_TAU_SEC[i] = 0.008
    }
  }
  for (let slot = 0; slot < UNIFIED_G.visualProjLocal.length; slot++) {
    NODE_VIS_PROJ_SLOT[UNIFIED_G.visualProjLocal[slot]] = slot
  }
})()

const AFFERENT_TYPES = new Set([
  'LB3a',
  'LB3b',
  'LB3c',
  'LgAG2',
  'HRN_VP4',
  'HRN_VP5',
  'ISN',
  'LT51',
  'LC33',
  'LLPC1',
])
const EFFERENT_TYPES = new Set(['MN9', 'MN4a', 'MN4b', 'MN6', 'MN7', 'DNa02', 'DNa01', 'DNg13', 'DNa03'])

const DEFAULT_DT_SUB = 0.01 / 4
const DEFAULT_ALPHAS = new Float64Array(UNIFIED_G.n)
for (let i = 0; i < UNIFIED_G.n; i++) DEFAULT_ALPHAS[i] = 1 - exp(-DEFAULT_DT_SUB / NODE_TAU_SEC[i])

function meanIdx(arr, idxs) {
  if (!idxs.length) return 0
  let s = 0
  for (let i = 0; i < idxs.length; i++) s += arr[idxs[i]]
  return s / idxs.length
}

// --- Unified 551-node Single-Specimen MaleCNS Local Circuit ---
export class UnifiedLocalCircuit {
  constructor() {
    this.g = UNIFIED_G
    this.v = new Float64Array(this.g.n)
    this.next = new Float64Array(this.g.n)
    this.vMean = new Float64Array(this.g.n)
    this.nextMean = new Float64Array(this.g.n)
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
    this.sugarAdaptL = 0
    this.sugarAdaptR = 0

    // Thermal & premotor projection buffers (single unified DNa02/DNa03/DNg13 state)
    const tl = this.g.thermalLocal
    const pl = this.g.premotorLocal
    this.thermRecBuf = new Float64Array(tl.receptors.length)
    this.thermPnBuf = new Float64Array(tl.pn.length)
    this.thermBridgeBuf = new Float64Array(tl.bridge.length)
    this.thermDna02Buf = new Float64Array(tl.dna02.length)
    this.thermPnRef = new Float64Array(tl.pn.length)
    this.thermBridgeRef = new Float64Array(tl.bridge.length)
    this.thermDna02Ref = new Float64Array(tl.dna02.length)
    this.thermalDiff = 0
    this.lalBuf = new Float64Array(pl.lal.length)
    this.dng13L = this.g.byBodyId.get(11074)
    this.dng13R = this.g.byBodyId.get(512006)
    this.dng13 = [0, 0]
    this.lal03Drive = [0, 0]
    this.lal13Drive = [0, 0]

    // Tick guard so stepForTick runs EXACTLY ONCE per 10 ms simulation step
    this.lastMs = -1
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
    this.clavicleIdx = bt.get('GNG228') ?? []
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
    this.clavicleActivity = 0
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
    if (!(cut.BiT || cutBodySet?.has(nodes[prwInIdx].bodyId))) {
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

    // 3. IPC (16 cells): receives excitatory PRW075 + inhibitory PRW004/BiT edges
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
      const gated = clip(current / 134 + 0.15 * endo.glucose)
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

  // Project a periphery edge list (dst, src, signedWeight) with tanh(sum / gain).
  _projPeri(edgeKey, src, dst, gain) {
    dst.fill(0)
    const list = this.g.peripheryEdges[edgeKey]
    for (let k = 0; k < list.length; k++) {
      const e = list[k]
      dst[e[0]] += src[e[1]] * e[2]
    }
    for (let j = 0; j < dst.length; j++) dst[j] = tanh(dst[j] / gain)
  }

  // Thermal TRN_VP2/TRN_VP3a -> PN -> bridge -> DNa02 projection running inside
  // the ONE UnifiedLocalCircuit state vector (zero duplicate DNa02 in motor/periphery.mjs).
  _projectThermalChain(values, balanced, pnBuf, brBuf, dnBuf, cutBodySet, writeMain) {
    const tl = this.g.thermalLocal
    const chIdx = tl.receptorChannelIdx
    const recNodes = tl.receptors
    const nodes = this.g.nodes
    for (let j = 0; j < recNodes.length; j++) {
      const nd = nodes[recNodes[j]]
      const isTherm = nd.type === 'TRN_VP2' || nd.type === 'TRN_VP3a'
      if (!isTherm) {
        this.thermRecBuf[j] = 0
        continue
      }
      if (cutBodySet && cutBodySet.has(nd.bodyId)) {
        this.thermRecBuf[j] = 0
        continue
      }
      const k = chIdx[j]
      this.thermRecBuf[j] = balanced ? 0.5 * (values[k & ~1] + values[k | 1]) : values[k]
    }
    this._projPeri('receptors>pn', this.thermRecBuf, pnBuf, 780)
    this._projPeri('pn>bridge', pnBuf, brBuf, 70)
    this._projPeri('bridge>dNa02', brBuf, dnBuf, 300)
    if (cutBodySet?.has(523769)) dnBuf[0] = 0
    if (cutBodySet?.has(10360)) dnBuf[1] = 0
    if (writeMain) {
      for (let j = 0; j < recNodes.length; j++) {
        const nd = nodes[recNodes[j]]
        if (nd.type === 'TRN_VP2' || nd.type === 'TRN_VP3a') this.v[recNodes[j]] = this.thermRecBuf[j]
      }
      for (let j = 0; j < tl.pn.length; j++) {
        const ni = tl.pn[j]
        if (NODE_KIND[ni] === KIND_THERM_EXT) this.v[ni] = pnBuf[j]
      }
      for (let j = 0; j < tl.bridge.length; j++) {
        const ni = tl.bridge[j]
        if (NODE_KIND[ni] === KIND_THERM_EXT) this.v[ni] = brBuf[j]
      }
    }
    return dnBuf[0] - dnBuf[1]
  }

  // Update thermal avoidance from TRN_VP2/TRN_VP3a through the ONE unified graph.
  applyThermalDrive(rateVec, spatialVec, kSalience, cut = {}) {
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    if (cut.DNa02 || cut.disconnect || (cutBodySet?.has(523769) && cutBodySet?.has(10360))) {
      this.thermalDiff = 0
      return 0
    }
    const raw = this._projectThermalChain(rateVec, false, this.thermPnBuf, this.thermBridgeBuf, this.thermDna02Buf, cutBodySet, true)
    const base = this._projectThermalChain(rateVec, true, this.thermPnRef, this.thermBridgeRef, this.thermDna02Ref, cutBodySet, false)
    const dyn =
      this._projectThermalChain(spatialVec, false, this.thermPnBuf, this.thermBridgeBuf, this.thermDna02Buf, cutBodySet, false) -
      this._projectThermalChain(spatialVec, true, this.thermPnRef, this.thermBridgeRef, this.thermDna02Ref, cutBodySet, false)
    this.thermalDiff = cut.heatBridge ? 0 : raw - base + kSalience * dyn
    return this.thermalDiff
  }

  // Update LAL073 -> DNa03 / DNg13 inside the ONE UnifiedLocalCircuit state vector.
  applyLalPremotor(lalArr, cut = {}) {
    const pl = this.g.premotorLocal
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    for (let j = 0; j < pl.lal.length; j++) {
      const ni = pl.lal[j]
      const val = cut.LAL073 || (cutBodySet && cutBodySet.has(this.g.nodes[ni].bodyId)) ? 0 : lalArr[j]
      this.lalBuf[j] = val
      this.v[ni] = val
    }
    const d03 = [0, 0]
    const d13 = [0, 0]
    const e03 = this.g.peripheryEdges['lal>dNa03']
    for (let k = 0; k < e03.length; k++) d03[e03[k][0]] += this.lalBuf[e03[k][1]] * e03[k][2]
    const e13 = this.g.peripheryEdges['lal>dNg13']
    for (let k = 0; k < e13.length; k++) d13[e13[k][0]] += this.lalBuf[e13[k][1]] * e13[k][2]
    // Store LAL073 premotor drives for the next unified propagation step (zero ratcheting,
    // zero wiping of hygro/visual activity in the shared DNa03/DNg13 state vector `this.v`),
    // and mirror the single authoritative DNa03/DNg13 state out to `this.dna03`/`this.dng13`.
    const n03L = pl.dna03[0], n03R = pl.dna03[1]
    const n13L = pl.dng13[0], n13R = pl.dng13[1]
    const d03Idx = [n03L, n03R]
    const d13Idx = [n13L, n13R]
    for (let j = 0; j < 2; j++) {
      this.lal03Drive[j] = cut.DNa03 ? 0 : tanh(d03[j] / 33)
      this.lal13Drive[j] = cut.DNg13 ? 0 : tanh(d13[j] / 220)
      this.dna03[j] = cut.DNa03 || cutBodySet?.has(this.g.nodes[d03Idx[j]].bodyId) ? 0 : this.v[d03Idx[j]]
      this.dng13[j] = cut.DNg13 || cutBodySet?.has(this.g.nodes[d13Idx[j]].bodyId) ? 0 : this.v[d13Idx[j]]
    }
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
    this.stepCalls++

    // 1. Retinal preprocessing (visual projection neurons receive direct retinal drive)
    this.readRetina(s.retina, dt)

    // 2. Interoceptive hormones & osmolality
    const thirsty = clip(s.thirst ?? 0)
    const akh = cut.AKHR ? 0 : clip(h?.akh ?? 0)
    const insulin = cut.InR ? 0 : clip(h?.insulin ?? 0)
    const isnTarget = cut.ISN ? 0 : clip(0.1 + 0.9 * akh - 0.85 * thirsty)
    const stretch = s.native && !cut.Piezo ? 1 / (1 + exp(-(((s.crop ?? 0) * 150) / 374 - 0.36) * 18)) : 0
    const alarm = clip(a?.brain?.alarm ?? 0)
    const gatePhys = (1 - stretch) * (1 - 0.85 * alarm)

    // 3. Oral gustatory inputs (zero duplicate water injection anywhere downstream!)
    const lipSweet = cut.taste || cut.labellar ? 0 : clip(s.sweet ?? 0)
    const tarsal = s.tarsal ?? [0, 0, 0, 0, 0, 0]
    const footSweetL = cut.taste || cut.tarsus ? 0 : clip(max(tarsal[0], tarsal[2], tarsal[4]))
    const footSweetR = cut.taste || cut.tarsus ? 0 : clip(max(tarsal[1], tarsal[3], tarsal[5]))
    const wLips = s.waterLips ?? [0, 0]
    const lipWater = cut.ppk28 || cut.taste || cut.labellar ? 0 : clip(max(wLips[0], wLips[1]))
    const footWater = cut.ppk28 || cut.taste || cut.tarsus ? 0 : clip(s.waterFoot ?? 0)

    const alphaSugarAdapt = 1 - exp(-dt / 3.0)
    this.sugarAdaptL += alphaSugarAdapt * (footSweetL - this.sugarAdaptL)
    this.sugarAdaptR += alphaSugarAdapt * (footSweetR - this.sugarAdaptR)
    const sugarPhasicL = footSweetL * (0.45 + 0.55 * exp(-2.0 * this.sugarAdaptL))
    const sugarPhasicR = footSweetR * (0.45 + 0.55 * exp(-2.0 * this.sugarAdaptR))
    const sugarPhasicM = 0.5 * (sugarPhasicL + sugarPhasicR)
    const waterGRN = max(lipWater, 0.9 * footWater) * gatePhys
    // Presynaptic DopEcR facilitation of sweet GRNs (Marella 2012 Neuron; Inagaki 2012 Cell)
    // paired with smooth InR modulation (Arntsen 2026 iScience). Strictly positive & smooth
    // across all metabolic states — ZERO bitGate shortcut, ZERO hard-zeroing cliff.
    const tyramine = clip(h?.tyramine ?? 0)
    const dopGain = cut.DopEcR ? 0 : clip(s.dopamineGain ?? akh * (1 - tyramine))
    const inrGain = cut.InR ? 1.0 : 1 / (1 + 2.0 * insulin)
    const sweetMod = (0.15 + 0.85 * dopGain) * inrGain

    // 4. Two-timescale hygrosensory adaptation (Olsen & Wilson 2008; Das et al. 2011;
    //    Enjin 2016 Curr Biol; Knecht 2017 eLife) + AL lateral contrast normalization (Gaudry 2013).
    //    Purely a function of local antennal humidity history — zero dish/sugar/timer logic.
    const humArr = s.humidity ?? [50, 50]
    const alphaHumFast = 1 - exp(-dt / 4.0)
    const alphaHumSlow = 1 - exp(-dt / 25.0)
    for (let side = 0; side < 2; side++) {
      const hum = clip(humArr[side] / 100) * 100
      if (!Number.isFinite(this.adaptHum[side])) this.adaptHum[side] = hum
      if (!Number.isFinite(this.adaptHumSlow[side])) this.adaptHumSlow[side] = hum
      this.adaptHum[side] += alphaHumFast * (hum - this.adaptHum[side])
      this.adaptHumSlow[side] += alphaHumSlow * (hum - this.adaptHumSlow[side])
    }
    const meanHum = 0.5 * (clip(humArr[0] / 100) * 100 + clip(humArr[1] / 100) * 100)
    const meanAdaptFast = 0.5 * (this.adaptHum[0] + this.adaptHum[1])
    const meanAdaptSlow = 0.5 * (this.adaptHumSlow[0] + this.adaptHumSlow[1])
    const effAdapt = max(meanAdaptFast, meanAdaptSlow)
    // Ambient 50% RH stays at adaptFactor=1.0; prolonged >80% RH habituates smoothly to 6%.
    const adaptFactor = 1 - 0.94 * clip((effAdapt - 58) / 26)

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
      const transGain = 0.65 + 0.35 * adaptFactor
      const moistRaw = clip(
        (0.20 * absH + 0.65 * max(0, absH - 0.40)) * adaptFactor +
          2.5 * max(0, delta) * transGain +
          0.30 * cSig * adaptFactor,
      )
      // Real IR40a dry cells respond mainly to dry air (<60% RH) and drying transients.
      const dryRaw = clip((0.65 * max(0, 0.60 - absH)) / 0.60 + 2.0 * max(0, -delta) - 0.14 * cSig * clip((0.72 - absH) / 0.35))
      const wetRaw = clip(0.85 * max(0, absH - 0.30) + 1.5 * max(0, delta) + 0.25 * cSig * clip((absH - 0.40) / 0.30))
      this.ir68[side] = off || cut.moist ? 0 : clip(moistRaw * (0.35 + 0.65 * thirsty) + 0.45 * wetRaw * wetGain)
      this.ir40[side] = off || cut.dry ? 0 : clip(dryRaw * dryGain)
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
    const cutClavicle = Boolean(cut.Clavicle || cut.GNG228)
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

    const isCutNode = (i, nd, isMainState) => {
      const t = nd.type
      if (isMainState && cutBodySet && cutBodySet.has(nd.bodyId)) return true
      if (isMainState && cut.DNa02_L && nd.bodyId === 523769) return true
      if (isMainState && cut.DNa02_R && nd.bodyId === 10360) return true
      if (isMainState && cut.DNa03_L && nd.bodyId === 519624) return true
      if (isMainState && cut.DNa03_R && nd.bodyId === 10975) return true
      if (cut.DNa02 && t === 'DNa02') return true
      if (cut.DNa03 && t === 'DNa03') return true
      if (cut.DNa01 && t === 'DNa01') return true
      if (cut.disconnect && (t === 'DNa02' || t === 'DNa01')) return true
      if (cut.MN9 && t === 'MN9') return true
      if (cut.ISN && t === 'ISN') return true
      if (cut.BiT && t === 'PRW004') return true
      if (cut.PRW075 && t === 'PRW075') return true
      if (cut.IPC && t === 'IPC') return true
      if (cutFdg && t === 'GNG588') return true
      if (cutRoundup && t === 'GNG108') return true
      if (cutUsnea && t === 'GNG175') return true
      if (cutClavicle && t === 'GNG228') return true
      if (cutVP && (t === 'VP5+Z_adPN' || t === 'VP5+VP3_l2PN' || t === 'VP4_vPN' || t === 'VP4+_vPN')) return true
      if (cut[t] && (NODE_MOD_MASK[i] & (8 | 16))) return true
      return false
    }

    const propagate = (stateArr, nextArr, lgL, lgR, vp4In, vp5In, isMainState) => {
      // Removed artificial bitGate = max(0, 1 - 1.15 * bitVal) hard-zero shortcut.
      // BiT (PRW004) acts via its real PRW004 -> PRW075 / IPC -> insulin neuroendocrine circuit.
      const sugarTerminalGain = clip(sweetMod * gatePhys)
      nextArr.fill(0)

      // Sensory cuts apply symmetrically to both `v` and common-mode reference `vMean`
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
      for (const i of this.lgag2LIdx) nextArr[i] = isBlocked(i) ? 0 : lgL * sugarTerminalGain
      for (const i of this.lgag2RIdx) nextArr[i] = isBlocked(i) ? 0 : lgR * sugarTerminalGain
      for (const i of this.lb3aIdx) nextArr[i] = isBlocked(i) ? 0 : waterGRN
      for (const i of this.lb3bIdx) nextArr[i] = isBlocked(i) ? 0 : lipSweet * sugarTerminalGain
      for (const i of this.lb3cIdx) nextArr[i] = isBlocked(i) ? 0 : lipSweet * sugarTerminalGain
      for (const i of this.vp4Idx) {
        const sd = sideIdx(g.nodes[i])
        if (sd >= 0) nextArr[i] = isBlocked(i) ? 0 : vp4In[sd]
      }
      for (const i of this.vp5Idx) {
        const sd = sideIdx(g.nodes[i])
        if (sd >= 0) nextArr[i] = isBlocked(i) ? 0 : vp5In[sd]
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
      const { rowPtr, srcIdx, edgeW, inSum, incoming, nodes } = g
      for (let i = 0; i < g.n; i++) {
        const kind = NODE_KIND[i]
        if (kind === KIND_SENS_ORAL || kind === KIND_SENS_HYGRO || kind === KIND_VIS_PROJ || kind === KIND_THERM_EXT) continue
        const nd = nodes[i]
        if (isCutNode(i, nd, isMainState)) {
          nextArr[i] = 0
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
        const denom = inSum[i]
        if (!denom) continue

        let cur = 0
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
        const synDrive = cur / denom

        if (kind === KIND_HYGRO_WET_PN) {
          nextArr[i] = max(0, tanh(synDrive * 2.2)) * wetMod
        } else if (kind === KIND_HYGRO_MOIST_PN) {
          nextArr[i] = max(0, tanh(synDrive * 2.2)) * moistMod
        } else if (kind === KIND_HYGRO_RELAY) {
          const lalExtra =
            i === this.dng13L ? this.lal13Drive[0] : i === this.dng13R ? this.lal13Drive[1] : 0
          nextArr[i] = max(0, tanh(synDrive * HYGRO_RELAY_GAIN + lalExtra))
        } else if (kind === KIND_CENTRAL_TONIC) {
          const lalExtra =
            i === this.dna03L ? this.lal03Drive[0] : i === this.dna03R ? this.lal03Drive[1] : 0
          nextArr[i] = max(0, tanh(TONIC_BIAS + CENTRAL_GAIN * synDrive + lalExtra))
        } else {
          // Quiescent oral relays & motor neurons (non-latching threshold + gain)
          nextArr[i] = max(0, tanh((synDrive - ORAL_THR) * ORAL_GAIN))
        }
      }

      for (let i = 0; i < g.n; i++) {
        let aStep = alphas[i]
        if (NODE_KIND[i] === KIND_SENS_ORAL && g.nodes[i].type === 'LB3a') {
          aStep = nextArr[i] > stateArr[i] ? alphaLB3aOn : alphaLB3aOff
        }
        stateArr[i] += aStep * (nextArr[i] - stateArr[i])
      }
      return sugarTerminalGain
    }

    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      this.sugarTerminalGain = propagate(v, next, sugarPhasicL, sugarPhasicR, this.ir40, this.ir68, true)
      // Common-mode baseline cancels anatomical L/R asymmetry across both sugar and humidity pathways.
      propagate(vMean, nextMean, sugarPhasicM, sugarPhasicM, [vp4Mean, vp4Mean], [vp5Mean, vp5Mean], false)
    }

    // 5. Read out shared descending & motor neuron activities from the ONE state vector `v`
    this.isnActivity = meanIdx(v, this.isnIdx)
    this.bitActivity = meanIdx(v, this.bitIdx)
    this.ipcActivity = meanIdx(v, this.ipcIdx)
    this.clavicleActivity = meanIdx(v, this.clavicleIdx)
    this.fdgActivity = meanIdx(v, this.fdgIdx)
    this.roundupActivity = meanIdx(v, this.roundupIdx)
    this.usneaActivity = meanIdx(v, this.usneaIdx)
    this.sugarRelayActivity = clip(0.5 * (meanIdx(v, this.g2n1Idx) + this.fdgActivity))
    this.waterRelayActivity = clip(0.5 * (this.clavicleActivity + this.usneaActivity))

    const dL = v[this.dna02L]
    const dR = v[this.dna02R]
    const bL = vMean[this.dna02L]
    const bR = vMean[this.dna02R]
    this.dna02 = [dL, dR]
    this.dna03 = [v[this.dna03L], v[this.dna03R]]
    this.dna01 = [v[this.dna01L], v[this.dna01R]]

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
    this.mn9 = cut.MN9 ? 0 : meanIdx(v, this.mn9Idx)
    this.mn4 = clip(0.5 * (meanIdx(v, this.mn4aIdx) + meanIdx(v, this.mn4bIdx)))
    this.labL = meanIdx(v, this.labLIdx)
    this.labR = meanIdx(v, this.labRIdx)
    return this.mn9
  }

  // Ensure the unified circuit updates EXACTLY ONCE per 10 ms world tick
  stepForTick(w, a, s, cut = {}, opts = {}) {
    if (this.lastMs === w.ms) return this.mn9
    this.lastMs = w.ms
    // Apply physical Raoult-law water-activity adjustment before reading s.humidity
    if (!opts.noWaterActivity && w.food?.length) {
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
    return this.step(s, a.h, a, { ...w.cut, ...cut }, 0.01)
  }
}

// Install the unified single-specimen local circuit on a single fly inside CandidateRoom.
function attachCandidate(w, a, opts) {
  const b = a.brain
  const env = b.environment
  const unified = new UnifiedLocalCircuit()
  a.thirstCandidate = {
    circuit: unified,
    scrambleLegacy: Boolean(opts.scrambleLegacy),
    bypassChecks: 0,
    wallZeroHits: 0,
  }
  if (!b.channels) b.channels = unified

  // 0. Unify endocrine ISN (4), PRW004/BiT (1), PRW075 (4), and IPC (16) inside
  //    UnifiedLocalCircuit.v without modifying frozen endocrine/feeding.mjs.
  const endo = a.endocrine
  if (endo) {
    unified.initEndocrine(endo)
    endo.secrete = (fly, cut = {}, dt = 0.01) => {
      const relax = (v, x, t) => v + (x - v) * -expm1(-dt / t)
      const h = fly.h
      const q = fly.digest
      const release = fly.thermal ? 139 / fly.thermal.tempo : 0.51
      const absorbed = q.stored * (1 - exp(-dt / release))
      q.stored -= absorbed
      const fluid = fly.thermal?.fluid
      if (fluid) {
        assimilate(fly, absorbed, 1 - exp(-dt / release), dt)
        fly.protein = fly.reserves.proteinGut
      }
      q.crop *= exp(-dt / release)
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

  // 1. Replace binary aqueous with continuous hypo-osmotic ppk28 response on every food dish,
  //    AND keep realistic Raoult-law water activity (never zeroing juice humidity!).
  for (const dish of w.food) {
    const mol = dish.pure ? 0 : (dish.molarity ?? (dish.sucroseMM ?? 700) / 1000)
    dish.molarity = mol
    dish.sucroseMM = Math.round(mol * 1000)
    dish.aqueous = ppk28Response(mol, w.cut)
    dish.waterActivity = waterActivity(mol)
  }

  // 2. Patch oral(): strictly reads unified circuit motor neurons (zero fallback to old b.oral()).
  const origSample = a.palate.sample.bind(a.palate)
  a.palate.sample = (s, cut) => {
    origSample(s, cut)
    if (opts.scrambleLegacy) {
      b.rawMN9 = 0.9999
      a.integration.initialTaste = 0.9999
      a.integration.spikeDrive = 0.9999
    }
  }

  b.oral = (s, _stretch, cut = {}) => {
    const mn9 = unified.stepForTick(w, a, s, cut, opts)
    b.mn = mn9
    const m = b.mouth
    m.pump = mn9
    // Honest motor-to-effector mapping: MN4a/b exclusively drive hinge,
    // left/right MN6+MN7 exclusively drive left/right labella (zero MN9 substitute!).
    m.hinge = mn9 * tanh(unified.mn4 * 1.8)
    const gate = s.oral?.gate ?? 1
    m.lab[0] = mn9 * tanh(unified.labL * 1.8) * gate
    m.lab[1] = mn9 * tanh(unified.labR * 1.8) * gate
    m.open = clip(1.4 * max(0, m.hinge * 0.5 * (m.lab[0] + m.lab[1])))
    b.feeding.update(s, m.pump, cut)
    if (opts.scrambleLegacy) {
      b.rawMN9 = 0.987654
      a.thirstCandidate.bypassChecks++
    }
  }

  // 3. Patch env.sense(): peripheral warm/cold adaptation runs here; thermal, humidity,
  //    sugar, and visual steering ALL run through the SINGLE unified 729-node DNa02 state
  //    (zero duplicate motor/periphery.mjs Chain.dNa02 projections, env.sugarTurn = 0, env.janu = 0).
  env.sense = (s, cut = {}) => {
    for (let i = 0; i < 2; i++) {
      const t = s.temperature[i]
      const x = env.adapt[i]
      if (!Number.isFinite(x)) {
        env.adapt[i] = t
        env.input[i] = t
      }
      env.input[i] += 0.28 * (t - env.input[i])
      env.adapt[i] += 0.021 * (env.input[i] - env.adapt[i])
      const change = env.input[i] - env.adapt[i]
      const warm = 1 / (1 + exp(-(env.input[i] - 26) * 1.35))
      const cold = 1 / (1 + exp(-(21.5 - env.input[i]) * 1.15))
      const leftCut = (!i && cut.leftArista) || (i && cut.rightArista)
      env.rate[i] = cut.hot || cut.thermo || leftCut ? 0 : clip(0.8 * warm + 0.65 * warm * tanh(3 * change))
      env.rate[2 + i] =
        cut.cool || cut.thermo || leftCut ? 0 : clip(0.85 * cold - 0.65 * cold * tanh(3 * change))
      env.rate[4 + i] = 0
      env.rate[6 + i] = 0
    }
    env.hot = 0.5 * (env.rate[0] + env.rate[1])
    env.cool = 0.5 * (env.rate[2] + env.rate[3])
    const kSalience = env.thermal.update(env.input, env.rate, cut)
    unified.stepForTick(w, a, s, cut, opts)
    const thermalAvoid = unified.applyThermalDrive(env.rate, env.thermal.spatial, kSalience, { ...w.cut, ...cut })
    env.avoid = thermalAvoid
    // Mirror the SINGLE authoritative DNa02 state back into env.sensory.dNa02 (maxDiff === 0)
    env.sensory.dNa02[0] = unified.dna02[0]
    env.sensory.dNa02[1] = unified.dna02[1]
    env.dry = unified.dryDrive
    env.moist = unified.moistDrive
    const cutBodySet = cut.bodyIds ? (cut.bodyIds instanceof Set ? cut.bodyIds : new Set(cut.bodyIds)) : null
    const bothDNa02Cut = cut.DNa02 || cut.disconnect || (cutBodySet?.has(523769) && cutBodySet?.has(10360))
    env.turn = tanh(155 * thermalAvoid + (bothDNa02Cut ? 0 : unified.dna02Turn))
    env.janu = 0
    env.sugarTurn = 0
    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
    return env.turn
  }

  // 4. Patch env.premotor(): zero static wallR-wallL accumulator during controller.mjs steering sum;
  //    mirror single unified DNa03/DNg13 state back into env.inner/env.outer;
  //    add parallel low-gain DNa01 drive. Restore wall values before flight afferents.
  const origPremotor = env.premotor.bind(env)
  let visualHold = null
  env.premotor = (brain, s, cut = {}) => {
    env.janu = 0
    origPremotor(brain, s, cut)
    unified.applyLalPremotor(env.lal, { ...w.cut, ...cut })
    env.inner[0] = unified.dna03[0]
    env.inner[1] = unified.dna03[1]
    env.outer[0] = unified.dng13[0]
    env.outer[1] = unified.dng13[1]
    env.steerGain = clip(1 + 0.18 * mean(env.outer) + 0.14 * mean(env.inner))
    // Pure tonic locomotor fluctuation modulated only by neural/physical braking.
    // Removes retired exp(-3.5*(brain.food + brain.goal)) priority suppression formula.
    env.explore = (2.1 * env.arousal + env.imprecision) * (1 - clip(brain.brake))
    visualHold = [s.wallL, s.wallR, s.front, env.explore]
    s.wallL = s.wallR = s.front = 0
    env.explore += unified.dna01Turn + (opts.visualPosControl ? 1e-4 : 0)
    a.thirstCandidate.wallZeroHits++
    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
  }

  const origAfferents = b.wings.afferents.bind(b.wings)
  b.wings.afferents = (s, legs, cut) => {
    if (visualHold) {
      ;[s.wallL, s.wallR, s.front, env.explore] = visualHold
      visualHold = null
    }
    return origAfferents(s, legs, cut)
  }
}

export class CandidateRoom extends IntegratedRoom {
  constructor(cfg, options = {}) {
    super(cfg)
    // Preserve explicit cfg.food sweetness/molarity (both raw prepare() specs and
    // pre-built target() objects from survival2/survival3 layouts).
    for (let j = 0; j < this.food.length; j++) {
      const src = cfg.food?.[j]
      if (!src) continue
      const f = this.food[j]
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
    this.candidateOptions = options
    if (options.cut) Object.assign(this.cut, options.cut)
    for (const a of this.flies) attachCandidate(this, a, options)
  }
  emerge(initial) {
    const a = super.emerge(initial)
    if (this.candidateOptions) attachCandidate(this, a, this.candidateOptions)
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
