// Passive verification. Independently reconstruct the currents, onsets,
// contact-conditioned impulse, and trajectory. Never call a motor hook.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, out, which = 'brief'] = process.argv.slice(2)
assert.ok(repo && out && !existsSync(out))
const get = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const data = (k) => JSON.parse(readFileSync(resolve(repo, k + '.json')))
const hash = () => createHash('sha256')
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const dirty = () => !!git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await get('thirst_circuit/candidate')
const { scene } = await get('survival3/layout')
const { prepare } = await get('integrated/room_catalog')
const { side, pools } = await get('motor/connect')
const extra = data('thirst_circuit/ttm_inputs'),
  t = data('motor/projections'),
  j = data('motor/jump-map'),
  launch = data('motor/initiation')
const plate = 266.9876017178719 / (2 * 0.98462147)
const { abs, max, tanh } = Math
const result = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: dirty(),
  which,
  complete: false,
  scope:
    'Natural sensory trials. Checks test numerical integrity and reference responses. A grounded TDT pulse, launch and sustained flight are separate outcomes. No calibration or action injection.',
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  arms: {},
}
assert.ok(!result.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(result, null, 2) + '\n')
  renameSync(out + '.part', out)
}
function project(d, key, x, y, scale = 1) {
  const e = d.edges[key],
    src = d.groups[key.split('>')[0]]
  for (let k = 0; k < e.length; k += 3) y[e[k]] += x[e[k + 1]] * d.cells[src[e[k + 1]]][3] * e[k + 2] * scale
}
function joint(k, x, y) {
  for (const [i, j, n, s] of extra.edges[k]) y[j] += n * s * x[i]
}
const reg = (k) => j.groups[k].map((i) => t.groups[k === 'tarsal' ? 'contact' : 'legCS'].indexOf(i))
const contact = reg('tarsal').map((i) => pools.contact[i])
const strain = reg('legSense').map((i) => pools.legCS[i])
const upper = j.groups.upper.map((i) => launch.groups.upper.indexOf(i))
const raise = launch.groups.upper.map((i) => t.groups.raise.indexOf(i))
const vec = (n) => new Float64Array(n)
const state = () => ({
  gfc: vec(10),
  touch: vec(10),
  elevator: vec(10),
  proprioception: vec(10),
  desc: vec(10),
  recurrent: vec(10),
  toGFC: vec(10),
  toTTM: vec(2),
  ttm: vec(2),
})
function run(name, condition, ticks, cut) {
  const base = ['depleted', 'normal', 'open'].includes(condition)
  const cfg = base ? scene(1, 1, 'normal') : prepare(condition)
  if (condition === 'open' || condition === 'depleted') cfg.food = []
  if (condition === 'depleted') Object.assign(cfg.flies[0], { energy: 0.38, water: 0.72 })
  const world = new CandidateRoom(cfg, { cut })
  const a = world.flies[0],
    f = a.brain.wings,
    l = a.brain.environment.flight,
    r = a.mech.stance,
    m = a.mech.tdt
  const q = a.thirstCandidate.wingPower.takeoff,
    b = q.interneuron
  const d = {
    name,
    condition,
    ticks,
    cut,
    peak: {},
    first: {},
    pulses: [0, 0],
    loaded: [0, 0],
    up: 0,
    airMS: 0,
    motorMS: 0,
    maxError: {},
    spikeEvents: [],
    firstFourSeconds: null,
  }
  const compare = (key, x, y) => {
    d.maxError[key] = max(d.maxError[key] ?? 0, abs(x - y))
  }
  const peaks = (row) => {
    for (const [k, v] of Object.entries(row)) {
      assert.ok(Number.isFinite(v), k)
      d.peak[k] = max(d.peak[k] ?? -Infinity, v)
      if (v > 0) d.first[k] ??= world.ms
    }
  }
  const motor = hash(),
    physical = hash(),
    neural = hash()
  const priorGFC = vec(10),
    priorU = vec(4),
    priorSense = vec(strain.length),
    lag = vec(2),
    prev = [0, 0],
    before = [0, 0]
  const o = state()
  for (let z = 0; z < ticks; z++) {
    const load = a.mech.foot
    priorGFC.set(f.gfc)
    lag.set(l.terminal.current)
    for (let i = 0; i < 2; i++) {
      prev[i] = f.jump[i]
      before[i] = m.spikes[i]
    }
    for (let i = 0; i < 4; i++) priorU[i] = l.upper[upper[i]]
    for (let i = 0; i < strain.length; i++) priorSense[i] = a.brain.legs.sense[strain[i]]
    world.step()
    for (const v of Object.values(o)) v.fill(0)
    project(t, 'gf>gfc', f.gf, o.desc, 1 / 27)
    project(t, 'long>gfc', f.long, o.desc, 1 / 90)
    if (!cut.tdtFoot && !cut.tarsalGFC)
      project(
        j,
        'tarsal>gfc',
        contact.map((i) => f.contact[i]),
        o.touch,
      )
    if (!cut.tdtFoot && !cut.legSenseGFC) project(j, 'legSense>gfc', priorSense, o.proprioception)
    if (!cut.upperGFC && !cut.AN19B001) project(j, 'upper>gfc', priorU, o.elevator)
    if (!cut.noGFCRecurrence && !cut.GFC2) joint('gfc>gfc', priorGFC, o.recurrent)
    if (!cut.in13GFC) joint('in13>gfc', b.in13, o.toGFC)
    if (!cut.in13TTM) joint('in13>jump', b.in13, o.toTTM)
    for (let i = 0; i < 10; i++) {
      const load = extra.targets.gfc[i].full
      const aff = cut.tdtRelay ? 0 : o.touch[i] + o.elevator[i] + o.proprioception[i]
      const pos = aff + o.recurrent[i],
        neg = o.toGFC[i]
      const current = (o.desc[i] * load + pos + neg) / (load + pos - neg)
      o.gfc[i] = cut.GFC2 ? 0 : priorGFC[i] + 0.86 * (max(0, tanh(current)) - priorGFC[i])
      compare('conductance', current, f.buf.gfc[i])
      compare('gfc', o.gfc[i], f.gfc[i])
    }
    for (let i = 0; i < 8; i++) {
      const expected = cut.IN13A022 ? 0 : b.in13[i]
      compare('in13silenced', b.in13[i], expected)
    }
    for (let i = 0; i < 4; i++) compare('identity', l.upper[i], f.raise[raise[i]])
    project(t, 'gf>jump', f.gf, o.ttm, 1 / 105)
    project(t, 'long>jump', f.long, o.ttm, 1 / 48)
    if (!cut.gfcTTM) project(t, 'gfc>jump', o.gfc, o.ttm, 1 / 86)
    let fired = 0
    for (let i = 0; i < 2; i++) {
      const h = extra.targets.jump[i].full
      const s = side.jump[i],
        raw = o.ttm[i] + lag[i]
      const u = (raw * h + o.toTTM[i]) / (h - o.toTTM[i])
      const spike = cut.TTMn ? 0 : max(0, tanh(13 * (u + (cut.fastGap ? 0 : 1.8 * f.gf[i]) - 0.34)))
      compare('current', f.buf.jump[i], u)
      compare('motorCell', spike, f.jump[i])
      compare('copy', spike, l.jump[i])
      compare('physicalSide', spike, a.drive.twitch[s])
      const pulse = +(!cut.noTDT && spike > 0 && prev[i] <= 0)
      compare('pulse', pulse, m.spikes[s] - before[s])
      d.pulses[s] += pulse
      d.loaded[s] += pulse * r.contact[s]
      fired += pulse * r.contact[s]
      if (pulse && d.spikeEvents.length < 20)
        d.spikeEvents.push({
          ms: world.ms,
          side: s,
          depth: r.depth[s],
          contact: r.contact[s],
          load,
          spike,
          impulse: r.impulse,
          z: a.z,
        })
    }
    compare('impulse', r.impulse, plate * fired * load * a.drive.capacity)
    compare('balance', world.maxError, 0)
    compare('steps', q.steps, z + 1)
    compare('interneurons', b.steps, z + 1)
    d.up += r.impulse * r.force.z
    if (a.airborne || (a.z > 0.6 && a.stimulus.foot < 0.1 && a.brain.flight > 0.05)) d.airMS += 10
    if (f.jump[0] || f.jump[1]) d.motorMS += 10
    const row = {
      gfc: max(...f.gfc),
      in13: max(...b.in13),
      wing: max(...b.wing),
      body: max(...b.bristles),
      recurrent: max(...b.recurrence),
      toGFC: max(...b.toGFC.map(abs)),
      toTTM: max(...b.toTTM.map(abs)),
      raw: max(...b.beforeTTM),
      post: max(...f.buf.jump),
      ttm: max(...f.jump),
      upper: max(...l.upper),
      leg: l.legSignal,
      spike: m.spikes[0] + m.spikes[1],
      impulse: r.impulse,
      power: a.brain.power,
      stroke: a.body.stroke,
      z: a.z,
      flights: a.thorax.air.total,
    }
    peaks(row)
    neural.update(JSON.stringify([world.ms, ...b.in13, ...f.gfc, ...f.buf.jump, ...l.upper]))
    motor.update(JSON.stringify([world.ms, ...f.jump, ...m.spikes, ...m.activation, ...f.power.spikes]))
    physical.update(
      JSON.stringify([world.ms, a.x, a.y, a.z, a.yaw, a.vz, r.impulse, ...r.contact, a.body.stroke]),
    )
    if (world.ms === 4000) d.firstFourSeconds = { ...d.peak }
  }
  d.neural = neural.digest('hex')
  d.motor = motor.digest('hex')
  d.physical = physical.digest('hex')
  d.integrity = Object.entries(d.maxError).every(
    ([k, v]) => Number.isFinite(v) && v < (k === 'balance' ? 1e-5 : 1e-10),
  )
  return d
}
const select = {
  brief: [
    ['static', 'loomStill', 400, {}],
    ['fast', 'loomFast', 200, {}],
    ['noInhibition', 'loomFast', 200, { IN13A022: true }],
    ['noReturn', 'loomFast', 200, { noGFCRecurrence: true }],
    ['noWingIN', 'loomFast', 200, { wingIN13: true }],
    ['noGFC', 'loomFast', 200, { GFC2: true }],
    ['noTTM', 'loomFast', 200, { TTMn: true }],
    ['noMuscle', 'loomFast', 200, { noTDT: true }],
    ['noWing', 'loomFast', 200, { ifm: true }],
    ['noLeg', 'loomFast', 200, { tdtFoot: true }],
    ['noUpper', 'loomFast', 200, { upperGFC: true }],
    ['loadsOnly', 'loomStill', 400, { IN13A022: true, noGFCRecurrence: true }],
    ['restore', 'loomFast', 200, {}],
  ],
  hunger: [
    ['control', 'depleted', 2200, {}],
    ['noInhibition', 'depleted', 2200, { IN13A022: true }],
    ['noReturn', 'depleted', 2200, { noGFCRecurrence: true }],
    ['noFoot', 'depleted', 2200, { tdtFoot: true }],
    ['noUpper', 'depleted', 2200, { upperGFC: true }],
    ['noTTM', 'depleted', 2200, { TTMn: true }],
  ],
}
assert.ok(select[which])
const A = result.arms
for (const [label, ...args] of select[which]) {
  const d = (A[label] = run(label, ...args))
  console.log(
    label,
    d.integrity,
    d.pulses,
    d.loaded,
    d.peak.flights,
    d.peak.z.toFixed(4),
    d.peak.in13.toFixed(6),
  )
  if (!d.integrity) console.log(d.maxError)
  save()
  global.gc?.()
}
result.checks = {
  version: !dirty() && git('rev-parse', 'HEAD') === result.gitHead,
  currentAndMechanics: Object.values(A).every((v) => v.integrity),
  noTTM: A.noTTM.peak.ttm === 0 && !A.noTTM.peak.impulse,
  inhibitionRemoved: A.noInhibition.peak.in13 === 0,
  recurrenceRemoved: A.noReturn.peak.recurrent === 0,
}
if (which === 'brief')
  Object.assign(result.checks, {
    quiet: A.static.peak.spike === 0 && A.static.peak.flights === 0,
    loadOnly: A.loadsOnly.peak.spike === 0,
    escape: A.fast.peak.flights > 0,
    positiveGFC: A.fast.peak.gfc > 0 && A.noGFC.peak.gfc === 0,
    recruited:
      A.fast.peak.in13 > 0 && A.fast.peak.toGFC > 0 && A.fast.peak.toTTM > 0 && A.fast.peak.recurrent > 0,
    wingInput: A.fast.peak.wing > 0 && A.noWingIN.peak.wing === 0,
    independentCut: A.noInhibition.neural !== A.fast.neural && A.noReturn.neural !== A.fast.neural,
    muscle: A.noMuscle.peak.spike === 0 && A.noMuscle.peak.ttm > 0,
    flightMuscles: A.noWing.peak.flights === 0,
    replay: ['physical', 'motor', 'neural'].every((k) => A.restore[k] === A.fast[k]),
  })
result.allPassed = Object.values(result.checks).every(Boolean)
result.complete = true
save()
console.log(result.checks)
if (!result.allPassed) process.exitCode = 1
