// The externally applied current is used only on an isolated leg model.
// Every free animal receives only its own sensory and internal state.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { Legs } from '../motor/legs.mjs'
import net from '../thirst_circuit/stride.json' with { type: 'json' }
import { strideTonic, strideRefHz } from '../thirst_circuit/stride.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { setup } from '../unified/scenes.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const { max, min, hypot, abs, PI } = Math
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const arg = process.argv.indexOf('--out')
const output = arg >= 0 && process.argv[arg + 1]
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'audit', 'unified'),
  upstream: Object.keys(net.sources).length,
  edges: net.edges.length,
  contacts: net.edges.reduce((s, [, , n]) => s + n, 0),
  tonic: strideTonic,
  referenceHz: strideRefHz,
  columns: 'ms x y yaw DNg100_L DNg100_R DNb08_L1 L2 R1 R2 preCurrentL preCurrentR path_mm water_nL food_nL',
  calibration: [],
  arms: {},
  checks: {},
  complete: false,
}
const { calibration, arms, checks } = report
function save() {
  if (output) {
    writeFileSync(output + '.part', JSON.stringify(report, null, 2) + '\n')
    renameSync(output + '.part', output)
  }
}
// Isolated measurement, with the original rate solver as an independent control.
for (const input of [0, 250, 300, 350, 400, 450, 500]) {
  const l = new Legs()
  const steps = new Float64Array(6),
    prev = new Float64Array(6)
  let rate = 0,
    velocity = 0
  l.central = function (_, cut) {
    Legs.prototype.central.call(this, input, cut)
  }
  for (let t = 0; t < 350; t++) {
    l.update(0.5, 0, 0, 1)
    if (t >= 150) {
      for (let j = 0; j < 6; j++) {
        if (l.recruit[j] > 0.1 && l.phase[j] - prev[j] < -PI) steps[j] += 0.5
        velocity += l.impulse[j] / 1200
      }
      rate += (l.state[0] + l.state[1]) / 400
    }
    prev.set(l.phase)
  }
  calibration.push({ input, oscillationHz: [...steps], rate, velocity })
}
const nominal = calibration.find((r) => r.input === strideTonic)
checks.tonic = !!nominal && nominal.oscillationHz.every((v) => v >= 7 && v <= 15)
console.log('[isolated]', JSON.stringify(calibration))
function run(key, cut, scene = 'openFed') {
  const cfg = scene === 'openFed' ? setup(scene) : prepare(scene)
  const w = new CandidateRoom(cfg, { cut: { flight: true, ...cut } }),
    a = w.flies[0],
    b = a.brain,
    l = b.legs
  const t = a.thirstCandidate,
    c = t.circuit
  const body = createHash('sha256'),
    motor = createHash('sha256'),
    samples = []
  const peaks = new Float64Array(24),
    currents = new Float64Array(24),
    peakImpulse = new Float64Array(6)
  let mismatch = 0,
    path = 0,
    peakHeight = 0,
    meanRate = 0,
    poisons = 0,
    challenges = 0
  const old = l.update
  l.update = function (u, ...args) {
    if (key === 'scalar') {
      u = poisons++ % 2 ? 0 : 1
    }
    if (key === 'oldState') {
      // Poison only the historical scalar just before the leg update.
      b.advance = poisons++ % 2 ? 0 : 1
    }
    return old(u, ...args)
  }
  if (key === 'positive') {
    const central = l.central
    l.central = function (...args) {
      // Independent control. Do not include this perturbation in the hash.
      t.strideNet.current[0] = 0
      challenges++
      return central(...args)
    }
  }
  for (let i = 0; i < 150; i++) {
    const x = a.x,
      y = a.y
    w.step()
    path += hypot(a.x - x, a.y - y)
    peakHeight = max(peakHeight, a.z)
    assert.ok(l.state.every(Number.isFinite) && Number.isFinite(path))
    for (let j = 0; j < 2; j++) {
      const k = c.dng100Idx[j]
      const expected = min(1, max(0, l.state[j] / strideRefHz))
      if (c.v[k] !== expected || b.environment.speed[j] !== expected) mismatch++
    }
    for (const [j, k] of net.touch) if (l.touchIN[j] !== min(1, max(0, l.state[k] / strideRefHz))) mismatch++
    for (let j = 0; j < 24; j++) {
      peaks[j] = max(peaks[j], l.state[j])
      currents[j] = max(currents[j], abs(t.strideNet.current[j]))
    }
    for (let j = 0; j < 6; j++) peakImpulse[j] = max(peakImpulse[j], abs(l.impulse[j]))
    meanRate += (l.state[0] + l.state[1]) / 300
    motor.update(Buffer.from(l.mn.buffer, l.mn.byteOffset, l.mn.byteLength))
    body.update(JSON.stringify([a.x, a.y, a.z, a.yaw, ...l.impulse, a.stats.waterNL, a.stats.foodNL]))
    if (i % 5 === 0)
      samples.push([
        w.ms,
        a.x,
        a.y,
        a.yaw,
        l.state[0],
        l.state[1],
        ...l.alt,
        t.strideNet.current[0],
        t.strideNet.current[1],
        path,
        a.stats.waterNL,
        a.stats.foodNL,
      ])
  }
  const r = {
    scene,
    cut,
    path,
    peakHeight,
    meanRate,
    poisons,
    challenges,
    peaks: [...peaks],
    peakImpulse: [...peakImpulse],
    currents: [...currents],
    mismatch,
    body: body.digest('hex'),
    motor: motor.digest('hex'),
    samples,
  }
  console.log(
    '[stride]',
    key,
    path.toFixed(3),
    r.peaks[0].toFixed(3),
    r.peaks[1].toFixed(3),
    r.body.slice(0, 10),
    mismatch,
    a.stats.waterNL,
    a.stats.foodNL,
  )
  return r
}
const protocol = {
  free: [{}],
  scalar: [{}],
  oldState: [{}],
  positive: [{}],
  left: [{ bodyIds: [net.units[0][0]] }],
  right: [{ bodyIds: [net.units[1][0]] }],
  pair: [{ bodyIds: net.units.slice(0, 2).map((r) => r[0]) }],
  type: [{ DNg100: true }],
  alt: [{ DNb08: true }],
  without: [{ strideCrossings: true }],
  noMotors: [{ legMN: true }],
  reconnected: [{}],
  liquid: [{}, 'dropSip'],
  sweet: [{}, 'dropHalf'],
}
for (const [label, args] of Object.entries(protocol)) {
  arms[label] = run(label, ...args)
  save()
  globalThis.gc?.()
}
const { free, scalar, oldState, positive, left, right, pair, type, alt, without, noMotors, reconnected } = arms
const same = (a, b) => a.motor === b.motor && a.body === b.body
const diff = (a, b) => a.motor !== b.motor && a.body !== b.body
Object.assign(checks, {
  walk: free.path > 5 && free.peakImpulse.every((x) => x > 0),
  noScalar: scalar.poisons === 150 && same(free, scalar) && oldState.poisons === 150 && same(free, oldState),
  positive: positive.challenges === 300 && diff(free, positive),
  left: left.peaks[0] === 0 && left.peaks[1] > 0 && diff(free, left),
  right: right.peaks[1] === 0 && right.peaks[0] > 0 && diff(free, right),
  reciprocal: diff(left, right),
  suppress: pair.peaks[0] === 0 && pair.peaks[1] === 0 && pair.path < 0.25 * free.path,
  byId: same(pair, type),
  alt: alt.peaks.slice(20, 24).every((v) => v === 0),
  crossing: diff(free, without),
  oneOwner: Object.values(arms).every((r) => r.mismatch === 0),
  actualLegs: noMotors.path < 1e-6 && noMotors.peakImpulse.every((v) => v === 0),
  reproducible: same(free, reconnected),
})
report.complete = true
report.allPassed = Object.values(checks).every(Boolean)
save()
console.log('[checks]', checks)
if (!report.allPassed) process.exitCode = 1
