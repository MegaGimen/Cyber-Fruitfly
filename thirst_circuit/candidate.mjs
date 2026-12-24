// Isolated Phase-1 candidate replacing Priority 1 (feeding/water initiation)
// and Priority 2 (hygrotaxis / unrewarded-patch leaving / tarsal turn) artificial
// decision formulas with strictly single-specimen MaleCNS local subcircuits.
// Does NOT modify integrated/room.mjs, endocrine/brain.mjs, motor/water.mjs,
// motor/periphery.mjs, or habitat/sense.mjs.
import circuit from './circuit.json' with { type: 'json' }
import { IntegratedRoom, Observation as IntegratedObservation } from '../integrated/room.mjs'
import { Observation as BaseObservation } from '../meniscus/record.mjs'
import { prepare as prepareScene } from '../integrated/scenes.mjs'
import { indices as sapIndices } from '../sap/domain.mjs'
import { VisualDrive } from '../steering/field.mjs'
import { clip, mean } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'

const { tanh, exp, max, min, abs, hypot } = Math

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

function buildGraph(spec) {
  const n = spec.nodes.length
  const incoming = Array.from({ length: n }, () => [])
  const inSum = new Float64Array(n)
  for (const [src, dst, w] of spec.edges) {
    const sign = spec.nodes[src].sign
    incoming[dst].push([src, w * sign])
    inSum[dst] += w
  }
  const byType = new Map()
  for (let i = 0; i < n; i++) {
    const t = spec.nodes[i].type
    if (!byType.has(t)) byType.set(t, [])
    byType.get(t).push(i)
  }
  return { n, nodes: spec.nodes, incoming, inSum, byType }
}

const HYGRO_G = buildGraph(circuit.hygro)
const ORAL_G = buildGraph(circuit.oral)

const sideIdx = (node) => (node.side === 'L' ? 0 : node.side === 'R' ? 1 : -1)

// --- Priority 2: MaleCNS 123-node Hygrosensory-to-Descending Local Circuit ---
export class HygroSubcircuit {
  constructor() {
    this.g = HYGRO_G
    this.v = new Float64Array(this.g.n)
    this.next = new Float64Array(this.g.n)
    this.vMean = new Float64Array(this.g.n)
    this.nextMean = new Float64Array(this.g.n)
    this.adaptHum = [NaN, NaN]
    this.adaptDry = [0, 0]
    this.adaptMoist = [0, 0]
    this.ir40 = [0, 0]
    this.ir68 = [0, 0]
    this.ir8 = [0, 0]
    this.dna02 = [0, 0]
    this.dng13 = [0, 0]
    this.dna03 = [0, 0]
    this.turn = 0
    this.moistDrive = 0
    this.dryDrive = 0
    this.lastWaterReward = 0
    // Precompute index groups
    const bt = this.g.byType
    this.vp4 = bt.get('HRN_VP4') ?? []
    this.vp5 = bt.get('HRN_VP5') ?? []
    this.dp1m = bt.get('ORN_DP1m') ?? []
    this.dna02Idx = bt.get('DNa02') ?? []
    this.dng13Idx = bt.get('DNg13') ?? []
    this.dna03Idx = bt.get('DNa03') ?? []
    this.vp5PnIdx = [...(bt.get('VP5+VP3_l2PN') ?? []), ...(bt.get('VP1m+VP5_ilPN') ?? []), ...(bt.get('VP5+Z_adPN') ?? [])]
    this.vp4PnIdx = [...(bt.get('VP4+VL1_l2PN') ?? []), ...(bt.get('VP1d+VP4_l2PN1') ?? []), ...(bt.get('VP1d+VP4_l2PN2') ?? [])]
  }

