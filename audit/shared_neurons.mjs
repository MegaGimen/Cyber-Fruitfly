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
import { UnifiedLocalCircuit, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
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
  // 1. Deduplication check
  const nodes = UNIFIED_G.nodes
  const uniqueIdx = new Set(nodes.map((n) => n.idx))
  const uniqueBids = new Set(nodes.map((n) => n.bodyId))
  const sharedCounts = {}
  for (const bid of [523769, 10360, 519624, 10975, 10442, 10760]) {
    sharedCounts[bid] = nodes.filter((n) => n.bodyId === bid).length
  }
  const zeroDuplicateBodyIds =
    uniqueIdx.size === nodes.length &&
    uniqueBids.size === nodes.length &&
    Object.values(sharedCounts).every((cnt) => cnt === 1)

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
  const jumpAtHalf = Math.abs(gateScan[3].turn - gateScan[2].turn)
  const noLipSweetCutoffGate = !hasLipSweetCutoff && jumpAtHalf < 1e-4

  const checks = {
    zeroDuplicateBodyIds,
    allFiveChannelsUnifiedPolarity,
    unilateralDNa02BlockAffectsAllThree,
    multimodalConflictSingleDNa02,
    noLipSweetCutoffGate,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[shared] nodeCount=', nodes.length, 'sharedCounts=', JSON.stringify(sharedCounts))
    console.log('[shared] channels=', JSON.stringify(channels))
    console.log('[shared] unilateralBlock=', JSON.stringify(unilateralBlock))
    console.log('[shared] conflictMoistVis=', JSON.stringify(conflictMoistVis))
    console.log('[shared] conflictMoistSugar=', JSON.stringify(conflictMoistSugar))
    console.log('[shared] gateScan=', JSON.stringify(gateScan), 'jumpAtHalf=', jumpAtHalf.toExponential(2), 'hasCutoff=', hasLipSweetCutoff)
    console.log('[shared] checks=', JSON.stringify(checks))
  }
  return {
    nodeCount: nodes.length,
    sharedCounts,
    channels,
    unilateralBlock,
    conflictMoistVis,
    conflictMoistSugar,
    gateScan,
    jumpAtHalf,
    hasLipSweetCutoff,
    checks,
    allPassed,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runSharedNeuronsAudit()
  if (!out.allPassed) process.exitCode = 1
}
