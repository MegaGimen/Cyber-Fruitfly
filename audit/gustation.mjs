// Anatomical and physiological tests, no stimulus from the test harness
// during unrestrained droplet runs. A successful cut is not a phenotype.
import { CandidateRoom, UnifiedLocalCircuit, UNIFIED_G } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { bluebellContacts, shaftForce, tasteState } from '../thirst_circuit/gustation.mjs'
import { placeMouth } from '../labella/placement.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { permeable } from '../labella/room.mjs'
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const { nodes, byType } = UNIFIED_G
const { abs, max, min, hypot } = Math
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const arg = process.argv.indexOf('--out')
const out = arg >= 0 && process.argv[arg + 1]
const short = process.argv.includes('--unit')
const result = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'sap', 'unified', 'audit', 'labella'),
  complete: false,
  scope:
    'Masked body IDs and group lesions, no compensation after cuts. Sensory pulses are isolated assays. Free encounters use unmodified droplet and physical contact.',
  cells: nodes.length,
  branches: nodes.filter((n) => n.mods.includes('tasteBranch')).map((n) => [n.bodyId, n.type]),
  checks: {},
  phenotype: {},
  stimuli: {},
  bodies: {},
}
const { checks, phenotype, stimuli, bodies } = result
function save() {
  if (out) {
    writeFileSync(out + '.part', JSON.stringify(result, null, 2) + '\n')
    renameSync(out + '.part', out)
  }
}
const index = (name) => Array.from(byType.get(name)).sort((i, j) => nodes[i].side.localeCompare(nodes[j].side))
const neuron = (c, name) => index(name).map((k) => c.v[k])
const names = ['MN9', 'MN2Da', 'MN2Db', 'MN2V', 'GNG458', 'DNg60', 'DNg100']
const full = ['LB3a', 'LB3b', 'LB3c', 'LgAG2']
function trial(kind, j, cut = {}, mm = 500, insulin = 0.05) {
  const c = new UnifiedLocalCircuit()
  const s = {
    thirst: 0.9,
    humidity: [50, 50],
    native: 1,
    crop: 0,
    tarsal: [0, 0, 0, 0, 0, 0],
    waterPads: [0, 0],
    waterLips: [0, 0],
    sweetLips: [0, 0],
  }
  if (kind === 'sweetLips') s.sweetLipsMM = [mm, mm]
  s[kind][j < 0 ? 0 : j] = 1
  if (j < 0) s[kind][1] = 1
  const peaks = new Float64Array(c.v.length)
  const h = { akh: 0.7, insulin }
  const frames = []
  let peakDeflection = 0
  for (let i = 0; i < 80; i++) {
    if (i === 30) s[kind].fill(0)
    c.step(s, h, { brain: { alarm: 0 } }, cut, 0.01)
    for (let k = 0; k < c.v.length; k++) peaks[k] = max(peaks[k], c.v[k])
    if (abs(c.gustation.deflection) > abs(peakDeflection)) peakDeflection = c.gustation.deflection
    if ([4, 9, 19, 29, 79].includes(i))
      frames.push({
        ms: 10 * (i + 1),
        deflection: c.gustation.deflection,
        ...Object.fromEntries(names.map((n) => [n, neuron(c, n)])),
      })
  }
  const activated = {}
  for (const name of full)
    activated[name] = index(name)
      .filter((i) => peaks[i] > 0)
      .map((i) => nodes[i].bodyId)
  const peak = Object.fromEntries(names.map((n) => [n, index(n).map((i) => peaks[i])]))
  return { kind, j, cut, insulin, mm, activated, peakDeflection, peak, frames, peakGain: c.sugarTerminalGain }
}
for (const kind of ['waterLips', 'waterPads', 'sweetLips', 'tarsal']) {
  for (const j of Array.from({ length: kind === 'tarsal' ? 6 : 2 }, (_, k) => k).concat(-1)) {
    stimuli[kind + j] = trial(kind, j)
  }
}
const sides = (kind, name) =>
  [0, 1].every((j) => {
    const ids = stimuli[kind + j].activated[name]
    return ids.length > 0 && ids.every((id) => nodes.find((n) => n.bodyId === id).side === (j ? 'R' : 'L'))
  })