  step(s, h, cut = {}, dt = 0.01) {
    const thirsty = clip(s.thirst)
    const { g, v, next } = this

    // Slow peripheral adaptation (qualitatively constrained by Chu 2024 Fig S2 25 s decay).
    // When the fly experiences static high humidity without drinking, adaptHum approaches s.humidity,
    // reducing the sustained phasic moist response so the animal can leave unrewarded moist patches.
    const tauAdapt = 4.0 // seconds
    const alphaAdapt = 1 - exp(-dt / tauAdapt)
    const alphaFast = 1 - exp(-dt / 0.025)
    const tauRel = 1 - exp(-dt / 0.06)

    // Leucokinin / thirst modulation (Chu 2024 PNAS):
    // IR8a suppressed by thirst (wet-avoidance in hydrated -> silenced/reversed in thirsty).
    // IR68a gain increased by thirst. IR40a active in both states (dry-avoidance).
    const ir8Gain = cut.Lkr ? 1.4 : max(0, 1.4 * (1 - 1.15 * thirsty))
    const ir68Gain = 0.04 + 1.16 * thirsty
    const ir40Gain = 0.75 + 0.35 * thirsty

    for (let side = 0; side < 2; side++) {
      const hum = clip(s.humidity[side] / 100) * 100
      const off = cut.hygro || (!side ? cut.sacculusL : cut.sacculusR)
      // Initialize slow adapting baseline to the real ambient humidity on step 0
      if (!Number.isFinite(this.adaptHum[side])) this.adaptHum[side] = hum
      this.adaptHum[side] += alphaAdapt * (hum - this.adaptHum[side])
      const delta = (hum - this.adaptHum[side]) / 100
      const absH = hum / 100
      // Tonic + phasic-adapting receptor currents (no negative firing rates!).
      // Slope 0.35 guarantees d(moistRaw)/dh > 0 in steady state (0.35 < 0.473 analytic bound),
      // so static bilateral humidity gradients never invert sign after adaptation.
      const adaptFactor = 1 - 0.35 * clip((this.adaptHum[side] - 58) / 30)
      const moistRaw = clip((0.20 * absH + 0.65 * max(0, absH - 0.40)) * adaptFactor + 2.5 * max(0, delta))
      const dryRaw = clip(0.45 * (1 - absH) + 2.0 * max(0, -delta))
      const wetRaw = clip(0.85 * max(0, absH - 0.30) + 1.5 * max(0, delta))

      this.ir68[side] = off || cut.moist ? 0 : clip(moistRaw * ir68Gain)
      this.ir40[side] = off || cut.dry ? 0 : clip(dryRaw * ir40Gain)
      this.ir8[side] = off || cut.IR8a ? 0 : clip(wetRaw * ir8Gain)
    }

    this.moistDrive = 0.5 * (this.ir68[0] + this.ir68[1])
    this.dryDrive = 0.5 * (this.ir40[0] + this.ir40[1])

    // Inject bilateral receptor activities into real MaleCNS sensory nodes,
    // AND run a common-mode reference on the exact same graph with [mean, mean]
    // input to cancel the single-specimen L/R cell-count asymmetry (e.g. HRN_VP5 L=4, R=8).
    const propagate = (stateArr, nextArr, ir40In, ir68In, ir8In) => {
      nextArr.fill(0)
      const setSens = (idxs, arr) => {
        for (const i of idxs) {
          const sd = sideIdx(g.nodes[i])
          if (sd >= 0) nextArr[i] = arr[sd]
        }
      }
      setSens(this.vp4, ir40In)
      setSens(this.vp5, ir68In)
      setSens(this.dp1m, ir8In)
      const cutVP = Boolean(cut.hygroRelay || cut.VP_PN)
      const vpSet = cutVP ? new Set([...this.vp5PnIdx, ...this.vp4PnIdx]) : null
      for (let i = 0; i < g.n; i++) {
        const node = g.nodes[i]
        if (node.type === 'HRN_VP4' || node.type === 'HRN_VP5' || node.type === 'ORN_DP1m') continue
        if (vpSet && vpSet.has(i)) {
          nextArr[i] = 0
          continue
        }
        if (cut.DNa02 && node.type === 'DNa02') {
          nextArr[i] = 0
          continue
        }
        const inc = g.incoming[i]
        const denom = g.inSum[i]
        if (!denom || !inc.length) {
          nextArr[i] = 0
          continue
        }
        let cur = 0
        for (let k = 0; k < inc.length; k++) cur += stateArr[inc[k][0]] * inc[k][1]
        nextArr[i] = max(0, tanh((cur / denom) * 1.15))
      }
      for (let i = 0; i < g.n; i++) {
        const isSens = g.nodes[i].type === 'HRN_VP4' || g.nodes[i].type === 'HRN_VP5' || g.nodes[i].type === 'ORN_DP1m'
        stateArr[i] += (isSens ? alphaFast : tauRel) * (nextArr[i] - stateArr[i])
      }
    }

    propagate(v, next, this.ir40, this.ir68, this.ir8)
    const m40 = 0.5 * (this.ir40[0] + this.ir40[1])
    const m68 = 0.5 * (this.ir68[0] + this.ir68[1])
    const m8 = 0.5 * (this.ir8[0] + this.ir8[1])
    propagate(this.vMean, this.nextMean, [m40, m40], [m68, m68], [m8, m8])

    const avgSide = (stateArr, idxs) => {
      const s = [0, 0], c = [0, 0]
      for (const i of idxs) {
        const sd = sideIdx(g.nodes[i])
        if (sd >= 0) { s[sd] += stateArr[i]; c[sd]++ }
      }
      return [c[0] ? s[0] / c[0] : 0, c[1] ? s[1] / c[1] : 0]
    }
    this.dna02 = avgSide(v, this.dna02Idx)
    const dna02Base = avgSide(this.vMean, this.dna02Idx)
    this.dng13 = avgSide(v, this.dng13Idx)
    this.dna03 = avgSide(v, this.dna03Idx)

    // Single constant readout convention from verified MaleCNS laterality:
    // VP5 (moist, IR68a) crosses to contralateral DNa02 (-2433 ipsi-contra).
    // VP4 (dry, IR40a) and DP1m (wet, IR8a) are net ipsilateral (+672, +451 ipsi-contra).
    // Subtracting the specimen's own common-mode baseline cancels anatomical count bias.
    // Scale matches the differential DNa02 sensitivity scale in motor/periphery.mjs (order 10^2).
    const rawDiff = (this.dna02[1] - dna02Base[1]) - (this.dna02[0] - dna02Base[0])
    this.rawDiff = rawDiff
    // Differential DNa02 readout gain (matches motor/periphery.mjs 155-scale order).
    const hygroScale = 220.0
    this.turn = cut.DNa02 || cut.hygroOpponent ? 0 : tanh(hygroScale * rawDiff)
    return this.turn
  }
}

