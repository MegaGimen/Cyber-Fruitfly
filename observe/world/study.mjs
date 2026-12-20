// Reproducible browser-engine assays. This module is never imported in the UI.
import assert from 'node:assert/strict'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { loadRuntime, createPhysical } from './node.mjs'
import { protocols, durations, pilotSeeds, heldOut } from './protocols.mjs'
import { BodyLog } from './log.mjs'
import { supportThreshold } from './flights.mjs'
import { scenes } from '../catalog.mjs'

const { round, min, max, abs, hypot, cos, sin } = Math
const fixed = (key, v) => (typeof v === 'number' ? +v.toFixed(6) : v)
const reduce = (x) => JSON.parse(JSON.stringify(x, fixed))
const median = (a) => {
  if (!a.length) return null
  a.sort((x, y) => x - y)
  return 0.5 * (a[(a.length - 1) >> 1] + a[a.length >> 1])
}
// Keep the published 0.4 protocol fixed. The water studies have their own
// duration and paired controls, verified against raw runs by check-water.mjs.
assert.equal(durations.length, 20)
assert.deepEqual(scenes.flatMap((s,i)=>s.water ? [i] : []), [20,21,22,23,24])
assert.deepEqual(scenes.flatMap((s,i)=>s.clock||s.regional ? [i] : []), [25,26,27,28,29])
assert.equal(scenes.length, durations.length + 10)
assert.equal(new Set(protocols.map((p) => p.trial)).size, protocols.length)
const base = fileURLToPath(new URL('../../results/world/', import.meta.url))
function initStats() {
  return {
    flights: [],
    minUp: 1,
    maxHeight: 0,
    nonUpright: 0,
    longest: 0,
    negative: 0,
    wallFrames: 0,
    wingPenetration: 0,
    contacts: 0,
    tasted: 0,
    brushing: 0,
    standing: 0,
    preflightStartle: 0,
    firstMotion: null,
    facing: 0,
    headings: 0,
    wingHz: [],
    sweepSpeed: [],
    peakSweepGain: 1,
    peakSweepVelocity: 0,
    peakHz: 0,
    maxV: 0,
    ingested: 0,
    firstTaste: null,
    firstIntake: null,
    lastIntake: null,
    depleted: null,
    firstSpread: null,
    firstBrush: null,
    signals: { oa: 0, upper: 0, lower: 0, startle: 0, brake: 0, wings: 0, launch: 0, protraction: 0 },
    peakTurn: 0,
    sumAirC: 0,
    above28: 0,
    thermalPeak: 0,
    pulse: 0,
    sensory: 0,
    motor: 0,
    transmissions: 0,
    net: { leg: 0, ifm: 0, mn9: 0 },
    fluid: [0, 0, 0],
    traction: {
      firstPressure: null,
      firstForce: null,
      firstInversion: null,
      lastInversion: null,
      upright: null,
      peakCurrent: 0,
      peakFraction: 0,
      recruitedTicks: 0,
      pressuredTicks: 0,
      hindLoadTicks: 0,
    },
    upright: 0,
  }
}
function measure(w, a, s, k) {
  const p = a.physical,
    b = a.brain,
    c = b.environment.flight,
    m = a.body
  assert.ok(Number.isFinite(p.up) && p.pose.every(Number.isFinite))
  assert.ok(a.e >= 0 && a.thermal.water >= 0 && a.thermal.water <= 1)
  if (a.grip?.drive) {
    const h = s.traction
    if (max(...p.dorsal) > 0) {
      h.firstPressure ??= k
      h.pressuredTicks++
    }
    if (a.grip.fraction > 0) {
      h.firstForce ??= k
      h.recruitedTicks++
    }
    if (p.up < 0) {
      h.firstInversion ??= k
      h.lastInversion = k
      h.upright = null
    }
    if (p.pads[4] && p.pads[5] && p.up < 0) h.hindLoadTicks++
    s.upright = p.up > 0.78 && p.support ? s.upright + 1 : 0
    if (h.lastInversion && s.upright >= 8) h.upright ??= k - 7
    h.peakCurrent = max(h.peakCurrent, a.grip.force)
    h.peakFraction = max(h.peakFraction, a.grip.fraction)
  }
  s.minUp = min(s.minUp, p.up)
  s.maxHeight = max(s.maxHeight, a.z)
  s.nonUpright += +(p.up < 0)
  s.negative = p.up < 0 ? s.negative + 1 : 0
  s.longest = max(s.longest, s.negative)
  s.wallFrames += +(p.rim > 0)
  s.wingPenetration = max(s.wingPenetration, p.wingDepth)
  s.contacts += +(p.meet.size > 0)
  s.brushing += +(max(...a.care.contact) > 0.1)
  s.standing += +(!p.airborne && p.support && p.travel < 1)
  s.maxV = max(s.maxV, p.travel)
  if (p.mouth) {
    s.tasted++
    s.firstTaste ??= k
  }
  if (a.brain.mouth.open > 0.05) s.firstSpread ??= k
  if (w.food.length && !w.rig.heldFood && w.food.every((f) => f.amount <= 0)) s.depleted ??= k
  if (a.intake > 0) {
    s.firstIntake ??= k
    s.lastIntake = k
    s.ingested += a.intake * 0.01
  }
  if (s.brushing) s.firstBrush ??= k
  if (m.stroke > 0.7) {
    s.wingHz.push(m.frequency)
    s.sweepSpeed.push(0.5 * (p.sweepSpeed[0] + p.sweepSpeed[1]))
  }
  s.peakSweepGain = max(s.peakSweepGain, p.sweepGain)
  s.peakSweepVelocity = max(s.peakSweepVelocity, ...p.sweepSpeed)
  s.peakHz = max(s.peakHz, m.frequency)
  if (m.stroke > 0.1) s.firstMotion ??= k
  if (!s.firstMotion) s.preflightStartle = max(s.preflightStartle, b.wings.startle)
  const f = s.signals
  f.oa = max(f.oa, c.oa)
  f.upper = max(f.upper, c.wingSignal)
  f.lower = max(f.lower, c.legSignal)
  f.startle = max(f.startle, b.wings.startle)
  f.brake = max(f.brake, b.wings.arrest)
  f.wings = max(f.wings, m.stroke)
  f.launch = max(f.launch, c.output)
  f.protraction = max(f.protraction, ...a.hinge.reach)
  s.peakTurn = max(s.peakTurn, abs(b.environment.turn))
  s.sumAirC += a.thermal.air
  s.above28 += +(a.thermal.air > 28)
  s.thermalPeak = max(s.thermalPeak, b.environment.thermal.salience)
  for (let i = 0; i < 3; i++) s.fluid[i] += p.airForce[i]
  if (w.lure) {
    const x = w.lure.x - a.x,
      y = w.lure.y - a.y
    s.facing += +(x * cos(a.yaw) + y * sin(a.yaw) > hypot(x, y) * 0.8660254)
    s.headings++
  }
  if (a.cord) {
    const core = a.cord.core
    s.sensory += core.afferents
    s.motor += core.efferent
    s.transmissions += core.visited
    s.pulse += core.fired
    s.net.leg += a.cord.energy
    s.net.ifm += abs(a.cord.ifm)
    s.net.mn9 += abs(a.cord.mn)
  }
  const flights = p.flights
  if (flights.total > s.flights.length) {
    s.flights.push({
      start: flights.first,
      confirmed: k,
      upwardMicroN: flights.meanSupport,
      air: flights.clear - 1,
      peak: flights.displacement,
      last: k,
    })
  }
  if (flights.airborne) {
    const event = s.flights.at(-1)
    event.peak = max(event.peak, flights.displacement)
    event.air++
    event.last = k
  }
}
function summary(s, a, steps, hasFood, gradient) {
  const p = a.physical
  assert.equal(s.flights.length, p.flights.total)
  assert.equal(
    s.flights.reduce((n, x) => n + x.air, 0),
    p.flights.air,
  )
  assert.ok(abs(s.ingested - a.foodIntake) < 1e-8)
  return {
    flights: s.flights,
    takeoffs: p.flights.total,
    airTicks: p.flights.air,
    unsupportedOnly: p.flights.unconfirmed + +p.flights.candidate,
    jumpPulses: a.tdt ? [...a.tdt.spikes] : null,
    heightMm: s.maxHeight,
    minUprightCos: s.minUp,
    invertedTicks: s.nonUpright,
    ...(a.grip?.drive ? { traction: s.traction } : {}),
    longestInversion: s.longest,
    endUprightCos: p.up,
    rimTicks: s.wallFrames,
    wingContactSamples: p.wingHits,
    maxWingIndentMm: s.wingPenetration,
    contactTicks: s.contacts,
    brushTicks: s.brushing,
    firstBrush: s.firstBrush,
    dust: a.dust,
    stationary: s.standing,
    maxSpeed: s.maxV,
    targetFrontalFraction: s.headings ? s.facing / s.headings : null,
    peakHz: s.peakHz,
    strongWingTicks: s.wingHz.length,
    medianHz: median(s.wingHz),
    medianSweepRadPerSec: median(s.sweepSpeed),
    peakMeanSweepRadPerSec: s.peakSweepVelocity,
    peakSweepGain: s.peakSweepGain,
    meanFluidMicroN: s.fluid.map((x) => x / steps),
    tasteTicks: s.tasted,
    firstLipContact: s.firstTaste,
    firstIngestion: s.firstIntake,
    ...(hasFood
      ? {
          lastIngestion: s.lastIntake,
          foodDepleted: s.depleted,
          firstSpread: s.firstSpread,
          oralBolus: a.digest.volume,
          gulps: a.digest.sips,
        }
      : {}),
    intake: a.foodIntake,
    crop: a.digest.crop,
    energy: a.e,
    water: a.thermal.water,
    thoraxC: a.thermal.thorax,
    ambientC: a.thermal.air,
    peakTemperatureTurn: s.peakTurn,
    ...(gradient
      ? { meanExposureC: s.sumAirC / steps, above28Fraction: s.above28 / steps, thermalPeak: s.thermalPeak }
      : {}),
    preflightStartle: s.preflightStartle,
    peaks: s.signals,
    endMm: [a.x, a.y, p.thZ],
    plasticSynapses: a.brain.memory?.changed || 0,
    cns: a.cord
      ? {
          spikes: s.pulse,
          sensory: s.sensory,
          motor: s.motor,
          wingSpikes: a.cord.wingSpikes,
          jumpSpikes: a.cord.jumpSpikes,
          gfcSpikes: a.cord.gfcSpikes,
          active: a.cord.core.distinct,
          transmitted: s.transmissions,
          poolResponseIntegral: s.net,
        }
      : null,
  }
}

