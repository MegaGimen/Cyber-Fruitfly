// Criterion B/D+: Verify single-specimen unified MaleCNS local circuit:
// 1. Zero duplicate idx or bodyId across the merged graph (DNa02, DNa03, DNa01 appear once).
// 2. All 5 steering channels (visual obstacle, tarsal sugar, thirsty moist, dry air, hydrated wet)
//    produce the correct ipsilateral steering sign via the ONE shared DNa02_L - DNa02_R readout.
// 3. Unilateral DNa02_L (#523769) cell block impacts ALL THREE pathways (taste, hygro, visual),
//    and reconnecting restores bit-exact output.
// 4. Multimodal conflict (opposing visual vs moist, or moist vs sugar) competes inside the
//    SINGLE shared DNa02_L / DNa02_R membrane state.
// 5. Zero lipSweet > 0.5 artificial cutoff gate (smooth scan reproducing audit-3d0da75/gate.mjs).
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { uniform } from '../steering/field.mjs'

function hashTrace(arr) {
  return createHash('sha256').update(JSON.stringify(arr)).digest('hex')
}

function runVisual(cut = {}, side = 1) {
  const c = new UnifiedLocalCircuit()
  const trace = []
  for (let i = 0; i < 40; i++) {
    c.step({ retina: [0, 0, 0, 0, 0, 0, 0], humidity: [50, 50], thirst: 0 }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, cut, 0.01)
  }
  for (let i = 0; i < 20; i++) {
    c.step({ retina: uniform(side), humidity: [50, 50], thirst: 0 }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, cut, 0.01)
    trace.push([c.dna02[0], c.dna02[1], c.dna02Diff, c.dna02Turn])
  }
  return { dna02: c.dna02.slice(), diff: c.dna02Diff, turn: c.dna02Turn, a01: c.dna01Turn, hash: hashTrace(trace) }
}

function runTaste(cut = {}, left = true, sweet = 0) {
  const c = new UnifiedLocalCircuit()
  const trace = []
  const tarsal = left ? [0.8, 0, 0.8, 0, 0.8, 0] : [0, 0.8, 0, 0.8, 0, 0.8]
  for (let i = 0; i < 60; i++) {
    c.step({ tarsal, sweet, humidity: [50, 50], thirst: 0 }, { akh: 0.9, insulin: 0.05 }, { brain: { alarm: 0 } }, cut, 0.01)
    trace.push([c.dna02[0], c.dna02[1], c.dna02Diff, c.dna02Turn])
  }
  return { dna02: c.dna02.slice(), diff: c.dna02Diff, turn: c.dna02Turn, hash: hashTrace(trace) }
}

function runHygro(cut = {}, hum = [80, 55], thirst = 0.9) {
  const c = new UnifiedLocalCircuit()
  const trace = []
  for (let i = 0; i < 40; i++) {
    c.step({ humidity: hum, thirst }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, cut, 0.01)
    trace.push([c.dna02[0], c.dna02[1], c.dna02Diff, c.dna02Turn])
  }
  return { dna02: c.dna02.slice(), diff: c.dna02Diff, turn: c.dna02Turn, hash: hashTrace(trace) }
}