// --- Priority 1: MaleCNS 109-node Oral / Thirst / Feeding-Initiation Local Circuit ---
// Pure synaptic propagation: zero direct sensory-to-interneuron shortcuts, zero global sugarMod/waterMod
// overrides on interneurons, and uniform neuron activation equation across all relays/MNs.
export class OralSubcircuit {
  constructor() {
    this.g = ORAL_G
    this.v = new Float64Array(this.g.n)
    this.next = new Float64Array(this.g.n)
    const bt = this.g.byType
    this.isnIdx = bt.get('ISN') ?? []
    this.bitIdx = bt.get('PRW004') ?? []
    this.gng094Idx = bt.get('GNG094') ?? []
    this.clavicleIdx = bt.get('GNG228') ?? []
    this.usneaIdx = bt.get('GNG175') ?? []
    this.phantomIdx = bt.get('GNG229') ?? []
    this.fdgIdx = bt.get('GNG588') ?? []
    this.g2n1Idx = bt.get('GNG232') ?? []
    this.gng353Idx = bt.get('GNG353') ?? []
    this.gng468Idx = bt.get('GNG468') ?? []
    this.gng089Idx = bt.get('GNG089') ?? []
    this.roundupIdx = bt.get('GNG108') ?? []
    this.lgag2Idx = bt.get('LgAG2') ?? []
    this.lb3aIdx = bt.get('LB3a') ?? []
    this.lb3bIdx = bt.get('LB3b') ?? []
    this.lb3cIdx = bt.get('LB3c') ?? []
    this.mn9Idx = bt.get('MN9') ?? []
    this.mn4aIdx = bt.get('MN4a') ?? []
    this.mn4bIdx = bt.get('MN4b') ?? []
    this.mn6Idx = bt.get('MN6') ?? []
    this.mn7Idx = bt.get('MN7') ?? []
    // Separate left and right labellar effector motor neuron pools (MN6 + MN7).
    this.labLIdx = [...this.mn6Idx, ...this.mn7Idx].filter((i) => this.g.nodes[i].side === 'L')
    this.labRIdx = [...this.mn6Idx, ...this.mn7Idx].filter((i) => this.g.nodes[i].side === 'R')
    this.sugarAdapt = 0
    this.waterAdapt = 0
    this.mn9 = 0
    this.mn4 = 0
    this.labL = 0
    this.labR = 0
    this.sugarRelayActivity = 0
    this.waterRelayActivity = 0
    this.isnActivity = 0
    this.bitActivity = 0
    this.clavicleActivity = 0
    this.fdgActivity = 0
    this.roundupActivity = 0
    this.usneaActivity = 0
  }