export function trial(engine, test, callback = null, { subframes = true, customize, setup } = {}) {
  const { bodyOnly, scene, steps, seed, env, cut, repeat, groundSteps, wingSteps } = test
  const runtime = bodyOnly ? { ...engine, graph: null } : engine
  if (!bodyOnly) assert.ok(engine.graph)
  const w = createPhysical(runtime, scene, seed, {
    customize,
    frontAdapt: test.frontAdapt,
    habitat: test.habitat,
    prelimit: test.prelimit,
    env,
    cut,
    initialEnergy: test.initialEnergy,
    portion: test.portion,
    // Older archived conditions did not have load recruitment.
    grip: test.grip ?? false,
    tdt: test.tdt,
    groundSteps,
    wingSteps,
    trace: (!!callback && subframes) || !!test.history,
  })
  try {
    setup?.(w)
    const history = test.history ? new BodyLog(w) : null
    const stats = w.flies.map(initStats)
    const digest = createHash('sha256')
    const stimulus = []
    if (scenes[scene].shadow) stimulus.push(round(100 * scenes[scene].shadow.time))
    for (let k = 1; k <= steps; k++) {
      if (repeat && k > 56 && (k - 56) % 300 === 0) {
        const a = w.flies[0]
        w.loom(a.x + 2 * cos(a.yaw), a.y + 2 * sin(a.yaw))
        stimulus.push(k)
      }
      if (history) history.advance()
      else w.step()
      for (const [i, a] of w.flies.entries()) {
        measure(w, a, stats[i], k)
        digest.update(Float32Array.from(a.physical.pose))
      }
      callback?.(w, k)
    }
    if (history) {
      const last = history.detail(0)
      assert.equal(history.end, steps)
      assert.equal(history.first, steps - 6000)
      assert.equal(history.fineStart, steps - 600)
      history.seek(0)
      assert.equal(history.tick, history.first)
      history.seek(history.fineStart)
      history.fine(1)
      assert.equal(history.part, 1)
      assert.ok(history.sample(0, true).flies[0].qpos.every(Number.isFinite))
      history.seek(history.end - 1)
      history.advance()
      assert.deepEqual(history.detail(0), last)
    }
    return reduce({
      ...test,
      stimulus,
      substeps: w.rig.count,
      poseDigest: digest.digest('hex'),
      environment: w.rig.env,
      airDensity: w.rig.air.rho,
      viscosity: w.rig.air.mu,
      animals: w.flies.map((a, j) => summary(stats[j], a, steps, w.food.length > 0, w.rig.env.gradient)),
      counts: w.count,
      remaining: w.food.map((f) => f.amount),
      walls: w.stats,
    })
  } finally {
    w.rig.dispose()
  }
}

