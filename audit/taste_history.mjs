// Sustained SEZ stimulation and matching presynaptic-terminal controls.
// Each preparation starts from rest. No movement or drinking is imposed.
// There is no outcome-based selection of cells or stimulus times.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const repo = resolve(opt('--source', '.')),
  out = opt('--out')
assert.ok(out && !existsSync(out))
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
assert.ok(clean())
const load = (name) => import(pathToFileURL(resolve(repo, name)))
const { UnifiedLocalCircuit, UNIFIED_G: g } = await load('thirst_circuit/candidate.mjs')
const { internalState } = await load('endocrine/hydration.mjs')
const { max, min, abs } = Math
const sha = () => createHash('sha256')
const r = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: false,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  scope:
    'Matched use-dependent transmission. 1 M tarsal sugar unless indicated, bilateral water or 1 M labellar sugar. No peer, target, servo or movement. Central preparation starts at rest. Aged conditions start with receptors at the final measured adaptation bin. Pre-filled preparation uses 325 nL crop contents throughout. Effects on muscle drive are not drinking outcomes.',
  fields: [
    'LgAG2',
    'LgLG4',
    'LB3a',
    'LB3b',
    'LB3c',
    'DNg103',
    'AN27X021',
    'GNG250',
    'GNG115',
    'GNG582',
    'GNG171',
    'GNG552',
    'GNG498',
    'GNG353',
    'GNG521',
    'DNge173',
    'DNge174',
    'GNG143',
    'GNG588',
    'GNG108',
    'GNG228',
    'AN01B004',
    'DNg60',
    'MN9',
    'MN4a',
    'MN4b',
    'MN6',
    'MN7',
  ],
  trials: {},
  checks: {},
  analysis: {},
}
if (g.dsog) r.fields.push('DNg70','DNg98','GNG117','GNG014','GNG234','GNG292','DNg74_a','GNG281','GNG134','DNge059')
const cells = r.fields.map((k) => Array.from(g.byType.get(k) ?? []))
const inputs = cells.slice(0, 5).flat()
const map = (n) => g.nodes[n]
const feedbackClasses = new Set(['DNg103', 'AN27X021', 'GNG250'])
function save() {
  writeFileSync(out + '.tmp', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.tmp', out)
}
const aggregate = (v, list) => (list.length ? list.reduce((s, i) => s + v[i], 0) / list.length : 0)
const round = (x) => +x.toFixed(10)
function trial(name, { surface = 'leg', crop = 0, ms = 9000, concentration = 1000, late = false, cut = {} }) {
  const c = new UnifiedLocalCircuit(),
    wet = surface === 'water'
  const a = {
    thermal: { water: wet ? 0.756 : 0.94, fluid: {} },
    h: { akh: 0, insulin: 0.72, tyramine: 0.7 },
    brain: { alarm: 0 },
  }
  const s = {
    native: 1,
    crop: crop / 150,
    humidity: [50, 50],
    thirst: internalState(a.thermal, 0, {}).dry,
    tarsal: new Float64Array(6),
    waterPads: [0, 0],
    waterLips: [0, 0],
    sweetLips: [0, 0],
    sweetLipsMM: [concentration, concentration],
    distalMM: new Float64Array(6),
    fourthMM: new Float64Array(6),
  }
  const e = {
    glucose: 1,
    prw: new Float64Array(4),
    prwIn: new Float64Array(1),
    isn: new Float64Array(4),
    ipc: new Float64Array(16),
  }
  c.initEndocrine(e)
  if (late) for (const x of [c.gustation.lipAdapt, c.gustation.fourthAdapt, c.gustation.adapt]) x.fill(7)
  const arm = {
    surface,
    cut,
    ms,
    crop,
    concentration,
    late,
    steps: 0,
    frames: [],
    peak: {},
    steady: {},
    post: {},
    initialTerminal: {},
    lateTerminal: {},
  }
  let samples = 0,
    msOn = 0
  const digest = sha()
  for (let i = 0; i < ms / 10 + 50; i++) {
    const on = i < ms / 10
    if (surface === 'leg' || surface === 'combined') {
      s.fourthMM.fill(on ? concentration : 0)
      s.distalMM.fill(on ? concentration : 0)
    }
    if (surface === 'lip' || surface === 'combined') s.sweetLips.fill(+on)
    if (wet) s.waterLips.fill(+on)
    c.stepEndocrine(a, e, cut)
    c.step(s, a.h, a, cut, 0.01)
    const record = {
      rawFoot: max(...c.gustation.tarsal),
      rawLip: max(...c.gustation.sweet),
      rawWater: max(...c.gustation.water),
    }
    for (let j = 0; j < cells.length; j++) record[r.fields[j]] = aggregate(c.v, cells[j])
    record.labL = c.labL
    record.labR = c.labR
    record.hinge = c.mn4
    const now = (i + 1) * 10
    if (on && record.MN9 > 0.5) msOn += 10
    for (const [key, v] of Object.entries(record)) {
      assert.ok(Number.isFinite(v))
      arm.peak[key] = max(arm.peak[key] ?? 0, v)
      if (on && now > ms - 300) arm.steady[key] = (arm.steady[key] ?? 0) + v
    }
    if (on && now > ms - 300) samples++
    if (now === ms + 350) arm.post = record
    if (now === 500 || now === ms)
      for (const x of inputs) (now === 500 ? arm.initialTerminal : arm.lateTerminal)[map(x).bodyId] = c.v[x]
    if (now % 100 === 0 || now === 10 || now === ms + 350)
      arm.frames.push([now, ...Object.values(record).map(round)])
    r.columns ??= ['ms', ...Object.keys(record)]
    digest.update(new Uint8Array(c.v.buffer, c.v.byteOffset, c.v.byteLength))
    digest.update(new Uint8Array(c.vMean.buffer, c.vMean.byteOffset, c.vMean.byteLength))
    arm.steps++
  }
  for (const k of Object.keys(arm.steady)) arm.steady[k] /= samples
  arm.activityAboveHalfMS = msOn
  arm.digest = digest.digest('hex')
  r.trials[name] = arm
  console.log(
    name,
    'MN9',
    round(arm.peak.MN9),
    round(arm.steady.MN9),
    'off',
    round(arm.post.MN9),
    'DN',
    round(arm.peak.DNg103),
    round(arm.steady.DNg103),
    'AN',
    round(arm.steady.AN27X021),
  )
  save()
  global.gc?.()
  return arm
}
const plan = {
  water: { surface: 'water', ms: 1100 },
  dry: { surface: 'none', ms: 600 },
  sugar: { surface: 'lip', ms: 1100 },
  raw: { ms: 1100 },
  noReturn: { ms: 1100, cut: { noTasteReturn: true } },
  lipNoReturn: { surface: 'lip', ms: 1100, cut: { noTasteReturn: true } },
  off: { ms: 1100, cut: { tasteFeedbackCells: true } },
  aged: { ms: 1100, late: true },
  load: { surface: 'combined', crop: 325 },
  history: {},
  noFeedback: { cut: { tasteFeedbackCells: true } },
  oldLeg: { cut: { legAdaptation: true } },
  reconnect: {},
}
if (g.returnRows) {
  Object.assign(plan, {
    noRecurrent: { cut: { noOralReturn: true } },
    noGABA: { cut: { returnTransmitter: 2 } },
    noACh: { cut: { returnTransmitter: 1 } },
    noGlu: { cut: { returnTransmitter: 3 } },
    noExternal: { cut: { externalTasteFeedback: true } },
    noStrongFeedback: { cut: { GNG115: true, GNG582: true } },
    noInitialWaterFeedback: { surface: 'water', ms: 1100, cut: { noOralReturn: true } },
    waterReturnRestore: { surface: 'water', ms: 1100 },
    finalRestore: {},
  })
}
if (g.dsog) {
  Object.assign(plan, {
    noDSOG: { cut: { DSOG1: true } },
    noDSOGWet: { surface: 'water', ms: 1100, cut: { DSOG1: true } },
    noRestingInput: { cut: { silentDSOG: true } },
    noRelays: { cut: { restraintRelays: true } },
    noExtensionBranch: { cut: { restraintExtension: true } },
    dsogRestore: {},
  })
}
const terminalModel = Boolean(new UnifiedLocalCircuit().oralACh)
if (terminalModel) {
  r.kinetics = 'Compare matched central ACh kinetics with availability held at one, with the slower nerve-stimulation recovery model, or without either kinetic component. All cells and sensory adaptation retained.'
  Object.assign(plan, {
    noDepletion: { cut: { noAChDepletion: true } },
    evoked: { cut: { evokedACh: true } },
    previous: { cut: { instantCentral: true } },
    previousAged: { ms: 1100, late: true, cut: { instantCentral: true } },
    noDepletionAged: { ms: 1100, late: true, cut: { noAChDepletion: true } },
    evokedAged: { ms: 1100, late: true, cut: { evokedACh: true } },
    kineticsRestore: {},
  })
}
for (const [key, cond] of Object.entries(plan)) trial(key, cond)
const v = r.trials
if (g.dsog) {
  r.checks.dsogBaseline = v.dry.steady.DNg70 > 0 && v.dry.steady.DNg98 > 0
  r.checks.dsogOff = [v.noDSOG,v.noDSOGWet].every(t => !t.peak.DNg70 && !t.peak.DNg98)
  r.checks.dsogRecovery = v.dsogRestore.digest === v.history.digest
  r.analysis.dsogChanges = Object.fromEntries(['history','water'].map((k,i) => [k,
    Object.fromEntries(r.fields.map(key => [key, v[i ? 'noDSOGWet' : 'noDSOG'].steady[key] - v[k].steady[key]]))
  ]))
}
if (terminalModel) {
  r.checks.releaseRestore = v.kineticsRestore.digest === v.history.digest
  r.checks.releaseMatched = [v.noDepletion, v.previous, v.evoked].every(
    (x) => x.peak.rawFoot === v.history.peak.rawFoot && x.steady.rawFoot === v.history.steady.rawFoot,
  )
  r.checks.releasePost = [v.water, v.sugar, v.raw, v.aged].every(x => x.post.MN9 < 0.02)
}
if (g.returnRows) {
  r.checks.waterRestore = v.water.digest === v.waterReturnRestore.digest
  r.checks.finalRestore = v.history.digest === v.finalRestore.digest
}
r.checks.blank = v.dry.peak.MN9 === 0
r.checks.restore = v.history.digest === v.reconnect.digest
r.checks.aligned = abs(v.history.steady.rawFoot - v.aged.steady.rawFoot) < 1e-12
r.checks.input = [v.off, v.noReturn].every(
  (q) => q.peak.rawFoot === v.raw.peak.rawFoot && q.steady.rawFoot === v.raw.steady.rawFoot,
)
r.checks.washout = v.history.post.MN9 < 0.02 && v.load.post.MN9 < 0.02
for (const [j, key] of ['LgAG2', 'LgLG4', 'LB3a', 'LB3b', 'LB3c'].entries()) {
  const before = j < 2 ? v.raw : v.sugar,
    after = j < 2 ? v.noReturn : v.lipNoReturn
  const rows = cells[j].map((i) => {
    const x = map(i)
    const links = g.incoming[i].filter(([a]) => feedbackClasses.has(map(a).type))
    return [
      x.bodyId,
      links.reduce((s, [a, w]) => s + abs(w), 0),
      before.initialTerminal[x.bodyId],
      after.initialTerminal[x.bodyId],
    ]
  })
  const active = rows.filter((q) => q[3] > 0)
  r.analysis[key] = {
    all: rows.length,
    active: active.length,
    innervated: active.filter((q) => q[1]).length,
    reduced: active.filter((q) => q[3] > q[2] + 1e-12).length,
    rows,
  }
  r.checks[key + 'Unconnected'] = rows.every((q) => q[1] || q[2] === q[3])
}
r.analysis.deltaMN9 = v.history.steady.MN9 - v.aged.steady.MN9
r.analysis.sustainedGap = v.load.steady.MN9 - v.aged.steady.MN9
r.integrity = Object.values(r.checks).every(Boolean)
r.complete = true
assert.ok(git('rev-parse', 'HEAD') === r.gitHead && clean())
save()
console.log('integrity', r.checks, 'gap', r.analysis.deltaMN9)
if (!r.integrity) process.exitCode = 1
