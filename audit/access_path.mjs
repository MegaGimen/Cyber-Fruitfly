// From taste through extension, fluid contact and swallowing. Compare the
// same initial body with independent edge and node cuts. A separately
// labelled historical load experiment is NOT counted as a lesion.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const repo = resolve(opt('--source', '.')),
  out = opt('--out'),
  ticks = Number(opt('--ticks', '400')),
  scene = opt('--scene', 'life')
assert.ok(out && !existsSync(out) && Number.isSafeInteger(ticks) && ticks > 0)
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const load = (k) => import(pathToFileURL(resolve(repo, k)))
const { prepare } = await load('integrated/room_catalog.mjs')
const { CandidateRoom, UNIFIED_G: g } = await load('thirst_circuit/candidate.mjs')
const config = prepare(scene)
const feedbackFile = resolve(repo, 'thirst_circuit/taste_feedback.json')
const data = existsSync(feedbackFile) ? JSON.parse(readFileSync(feedbackFile)) : null
const initial = g.inSum.slice()
const oldWeights = g.edgeW.slice()
const stateModel = process.argv.includes('--relay-factorial')
const recipientModel = process.argv.includes('--recipient-factorial')
if (recipientModel) assert.ok(g.recipientLoads && !stateModel)
const restraintModel = process.argv.includes('--restraint-factorial')
if (restraintModel) assert.ok(g.dsog && !recipientModel && !stateModel)
const pressureModel = process.argv.includes('--pressure-factorial')
if (pressureModel) assert.ok(g.dsog && !recipientModel && !restraintModel && !stateModel)
const peptideModel=process.argv.includes('--peptide-factorial')
if(peptideModel)assert.ok(!pressureModel && !recipientModel && !restraintModel && !stateModel)
const registered = g.recipientLoads
const added = stateModel ? JSON.parse(readFileSync(resolve(repo, 'thirst_circuit/state_relays.json'))) : null
// Change anatomical estimates only in this isolated reader. Check the
// same preparation twice to detect accidental mutation of the control.
function swapTerminals(options) {
  const { group, disconnect, subtract } = options
  // The experiment applies only to the first registration of PRW075
  // feedback, before the newer phasic shunts were introduced.
  assert.ok(!g.gustatoryShunts && !g.returnRows)
  let changed = 0,
    charge = 0
  const targets = new Set()
  for (const [pre, post, n] of added.edges) {
    if (post >= added.base) continue
    const direct = pre < added.base
    if ((group === 'direct' && !direct) || (group === 'relay' && direct)) continue
    const i = g.srcIdx.subarray(g.rowPtr[post], g.rowPtr[post + 1]).indexOf(pre)
    assert.ok(i >= 0)
    const address = i + g.rowPtr[post]
    assert.equal(g.edgeW[address], n * g.nodes[pre].sign)
    if (disconnect) g.edgeW[address] = 0
    if (subtract) {
      g.inSum[post] -= n
      assert.ok(g.inSum[post] >= 0)
    }
    changed++
    charge += n
    targets.add(post)
  }
  assert.ok(changed > 0)
  return { group, disconnect, subtract, changed, charge, receivers: targets.size }
}
const digest = () => createHash('sha256')
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  complete: false,
  harness: digest()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  ticks,
  scene,
  config,
  scope:
    'Free locomotion and physical inlet. All biological cuts retain identical denominators. The pre-addition input load, where tested, is an alternative model when the new cells are silent, not a biological lesion.',
  trials: {},
  checks: {},
}
assert.ok(!report.gitDirty)
const { max, min, hypot } = Math,
  round = (x) => +x.toFixed(9)
