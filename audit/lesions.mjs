// Criterion B: Real synaptic projection lesion & reconnect test suite on
// UnifiedLocalCircuit (single deduplicated local MaleCNS graph).
// Preserves original incoming normalization denominator (g.inSum) on every cut.
// Includes bilateral LgAG2 -> DNa02 sugar-turning lesion check, oral self-latching
// test (LB3a ON 200 ms -> OFF 250 ms), and static code scans.
import { CandidateRoom, UnifiedLocalCircuit } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const PEAK_TYPES = ['LB3a', 'GNG228', 'ANXXX462a', 'GNG042', 'GNG585', 'GNG120', 'GNG089', 'GNG108', 'MN9', 'MN4a', 'MN4b', 'MN6', 'MN7']

const CONDITIONS = [
  'control',
  'ppk28_off',
  'noDirect_LB3a_to_GNG228_089',
  'noDirect_LB3a_to_Clav_089',
  'noLB3a_all_out',
  'noGNG228',
  'noClavicle',
  'noQuasimodo',
  'noSternum',
  'noRoundup',
  'noLab_MN6_MN7',
  'onlyMN9_cut_MN4_MN6_MN7',
  'reconnect_control',
]

function applyCut(g, test) {
  let edgesZeroed = 0
  let weightZeroed = 0
  // Keep original g.inSum untouched so remaining synapses are never re-normalized.
  const cutRows = rows => rows.map((row, i) =>
    row && row.map(([j, x]) => {
      const to = g.nodes[i].type
      const from = g.nodes[j].type
      const hit =
        (test === 'noLB3a_all_out' && from === 'LB3a') ||
        (test === 'noDirect_LB3a_to_Clav_089' && from === 'LB3a' && (to === 'ANXXX462a' || to === 'GNG089')) ||
        (test === 'noDirect_LB3a_to_GNG228_089' && from === 'LB3a' && (to === 'GNG228' || to === 'GNG089')) ||
        (test === 'noClavicle' && to === 'ANXXX462a') ||
        (test === 'noGNG228' && to === 'GNG228') ||
        (test === 'noQuasimodo' && to === 'GNG042') ||
        (test === 'noSternum' && to === 'GNG585') ||
        (test === 'noRoundup' && to === 'GNG108') ||
        (test === 'noLab_MN6_MN7' && (to === 'MN6' || to === 'MN7')) ||
        (test === 'onlyMN9_cut_MN4_MN6_MN7' && (to === 'MN6' || to === 'MN7' || to === 'MN4a' || to === 'MN4b'))
      if (hit) {
        edgesZeroed++
        weightZeroed += Math.abs(x)
        return [j, 0]
      }
      return [j, x]
    }),
  )
  // Include the motif returns and shared peripheral afferents as well
  // as the original CSR rows. A cut must reach all postsynaptic inputs.
  const incoming = cutRows(g.incoming)
  const motifRows = cutRows(g.motifRows)
  const extensionRows = cutRows(g.extensionRows)
  const labellarRows = g.labellarRows.map(r => {
    if (test !== 'noLab_MN6_MN7' && test !== 'onlyMN9_cut_MN4_MN6_MN7') return r
    const afferents = r.afferents.map(([j, x]) => {
      edgesZeroed++
      weightZeroed += Math.abs(x)
      return [j,0]
    })
    return {...r, afferents}
  })
  const touchSynapses = g.touchSynapses.map(row => {
    const w = row.w.slice()
    for (let j=0;j<w.length;j++) {
      const name=g.nodes[row.to[j]].type
      const hit = test==='onlyMN9_cut_MN4_MN6_MN7' && ['MN4a','MN4b','MN6','MN7'].includes(name)
        || test==='noLab_MN6_MN7' && ['MN6','MN7'].includes(name)
      if (hit) { edgesZeroed++;weightZeroed+=Math.abs(w[j]);w[j]=0 }
    }
    return {...row,w}
  })
  return { graph: { ...g, incoming, motifRows, extensionRows, labellarRows, touchSynapses }, edgesZeroed, weightZeroed }
}