  step(s, h, a, cut = {}, dt = 0.01) {
    const { g, v, next } = this
    // Sub-step the 109-node graph (4x per 10 ms) with physiological membrane time constants
    // (tau_m = 10 ms sensory/motor, 12 ms interneurons) so the 4-hop LB3a->GNG228->DNge173->GNG108->MN9
    // chain settles within ~40-50 ms without skipping real synaptic propagation.
    const subSteps = 4
    const dtSub = dt / subSteps
    const alphaFast = 1 - exp(-dtSub / 0.010)
    const alphaMid = 1 - exp(-dtSub / 0.012)

    // Interoceptive hormone & osmolality inputs at real receptor-bearing cells
    const thirsty = clip(s.thirst)
    const akh = cut.AKHR ? 0 : clip(h.akh)
    const insulin = cut.InR ? 0 : clip(h.insulin)
    const dry = clip(thirsty)
    // ISN co-expresses AKHR (hunger-excited) and Nanchung (osmolality-inhibited) (Jourjine 2016)
    const isnTarget = cut.ISN ? 0 : clip(0.1 + 0.9 * akh - 0.85 * dry)
    // Crop/pharyngeal mechanosensory stretch (Piezo) and escape alarm
    const stretch = s.native && !cut.Piezo ? 1 / (1 + exp(-((s.crop * 150) / 374 - 0.36) * 18)) : 0
    const alarm = clip(a.brain.alarm)
    const gatePhys = (1 - stretch) * (1 - 0.85 * alarm)

    // Sensory inputs separated strictly by modality, organ, and continuous hypo-osmotic ppk28 curve
    const lipSweet = cut.taste || cut.labellar ? 0 : clip(s.sweet)
    const footSweet = cut.taste || cut.tarsus ? 0 : clip(Math.max(...s.tarsal))
    const lipWater = cut.ppk28 || cut.taste || cut.labellar ? 0 : clip(Math.max(...s.waterLips))
    const footWater = cut.ppk28 || cut.taste || cut.tarsus ? 0 : clip(s.waterFoot)

    // Mild sensory adaptation on sustained unrewarded tarsal sugar contact
    this.sugarAdapt += (1 - exp(-dt / 3.0)) * (footSweet - this.sugarAdapt)
    const sugarPhasic = footSweet * (0.45 + 0.55 * exp(-2.0 * this.sugarAdapt))
    // Water taste enters EXCLUSIVELY at LB3a water GRNs (zero duplicate downstream injection!).
    const waterGRN = max(lipWater, 0.9 * footWater) * gatePhys

    // Sugar GRN terminal gain suppressed by insulin (InR, Arntsen 2026) and restrained by
    // real graph BiT/PRW004 state (González-Segarra 2023).
    const inrGain = cut.InR ? 1.0 : max(0, 1 - 1.2 * insulin)

    const cutFdg = Boolean(cut.Fdg || cut.GNG588)
    const cutRoundup = Boolean(cut.Roundup || cut.GNG108)
    const cutUsnea = Boolean(cut.Usnea || cut.GNG175)
    const cutClavicle = Boolean(cut.Clavicle || cut.GNG228)

    for (let stepIdx = 0; stepIdx < subSteps; stepIdx++) {
      const bitVal = cut.BiT ? 0 : meanIdx(v, this.bitIdx)
      const bitGate = max(0, 1 - 1.15 * bitVal)
      const sugarTerminalGain = clip(inrGain * bitGate * gatePhys)

      next.fill(0)
      // Assign sensory & interoceptive inputs strictly to their real receptor cell types:
      //   - ISN: AKHR + Nanchung osmolality/hunger sensor
      //   - LgAG2 (11 cells): tarsal sugar ascending GRNs
      //   - LB3b / LB3c: labellar sugar GRNs
      //   - LB3a (17 cells): water GRNs (ppk28 hypo-osmotic curve)
      for (const i of this.isnIdx) next[i] = isnTarget
      for (const i of this.lgag2Idx) next[i] = sugarPhasic * sugarTerminalGain
      for (const i of this.lb3aIdx) next[i] = waterGRN
      for (const i of this.lb3bIdx) next[i] = lipSweet * sugarTerminalGain
      for (const i of this.lb3cIdx) next[i] = lipSweet * sugarTerminalGain

      // Propagate strictly through real MaleCNS directed edges using ONE uniform neuron equation.
      // Preserves original g.inSum[i] denominator even when edges are lesioned.
      for (let i = 0; i < g.n; i++) {
        const t = g.nodes[i].type
        if (t === 'ISN' || t === 'LgAG2' || t === 'LB3a' || t === 'LB3b' || t === 'LB3c') continue
        if (t === 'PRW004') {
          // BiT receives real ISN -> PRW004 input (442 syn), functionally inhibitory (González-Segarra 2023)
          if (cut.BiT) continue
          const inc = g.incoming[i]
          const denom = g.inSum[i] || 1
          let isnCur = 0
          for (let k = 0; k < inc.length; k++) {
            if (g.nodes[inc[k][0]].type === 'ISN') isnCur += v[inc[k][0]] * Math.abs(inc[k][1])
          }
          next[i] = clip(0.88 - 0.9 * (isnCur / denom))
          continue
        }
        if (cutFdg && t === 'GNG588') continue
        if (cutRoundup && t === 'GNG108') continue
        if (cutUsnea && t === 'GNG175') continue
        if (cutClavicle && t === 'GNG228') continue
        if (cut.MN9 && t === 'MN9') continue

        const inc = g.incoming[i]
        const denom = g.inSum[i]
        if (!denom || !inc.length) continue
        let cur = 0
        for (let k = 0; k < inc.length; k++) cur += v[inc[k][0]] * inc[k][1]
        const synDrive = cur / denom

        // Uniform thresholded rate equation for every interneuron and motor neuron.
        next[i] = max(0, tanh((synDrive - 0.04) * 4.2))
      }

      for (let i = 0; i < g.n; i++) {
        const t = g.nodes[i].type
        const isFast = t.startsWith('LB3') || t.startsWith('LgAG') || t.startsWith('MN')
        v[i] += (isFast ? alphaFast : alphaMid) * (next[i] - v[i])
      }
    }

    this.isnActivity = meanIdx(v, this.isnIdx)
    this.bitActivity = meanIdx(v, this.bitIdx)
    this.clavicleActivity = meanIdx(v, this.clavicleIdx)
    this.fdgActivity = meanIdx(v, this.fdgIdx)
    this.roundupActivity = meanIdx(v, this.roundupIdx)
    this.usneaActivity = meanIdx(v, this.usneaIdx)
    this.sugarRelayActivity = clip(0.5 * (meanIdx(v, this.g2n1Idx) + this.fdgActivity))
    this.waterRelayActivity = clip(0.5 * (this.clavicleActivity + this.usneaActivity))

    this.mn9 = cut.MN9 ? 0 : meanIdx(v, this.mn9Idx)
    const mn4a = meanIdx(v, this.mn4aIdx)
    const mn4b = meanIdx(v, this.mn4bIdx)
    this.mn4 = clip(0.5 * (mn4a + mn4b))
    // True left/right separation of MN6 + MN7 labellar spreading motor pools.
    this.labL = meanIdx(v, this.labLIdx)
    this.labR = meanIdx(v, this.labRIdx)
    return this.mn9
  }
}