const layers = [
  'DNg103',
  'AN27X021',
  'GNG250',
  'GNG228',
  'GNG353',
  'GNG108',
  'GNG143',
  'GNG089',
  'GNG521',
  'DNge173',
  'DNge174',
  'GNG115',
  'GNG582',
  'MN9',
  'MN4a',
  'MN4b',
  'MN6',
  'MN7',
  'DNg60',
  'GNG458',
]
if (g.dsog) layers.push('DNg70','DNg98','GNG117','GNG014','GNG234','GNG292','DNge059','DNg74_a','GNG281','GNG134')
const ix = Object.fromEntries(layers.map((k) => [k, Array.from(g.byType.get(k) ?? [])]))
const serial = () => {
  writeFileSync(out + '.new', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.new', out)
}
const read = (c, k) => ix[k].reduce((s, i) => s + c.v[i], 0) / max(1, ix[k].length)
const fields = [
  'x',
  'y',
  'z',
  'yaw',
  'speed',
  'foot',
  'lip',
  'padSignal',
  'lipSignal',
  'waterTaste',
  'sucrose',
  'detected',
  'tongue',
  'gate',
  'labL',
  'labR',
  'aperture',
  'pump',
  'opening',
  'wet',
  'draw',
  'waterNL',
  'foodNL',
  'asp',
  'flight',
  ...(g.dsog ? ['maleCompression','swallow'] : []),
  ...(pressureModel ? ['pharynx','relayInput','compressionD','compressionV'] : []),
  ...(peptideModel?['dsk','driveRight','driveLeft','t1Sweet','t2Sweet','t3Sweet']:[]),
  ...layers,
]
report.columns = ['ms', ...fields]
const compare = (name, cut = {}, originalLoad = false, fixedFeedbackLoad = false, terminal = null, reference = 'registered') => {
  assert.ok(g.inSum.every((n, i) => n === initial[i]))
  const w = new CandidateRoom(structuredClone(config), { cut }),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  assert.equal(g, c.g)
  const factor = terminal ? swapTerminals(terminal) : undefined
  const previousShunts = g.gustatoryShunts
  if (registered) {
    assert.equal(g.recipientLoads, registered)
    // Historical controls explicitly select both scale and shunt rules.
    if (originalLoad || fixedFeedbackLoad || reference === 'prior') g.recipientLoads = null
    if (reference === 'local')
      g.recipientLoads = registered.map((r) => r && { ...r, full: r.core })
    if (reference === 'silent') {
      assert.ok(cut.tasteFeedbackCells && cut.noOralReturn)
      for (const r of registered) if (r) for (const p of r.rows) g.edgeW[p] = 0
    }
  }
  if ((originalLoad || fixedFeedbackLoad) && previousShunts) g.gustatoryShunts = Array(g.n).fill(null)
  if (originalLoad) {
    assert.ok(cut.tasteFeedbackCells)
    for (const [i, j, n] of data.edges) {
      if (i < data.base || j >= data.base || g.bluebellMask[j] || g.gng458Mask[j]) continue
      if (!g.incoming[j].some(([k]) => k === i)) continue
      g.inSum[j] -= n
      assert.ok(g.inSum[j] >= 0)
    }
  }
  const sig = digest()
  const r = {
    name,
    cut,
    factor,
    originalLoad,
    recipientModel: registered ? (originalLoad || fixedFeedbackLoad ? 'prior' : reference) : undefined,
    fixedFeedbackLoad,
    first: {},
    last: {},
    peak: {},
    duration: {},
    minimum: {},
    trace: [],
    stock: w.food.map((f) => f.amount),
    dry: 0,
  }
  try {
    for (let j = 0; j < ticks; j++) {
      const before = a.stats.intakeBySource.reduce((s, x) => s + x, 0)
      w.step()
      const mouth = a.jaw.last,
        pads = a.pads.last
      const draw = a.stats.intakeBySource.reduce((s, x) => s + x, 0) - before
      const p = {
        x: a.x,
        y: a.y,
        z: a.z,
        yaw: a.yaw,
        speed: a.speed,
        foot: +!!pads?.hit.some((i) => i >= 0),
        lip: +!!mouth?.hit.some((i) => i >= 0),
        padSignal: max(...a.stimulus.waterPads),
        lipSignal: max(...a.stimulus.waterLips),
        waterTaste: max(...c.gustation.water),
        sucrose: max(...c.gustation.tarsal, ...c.gustation.sweet),
        detected: Math.max(...c.lb3aIdx.map((i) => c.v[i])),
        tongue: a.proboscis,
        gate: a.oral.gate,
        labL: c.labL,
        labR: c.labR,
        aperture: a.brain.mouth.open,
        pump: a.brain.mouth.pump,
        opening: a.brain.feeding.entry,
        wet: +!!mouth?.valve,
        draw,
        waterNL: a.stats.waterNL,
        foodNL: a.stats.foodNL,
        asp: max(...c.aspDrive),
        flight: a.thorax.air.total,
      }
      if (peptideModel) {
        const cells=a.thirstCandidate.sulfakinin
        p.dsk=a.h.dsk
        p.driveRight=cells.v[0]
        p.driveLeft=cells.v[1]
        const q=c.gustation.tarsal
        p.t1Sweet=max(q[0],q[1])
        p.t2Sweet=max(q[2],q[3])
        p.t3Sweet=max(q[4],q[5])
      }
      if (g.dsog) {
        p.maleCompression = a.oral.compression
        p.swallow = a.brain.feeding.swallow
        if (pressureModel) {
          p.pharynx = max(...a.oral.pharynx)
          p.relayInput = ix.GNG014.reduce((s,i) => s+c.restraintSensory[i],0)
          const [d1,d2,v1,d3,v2] = a.oral.empty
          p.compressionD = (d1+d2+d3)/3
          p.compressionV = (v1+v2)/2
        }
      }
      if (draw > 0 && (!mouth?.valve || mouth.index < 0)) r.dry++
      for (const k of layers) p[k] = read(c, k)
      for (const k of fields) {
        const x = p[k]
        assert.ok(Number.isFinite(x), k)
        r.peak[k] = max(x, r.peak[k] ?? -Infinity)
        r.minimum[k] = min(x, r.minimum[k] ?? Infinity)
        if (x > 1e-7) {
          r.first[k] ??= w.ms
          r.last[k] = w.ms
          r.duration[k] = (r.duration[k] ?? 0) + 10
        }
      }
      const row = [w.ms, ...fields.map((k) => p[k])]
      sig.update(JSON.stringify(row))
      if (j % 5 === 4 || w.ms === r.first.draw || w.ms === r.first.lip || w.ms === r.first.waterNL)
        r.trace.push(row.map(round))
    }
    r.distance = hypot(a.x - config.flies[0].x, a.y - config.flies[0].y)
    r.bySource = [...a.stats.intakeBySource]
    r.stockLost = w.food.map((f, j) => (r.stock[j] - f.amount) * 150)
    r.error = max(...r.bySource.map((q, j) => Math.abs(q - r.stockLost[j])))
    r.digest = sig.digest('hex')
  } finally {
    g.inSum.set(initial)
    g.edgeW.set(oldWeights)
    if (previousShunts) g.gustatoryShunts = previousShunts
    if (registered) g.recipientLoads = registered
  }
  report.trials[name] = r
  console.log(
    name,
    ...['foot', 'lip', 'wet', 'draw', 'waterNL'].map((k) => r.first[k] ?? '-'),
    ...['waterNL', 'foodNL', 'tongue', 'MN9', 'aperture', 'GNG250', 'DNg103'].map(
      (k) => +r.peak[k].toFixed(5),
    ),
  )
  serial()
  global.gc?.()
}
compare('intact')
if(peptideModel){
  report.factorial='Body and receptor tests with native exposure, independent receptor, metabolic and MP1 perturbations. Removing cells at this tick does not remove previously released peptide.'
  for (const [name, cut] of Object.entries({
    noFront:{noDskProleg:true}, noLips:{noDskLip:true}, noReceptor:{dskReceptors:true},
    noMetabolic:{dskMetabolic:true}, noMP1:{DNp62:true}, noSecretion:{noDskRelease:true},
    long:{longDskExposure:true}, previous:{legacyDsk:true},
  })) compare(name,cut)
  compare('reconnect')
  report.checks.silentMP1=report.trials.noMP1.peak.driveLeft===0 && report.trials.noMP1.peak.driveRight===0
  report.checks.inRange=Object.values(report.trials).every(x=>x.minimum.dsk>=0&&x.peak.dsk<=1)
}else if (pressureModel) {
  report.factorial =
    'Cut only the measured increments on the two-hop pathway. The same male pharyngeal cells still contact motor neurons directly. Compare their pre- and postsynaptic rates, muscle drive and intake.'
  for (const [name, cut] of Object.entries({
    dsog: {DSOG1: true}, pressure: {noRestraintPharynx:true}, bristles:{noRestraintBristle:true},
    prior: {noRestraintSense:true}, compression: {restraintCompression:true},
    GNG014: {GNG014:true}, pairedCut: {DSOG1:true,noRestraintPharynx:true},
    directAndCollateral: {aPhM:true},
  })) compare(name,cut)
  compare('reconnect')
  const v = report.trials
  report.checks.pressure = v.intact.peak.pharynx > 0 && v.intact.peak.relayInput > 0
  report.checks.separate = v.pressure.peak.pharynx > 0 && v.prior.peak.relayInput === 0 &&
    v.directAndCollateral.peak.pharynx === 0 && v.GNG014.peak.GNG014 === 0
  report.checks.unchanged = g.edgeW.every((x,i)=>x===oldWeights[i]) && g.inSum.every((v,i)=>v===initial[i])
} else if (restraintModel) {
  report.factorial =
    'Matched intake and motor outputs after cell cuts, removing just tonic input or disconnecting the predicted two-hop branches. MN11 raw male compression and motor output are distinct.'
  for (const [name, cut] of Object.entries({
    dsog: {DSOG1: true}, pair70: {DNg70: true}, pair98: {DNg98: true},
    basal: {silentDSOG: true}, relays: {restraintRelays: true},
    extension: {restraintExtension: true}, empty: {restraintCompression: true},
    both: {restraintExtension: true, restraintCompression: true},
  })) compare(name, cut)
  compare('reconnect')
  report.checks.unchanged =
    g.edgeW.every((x, i) => x === oldWeights[i]) && g.inSum.every((v,i) => v === initial[i])
  report.checks.tonicPresent = report.trials.intact.peak.DNg70 > 0 && report.trials.intact.peak.DNg98 > 0
  report.checks.dsogSilent = report.trials.dsog.peak.DNg70 === 0 && report.trials.dsog.peak.DNg98 === 0
} else if (recipientModel) {
  report.factorial =
    'One control removes the central state/feedback/reciprocal input currents, inhibiting sensory feedback too. The other controls are scale models, not biological lesions. Reconnect repeats the intact model.'
  compare('noAddedInput', { tasteFeedbackCells: true, noOralReturn: true }, false, false, null, 'silent')
  compare('prior', {}, false, false, null, 'prior')
  compare('static', {}, false, true)
  compare('openLocal', {}, false, false, null, 'local')
  compare('noRecurrentReturn', { noOralReturn: true })
  compare('noFeedback', { tasteFeedbackCells: true })
  compare('reconnect')
  report.checks.unchanged =
    g.recipientLoads === registered && g.edgeW.every((x, i) => x === oldWeights[i]) &&
    g.inSum.every((v, i) => v === initial[i])
} else if (stateModel) {
  report.factorial =
    'Hold the initial stimulus and preparation fixed. In Z, separate removing synaptic currents from removing terms in the normalization load. Only the first is an axon lesion.'
  for (const group of ['all', 'direct', 'relay']) {
    for (const [key, disconnect, subtract] of [
      ['zero', true, false],
      ['preLoad', false, true],
      ['neither', true, true],
    ]) {
      compare(group + '_' + key, {}, false, false, { group, disconnect, subtract })
    }
  }
  compare('reconnect')
  report.checks.unchanged =
    g.edgeW.every((x, i) => x === oldWeights[i]) && g.inSum.every((v, i) => v === initial[i])
} else if (data && !process.argv.includes('--single')) {
  compare('noReturn', { noTasteReturn: true })
  compare('noFeedback', { tasteFeedbackCells: true })
  compare('previousLoad', { tasteFeedbackCells: true }, true)
  if (g.gustatoryShunts) compare('fixedFeedbackLoad', {}, false, true)
  compare('noGNG250', { GNG250: true })
  if (g.returnRows) {
    compare('noRecurrentReturn', { noOralReturn: true })
    compare('noRecurrentCells', { reciprocalTaste: true })
  }
  compare('reconnect')
}
report.checks.stock = Object.values(report.trials).every((r) => r.error < 1e-6 && r.dry === 0)
if (report.trials.reconnect)
  report.checks.restore = report.trials.reconnect.digest === report.trials.intact.digest
report.integrity = Object.values(report.checks).every(Boolean)
report.complete = true
assert.ok(clean() && git('rev-parse', 'HEAD') === report.gitHead)
serial()
if (!report.integrity) process.exitCode = 1