checks.leftRight = sides('waterLips', 'LB3a') && sides('sweetLips', 'LB3b') && sides('sweetLips', 'LB3c')
checks.entryNerve = Array.from({ length: 6 }, (_, j) => {
  const active = stimuli['tarsal' + j].activated.LgAG2
  const want = nodes.filter((n) => n.type === 'LgAG2' && n.leg === j)
  return active.length > 0 && want.length === active.length && want.every((n) => active.includes(n.bodyId))
}).every(Boolean)
stimuli.proxyOff = trial('waterPads', 0, { waterFootProxy: true })
stimuli.trueWater = trial('waterLips', 0, { waterFootProxy: true })
checks.separableWater = stimuli.proxyOff.activated.LB3a.length === 0 && stimuli.trueWater.activated.LB3a.length > 0
const shaft = ['MN2Da', 'MN2Db', 'MN2V']
stimuli.shaftCut = trial('sweetLips', 0, { MN2: true })
stimuli.shaftIds = trial('sweetLips', 0, { bodyIds: shaft.flatMap((t) => index(t).map((k) => nodes[k].bodyId)) })
checks.motoneuronById =
  shaft.every((t) => stimuli.shaftCut.peak[t].every((r) => r === 0)) &&
  JSON.stringify(stimuli.shaftCut.frames) === JSON.stringify(stimuli.shaftIds.frames)
stimuli.bothOff = trial('sweetLips', 0, { MN2: true, mn9Lateral: true })
checks.oralTorque =
  stimuli.bothOff.peakDeflection === 0 &&
  abs(stimuli.shaftCut.peakDeflection) > 0 &&
  stimuli.shaftCut.peakDeflection !== stimuli.sweetLips0.peakDeflection
const angle = (sign) => {
  const q = tasteState(),
    rates = new Float64Array(nodes.length)
  if (sign) for (const n of shaft) rates[index(n)[sign > 0 ? 0 : 1]] = 1
  for (let t = 0; t < 20; t++) shaftForce(q, rates, 0.01)
  const p = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    turn: 0,
    wingL: 0,
    wingR: 0,
    pump: 0.6,
    hinge: 0.5,
    labL: 0.4,
    labR: 0.4,
    bolus: 0,
    gulp: 0,
    abduct: 0.0873 * q.deflection,
  }
  const r = placeMouth(p)
  return 0.5 * (r.labrum_left.x.y + r.labrum_right.x.y)
}
result.shaftPosition = [angle(1), angle(0), angle(-1)]
checks.ipsilateralForce =
  result.shaftPosition[0] > result.shaftPosition[1] && result.shaftPosition[1] > result.shaftPosition[2]
stimuli.sugarOff = trial('sweetLips', 0, {}, 0)
checks.zeroMolar = stimuli.sugarOff.activated.LB3b.length === 0 && stimuli.sugarOff.activated.LB3c.length === 0
const leftRight = ['waterLips', 'sweetLips', 'tarsal']
for (const k of leftRight) {
  const r = [stimuli[k + 0], stimuli[k + 1]]
  phenotype[k + 'BothMN9'] = r.every((u) => max(...u.peak.MN9) > 0)
  phenotype[k + 'Ipsilateral'] = r[0].frames[2].deflection > 0 && r[1].frames[2].deflection < 0
}
phenotype.sweetContralateral = [0, 1].every((i) => {
  const r = stimuli['sweetLips' + i].frames[2].MN9
  return r[i ^ 1] > r[i]
})
stimuli.fgOff = trial('sweetLips', 0, { GNG458: true })
stimuli.bbOff = trial('sweetLips', 0, { DNg60: true })
stimuli.bothHaltOff = trial('sweetLips', 0, { halt: true })
checks.distinct =
  stimuli.fgOff.peak.GNG458.every((n) => !n) &&
  max(...stimuli.fgOff.peak.DNg60) > 0 &&
  stimuli.bbOff.peak.DNg60.every((n) => !n) &&
  max(...stimuli.bbOff.peak.GNG458) > 0
checks.divergence =
  JSON.stringify(stimuli.bothHaltOff.peak.MN9) === JSON.stringify(stimuli.sweetLips0.peak.MN9) &&
  stimuli.bothHaltOff.frames[2].DNg100[0] > stimuli.sweetLips0.frames[2].DNg100[0]