function runCondition(test, steps = 1000) {
  const cell={noGNG228:'GNG228',noQuasimodo:'GNG042',noClavicle:'ANXXX462a',noSternum:'GNG585',noRoundup:'GNG108'}
  const cut = test === 'ppk28_off' ? { ppk28: true } : cell[test]?{[cell[test]]:true}:{}
  const w = new CandidateRoom(prepare('pool'), { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.circuit
  const originalG = c.g

  let edgesZeroed = 0
  let weightZeroed = 0
  if (test === 'reconnect_control') {
    const lesioned = applyCut(originalG, 'noLB3a_all_out')
    c.g = lesioned.graph
    c.g = originalG
  } else if (test !== 'control' && test !== 'ppk28_off') {
    const lesioned = applyCut(originalG, test)
    c.g = lesioned.graph
    edgesZeroed = lesioned.edgesZeroed
    weightZeroed = lesioned.weightZeroed
  }

  const hash = createHash('sha256')
  const peaks = {}
  let firstWaterMs = null
  for (let t = 0; t < steps; t++) {
    w.step()
    hash.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
        a.proboscis,
        a.brain.mouth.open,
        a.brain.mouth.hinge,
        a.brain.mouth.lab[0],
        a.brain.mouth.lab[1],
        c.mn9,
        c.mn4,
        c.labL,
        c.labR,
      ]),
    )
    if (a.stats.waterNL > 0) firstWaterMs ??= w.ms
    for (const name of PEAK_TYPES) {
      const idxs = originalG.byType.get(name) ?? []
      for (const i of idxs) peaks[name] = Math.max(peaks[name] ?? 0, c.v[i])
    }
  }
  assert.ok(w.maxError < 1e-5, `lesions ${test} maxError=${w.maxError}`)
  const row = {
    test,
    edgesZeroed,
    weightZeroed: +weightZeroed.toFixed(3),
    firstWaterMs,
    waterNL: +a.stats.waterNL.toFixed(6),
    peaks: Object.fromEntries(Object.entries(peaks).map(([k, v]) => [k, +v.toFixed(6)])),
    maxError: w.maxError,
    hash: hash.digest('hex'),
  }
  globalThis.gc?.()
  return row
}

function runSugarTurnLesionProbe() {
  const probe = (tarsal, cutSide = null, cut = {}) => {
    const o = new UnifiedLocalCircuit()
    if (cutSide) {
      o.g = {
        ...o.g,
        incoming: o.g.incoming.map((row) =>
          row.map(([j, x]) =>
            o.g.nodes[j].type === 'LgAG2' && o.g.nodes[j].side === cutSide ? [j, 0] : [j, x],
          ),
        ),
      }
    }
    const s = { thirst: 0, sweet: 0, tarsal, waterLips: [0, 0], waterFoot: 0, crop: 0, native: 1, humidity: [50, 50] }
    const h = { akh: 0.9, insulin: 0.05 }
    const a = { brain: { alarm: 0 } }
    for (let i = 0; i < 60; i++) o.step(s, h, a, cut, 0.01)
    const gng353L = (o.g.byType.get('GNG353') ?? []).filter((i) => o.g.nodes[i].side === 'L')
    const gng353R = (o.g.byType.get('GNG353') ?? []).filter((i) => o.g.nodes[i].side === 'R')
    const mean = (idxs) => (idxs.length ? idxs.reduce((acc, i) => acc + o.v[i], 0) / idxs.length : 0)
    return {
      turn: +o.dna02Turn.toFixed(5),
      gng353L: +mean(gng353L).toFixed(5),
      gng353R: +mean(gng353R).toFixed(5),
    }
  }
  const left = probe([0.8, 0, 0.8, 0, 0.8, 0])
  const right = probe([0, 0.8, 0, 0.8, 0, 0.8])
  const leftCutL = probe([0.8, 0, 0.8, 0, 0.8, 0], 'L')
  const rightCutR = probe([0, 0.8, 0, 0.8, 0, 0.8], 'R')
  const tasteOff = probe([0.8, 0, 0.8, 0, 0.8, 0], null, { taste: true })
  return { left, right, leftCutL, rightCutR, tasteOff }
}

