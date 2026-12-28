// Threat display vs song vs walking. The eye/cuticle receives the same
// scene under every lesion. Only the separate cell stimulation arms get a
// current step. Scoring below does not communicate with the controller.
import '../unified/native_node.mjs'
import db from '../thirst_circuit/display.json' with { type: 'json' }
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { electrodes, displayReadout } from '../thirst_circuit/display.mjs'
import { setup } from '../unified/scenes.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { place } from '../unified/leg_surface.mjs'
import { wingFrame } from '../unified/ir52_touch.mjs'
import { mean } from '../motor/connect.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const { min, max, abs, sin, cos, hypot, atan2, PI } = Math
const degrees = 180 / PI
const stimNames = Object.keys(db.groups)
const at = (key) => db.groups[key].map((i) => db.cells[i][0])
// Project the actual distal wing point into the horizontal body frame.
// This is a top-view proxy, not a calibrated video measurement.
function angle(w, yaw) {
  let best = w.x
  for (const station of w.points)
    for (const v of station) if (v.distanceToSquared(w.x) > best.distanceToSquared(w.x)) best = v
  const dx = best.x - w.x.x,
    dy = best.y - w.x.y
  return atan2(abs(dy * cos(yaw) - dx * sin(yaw)), -dx * cos(yaw) - dy * sin(yaw)) * degrees
}
function metric(values, lo, hi) {
  let current = 0,
    peak = 0,
    result = 0
  for (const v of [...values, 0]) {
    if (v > lo) {
      current++
      peak = max(v, peak)
    } else {
      if (current <= 40 && peak > hi) result++
      current = peak = 0
    }
  }
  return result
}
function run({ condition = 'isolated', stim = [], cut = {}, ticks = 180, key = 'rivals' }) {
  const cfg = setup(key)
  if (condition === 'isolated') {
    cfg.flies.length = 1
    cfg.food = []
    cfg.boxes = []
    cut = { ...cut, flight: true }
  }
  if (condition === 'noResource') cfg.food = []
  if (condition === 'otherSex') cfg.flies[1].sex = 'F'
  if (condition === 'depleted') cfg.flies[0].energy = 0.3
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    b = a.brain,
    t = a.thirstCandidate,
    c = t.circuit
  const x = t.court.display
  const clamp = Object.fromEntries(
    stim.map((k) => {
      assert.ok(stimNames.includes(k))
      return [k, new Float64Array(x[k].length).fill(1)]
    }),
  )
  let rig, frame
  const h = createHash('sha256')
  const peaks = {},
    avg = {},
    angular = [],
    forward = [],
    samples = []
  let joint = 0,
    hold = 0,
    peakHold = 0,
    pump = 0,
    ground = 0,
    path = 0,
    shared = 0
  for (let i = 0; i < ticks; i++) {
    if (stim.length && i === 20) electrodes.set(a, clamp)
    if (i === ticks - 30) electrodes.delete(a)
    const xp = a.x,
      yp = a.y,
      theta = a.yaw
    w.step()
    const pose = skinPose(a)
    rig = place(pose, w.t, rig)
    frame = wingFrame(pose, rig, frame)
    const [L, R] = frame.wings.map((s) => angle(s, a.yaw))
    const turning = abs(atan2(sin(a.yaw - theta), cos(a.yaw - theta))) * 100 * degrees
    const speed = ((a.x - xp) * cos(theta) + (a.y - yp) * sin(theta)) * 100
    path += hypot(a.x - xp, a.y - yp)
    const onFloor = a.physical.support > 0 && a.body.stroke < 0.25
    const wing = min(...pose.displays)
    if (onFloor) {
      ground++
      if (L >= 35 && L <= 65 && R >= 35 && R <= 65) {
        hold++
        peakHold = max(peakHold, hold)
      } else hold = 0
      if ((L + R) / 2 > 65) pump++
    } else hold = 0
    for (const [k, j, slot] of db.sharedLaunch) shared = max(shared, abs(x[k][j] - t.launch.rate[slot]))
    const row = {
      AIP: mean(x.AIP),
      Tk: mean(x.Tk),
      seven: mean(x.seven),
      touch: mean(x.tactile),
      MBON11: mean(x.MBON11),
      CRE021: mean(x.CRE021),
      AVLP491: mean(x.AVLP491),
      AVLP710m: mean(x.AVLP710m),
      DNpe050: mean(x.DNpe050),
      DNp60: mean(x.DNp60),
      IN19B007: mean(x.IN19B007),
      outer: mean(x.outer),
      current: mean(x.output.DNg100),
      DNg100: c.dng100,
      halt: c.gng458,
      wing,
      L,
      R,
      speed,
      turning,
      voice: a.nextSong,
    }
    for (const [k, v] of Object.entries(row)) {
      assert.ok(Number.isFinite(v), 'non-finite ' + k)
      peaks[k] = max(peaks[k] ?? v, v)
      avg[k] = (avg[k] ?? 0) + v / ticks
    }
    if (wing > 0.1) joint++
    angular.push(onFloor ? turning : 0)
    forward.push(onFloor ? speed : 0)
    if ((i + 1) % 10 === 0)
      samples.push([w.ms, L, R, speed, turning, ...displayReadout(a)].map((v) => +v.toFixed(6)))
    h.update(JSON.stringify([a.x, a.y, a.yaw, b.legs.impulse, a.vz, b.wings.steerMN, pose.displays, a.nextSong]))
  }
  return {
    condition,
    key,
    stim,
    cut,
    ticks,
    peaks,
    avg,
    path,
    ground,
    shared,
    joint,
    peakHoldMS: 10 * peakHold,
    stableElevation: peakHold > 20,
    pumpMS: 10 * pump,
    turnBouts: metric(angular, 20, 75),
    chargeBouts: metric(forward, 2, 6),
    body: h.digest('hex'),
    error: w.maxError,
    samples,
  }
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null
const test = (name, opts) => {
  globalThis.gc?.()
  const r = run(opts)
  console.log(
    '[display]',
    name,
    r.peaks.AIP.toFixed(5),
    r.peaks.IN19B007.toFixed(4),
    r.peaks.wing.toFixed(4),
    r.avg.current.toFixed(2),
    r.peakHoldMS,
    r.pumpMS,
    r.turnBouts,
    r.chargeBouts,
    r.body.slice(0, 10),
  )
  return r
}
const brief = process.argv.includes('--brief')
const arms = {}
const light = ['AIP'],
  dual = ['DNpe050', 'DNp60']
const protocol = {
  sham: {},
  aip: { stim: light },
  noOutput: { stim: light, cut: { aipAxons: true } },
  dn1: { stim: ['DNpe050'] },
  dn2: { stim: ['DNp60'] },
  both: { stim: dual },
  pairOff: { stim: light, cut: { DNpe050: true, DNp60: true } },
  pairIds: { stim: light, cut: { bodyIds: [...at('DNpe050'), ...at('DNp60')] } },
  relaysOff: { stim: light, cut: { IN19B007: true } },
  fastOff: { stim: light, cut: { AVLP491: true } },
  slowOff: { stim: light, cut: { AVLP710m: true } },
  motorOff: { stim: light, cut: { noLegDisplay: true } },
  restore: { stim: light },
}
if (!brief)
  Object.assign(protocol, {
    natural: { condition: 'natural', ticks: 300 },
    naturalOff: { condition: 'natural', ticks: 300, cut: { AIP: true } },
    exposure: { condition: 'natural', ticks: 300, key: 'familiar' },
    noResource: { condition: 'noResource', ticks: 300 },
    depleted: { condition: 'depleted', ticks: 300 },
    opposite: { condition: 'otherSex', ticks: 300 },
    naturalRestore: { condition: 'natural', ticks: 300 },
  })
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'audit', 'unified'),
  scope:
    'Current-step assay vs free-body encounters. Angular criteria use simulated wing geometry. A lunge cannot be inferred from AIP, a turn or extension.',
  brief,
  arms,
  complete: false,
}
const flush = () => {
  if (out) {
    writeFileSync(out + '.part', JSON.stringify(report, null, 2) + '\n')
    renameSync(out + '.part', out)
  }
}
for (const [key, p] of Object.entries(protocol)) {
  arms[key] = test(key, p)
  flush()
}
const { aip, both, fastOff, slowOff, sham } = arms
report.checks = {
  zeroStimulus: sham.peaks.AIP === 0 && sham.peaks.outer === 0,
  activation: aip.peaks.AIP > 0 && aip.peaks.DNpe050 > 0 && aip.peaks.DNp60 > 0,
  projections: aip.body !== arms.noOutput.body && arms.noOutput.peaks.IN19B007 < aip.peaks.IN19B007,
  jointExceedsSingles: both.peaks.wing > max(arms.dn1.peaks.wing, arms.dn2.peaks.wing),
  cutConvergence:
    arms.pairOff.peaks.IN19B007 === 0 && arms.pairOff.peaks.outer === 0 && arms.pairOff.body !== aip.body,
  byId: arms.pairOff.body === arms.pairIds.body,
  relay: arms.relaysOff.peaks.IN19B007 === 0 && arms.relaysOff.body !== aip.body,
  oppositeCurrents: fastOff.avg.current < 0 && slowOff.avg.current > 0,
  legOutput: arms.motorOff.body !== aip.body,
  sharedOwners: Object.values(arms).every((r) => r.shared === 0),
  replay: arms.restore.body === aip.body,
  conservation: Object.values(arms).every((r) => r.error < 1e-5),
}
if (!brief) report.checks.naturalReplay = arms.natural.body === arms.naturalRestore.body
report.phenotype = {
  bothElevation: both.stableElevation,
  bothPump: both.pumpMS > 0,
  aipElevation: aip.stableElevation,
  liveThreat: brief ? null : arms.natural.stableElevation || arms.natural.pumpMS > 0,
  liveAIPChangesBody: brief ? null : arms.natural.body !== arms.naturalOff.body,
}
report.circuitPassed = Object.values(report.checks).every(Boolean)
report.complete = true
report.allPassed = report.circuitPassed && Object.values(report.phenotype).every((x) => x === true)
flush()
console.log('checks', report.checks, 'phenotype', report.phenotype)
if (!report.allPassed) process.exitCode = 1