function score(results, protocolsForMode) {
  const pulseModel = protocolsForMode[0].tdt === true
  function by(key) {
    const r = results.find((v) => v.trial === key)
    assert.ok(r, 'Missing trial ' + key)
    return r.animals[0]
  }
  assert.equal(results.length, protocolsForMode.length)
  for (const [j, r] of results.entries()) {
    const p = protocolsForMode[j]
    for (const k of [
      'trial',
      'steps',
      'scene',
      'seed',
      'cut',
      'bodyOnly',
      'repeat',
      'initialEnergy',
      'portion',
      'grip',
      'frontAdapt',
      'tdt',
      'wingSteps',
      'groundSteps',
    ])
      assert.equal(r[k], p[k])
    assert.deepEqual(r.env, p.env)
    for (const a of r.animals) {
      assert.ok(a.minUprightCos >= -1.00001 && a.minUprightCos <= 1)
      assert.ok(a.endMm.every(Number.isFinite))
      assert.ok(a.peakSweepGain >= 1 && a.peakSweepGain <= 1.22)
      assert.ok(a.peakMeanSweepRadPerSec >= 0)
      if (a.medianSweepRadPerSec !== null)
        assert.ok(a.medianSweepRadPerSec >= 0 && a.medianSweepRadPerSec <= a.peakMeanSweepRadPerSec)
      if (r.cut === 'sweep') assert.equal(a.peakSweepGain, 1)
      if (a.cns) assert.ok(a.cns.spikes >= a.cns.sensory + a.cns.motor)
      assert.equal(a.flights.length, a.takeoffs)
      for (const f of a.flights) {
        assert.ok(f.peak >= 0.75 && f.air >= 5 && f.start <= f.confirmed)
        assert.ok(f.upwardMicroN >= supportThreshold)
      }
      if (a.firstIngestion != null) {
        assert.ok(a.firstLipContact !== null)
        assert.ok(a.firstIngestion >= a.firstLipContact)
        assert.ok(a.lastIngestion >= a.firstIngestion)
      }
      if (r.cut !== 'oldOral' && a.firstSpread != null)
        assert.ok(a.firstLipContact != null && a.firstSpread >= a.firstLipContact)
      if (r.tdt) assert.ok(a.jumpPulses.length === 2)
      if (r.grip === 'feedback') {
        const z = a.traction
        assert.ok(z && z.peakCurrent >= 0 && z.peakCurrent <= 1 && z.peakFraction >= 0 && z.peakFraction <= 1)
        if (z.firstForce != null) assert.ok(z.firstPressure != null && z.firstPressure < z.firstForce)
        if (z.upright !== null) assert.ok(z.lastInversion !== null && z.upright > z.lastInversion)
        assert.equal(!!z.firstInversion, !!a.invertedTicks)
      }
    }
    assert.equal(
      r.counts.takeoffs,
      r.animals.reduce((n, a) => n + a.takeoffs, 0),
    )
  }
  const long = by('long-blank')
  assert.ok(
    long.takeoffs >= 3 && long.flights.some((f) => f.start > 3000),
    'Check whether activity ceases after initial exploration',
  )
  const free = results.filter((v) => v.trial.startsWith('free-'))
  for (const r of free) {
    assert.deepEqual(r.stimulus, [])
    // A self-generated expansion can drive visual neurons *in flight*.
    // Require no startle before motor onset, no external stimulus at all
    // and no threshold escape event, including in the later bouts.
    assert.equal(r.animals[0].preflightStartle, 0)
    assert.equal(r.counts.escapes, 0)
  }
  assert.ok(by('scene-4').takeoffs >= 2)
  assert.ok(by('scene-15').takeoffs >= 2)
  assert.equal(by('initiation-4').takeoffs, 0)
  assert.ok(by('repeat-shadow').takeoffs >= 2)
  assert.equal(by('noAir-4').takeoffs, 0)
  assert.equal(by('ifm-15').takeoffs, 0)
  assert.notEqual(by('scene-4').cns.motor, 0)
  assert.equal(by('recurrent-15').cns.motor, 0)
  const digest = (key) => results.find((r) => r.trial === key).poseDigest
  assert.equal(
    digest('body-only'),
    digest('cordOut-4'),
    'Isolating the additional output should recover the local-model trajectory',
  )
  assert.notEqual(digest('body-only'), digest('scene-4'), 'Full-network spikes should affect joint motion')
  assert.ok(by('scene-4').cns.active > 0 && by('scene-4').cns.active < 165122)
  assert.equal(by('smell-1').intake, 0)
  assert.ok(by('scene-12').intake > 0 && by('scene-1').energy > by('scene-12').energy)
  assert.ok(results.find((t) => t.trial === 'scene-3').counts.displays > 0)
  assert.equal(results.find((t) => t.trial === 'song-3').counts.displays, 0)
  assert.ok(by('scene-14').plasticSynapses > 0)
  assert.equal(by('MN9-1').intake, 0)
  assert.equal(by('MN11-1').intake, 0)
  assert.equal(by('labellarTouch-1').intake, 0)
  assert.equal(by('labellarTouch-1').firstSpread, null)
  for (const r of results.filter((t) => t.portion !== undefined)) {
    const a = r.animals[0]
    assert.ok(abs(r.portion - r.remaining[0] - a.intake - a.oralBolus) < 0.000004)
  }
  assert.ok(by('scene-1').intake > 0)
  assert.ok(by('scene-19').brushTicks > 0)
  assert.equal(by('groom-19').brushTicks, 0)
  assert.equal(by('thermo-16').peakTemperatureTurn, 0)
  assert.equal(by('heatBridge-16').peakTemperatureTurn, 0)
  assert.ok(by('scene-16').endMm[1] < 0 && by('different-gradient').endMm[1] > 0)
  assert.ok(by('t-29.1').medianHz > by('t-23.8').medianHz)
  assert.equal(digest('fixed-temperature-25'), digest('t-25'))
  assert.equal(by('thin-cold-noAir').takeoffs, 0)
  for (const [name, unmodulated] of [
    ['t-18', 'fixed-temperature-18'],
    ['p-85', 'fixed-pressure-85'],
  ]) {
    assert.ok(by(name).peakSweepGain > 1)
    if (!pulseModel) {
      assert.ok(by(name).takeoffs > by(unmodulated).takeoffs)
    } else {
      // The former binary prediction fails on the stronger TDT body.
      // Preserve both departures, and check the *measured* physical effect
      // of the added sweep at matched launch and stimulus counts.
      const intact = by(name),
        fixed = by(unmodulated)
      assert.ok(fixed.takeoffs > 0)
      assert.equal(intact.takeoffs, fixed.takeoffs)
      assert.deepEqual(intact.jumpPulses, fixed.jumpPulses)
      assert.ok(intact.airTicks > 1.5 * fixed.airTicks && intact.heightMm > fixed.heightMm)
      assert.ok(intact.flights[0].upwardMicroN > fixed.flights[0].upwardMicroN)
      console.log(name, 'TDT also lifts without compensation, air ticks', intact.airTicks, fixed.airTicks)
    }
    assert.ok(by(unmodulated).strongWingTicks > 0)
  }
  if (pulseModel) {
    const a = by('scene-4')
    assert.ok(a.jumpPulses.every((n) => n >= 2))
    assert.ok(a.cns.wingSpikes > 0 && a.cns.jumpSpikes > 0)
    assert.ok(a.invertedTicks === 0 && !a.unsupportedOnly)
    assert.deepEqual(by('TTMn-4').jumpPulses, [0, 0])
    assert.notEqual(digest('tdtCord-4'), digest('scene-4'))
  }
  const thermalTests = (prefix) => results.filter((r) => r.trial.startsWith(prefix + '-'))
  const takingOff = (prefix) => thermalTests(prefix).filter((r) => r.animals[0].takeoffs).length
  for (const prefix of [
    'cool-shadow',
    'mild-shadow',
    'thin-shadow',
    'room-free',
    'cool-free',
    'cool-drive',
  ]) {
    const group = thermalTests(prefix)
    assert.equal(group.length, 4)
    for (const t of group) assert.deepEqual(t.stimulus, t.scene === 15 ? [55] : [])
  }
  assert.ok(takingOff('cool-shadow') >= 3 && takingOff('thin-shadow') >= 3)
  assert.ok(takingOff('cool-free') < takingOff('room-free'))
  assert.ok(takingOff('cool-free') < takingOff('cool-drive'))
  for (const sample of [pilotSeeds, heldOut]) {
    const data = free.filter((v) => sample.includes(v.seed))
    assert.equal(data.length, 6)
    const shared = data.filter((v) => v.animals[0].takeoffs >= 2)
    assert.ok(shared.length >= 4, 'Expected repeated flight in at least four of six distinct blank trials')
    console.log('Repeated lift in blank trials', shared.length, '/', data.length)
  }
  assert.ok(by('OA-15').takeoffs > 0)
  for (const k of [6, 8]) {
    const r = results.find((v) => v.trial === 'scene-' + k)
    assert.ok(
      r.walls.every((q) => q.over >= 1),
      'Expected at least one crossing above each panel',
    )
    assert.ok(r.animals[0].intake > 0 && r.animals[0].invertedTicks === 0)
    assert.ok(r.animals[0].firstLipContact <= r.animals[0].firstIngestion)
  }
  const alternate = results.filter((v) => v.trial.startsWith('clear-'))
  assert.equal(alternate.length, 8)
  const viaTop = alternate.filter((v) => v.walls.every((q) => q.over > 0)).length
  assert.ok(viaTop >= 6 && alternate.every((v) => v.animals[0].invertedTicks === 0))
  console.log('Additional early crossings', viaTop, '/', alternate.length)
  const standard = results.find((v) => v.trial === 'scene-15')
  const finer = results.find((v) => v.trial === 'denser-steps')
  const coarser = results.find((v) => v.trial === 'coarser-steps')
  assert.ok(finer.substeps / finer.steps > standard.substeps / standard.steps)
  assert.ok(coarser.substeps < finer.substeps)
  assert.ok(finer.substeps >= 120 * finer.steps && coarser.substeps >= 40 * coarser.steps)

  const unloaded = results.find((v) => v.trial === 'unloaded-control')
  const loaded = results.find((v) => v.trial === 'free-' + unloaded.seed)
  if (!pulseModel) assert.ok(unloaded.counts.escapes > 0)
  else {
    // Preserve the original false alarm in the original mechanical model.
    // The faster body changes the exposure to the wall; this comparison
    // is an independent test of the continuous startle response.
    assert.equal(unloaded.counts.escapes, 0)
    assert.ok(unloaded.animals[0].peaks.startle > 1.2 * loaded.animals[0].peaks.startle)
    assert.notEqual(unloaded.poseDigest, loaded.poseDigest)
    assert.ok(results.find((v) => v.trial === 'scene-15').counts.escapes > 0)
  }
  if (pulseModel) {
    const a = by('oldOral-1')
    assert.ok(a.tasteTicks > 0)
    return {
      trial: 'oldOral-1',
      prediction: 'The previous mouth model contacts liquid but swallows none.',
      contactSamples: a.tasteTicks,
      intake: a.intake,
      sips: a.gulps,
      replicated: a.tasteTicks > 0 && a.intake === 0,
    }
  }
}