function runOralLatchProbe() {
  const c = new UnifiedLocalCircuit()
  for (let i = 0; i < 20; i++) {
    c.step({ waterLips: [1, 1], waterFoot: 1, thirst: 0.9, humidity: [50, 50] }, { akh: 0.5, insulin: 0.05 }, { brain: { alarm: 0 } }, {}, 0.01)
  }
  const onMN9 = +c.mn9.toFixed(4)
  let off250ms = 0
  for (let i = 1; i <= 35; i++) {
    c.step({ waterLips: [0, 0], waterFoot: 0, thirst: 0.9, humidity: [50, 50] }, { akh: 0.5, insulin: 0.05 }, { brain: { alarm: 0 } }, {}, 0.01)
    if (i === 25) off250ms = +c.mn9.toFixed(4)
  }
  const off350ms = +c.mn9.toFixed(4)
  return { onMN9, off250ms, off350ms }
}

export function runLesions({ steps = 1000, quiet = false } = {}) {
  const results = {}
  for (const test of CONDITIONS) {
    const r = runCondition(test, steps)
    results[test] = r
    if (!quiet) {
      console.log(
        `[lesions] ${test.padEnd(27)} edges=${String(r.edgesZeroed).padStart(3)} water=${r.waterNL.toFixed(3).padStart(7)} nL first=${String(r.firstWaterMs).padStart(5)} MN9=${(r.peaks.MN9 ?? 0).toFixed(3)} hash=${r.hash.slice(0, 12)}`,
      )
    }
  }

  const sugarTurnProbe = runSugarTurnLesionProbe()
  const oralLatch = runOralLatchProbe()
  if (!quiet) {
    console.log('[lesions] sugarTurnProbe:', JSON.stringify(sugarTurnProbe))
    console.log('[lesions] oralLatch:', JSON.stringify(oralLatch))
  }

  const candSrc = readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url), 'utf8')
  const candCode = candSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const waterShortcutMatches = ['waterClav', 'water89'].filter((id) => candCode.includes(id))
  const hasExplorePriorityFormula = candCode.includes('exp(-3.5')
  const hasLipSweetCutoff = /lipSweet\s*>\s*0\.5|s\.sweet\s*>\s*0\.5/.test(candCode)
  const sourceHasWaterShortcut = waterShortcutMatches.length > 0

  const ctrl = results.control
  const checks = {
    intactDrinks: ctrl.waterNL > 1,
    ppk28Causal: results.ppk28_off.waterNL === 0,
    lb3aCausal: results.noLB3a_all_out.waterNL < Math.min(0.5, 0.05 * ctrl.waterNL),
    labellaCausal: results.noLab_MN6_MN7.waterNL === 0 &&
      results.noLab_MN6_MN7.peaks.MN6 === 0 && results.noLab_MN6_MN7.peaks.MN7 === 0,
    hingeCausal: results.onlyMN9_cut_MN4_MN6_MN7.waterNL === 0,
    reconnectBitExact: results.reconnect_control.hash === ctrl.hash,
    noDirectWaterShortcut: !sourceHasWaterShortcut,
    noExplorePriorityFormula: !hasExplorePriorityFormula,
    noLipSweetCutoff: !hasLipSweetCutoff,
    oralNoSelfLatch: oralLatch.onMN9 > 0.7 && oralLatch.off350ms < 0.05,
    sugarTurnBilateralCausal:
      sugarTurnProbe.left.turn > 0 &&
      sugarTurnProbe.right.turn < 0 &&
      sugarTurnProbe.left.gng353L > sugarTurnProbe.tasteOff.gng353L + 0.5 &&
      Math.abs(sugarTurnProbe.leftCutL.gng353L - sugarTurnProbe.tasteOff.gng353L) < 1e-4 &&
      sugarTurnProbe.right.gng353R > sugarTurnProbe.tasteOff.gng353R + 0.5 &&
      Math.abs(sugarTurnProbe.rightCutR.gng353R - sugarTurnProbe.tasteOff.gng353R) < 1e-4 &&
      Math.abs(sugarTurnProbe.tasteOff.turn) < 1e-4,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[lesions] checks:', JSON.stringify(checks))
  }
  return {
    results,
    sugarTurnProbe,
    oralLatch,
    waterShortcutMatches,
    hasExplorePriorityFormula,
    hasLipSweetCutoff,
    sourceHasWaterShortcut,
    checks,
    allPassed,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runLesions()
  if (!out.allPassed) process.exitCode = 1
}
