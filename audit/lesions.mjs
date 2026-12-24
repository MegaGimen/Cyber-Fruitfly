// Criterion B: Real synaptic projection lesion & reconnect test suite.
// Preserves original incoming normalization denominator (g.inSum) on every cut.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const PEAK_TYPES = ['LB3a', 'GNG228', 'GNG089', 'GNG108', 'MN9', 'MN4a', 'MN4b', 'MN6', 'MN7']

const CONDITIONS = [
  'control',
  'ppk28_off',
  'noDirect_LB3a_to_Clav_089',
  'noLB3a_all_out',
  'noClavicle',
  'noRoundup',
  'noLab_MN6_MN7',
  'onlyMN9_cut_MN4_MN6_MN7',
  'reconnect_control',
]

function applyCut(g, test) {
  let edgesZeroed = 0
  let weightZeroed = 0
  // Keep original g.inSum untouched so remaining synapses are never re-normalized.
  const incoming = g.incoming.map((row, i) =>
    row.map(([j, x]) => {
      const to = g.nodes[i].type
      const from = g.nodes[j].type
      const hit =
        (test === 'noLB3a_all_out' && from === 'LB3a') ||
        (test === 'noDirect_LB3a_to_Clav_089' && from === 'LB3a' && (to === 'GNG228' || to === 'GNG089')) ||
        (test === 'noClavicle' && to === 'GNG228') ||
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
  return { graph: { ...g, incoming }, edgesZeroed, weightZeroed }
}

function runCondition(test, steps = 1000) {
  const cut = test === 'ppk28_off' ? { ppk28: true } : {}
  const w = new CandidateRoom(prepare('pool'), { cut })
  const a = w.flies[0]
  const c = a.thirstCandidate.oral
  const originalG = c.g

  let edgesZeroed = 0
  let weightZeroed = 0
  if (test === 'reconnect_control') {
    // Cut LB3a outgoing edges, then restore original graph object before stepping.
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

  const candSrc = readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url), 'utf8')
  const candCode = candSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const waterShortcutMatches = ['waterClav', 'water89'].filter((id) => candCode.includes(id))
  const sourceHasWaterShortcut = waterShortcutMatches.length > 0

  const ctrl = results.control
  const checks = {
    intactDrinks: ctrl.waterNL > 1,
    ppk28Causal: results.ppk28_off.waterNL === 0,
    lb3aCausal: results.noLB3a_all_out.waterNL < Math.min(0.5, 0.05 * ctrl.waterNL),
    labellaCausal: results.noLab_MN6_MN7.waterNL === 0,
    hingeCausal: results.onlyMN9_cut_MN4_MN6_MN7.waterNL === 0,
    reconnectBitExact: results.reconnect_control.hash === ctrl.hash,
    noDirectWaterShortcut: !sourceHasWaterShortcut,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log('[lesions] waterShortcutMatches:', waterShortcutMatches)
    console.log('[lesions] checks:', JSON.stringify(checks))
  }
  return { results, waterShortcutMatches, sourceHasWaterShortcut, checks, allPassed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = runLesions()
  if (!out.allPassed) process.exitCode = 1
}