console.log('[units]', checks, phenotype)
save()
function live(key, cut, seconds) {
  const w = new CandidateRoom(prepare(key), { cut }),
    a = w.flies[0],
    c = a.thirstCandidate.circuit
  const h = createHash('sha256')
  let footMS = null,
    lipMS = null,
    openMS = null,
    drawMS = null,
    swallowMS = null,
    footTicks = 0,
    lipTicks = 0,
    wetTicks = 0
  let draw = 0,
    dry = 0,
    peakAngle = 0,
    fg = 0,
    bb = 0,
    copies = 0,
    path = 0,
    peakMN = 0,
    minDistance = Infinity
  const sample = []
  for (let i = 0; i < 100 * seconds; i++) {
    const x = a.x,
      y = a.y
    w.step()
    const jaw = a.jaw.last,
      feet = a.pads.last
    const foot = feet?.hit.includes(0),
      lip = jaw?.hit.includes(0) ?? false
    const increment = a.stats.intakeBySource[0] - draw
    const wet = !!(jaw?.valve && permeable(jaw, jaw.valve))
    if (increment > 0 && !wet) dry++
    if (foot) {
      footMS ??= w.ms
      footTicks++
    }
    if (lip) {
      lipMS ??= w.ms
      lipTicks++
    }
    if (wet) wetTicks++
    if (a.brain.mouth.open > 0) openMS ??= w.ms
    if (increment > 0) drawMS ??= w.ms
    if (a.stats.foodNL > 0 || a.stats.waterNL > 0) swallowMS ??= w.ms
    draw = a.stats.intakeBySource[0]
    const p = skinPose(a)
    peakAngle = max(peakAngle, abs(p.abduct))
    assert.ok(abs(p.abduct) <= 0.0873 + 1e-12)
    fg = max(fg, c.gng458)
    bb = max(bb, c.bluebell)
    peakMN = max(peakMN, c.mn9)
    for (const [j, k] of bluebellContacts) if (a.brain.legs.touchIN[j] !== c.v[k]) copies++
    path += hypot(a.x - x, a.y - y)
    minDistance = min(minDistance, hypot(a.x - w.food[0].x, a.y - w.food[0].y))
    h.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.proboscis,
        p.abduct,
        a.command.labL,
        a.command.labR,
        draw,
        a.stats.foodNL,
        a.stats.waterNL,
      ]),
    )
    if (i < 100 && i % 3 === 0)
      sample.push([
        w.ms,
        foot ? 1 : 0,
        lip ? 1 : 0,
        wet ? 1 : 0,
        c.mn9,
        c.gng458,
        c.bluebell,
        c.dng100,
        p.abduct,
        draw,
      ])
  }
  return {
    key,
    cut,
    seconds,
    footMS,
    lipMS,
    openMS,
    drawMS,
    swallowMS,
    footTicks,
    lipTicks,
    wetTicks,
    draw,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    dry,
    copies,
    fg,
    bb,
    peakMN,
    peakAngle,
    minDistance,
    path,
    body: h.digest('hex'),
    sample,
  }
}
if (!short) {
  const plan = {
    water: ['dropSip', {}, 10],
    sugar: ['dropHalf', {}, 10],
    withoutShaft: ['dropSip', { MN2: true, mn9Lateral: true }, 2],
    withoutHalt: ['dropSip', { halt: true }, 2],
    withoutPads: ['dropSip', { waterFootProxy: true }, 2],
    withoutTaste: ['dropSip', { taste: true }, 2],
    withoutNewBranch: ['dropSip', { tasteBranch: true }, 2],
    withoutBB: ['dropSip', { DNg60: true }, 2],
    withoutFG: ['dropSip', { GNG458: true }, 2],
    reconnect: ['dropSip', {}, 2],
    restore: ['dropSip', {}, 2],
  }
  for (const [label, args] of Object.entries(plan)) {
    const r = (bodies[label] = live(...args))
    console.log(
      '[gustation]',
      label,
      r.footMS,
      r.lipMS,
      r.swallowMS,
      r.foodNL.toFixed(4),
      r.waterNL.toFixed(4),
      r.dry,
      r.copies,
    )
    save()
    globalThis.gc?.()
  }
  checks.noDryDraw = Object.values(bodies).every((r) => r.dry === 0)
  checks.bbShared = Object.values(bodies).every((r) => r.copies === 0)
  checks.noBypass = bodies.withoutTaste.draw === 0 && bodies.withoutTaste.peakMN === 0
  checks.replay = bodies.reconnect.body === bodies.restore.body
  for (const key of ['withoutShaft', 'withoutHalt', 'withoutNewBranch', 'withoutBB', 'withoutFG'])
    checks[key + 'Different'] = bodies[key].body !== bodies.reconnect.body
  phenotype.freeWater = bodies.water.waterNL > 0.3
  phenotype.freeSugar = bodies.sugar.foodNL > 1
}
result.complete = true
result.mechanism = Object.values(checks).every(Boolean)
result.allPassed = result.mechanism && Object.values(phenotype).every(Boolean) && !short
save()
console.log('[result]', checks, phenotype)
if (!result.allPassed) process.exitCode = 1