// The original zero-intake test remains strict, including on new data.
// A separate experiment scores its transfer to a changed sensory history
// and records failures for comparison with the matched oral preparations.
export function check(results, protocolsForMode = protocols) {
  const forecast = score(results, protocolsForMode)
  if (forecast) assert.ok(forecast.replicated, JSON.stringify(forecast))
  return forecast
}

async function command() {
  const tdt = process.argv.includes('--tdt')
  const basic = process.argv.includes('--basic')
  const adaptive = process.argv.includes('--adapt')
  assert.ok(!adaptive || (tdt && !basic), 'Use --adapt with --tdt and load feedback')
  const compare = process.argv.includes('--compare')
  assert.ok(!compare || adaptive, 'Transfer comparison requires both visual models')
  const args = process.argv.slice(2).filter((x) => !['--tdt', '--basic', '--adapt', '--compare'].includes(x))
  const cases = tdt ? protocols.map((t) => ({ ...t, tdt: true })) : protocols.slice()
  if (tdt)
    for (const cut of ['tdtWing', 'tdtFoot', 'tdtRelay', 'tdtStance', 'tdtCord', 'tdtReturn', 'TTMn'])
      cases.push({ trial: cut + '-4', scene: 4, seed: 495, steps: 1200, cut, tdt: true })
  if (!basic) for (let j = 0; j < cases.length; j++) cases[j] = { ...cases[j], grip: 'feedback' }
  if (adaptive) for (const spec of cases) spec.frontAdapt = true
  if (args.includes('--list')) {
    console.log(cases.map((t) => t.trial).join(' '))
    return
  }
  const cache = resolve(process.env.TRIAL_DIR || base)
  const file = resolve(
    base,
    basic ? 'baseline' : '.',
    adaptive ? 'contrast-primary.json' : tdt ? 'twitch.json' : 'trials.json',
  )
  async function evaluate(out) {
    if (!compare) return check(out, cases)
    const original = JSON.parse(await readFile(resolve(base, 'twitch.json')))
    const sourceCases = cases.map((t) => {
      const v = { ...t }
      delete v.frontAdapt
      return v
    })
    const result = {
      source: check(original, sourceCases),
      changed: score(out, cases),
    }
    const report = resolve(base, 'oral-transfer.json')
    console.log(
      'Transfer of the old mouth prediction:',
      result.changed.replicated ? 'replicated' : 'FAILED',
      result.changed,
    )
    if (args.includes('--check')) assert.deepEqual(result, JSON.parse(await readFile(report)))
    else await writeFile(report, JSON.stringify(result, null, 2) + '\n')
  }
  if (args.includes('--check') || args.includes('--collect')) {
    const out = args.includes('--collect')
      ? await Promise.all(
          cases.map(async (p) => JSON.parse(await readFile(resolve(cache, p.trial + '.json')))),
        )
      : JSON.parse(await readFile(file))
    await evaluate(out)
    if (args.includes('--collect')) await writeFile(file, JSON.stringify(out, null, 2) + '\n')
    return
  }
  const selected = args.length ? args.map((k) => cases.find((x) => x.trial === k)) : cases
  assert.ok(selected.length && selected.every(Boolean), 'Invalid trial name')
  const engine = await loadRuntime(selected.some((t) => !t.bodyOnly))
  if (args.length) await mkdir(cache, { recursive: true })
  const results = []
  for (const test of selected) {
    const t = performance.now()
    const result = trial(engine, test)
    const a = result.animals[0]
    console.log(
      test.trial,
      round(performance.now() - t) + 'ms',
      'takeoffs',
      a.takeoffs,
      'air',
      a.airTicks,
      'inverted',
      a.invertedTicks,
      'height',
      a.heightMm,
      'ingested',
      a.intake,
    )
    results.push(result)
    if (args.length)
      await writeFile(resolve(cache, test.trial + '.json'), JSON.stringify(result, null, 2) + '\n')
  }
  if (!args.length) {
    await evaluate(results)
    await writeFile(file, JSON.stringify(results, null, 2) + '\n')
  }
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) await command()
