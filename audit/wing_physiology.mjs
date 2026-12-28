// Two separate preparations. The tethered fly receives an imposed input to
// the 22 descending initiation cells. Only free trials can count for autonomy.
// The ground contact protocol is an input to the tarsal receptors. None of
// the arms issues an angular velocity or switches the wings on or off.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { mean, clip, types } from '../motor/connect.mjs'
import init from '../motor/initiation.json' with { type: 'json' }
import power from '../thirst_circuit/wing_power.json' with { type: 'json' }
import { wingContacts } from '../thirst_circuit/wing_power.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const arg = (k, v) => (args.includes(k) ? args[args.indexOf(k) + 1] : v)
const out = arg('--out')
const mode = arg('--mode', 'tether')
assert.ok(out && ['tether', 'pulse', 'free'].includes(mode))
const git = (...cmd) => execFileSync('git', cmd, { encoding: 'utf8' }).trim()
const gitHead = git('rev-parse', 'HEAD')
const gitDirty = !!git(
  'status',
  '--porcelain',
  '--',
  'thirst_circuit',
  'integrated',
  'unified',
  'labella',
  'motor',
  'observe/body.mjs',
  'audit',
)
const dlm = types.ifm.map((t) => +t.startsWith('DLMn'))
const upperSlot = init.groups.upper.map((i) => init.groups.raise.indexOf(i))
const realContacts = power.groups.contact.length
const contacts = Object.values(power.edges).reduce(
  (s, r) => r.reduce((m, w, i) => m + (i % 3 === 2 ? w : 0), s),
  0,
)
const sensorCeiling = 350
const report = {
  gitHead,
  gitDirty,
  mode,
  complete: false,
  autonomous: mode === 'free',
  scope:
    mode === 'free'
      ? 'Unmodified scenes. Only the thorax force observer is allowed to count sustained flight.'
      : mode === 'pulse'
        ? 'Free mechanics under a 100 ms perturbation of initiation cells. Never count as autonomous behavior.'
        : 'Tethered mechanics. Constant sensory background, no gravity/translation, 100 ms perturbation of initiation DNs, contact on all six tarsi at 2 s unless specified.',
  anatomy: { relays: power.groups.relay.length, contacts, realContacts, upperSlot, wingContacts },
  stimulus:
    mode === 'free' ? null : { atMS: 200, durationMS: 100, ids: power.groups.start.map((i) => power.cells[i][0]) },
  columns:
    'ms x y z yaw support moon upper relay drive boost jump DLMspikes DVMspikes frequency stroke force_uN firstPad secondPad fedNL pureNL',
  arms: {},
}
const update = () => {
  writeFileSync(out + '.tmp', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.tmp', out)
}
const stamp = () => createHash('sha256')
const array = (x) => Array.from(x)
function assay(config) {
  const { scene = 'openFed', cut = {}, fixture = 'landing', amplitude = 1, legacy = false } = config
  const ticks = mode === 'tether' ? sensorCeiling : (config.ticks ?? 200)
  const w = new CandidateRoom(prepare(scene), { cut }),
    a = w.flies[0],
    b = a.brain,
    f = b.wings,
    q = a.thirstCandidate.wingPower
  const t = a.thorax,
    p = a.body,
    g = b.environment.flight
  const h = stamp(),
    phys = stamp(),
    cns = stamp(),
    motor = stamp()
  const bouts = [],
    points = [],
    peak = {},
    at = {}
  let injected = 0,
    frame = 0,
    spikeCount = 0,
    contactsOff = 0,
    shared = 0
  let lastStroke = null,
    firstQuietAfter = null,
    touchAfterAir = null,
    resumed = null
  let positive = 0,
    measured = 0
  const dlmSpikes = new Uint32Array(24)
  const bind = g.afferents
  const clamp = () => {
    const pulse = frame >= 20 && frame < 30
    if (mode === 'tether') g.drive.fill(0)
    if (pulse) {
      g.drive.fill(amplitude)
      injected++
    }
  }
  if (mode === 'tether') {
    // Establish the original receptor geometry. From here on the only
    // advancing states are the thoracic preparation and its afferents.
    w.step()
    g.afferents = clamp
  } else if (mode === 'pulse') {
    g.afferents = (brain, s, mask) => {
      bind(brain, s, mask)
      clamp()
    }
  }
  if (legacy) {
    // Deliberately overwrite the former action scores before consumption.
    const recruit = f.recruit
    f.recruit = function (brain, s, mask) {
      const saved = [
        brain.food,
        brain.goal,
        brain.alarm,
        brain.brake,
        brain.contact,
        brain.landing,
        brain.songMotor,
        brain.pressure,
        brain.environment.landing,
      ]
      const write = ([food, goal, alarm, brake, contact, landing, songMotor, pressure, env]) => {
        Object.assign(brain, { food, goal, alarm, brake, contact, landing, songMotor, pressure })
        brain.environment.landing = env
      }
      write([0.8, 0.7, 0.84, 0.9, 0.95, 0.8, 0.88, 0.9, 1])
      g.output = 1
      g.persistence = 1
      f.motorState = 1
      f.arrest = 1
      f.pressure = 1
      f.tonic = 1
      try {
        return recruit(brain, s, mask)
      } finally {
        write(saved)
      }
    }
  }
  const initial = q.integrations
  for (frame = 0; frame < ticks; frame++) {
    if (mode === 'tether') {
      const s = a.stimulus
      const load = fixture === 'ground' || frame < 20 || (frame >= 200 && fixture !== 'free')
      s.foot = +load
      s.pads.fill(+load)
      s.stroke = clip(p.stroke)
      s.wingL = p.left
      s.wingR = p.right
      f.afferents(s, b.legs, cut)
      f.recruit(b, s, cut)
      f.thoracic(cut)
      t.activate(a, a.drive, 0.01, cut)
    } else w.step()
    const ms = 10 * (frame + 1)
    assert.equal(q.integrations, initial + frame + 1)
    assert.equal(q.integrations, q.efferentSteps)
    for (const [i, k] of upperSlot.entries()) shared = Math.max(shared, Math.abs(f.raise[k] - g.upper[i]))
    if (mode !== 'tether')
      for (const [j, i] of wingContacts) shared = Math.max(shared, Math.abs(b.legs.touchIN[j] - f.saccade[i]))
    const counts = [0, 0]
    for (const bits of f.power.spikes)
      for (let j = 0; j < dlm.length; j++)
        if ((bits >> j) & 1) {
          counts[dlm[j]]++
          spikeCount++
          if (frame >= 100 && frame < 200) dlmSpikes[j]++
        }
    const support = mode === 'tether' ? a.stimulus.foot : a.mech.foot
    const sample = [
      ms,
      a.x,
      a.y,
      a.z,
      a.yaw,
      support,
      mean(f.moon),
      mean(g.upper),
      mean(q.relay),
      mean(f.drive),
      mean(f.boost),
      mean(f.jump),
      counts[1],
      counts[0],
      p.frequency,
      p.stroke,
      t.force,
      ...a.mech.stance.contact,
      a.stats.foodNL,
      a.stats.waterNL,
    ]
    assert.ok(a.alive && sample.every(Number.isFinite) && Number.isFinite(a.thermal.water + a.e))
    if (p.stroke > 0.25) {
      lastStroke = ms
      if (support > 0.5) contactsOff++
      else if (mode !== 'tether' && t.air.total > 0 && touchAfterAir !== null && t.air.airborne) resumed ??= ms
    }
    if (mode === 'tether' && frame >= 200 && p.stroke <= 0.25) firstQuietAfter ??= ms
    if (mode !== 'tether' && t.air.total > bouts.length) {
      bouts.push({ confirmedMS: ms, start: t.air.first, peakZ: a.z, support: t.air.meanSupport })
    }
    if (bouts.length && support > 0.5) touchAfterAir ??= ms
    if (bouts.length && t.air.airborne) bouts.at(-1).peakZ = Math.max(bouts.at(-1).peakZ, a.z)
    if (frame >= 100 && frame < 200) {
      positive += t.force
      measured++
    }
    const v = {
      upper: mean(g.upper),
      drive: mean(f.drive),
      moon: mean(f.moon),
      force: t.force,
      velocity: a.vz,
      stroke: p.stroke,
      z: a.z,
      frequency: p.frequency,
      jump: mean(f.jump),
      relay: mean(q.relay),
    }
    for (const [k, x] of Object.entries(v)) {
      peak[k] = Math.max(peak[k] ?? 0, x)
      if (x > 1e-6) at[k] ??= ms
    }
    h.update(JSON.stringify(sample))
    cns.update(JSON.stringify([array(g.upper), array(f.drive), array(f.boost), array(f.ifm)]))
    motor.update(JSON.stringify([array(f.power.spikes), array(f.steerMN), array(f.jump)]))
    phys.update(
      JSON.stringify([
        a.x,
        a.y,
        a.z,
        a.yaw,
        p.stroke,
        p.frequency,
        p.left,
        p.right,
        t.force,
        t.moment,
        a.stats.foodNL,
        a.stats.waterNL,
      ]),
    )
    if ((frame >= 18 && frame < 32) || frame % 25 === 24 || frame === ticks - 1)
      points.push(sample.map((v) => +v.toFixed(6)))
  }
  const hz = dlmSpikes.reduce((v, k, j) => v + k * dlm[j], 0) / 10
  const result = {
    config,
    scene,
    ticks,
    injected,
    peak,
    at,
    spikeCount,
    shared,
    lastStroke,
    firstQuietAfter,
    stopped:
      mode === 'tether' && fixture === 'landing'
        ? lastStroke !== null && lastStroke >= 1900 && lastStroke < 3000
        : null,
    groundedStrokeMS: contactsOff * 10,
    powerSpikes1to2s: array(dlmSpikes),
    meanDLMHz: hz,
    meanDVMHz: dlmSpikes.reduce((v, k, j) => v + k * (1 - dlm[j]), 0) / 14,
    force1to2s: positive / measured,
    confirmedFlights: t.air.total,
    bouts,
    firstGroundAfterFlightMS: touchAfterAir,
    resumedMS: resumed,
    actualAirMS: t.air.air * 10,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    bodyWater: a.thermal.water,
    energy: a.e,
    digest: h.digest('hex'),
    muscle: motor.digest('hex'),
    physical: phys.digest('hex'),
    neural: cns.digest('hex'),
    points,
  }
  console.log(
    mode,
    JSON.stringify(config),
    result.peak.stroke.toFixed(3),
    result.meanDLMHz.toFixed(2),
    result.lastStroke,
    result.confirmedFlights,
    result.foodNL.toFixed(2),
    result.physical.slice(0, 8),
  )
  return result
}
const experiments =
  mode === 'tether'
    ? {
        rest: { amplitude: 0 },
        normal: {},
        ground: { fixture: 'ground' },
        free: { fixture: 'free' },
        withoutMoon: { cut: { moon: true } },
        noLegInput: { cut: { legTouch: true, bristle: true } },
        noUpper: { cut: { AN19B001: true } },
        noRelay: { cut: { powerRelay: true } },
        noDirect: { cut: { raiseToPower: true } },
        noFeedback: { cut: { wingCS: true } },
        noMotor: { cut: { ifm: true } },
        noDNa10: { cut: { DNa10: true } },
        low: { amplitude: 0.2 },
        medium: { amplitude: 0.5 },
        legacy: { legacy: true },
        reconnected: {},
      }
    : mode === 'pulse'
      ? {
          normal: {},
          quiet: { amplitude: 0 },
          withoutMoon: { cut: { moon: true } },
          noUpper: { cut: { AN19B001: true } },
          noRelay: { cut: { powerRelay: true } },
          noFeedback: { cut: { wingCS: true } },
          noMotor: { cut: { ifm: true } },
          legacy: { legacy: true },
          reconnected: {},
        }
      : {
          fresh: { scene: 'life', ticks: 3000 },
          open: { scene: 'open', ticks: 3000 },
          fed: { scene: 'openFed', ticks: 3000 },
          loom: { scene: 'loom', ticks: 500 },
          still: { scene: 'loomStill', ticks: 500 },
        }
for (const [name, cfg] of Object.entries(experiments)) {
  report.arms[name] = assay(cfg)
  update()
  globalThis.gc?.()
}
const A = report.arms
const all = Object.values(A)
report.checks = {
  sharedMembranes: all.every((a) => a.shared === 0),
  finiteForce: all.every((a) => Number.isFinite(a.force1to2s)),
}
if (mode !== 'free') {
  const x = A.normal
  Object.assign(report.checks, {
    applied: all.every((a) => a.injected === 10),
    movement: x.peak.stroke > 0.25 && x.peak.force > 0,
    motorDependency: A.noMotor.spikeCount === 0 && A.noMotor.peak.force === 0,
    upperDependency: x.muscle !== A.noUpper.muscle && x.physical !== A.noUpper.physical,
    relayDependency: x.muscle !== A.noRelay.muscle && x.physical !== A.noRelay.physical,
    strainDependency: x.physical !== A.noFeedback.physical,
    restore:
      x.digest === A.reconnected.digest &&
      x.physical === A.reconnected.physical &&
      x.neural === A.reconnected.neural,
    legacyIndependent: x.physical === A.legacy.physical && x.muscle === A.legacy.muscle,
  })
  if (mode === 'tether')
    report.phenotype = {
      silentRest: A.rest.peak.stroke <= 0.25,
      asynchronous: x.meanDLMHz >= 3 && x.meanDLMHz <= 12,
      verticalInhibition: A.noDNa10.force1to2s > x.force1to2s,
      maintained: A.free.lastStroke > 3000,
      contactArrest: x.stopped === true,
      moonDependency: x.stopped === true && !A.withoutMoon.stopped,
    }
  else
    report.phenotype = {
      supported: x.confirmedFlights > 0,
      insufficientWithMotorBlock: A.noMotor.confirmedFlights === 0,
    }
} else
  report.phenotype = {
    sustained: all.some((x) => x.confirmedFlights > 0),
    reflight: all.some((x) => x.confirmedFlights > 1 && x.firstGroundAfterFlightMS !== null),
  }
report.complete = true
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
update()
if (!report.allPassed) process.exitCode = 1
