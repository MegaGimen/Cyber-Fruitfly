// Unrestrained six-leg test. Block flight in every ground arm to distinguish
// stance-induced displacement from takeoff jumps. No other stimulus is scheduled.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { setup } from '../unified/scenes.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { hypot, max, abs, cos, sin, atan2, fround } = Math
const test = (name, cut = {}, challenge = false) => {
  const cfg = setup('openFed')
  const w = new CandidateRoom(cfg, { cut: { flight: true, ...cut } })
  const a = w.flies[0],
    l = a.brain.legs,
    m = a.mech
  const original = m.integrate.bind(m)
  const h = createHash('sha256'),
    mh = createHash('sha256')
  let perturbed = 0,
    calls = 0,
    supportError = 0,
    torqueError = 0
  let pathMm = 0,
    turnRad = 0,
    peakAdvance = 0,
    peakMN = 0,
    peakImpulse = 0,
    kinematicError = 0
  let lateral = 0,
    ground = 0,
    zPeak = 0
  const impulses = Array(6).fill(0),
    recruit = Array(6).fill(0),
    samples = []
  m.integrate = (agent, u, ...args) => {
    const G = 1 / (1 + 4 * agent.thirstCandidate.circuit.maintenance.support * Math.min(1, max(0, m.foot)))
    const expected = [0, 1].map((j) => (G * (l.impulse[j] + l.impulse[j + 2] + l.impulse[j + 4])) / 3)
    calls++
    if (challenge) {
      // Perturb only at the body boundary, keeping neural inputs untouched.
      u = { ...u, gait: 1 - u.gait, left: 1.41, right: 0, reverse: 0.7 }
      perturbed++
    }
    original(agent, u, ...args)
    torqueError = max(torqueError, abs(m.limb[0] - expected[0]), abs(m.limb[1] - expected[1]))
  }
  for (let i = 0; i < 220; i++) {
    const x = a.x,
      y = a.y,
      yaw = a.yaw
    w.step()
    pathMm += hypot(a.x - x, a.y - y)
    turnRad += atan2(sin(a.yaw - yaw), cos(a.yaw - yaw))
    if (a.physical.support) ground++
    const r = skinPose(a)
    for (let j = 0; j < 6; j++) {
      impulses[j] += abs(l.impulse[j])
      recruit[j] += l.recruit[j] / 220
      peakImpulse = max(peakImpulse, abs(l.impulse[j]))
      kinematicError = max(
        kinematicError,
        abs(r.leg[j] - fround(l.phase[j])),
        abs(r.leg[j + 6] - fround(l.recruit[j])),
        abs(r.leg[j + 12] - fround(l.stride[j])),
      )
    }
    lateral += abs(m.limb[0] - m.limb[1])
    supportError = max(supportError, abs(m.limb[2] - l.support))
    zPeak = max(zPeak, a.z)
    peakAdvance = max(peakAdvance, a.brain.advance)
    peakMN = max(peakMN, ...l.mn)
    mh.update(JSON.stringify([l.rate, l.load, l.recruit, l.impulse]))
    h.update(JSON.stringify([a.x, a.y, a.yaw, a.z, a.e, a.thermal.water, m.limb]))
    if ((i + 1) % 10 === 0) samples.push([w.ms, a.x, a.y, a.yaw, ...m.limb, ...l.impulse])
    assert.ok(Number.isFinite(pathMm + turnRad + lateral))
  }
  const r = {
    name,
    cut,
    pathMm,
    turnRad,
    ground,
    zPeak,
    peakAdvance,
    peakMN,
    impulses,
    recruit,
    peakImpulse,
    lateral,
    perturbed,
    calls,
    torqueError,
    supportError,
    kinematicError,
    body: h.digest('hex'),
    muscles: mh.digest('hex'),
    maxError: w.maxError,
    samples,
  }
  console.log(
    '[stance]',
    name,
    pathMm.toFixed(4),
    turnRad.toFixed(5),
    peakMN.toFixed(5),
    'z',
    zPeak.toFixed(3),
    kinematicError,
    r.body.slice(0, 10),
  )
  return r
}
const arms = {}
for (const [key, cut] of Object.entries({
  intact: {},
  noMotor: { legMN: true },
  left: { leg: 0 },
  right: { leg: 1 },
  noProprio: { proprioception: true },
  legacyOnly: {},
  restored: {},
})) {
  arms[key] = test(key, cut, key === 'legacyOnly')
  globalThis.gc?.()
}
const { intact: a, noMotor: n, legacyOnly: o, restored: r } = arms
const checks = {
  ground: Object.values(arms).every((t) => t.zPeak === 0 && t.ground >= 200),
  forceAll: Object.values(arms).every((t) => t.calls === 220 && t.torqueError < 1e-10 && t.supportError === 0),
  poseMatchesAllSix: Object.values(arms).every((t) => t.kinematicError === 0),
  walking: a.pathMm > 1 && a.impulses.every((x) => x > 0) && a.peakMN > 0,
  noLegForce: n.peakAdvance > 0 && n.peakMN === 0 && n.peakImpulse === 0 && n.pathMm < 1e-6,
  lateralized:
    arms.left.impulses[0] === 0 &&
    arms.right.impulses[1] === 0 &&
    arms.left.body !== a.body &&
    arms.right.body !== arms.left.body,
  proprioception: arms.noProprio.body !== a.body && arms.noProprio.muscles !== a.muscles,
  noTableOverride: o.perturbed === 220 && o.body === a.body && o.muscles === a.muscles,
  reconnect: r.body === a.body && r.muscles === a.muscles,
  conserved: Object.values(arms).every((t) => t.maxError < 1e-5),
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const result = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'unified', 'thirst_circuit', 'audit', 'reproduction'),
  checks,
  allPassed: Object.values(checks).every(Boolean),
  columns: 'ms x y yaw left right support Hz recruit impulse1L impulse1R impulse2L impulse2R impulse3L impulse3R',
  arms,
}
console.log('checks', checks)
if (process.argv.includes('--out'))
  writeFileSync(process.argv[process.argv.indexOf('--out') + 1], JSON.stringify(result, null, 2) + '\n')
if (!result.allPassed) process.exitCode = 1