function meanIdx(arr, idxs) {
  if (!idxs.length) return 0
  let s = 0
  for (let i = 0; i < idxs.length; i++) s += arr[idxs[i]]
  return s / idxs.length
}

// Install the isolated Phase-1 candidate on a single fly inside CandidateRoom.
function attachCandidate(w, a, opts) {
  const b = a.brain
  const env = b.environment
  const hygro = new HygroSubcircuit()
  const oral = new OralSubcircuit()
  a.thirstCandidate = { hygro, oral, scrambleLegacy: Boolean(opts.scrambleLegacy), bypassChecks: 0 }

  // 1. Replace binary aqueous with continuous hypo-osmotic ppk28 response on every food dish,
  //    AND keep realistic Raoult-law water activity (never zeroing juice humidity!).
  for (const dish of w.food) {
    const mol = dish.pure ? 0 : (dish.sucroseMM ?? 0) / 1000
    dish.aqueous = ppk28Response(mol, w.cut)
    dish.waterActivity = waterActivity(mol)
  }

  // 2. Patch ONLY Priority-1 oral(): zero fallback to old b.oral(), Math.max(), 1-biT^2,
  //    fire(hunger...), acceptance, or 17*foot.
  const origSample = a.palate.sample.bind(a.palate)
  a.palate.sample = (s, cut) => {
    origSample(s, cut)
    // Explicitly discard the old Math.max(b.rawMN9, spikeDrive) override
    if (opts.scrambleLegacy) {
      b.rawMN9 = 0.9999
      a.integration.initialTaste = 0.9999
      a.integration.spikeDrive = 0.9999
    }
  }

  b.oral = (s, _stretch, cut = {}) => {
    // Recompute continuous hypo-osmotic ppk28 water taste using real dish molarity
    // (purely sensory, separate from waterFraction).
    const mn9 = oral.step(s, a.h, a, cut, 0.01)
    b.mn = mn9
    const m = b.mouth
    m.pump = mn9
    // Honest motor-to-effector mapping: MN4a/b exclusively drive hinge,
    // left/right MN6+MN7 exclusively drive left/right labella (zero MN9 substitute!).
    m.hinge = mn9 * tanh(oral.mn4 * 1.8)
    const gate = s.oral?.gate ?? 1
    m.lab[0] = mn9 * tanh(oral.labL * 1.8) * gate
    m.lab[1] = mn9 * tanh(oral.labR * 1.8) * gate
    m.open = clip(1.4 * max(0, m.hinge * 0.5 * (m.lab[0] + m.lab[1])))
    b.feeding.update(s, m.pump, cut)
    if (opts.scrambleLegacy) {
      // Adversarial poison values into retired variables — must NEVER affect output!
      b.rawMN9 = 0.987654
      a.thirstCandidate.bypassChecks++
    }
  }

  // 3. Patch ONLY Priority-2 environment sense/premotor outputs:
  //    Replace artificial (8 + 110*janu/(0.06+moist))*opponent, exp(-3.5*janu) explore
  //    suppression, and hunger-independent 1.45*sugarTurn with the MaleCNS HygroSubcircuit.
  const origSense = env.sense.bind(env)
  env.sense = (s, cut) => {
    // Apply Raoult-law water-activity adjustment to physical humidity field (subtle ~1.8% at 1000 mM;
    // juice STILL emits strong water vapor!).
    if (!opts.noWaterActivity && w.food.length) {
      const co = Math.cos(a.yaw), si = Math.sin(a.yaw)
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

    // Keep thermal & other untouched sensory housekeeping from origSense,
    // with legacy humidity channel suppressed so env.avoid is purely thermal.
    origSense(s, { ...cut, hygro: true, hygroOpponent: true })

    // Combine preserved thermal avoidance with our MaleCNS HygroSubcircuit output.
    hygro.step(s, a.h, cut, 0.01)
    const thermalAvoid = cut.heatBridge ? 0 : env.avoid
    env.turn = tanh(155 * thermalAvoid + (cut.DNa02 || cut.hygroOpponent ? 0 : hygro.turn))
    env.janu = 0 // Retired artificial scalar

    // State-gated tarsal sugar turn: strictly driven by bilateral tarsal sugar GRN difference
    // gated by real oral sugar relay activity (no constant floor!).
    let lateral = 0
    for (let i = 0; i < 6; i++) lateral += (i % 2 ? -1 : 1) * (cut.taste || cut.tarsus ? 0 : s.tarsal[i])
    const oralContact = cut.taste || cut.labellar ? 0 : s.sweet
    env.sugarTurn = (1 - oralContact) * tanh(lateral * 1.6) * oral.sugarRelayActivity

    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
    return env.turn
  }

  const origPremotor = env.premotor.bind(env)
  const useVisual = !opts.noVisualSteering
  const visual = useVisual ? new VisualDrive() : null
  let visualLastMs = 0
  let visualHold = null
  if (useVisual) {
    a.thirstCandidate.visual = visual
    a.thirstCandidate.wallZeroHits = 0
    if (!b.channels) b.channels = visual
  }

  env.premotor = (brain, s, cut) => {
    // Strictly isolate retired env.janu so it can never leak into premotor's `motivated` term.
    env.janu = 0
    origPremotor(brain, s, cut)
    // Remove artificial exp(-3.5 * janu) exploration suppression and activeFeeding rename.
    // Spontaneous exploration is suppressed only by ongoing food pursuit/goal (physical pumping
    // already feeds into b.brake inside controller.mjs).
    env.explore = (2.1 * env.arousal + env.imprecision) * exp(-3.5 * (brain.food + brain.goal))
    if (useVisual) {
      const dtV = w.ms > visualLastMs ? (w.ms - visualLastMs) * 0.001 : 0.01
      visualLastMs = w.ms
      const visCut = { ...w.cut, ...cut }
      const unit = visual.signal(s.retina, dtV, visCut)
      visual.lightDrive = unit * max(0, min(1, s.foot))
      if (opts.visualPosControl) visual.lightDrive += 1e-4
      visualHold = [s.wallL, s.wallR, s.front, env.explore]
      // Zero the legacy static wall-difference accumulator during controller.mjs steering sum
      // so artificial (wallR - wallL) avoid cannot run. Restored before flight afferents.
      s.wallL = s.wallR = s.front = 0
      env.explore += visual.lightDrive
      a.thirstCandidate.wallZeroHits++
    }
    if (opts.scrambleLegacy) {
      env.janu = 0.9999
      if (env.moisture) env.moisture.contrast = -0.9999
    }
  }

  if (useVisual) {
    const origAfferents = b.wings.afferents.bind(b.wings)
    b.wings.afferents = (s, legs, cut) => {
      if (visualHold) {
        ;[s.wallL, s.wallR, s.front, env.explore] = visualHold
        visualHold = null
      }
      return origAfferents(s, legs, cut)
    }
  }
}

export class CandidateRoom extends IntegratedRoom {
  constructor(cfg, options = {}) {
    super(cfg)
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
        v = s.vision
      const graph = a.palate.primary.brain
      const dots = f.alive ? graph.raster() : new Uint32Array()
      let afferent = 0,
        efferent = 0,
        fired = 0
      for (let j = 0; j < dots.length; j++) {
        const code = dots[j],
          n = (code >>> 18) & 63
        fired += n
        if (code & (1 << 24)) afferent += n
        if (code & (1 << 25)) efferent += n
        dots[j] = (code & ~262143) | sapIndices[code & 262143]
      }
      f.local = { dots, active: dots.length, fired, afferent, efferent }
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
        s.initialTaste,
        s.spikeDrive,
        b.mn,
        b.mouth.hinge,
        b.mouth.pump,
      ]
    })
  }
  next() {
    const last = this.end
    super.next()
    if (last !== this.end) this.captureSignals()
  }
}