export function runSharedNeuronsAudit({ quiet = false } = {}) {
  // 1. Deduplication check (DNa02/DNa03/DNa01 + ISN/BiT/PRW075/IPC each appear exactly once)
  const nodes = UNIFIED_G.nodes
  const uniqueIdx = new Set(nodes.map((n) => n.idx))
  const uniqueBids = new Set(nodes.map((n) => n.bodyId))
  const sharedCounts = {}
  const keyBids = [
    523769, 10360, // DNa02
    519624, 10975, // DNa03
    10442, 10760,  // DNa01
    131216, 179881, 524875, 184281026, // ISN (4)
    555259, // PRW004 / BiT (1)
  ]
  for (const bid of keyBids) {
    sharedCounts[bid] = nodes.filter((n) => n.bodyId === bid).length
  }
  const endoCounts = {
    ISN: UNIFIED_G.endocrineLocal.isn.length,
    PRW004: UNIFIED_G.endocrineLocal.prwIn.length,
    PRW075: UNIFIED_G.endocrineLocal.prw.length,
    IPC: UNIFIED_G.endocrineLocal.ipc.length,
  }
  const zeroDuplicateBodyIds =
    uniqueIdx.size === nodes.length &&
    uniqueBids.size === nodes.length &&
    Object.values(sharedCounts).every((cnt) => cnt === 1) &&
    endoCounts.ISN === 4 &&
    endoCounts.PRW004 === 1 &&
    endoCounts.PRW075 === 4 &&
    endoCounts.IPC === 16

  // 2. Five-channel polarity via ONE shared DNa02
  const visL = runVisual({}, 1)
  const visR = runVisual({}, -1)
  const sugarL = runTaste({}, true, 0)
  const sugarR = runTaste({}, false, 0)
  const moistL = runHygro({}, [80, 55], 0.9)
  const moistR = runHygro({}, [55, 80], 0.9)
  const wetL = runHygro({}, [85, 60], 0.0)
  const dryL = runHygro({}, [20, 50], 0.5)

  const channels = {
    visL: { diff: +visL.diff.toFixed(6), turn: +visL.turn.toFixed(4) },
    visR: { diff: +visR.diff.toFixed(6), turn: +visR.turn.toFixed(4) },
    sugarL: { diff: +sugarL.diff.toFixed(6), turn: +sugarL.turn.toFixed(4) },
    sugarR: { diff: +sugarR.diff.toFixed(6), turn: +sugarR.turn.toFixed(4) },
    moistL: { diff: +moistL.diff.toFixed(6), turn: +moistL.turn.toFixed(4) },
    moistR: { diff: +moistR.diff.toFixed(6), turn: +moistR.turn.toFixed(4) },
    wetL: { diff: +wetL.diff.toFixed(6), turn: +wetL.turn.toFixed(4) },
    dryL: { diff: +dryL.diff.toFixed(6), turn: +dryL.turn.toFixed(4) },
  }
  const allFiveChannelsUnifiedPolarity =
    visL.diff < 0 &&
    visR.diff > 0 &&
    sugarL.diff > 0 &&
    sugarR.diff < 0 &&
    moistL.diff > 0 &&
    moistR.diff < 0 &&
    wetL.diff < 0 &&
    dryL.diff < 0

  // 3. Unilateral DNa02_L (#523769) cell block impacts ALL 3 pathways; reconnect bit-exact
  const cutL = { bodyIds: [523769] }
  const visCutL = runVisual(cutL, 1)
  const tasteCutL = runTaste(cutL, true, 0)
  const hygroCutL = runHygro(cutL, [80, 55], 0.9)
  const visReconn = runVisual({}, 1)
  const tasteReconn = runTaste({}, true, 0)
  const hygroReconn = runHygro({}, [80, 55], 0.9)
  const unilateralBlock = {
    visL_dna02L: +visCutL.dna02[0].toFixed(6),
    visL_hashChanged: visCutL.hash !== visL.hash,
    tasteL_dna02L: +tasteCutL.dna02[0].toFixed(6),
    tasteL_hashChanged: tasteCutL.hash !== sugarL.hash,
    hygroL_dna02L: +hygroCutL.dna02[0].toFixed(6),
    hygroL_hashChanged: hygroCutL.hash !== moistL.hash,
    reconnectBitExact:
      visReconn.hash === visL.hash && tasteReconn.hash === sugarL.hash && hygroReconn.hash === moistL.hash,
  }
  const unilateralDNa02BlockAffectsAllThree =
    visCutL.dna02[0] === 0 &&
    tasteCutL.dna02[0] === 0 &&
    hygroCutL.dna02[0] === 0 &&
    unilateralBlock.visL_hashChanged &&
    unilateralBlock.tasteL_hashChanged &&
    unilateralBlock.hygroL_hashChanged &&
    unilateralBlock.reconnectBitExact

  // 4. Multimodal conflict inside single shared DNa02 state
  const conflictMoistVis = (() => {
    const cMoist = new UnifiedLocalCircuit()
    const cBoth = new UnifiedLocalCircuit()
    for (let i = 0; i < 40; i++) {
      cMoist.step({ humidity: [80, 55], thirst: 0.9, retina: [0, 0, 0, 0, 0, 0, 0] }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, {}, 0.01)
      cBoth.step({ humidity: [80, 55], thirst: 0.9, retina: [0, 0, 0, 0, 0, 0, 0] }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    for (let i = 0; i < 15; i++) {
      cBoth.step({ humidity: [80, 55], thirst: 0.9, retina: uniform(1) }, { akh: 0, insulin: 0 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    return {
      moistOnlyDiff: +cMoist.dna02Diff.toFixed(6),
      moistPlusLeftVisDiff: +cBoth.dna02Diff.toFixed(6),
      moistOnlyTurn: +cMoist.dna02Turn.toFixed(4),
      moistPlusLeftVisTurn: +cBoth.dna02Turn.toFixed(4),
    }
  })()
  const conflictMoistSugar = (() => {
    const cMoist = new UnifiedLocalCircuit()
    const cBoth = new UnifiedLocalCircuit()
    for (let i = 0; i < 40; i++) {
      cMoist.step({ humidity: [80, 55], thirst: 0.9, tarsal: [0, 0, 0, 0, 0, 0] }, { akh: 0.9, insulin: 0.05 }, { brain: { alarm: 0 } }, {}, 0.01)
      cBoth.step({ humidity: [80, 55], thirst: 0.9, tarsal: [0, 0.8, 0, 0.8, 0, 0.8] }, { akh: 0.9, insulin: 0.05 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    return {
      moistOnlyDiff: +cMoist.dna02Diff.toFixed(6),
      moistPlusRightSugarDiff: +cBoth.dna02Diff.toFixed(6),
      moistOnlyTurn: +cMoist.dna02Turn.toFixed(4),
      moistPlusRightSugarTurn: +cBoth.dna02Turn.toFixed(4),
    }
  })()
  const multimodalConflictSingleDNa02 =
    conflictMoistVis.moistOnlyTurn > 0 &&
    conflictMoistVis.moistPlusLeftVisTurn < conflictMoistVis.moistOnlyTurn &&
    conflictMoistSugar.moistOnlyTurn > 0 &&
    conflictMoistSugar.moistPlusRightSugarTurn < conflictMoistSugar.moistOnlyTurn

  // 5. Lip-sweet smoothness (reproduces audit-3d0da75/gate.mjs) + static scan
  const gateScan = [0, 0.499999, 0.5, 0.500001, 0.8].map((sw) => {
    const r = runTaste({}, true, sw)
    return { lipSweet: sw, dna02L: +r.dna02[0].toFixed(6), turn: +r.turn.toFixed(6) }
  })
  const candSrc = readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url), 'utf8')
  const candCode = candSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const hasLipSweetCutoff = /lipSweet\s*>\s*0\.5|s\.sweet\s*>\s*0\.5/.test(candCode)
  const hasBitGateShortcut = /\bbitGate\b/.test(candCode)
  const jumpAtHalf = Math.abs(gateScan[3].turn - gateScan[2].turn)
  const noLipSweetCutoffGate = !hasLipSweetCutoff && jumpAtHalf < 1e-4

  // 6. Endocrine-local SINGLE-STATE unity check (reproduces audit-77993f3/idtest.mjs on seed 319421)
  const endoUnity = (() => {
    const cfg = prepare('thirstSolo')
    cfg.seed = 319421
    const w = new CandidateRoom(cfg)
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    let maxBiTDiff = 0, maxSBiTDiff = 0, maxIsnDiff = 0, maxIpcDiff = 0
    for (let i = 0; i < 600; i++) {
      w.step()
      maxBiTDiff = Math.max(maxBiTDiff, Math.abs(c.bitActivity - a.endocrine.prwIn[0]))
      maxSBiTDiff = Math.max(maxSBiTDiff, Math.abs(c.bitActivity - (a.stimulus.biT ?? 0)))
      const eIsn = a.endocrine.isn.reduce((s, x) => s + x, 0) / a.endocrine.isn.length
      const eIpc = a.endocrine.ipc.reduce((s, x) => s + x, 0) / a.endocrine.ipc.length
      maxIsnDiff = Math.max(maxIsnDiff, Math.abs(c.isnActivity - eIsn))
      maxIpcDiff = Math.max(maxIpcDiff, Math.abs(c.ipcActivity - eIpc))
    }
    return { maxBiTDiff, maxSBiTDiff, maxIsnDiff, maxIpcDiff }
  })()
  const endocrineSingleStateUnity =
    endoUnity.maxBiTDiff < 1e-12 &&
    endoUnity.maxSBiTDiff < 1e-12 &&
    endoUnity.maxIsnDiff < 1e-12 &&
    endoUnity.maxIpcDiff < 1e-12

  // 7. cut.bodyIds completeness on sensory & endocrine nodes (reproduces audit-77993f3/cut.mjs & unit.mjs)
  const bodyIdsOf = (t) => nodes.filter((n) => n.type === t).map((n) => n.bodyId)
  const lb3aIds = bodyIdsOf('LB3a')
  const lgag2Ids = bodyIdsOf('LgAG2')
  const isnIds = bodyIdsOf('ISN')
  const ipcIds = bodyIdsOf('IPC')

  const poolCutLB3a = (() => {
    const w = new CandidateRoom(prepare('pool'), { cut: { bodyIds: lb3aIds } })
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    let peakLB = 0, peakMN9 = 0
    for (let i = 0; i < 600; i++) {
      w.step()
      for (const id of c.lb3aIdx) if (c.v[id] > peakLB) peakLB = c.v[id]
      if (c.mn9 > peakMN9) peakMN9 = c.mn9
    }
    return { count: lb3aIds.length, waterNL: +a.stats.waterNL.toFixed(6), peakLB, peakMN9 }
  })()
  const unitCutLgAG2 = (() => {
    const r = runTaste({ bodyIds: lgag2Ids }, true, 0)
    const c = new UnifiedLocalCircuit()
    for (let i = 0; i < 60; i++) {
      c.step({ tarsal: [0.8, 0, 0.8, 0, 0.8, 0], sweet: 0, humidity: [50, 50], thirst: 0 }, { akh: 0.9, tyramine: 0, insulin: 0.05 }, { brain: { alarm: 0 } }, { bodyIds: lgag2Ids }, 0.01)
    }
    let peakLg = 0
    for (const id of [...c.lgag2LIdx, ...c.lgag2RIdx]) if (c.v[id] > peakLg) peakLg = c.v[id]
    return { count: lgag2Ids.length, peakLg, turn: +r.turn.toFixed(6) }
  })()
  const endoCutProbe = (cut) => {
    const cfg = prepare('thirstSolo')
    cfg.seed = 319421
    const w = new CandidateRoom(cfg, { cut })
    for (let i = 0; i < 200; i++) w.step()
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    return {
      localBiT: +c.bitActivity.toFixed(6),
      endoBiT: +a.endocrine.prwIn[0].toFixed(6),
      sBiT: +(a.stimulus.biT ?? 0).toFixed(6),
      localISN: +c.isnActivity.toFixed(6),
      endoISN: +(a.endocrine.isn.reduce((s, x) => s + x, 0) / a.endocrine.isn.length).toFixed(6),
      insulin: +a.h.insulin.toFixed(6),
      localIPC: +c.ipcActivity.toFixed(6),
    }
  }
  const endoIntact = endoCutProbe({})
  const endoCutBiT = endoCutProbe({ bodyIds: [555259] })
  const endoCutIPC = endoCutProbe({ bodyIds: ipcIds })
  const endoCutISN = (() => {
    const cfg = prepare('hungrySolo')
    const w = new CandidateRoom(cfg, { cut: { bodyIds: isnIds } })
    for (let i = 0; i < 200; i++) w.step()
    const a = w.flies[0], c = a.thirstCandidate.circuit
    const wInt = new CandidateRoom(prepare('hungrySolo'))
    for (let i = 0; i < 200; i++) wInt.step()
    const aInt = wInt.flies[0], cInt = aInt.thirstCandidate.circuit
    return {
      intactISN: +cInt.isnActivity.toFixed(6),
      intactBiT: +cInt.bitActivity.toFixed(6),
      cutISN: +c.isnActivity.toFixed(6),
      cutEndoISN: +(a.endocrine.isn.reduce((s, x) => s + x, 0) / a.endocrine.isn.length).toFixed(6),
      cutBiT: +c.bitActivity.toFixed(6),
    }
  })()
  const cutBodyIdsComplete =
    poolCutLB3a.waterNL === 0 &&
    poolCutLB3a.peakLB === 0 &&
    poolCutLB3a.peakMN9 === 0 &&
    unitCutLgAG2.peakLg === 0 &&
    Math.abs(unitCutLgAG2.turn) < 1e-6 &&
    endoCutBiT.localBiT === 0 &&
    endoCutBiT.endoBiT === 0 &&
    endoCutBiT.sBiT === 0 &&
    endoCutBiT.insulin > endoIntact.insulin + 0.3 &&
    endoCutIPC.localIPC === 0 &&
    endoCutIPC.insulin < endoIntact.insulin - 0.3 &&
    endoCutISN.cutISN === 0 &&
    endoCutISN.cutEndoISN === 0 &&
    endoCutISN.cutBiT > endoCutISN.intactBiT + 0.5

  // 8. Smooth non-hard-zero modulation check (no bitGate shortcut; strictly positive sweet GRN gain)
  const smoothModProbe = (() => {
    const c50 = new UnifiedLocalCircuit()
    const c99 = new UnifiedLocalCircuit()
    const s = { tarsal: [1, 1, 1, 1, 1, 1], sweet: 1, humidity: [50, 50], thirst: 1 }
    for (let i = 0; i < 60; i++) {
      c50.step(s, { akh: 0, tyramine: 1, insulin: 0.5 }, { brain: { alarm: 0 } }, {}, 0.01)
      c99.step(s, { akh: 0, tyramine: 1, insulin: 0.99 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    const peakLg = (c) => Math.max(...[...c.lgag2LIdx, ...c.lgag2RIdx].map((i) => c.v[i]))
    return {
      hasBitGateShortcut,
      gainAtIns050: +c50.sugarTerminalGain.toFixed(6),
      lgAtIns050: +peakLg(c50).toFixed(6),
      mn9AtIns050: +c50.mn9.toFixed(6),
      gainAtIns099: +c99.sugarTerminalGain.toFixed(6),
      lgAtIns099: +peakLg(c99).toFixed(6),
    }
  })()
  const noHardZeroModulation =
    !hasBitGateShortcut &&
    smoothModProbe.gainAtIns050 > 0.03 &&
    smoothModProbe.lgAtIns050 > 0.03 &&
    smoothModProbe.gainAtIns099 > 0.03 &&
    smoothModProbe.lgAtIns099 > 0.03

  // 9. Thermal + LAL073 TRUE single-state convergence inside ONE 729-node graph
  //    (reproduces ../audit-16761ea/thermal.mjs & whole.mjs, plus conflict, edge-cut & reconnect)
  const hasThermalParallelBuf =
    /\bthermDna02Buf\b/.test(candCode) ||
    /\b_projectThermalChain\b/.test(candCode) ||
    /155\s*\*\s*thermalAvoid/.test(candCode)
  const thermPremotorUnity = (() => {
    const w = new CandidateRoom(prepare('thirstSolo'))
    const a = w.flies[0]
    const c = a.thirstCandidate.circuit
    const env = a.brain.environment
    let maxD02 = 0, maxD03 = 0, maxD13 = 0
    for (let i = 0; i < 200; i++) {
      w.step()
      maxD02 = Math.max(maxD02, Math.abs(c.dna02[0] - env.sensory.dNa02[0]), Math.abs(c.dna02[1] - env.sensory.dNa02[1]))
      maxD03 = Math.max(maxD03, Math.abs(c.dna03[0] - env.inner[0]), Math.abs(c.dna03[1] - env.inner[1]))
      maxD13 = Math.max(maxD13, Math.abs(c.dng13[0] - env.outer[0]), Math.abs(c.dng13[1] - env.outer[1]))
    }

    const trnIds = UNIFIED_G.thermalLocal.receptors
      .filter((i) => UNIFIED_G.nodes[i].type === 'TRN_VP2' || UNIFIED_G.nodes[i].type === 'TRN_VP3a')
      .map((i) => UNIFIED_G.nodes[i].bodyId)
    const pnIds = [...UNIFIED_G.thermalLocal.pn].map((i) => UNIFIED_G.nodes[i].bodyId)
    const brIds = [...UNIFIED_G.thermalLocal.bridge].map((i) => UNIFIED_G.nodes[i].bodyId)
    const lalIds = [...UNIFIED_G.premotorLocal.lal].map((i) => UNIFIED_G.nodes[i].bodyId)

    // Standalone single-modality thermal test with uniform humidity [50, 50] (no food humidity overwrite)
    const probeStandalone = (temp, cut = {}, { edgeCutBrDn = false, reconnect = false, hum = [50, 50], thirst = 0, retina = [0, 0, 0, 0, 0, 0, 0] } = {}) => {
      const rw = new CandidateRoom(prepare('thirstSolo'), { cut, noWaterActivity: true })
      const ra = rw.flies[0]
      const rc = ra.thirstCandidate.circuit
      const renv = ra.brain.environment
      const origG = rc.g
      if (edgeCutBrDn) {
        const thermIncoming = origG.thermIncoming.map((row, idx) =>
          origG.dna02Mask[idx] ? row.map(([s]) => [s, 0]) : row,
        )
        rc.g = { ...origG, thermIncoming }
        if (reconnect) rc.g = origG
      }
      const s = { ...ra.stimulus, temperature: temp, humidity: hum, thirst, tarsal: [0, 0, 0, 0, 0, 0], sweet: 0, waterLips: [0, 0], retina }
      let t1 = null
      const trace = []
      for (let i = 1; i <= 30; i++) {
        renv.sense(s, cut)
        trace.push([rc.dna02[0], rc.dna02[1], rc.dna02Diff, renv.turn])
        if (i === 1) t1 = { dL: rc.dna02[0], dR: rc.dna02[1], turn: renv.turn }
      }
      return {
        t1,
        dL: +rc.dna02[0].toFixed(6),
        dR: +rc.dna02[1].toFixed(6),
        diff: +rc.dna02Diff.toFixed(6),
        turn: +renv.turn.toFixed(6),
        envEqualsDNa02: renv.turn === (cut.DNa02 || cut.disconnect || (cut.bodyIds?.includes(523769) && cut.bodyIds?.includes(10360)) ? 0 : rc.dna02Turn),
        hash: hashTrace(trace),
      }
    }

    const warmL = probeStandalone([32, 24])
    const warmR = probeStandalone([24, 32])
    const warmEq = probeStandalone([28, 28])
    const coldL = probeStandalone([16, 24])
    const coldR = probeStandalone([24, 16])
    const cutTRN = probeStandalone([32, 24], { bodyIds: trnIds })
    const cutPN = probeStandalone([32, 24], { bodyIds: pnIds })
    const cutBR = probeStandalone([32, 24], { bodyIds: brIds })
    const cutDNa02L = probeStandalone([32, 24], { bodyIds: [523769] })
    const cutHeatBr = probeStandalone([32, 24], { heatBridge: true })
    const edgeCut = probeStandalone([32, 24], {}, { edgeCutBrDn: true })
    const edgeReconn = probeStandalone([32, 24], {}, { edgeCutBrDn: true, reconnect: true })

    // Multimodal conflict inside ONE DNa02 pair: warm left (right turn) vs thirsty moist left (left turn)
    const moistOnly = probeStandalone([24, 24], {}, { hum: [80, 55], thirst: 0.9 })
    const warmPlusMoist = probeStandalone([32, 24], {}, { hum: [80, 55], thirst: 0.9 })
    // Warm left (right turn) vs visual right obstacle (left turn)
    const visRightOnly = probeStandalone([24, 24], {}, { retina: uniform(-1) })
    const warmPlusVisR = probeStandalone([32, 24], {}, { retina: uniform(-1) })

    // Whole-fly 100-step trajectory divergence (reproduces ../audit-16761ea/whole.mjs)
    const runWhole = (temp, cut = {}) => {
      const rw = new CandidateRoom(prepare('thirstSolo'), { cut })
      const ra = rw.flies[0]
      const rc = ra.thirstCandidate.circuit
      const renv = ra.brain.environment
      const origSense = renv.sense.bind(renv)
      renv.sense = (s, cArg) => origSense({ ...s, temperature: temp }, cArg)
      let i1 = null
      for (let i = 1; i <= 100; i++) {
        rw.step()
        if (i === 1) i1 = { dL: rc.dna02[0], dR: rc.dna02[1], turn: renv.turn }
      }
      return { i1, y: +ra.y.toFixed(4), yaw: +ra.yaw.toFixed(4), steerGain: +renv.steerGain.toFixed(5), dng13: rc.dng13.slice() }
    }
    const wholeWL = runWhole([32, 24])
    const wholeWR = runWhole([24, 32])
    const wholeCutPN = runWhole([32, 24], { bodyIds: pnIds })
    const wholeCutBR = runWhole([32, 24], { bodyIds: brIds })
    const wholeCutHeat = runWhole([32, 24], { heatBridge: true })
    const wholeCutLAL = runWhole([24, 24], { bodyIds: lalIds })
    const wholeIntact24 = runWhole([24, 24])

    return {
      hasThermalParallelBuf,
      maxD02,
      maxD03,
      maxD13,
      warmL,
      warmR,
      warmEq,
      coldL,
      coldR,
      cutTRN,
      cutPN,
      cutBR,
      cutDNa02L,
      cutHeatBr,
      edgeCut,
      reconnectBitExact: edgeReconn.hash === warmL.hash,
      conflictWarmMoist: { moistOnly: moistOnly.turn, warmPlusMoist: warmPlusMoist.turn },
      conflictWarmVisR: { visRightOnly: visRightOnly.turn, warmPlusVisR: warmPlusVisR.turn },
      wholeWL,
      wholeWR,
      wholeCutPN,
      wholeCutBR,
      wholeCutHeat,
      lalEffect: {
        intactDng13: wholeIntact24.dng13.map((x) => +x.toFixed(4)),
        cutLalDng13: wholeCutLAL.dng13.map((x) => +x.toFixed(4)),
        intactSteerGain: wholeIntact24.steerGain,
        cutLalSteerGain: wholeCutLAL.steerGain,
      },
    }
  })()
  const thermalPremotorUnified =
    !hasThermalParallelBuf &&
    thermPremotorUnity.maxD02 === 0 &&
    thermPremotorUnity.maxD03 === 0 &&
    thermPremotorUnity.maxD13 === 0 &&
    thermPremotorUnity.warmL.envEqualsDNa02 &&
    thermPremotorUnity.warmR.envEqualsDNa02 &&
    thermPremotorUnity.warmL.dL !== thermPremotorUnity.warmR.dL &&
    thermPremotorUnity.warmL.turn < -0.5 &&
    thermPremotorUnity.warmR.turn > 0.5 &&
    Math.abs(thermPremotorUnity.warmEq.turn) < 1e-4 &&
    thermPremotorUnity.coldL.turn < -0.2 &&
    thermPremotorUnity.coldR.turn > 0.2 &&
    Math.abs(thermPremotorUnity.cutTRN.turn) < 1e-6 &&
    Math.abs(thermPremotorUnity.cutPN.turn) < 1e-6 &&
    Math.abs(thermPremotorUnity.cutBR.turn) < 0.02 &&
    Math.abs(thermPremotorUnity.cutHeatBr.diff) < Math.abs(thermPremotorUnity.warmL.diff) * 0.05 &&
    thermPremotorUnity.edgeCut.hash === thermPremotorUnity.cutHeatBr.hash &&
    thermPremotorUnity.cutDNa02L.dL === 0 &&
    thermPremotorUnity.reconnectBitExact &&
    thermPremotorUnity.conflictWarmMoist.warmPlusMoist < thermPremotorUnity.conflictWarmMoist.moistOnly &&
    thermPremotorUnity.conflictWarmVisR.warmPlusVisR < thermPremotorUnity.conflictWarmVisR.visRightOnly &&
    thermPremotorUnity.wholeWL.i1.dL !== thermPremotorUnity.wholeWR.i1.dL &&
    Math.abs(thermPremotorUnity.wholeWL.y - thermPremotorUnity.wholeWR.y) > 0.5 &&
    Math.abs(thermPremotorUnity.wholeCutPN.i1.turn - thermPremotorUnity.wholeCutHeat.i1.turn) < 1e-4 &&
    Math.abs(thermPremotorUnity.wholeCutBR.i1.turn - thermPremotorUnity.wholeCutHeat.i1.turn) < 1e-4 &&
    thermPremotorUnity.lalEffect.cutLalSteerGain > thermPremotorUnity.lalEffect.intactSteerGain

  // 10. Two-timescale hygrosensory habituation on unrewarded humid patch (no dish/timer logic)
  const hygroHabituation = (() => {
    const c = new UnifiedLocalCircuit()
    // Equilibrate at ambient 50% RH first so slow & fast adaptation start un-adapted.
    for (let i = 0; i < 10; i++) {
      c.step({ humidity: [50, 50], thirst: 1.0 }, { akh: 0, tyramine: 1, insulin: 0.5 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    const s = { humidity: [85, 60], thirst: 1.0 }
    let earlyMoist = 0
    let lateMoist = 0
    for (let i = 0; i < 2500; i++) {
      c.step(s, { akh: 0, tyramine: 1, insulin: 0.5 }, { brain: { alarm: 0 } }, {}, 0.01)
      if (i === 20) earlyMoist = c.moistDrive
      if (i === 2499) lateMoist = c.moistDrive
    }
    // Brief 2 s exit to lower RH then re-entry: slow AL/VP5 habituation must blunt re-entry spike!
    for (let i = 0; i < 200; i++) {
      c.step({ humidity: [55, 55], thirst: 1.0 }, { akh: 0, tyramine: 1, insulin: 0.5 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    for (let i = 0; i < 20; i++) {
      c.step(s, { akh: 0, tyramine: 1, insulin: 0.5 }, { brain: { alarm: 0 } }, {}, 0.01)
    }
    const reentryMoist = c.moistDrive
    return {
      earlyMoist: +earlyMoist.toFixed(5),
      lateMoist: +lateMoist.toFixed(5),
      reentryMoist: +reentryMoist.toFixed(5),
      adaptSlowL: +c.adaptHumSlow[0].toFixed(2),
    }
  })()
  const hygroHabituationWorks =
    hygroHabituation.earlyMoist > 0.25 &&
    hygroHabituation.lateMoist < hygroHabituation.earlyMoist * 0.5 &&
    hygroHabituation.reentryMoist < hygroHabituation.earlyMoist * 0.85

  // Honest cross-module overlap inventory
  const knownFrozenOverlap = {
    peripheryMjsSealedOnDiskInSurvival3: true,
    runtimeUnifiedInCandidateRoom: true,
    note: 'motor/periphery.mjs remains untouched on disk for survival3 manifest integrity, while CandidateRoom routes thermal TRN_VP2/3a -> DNa02 and LAL073 -> DNa03/DNg13 exclusively through the ONE 729-node UnifiedLocalCircuit.v (maxD02=maxD03=maxD13=0).',
  }

  const checks = {
    zeroDuplicateBodyIds,
    allFiveChannelsUnifiedPolarity,
    unilateralDNa02BlockAffectsAllThree,
    multimodalConflictSingleDNa02,
    noLipSweetCutoffGate,
    endocrineSingleStateUnity,
    cutBodyIdsComplete,
    noHardZeroModulation,
    thermalPremotorUnified,
    hygroHabituationWorks,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[shared] nodeCount=', nodes.length, 'endoCounts=', JSON.stringify(endoCounts))
    console.log('[shared] endoUnity=', JSON.stringify(endoUnity))
    console.log('[shared] thermPremotorUnity=', JSON.stringify(thermPremotorUnity))
    console.log('[shared] hygroHabituation=', JSON.stringify(hygroHabituation))
    console.log('[shared] poolCutLB3a=', JSON.stringify(poolCutLB3a), 'unitCutLgAG2=', JSON.stringify(unitCutLgAG2))
    console.log('[shared] endoIntact=', JSON.stringify(endoIntact), 'endoCutBiT=', JSON.stringify(endoCutBiT), 'endoCutIPC=', JSON.stringify(endoCutIPC), 'endoCutISN=', JSON.stringify(endoCutISN))
    console.log('[shared] smoothModProbe=', JSON.stringify(smoothModProbe))
    console.log('[shared] checks=', JSON.stringify(checks))
  }
  return {
    nodeCount: nodes.length,
    sharedCounts,
    endoCounts,
    channels,
    unilateralBlock,
    conflictMoistVis,
    conflictMoistSugar,
    gateScan,
    jumpAtHalf,
    hasLipSweetCutoff,
    endoUnity,
    thermPremotorUnity,
    hygroHabituation,
    poolCutLB3a,
    unitCutLgAG2,
    endoIntact,
    endoCutBiT,
    endoCutIPC,
    endoCutISN,
    smoothModProbe,
    knownFrozenOverlap,
    checks,
    allPassed,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runSharedNeuronsAudit()
  if (!out.allPassed) process.exitCode = 1
}
