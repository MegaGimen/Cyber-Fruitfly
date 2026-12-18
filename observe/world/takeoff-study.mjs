// A high-speed camera on the mechanical model. The monitor reads actual
// floor contacts and the centre of mass, independently of FlightRecord.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createPhysical, loadRuntime } from './node.mjs'
import { supportThreshold } from './flights.mjs'

const { min, max, abs, hypot } = Math
const pilot = [495, 8011, 40567]
const heldOut = [2207, 10151, 20143, 30059, 84101, 537895]
const basic = process.argv.includes('--basic')
const file = new URL('../../results/world/' + (basic ? 'baseline/' : '') + 'takeoff.json', import.meta.url)
const stepMs = 0.25
const tests = []
for (const seed of [...pilot, ...heldOut]) {
  for (const scene of [4, 15]) {
    for (const tdt of [false, true])
      tests.push({ seed, scene, tdt, cut: 'intact', set: pilot.includes(seed) ? 'development' : 'test' })
  }
}
for (const scene of [4, 15]) {
  for (const cut of [
    'tdtWing',
    'tdtRelay',
    'tdtFoot',
    'tdtStance',
    'tdtCord',
    'tdtReturn',
    'TTMn',
    'ifm',
    'noAir',
  ])
    tests.push({ seed: 495, scene, tdt: true, cut, set: 'control' })
}
const precision = (v) => (v === null ? null : +v.toFixed(7))
const speed = (frame) => {
  const velocity = []
  for (let i = 1; i < frame.length; i++) {
    const d = frame[i].map((v, j) => v - frame[i - 1][j])
    velocity.push((hypot(...d) * 1000) / stepMs)
  }
  return velocity.reduce((s, x) => s + x, 0) / velocity.length
}
const median = (xs) => {
  const seq = xs.slice().sort((a, b) => a - b)
  return xs.length ? 0.5 * (seq[(seq.length - 1) >> 1] + seq[seq.length >> 1]) : null
}

function measure(engine, spec) {
  const { seed, scene, tdt, cut } = spec
  const w = createPhysical(engine, scene, seed, { cut, tdt, grip: basic ? false : 'feedback' })
  const a = w.flies[0],
    solver = w.rig.solver,
    { G } = engine,
    d = solver.d,
    p = a.physical
  // All samples use the standard 0.25 ms contact clock, on both sides of
  // the change from walking to flapping step sizes. No change in forces.
  const observe = solver.contact.bind(solver)
  const history = []
  let ttm = null,
    signal = null,
    firstStroke = null,
    prepared = null
  let flips = 0,
    inversion = 0,
    worst = 0,
    minimum = 1,
    peak = 0,
    positive = 0
  const digest = createHash('sha256')
  const lift = []
  let firstJumpWindow = null,
    atTrigger = null
  solver.contact = (info) => {
    observe(info)
    // MjData's kinematic fields describe the state at the beginning of the
    // physics substep. Each sample below uses the corresponding timestamp.
    const now = 1000 * (d.time - solver.opt.timestep)
    let supported = false
    if (d.ncon) {
      const list = d.contact
      for (let i = 0; i < d.ncon; i++) {
        const c = list.get(i)
        supported ||= c.geom1 === 0 || c.geom2 === 0
        c.delete()
        if (supported) break
      }
      list.delete()
    }
    const j = 3 * G.bodyID
    const xyz = Array.from(d.subtree_com.subarray(j, j + 3), (x) => precision(x * 10))
    const up = d.xmat[9 * G.bodyID + 8]
    minimum = min(minimum, up)
    if (up < 0) {
      flips++
      inversion++
      worst = max(worst, inversion)
    } else inversion = 0
    const q = d.qpos
    if ((q[G.idx[0]] + q[G.idx[3]]) / 2 < 1.1) prepared ??= now
    if (max(...info[0].jump) > 0.05) signal ??= Math.floor(now)
    const wing = info[0].wings[Math.floor(now) % 10]
    if (0.5 * (wing[1] + wing[2]) > 0.14) firstStroke ??= Math.floor(now)
    if (a.tdt && a.tdt.spikes.some((x) => x > 0)) ttm ??= Math.floor(now)
    history.push({ now, xyz, supported })
  }
  const duration = 180
  try {
    for (let j = 0; j < duration; j++) {
      w.step()
      digest.update(Float32Array.from(p.pose))
      if (a.cord.jumpSpikes > 0) firstJumpWindow ??= j + 1
      if (ttm !== null) atTrigger ??= a.cord.jumpSpikes
      peak = max(peak, a.z)
      if (p.airForce[2] > 0) positive += p.airForce[2] * 0.01
      if (p.flights.total > lift.length)
        lift.push({ tick: p.flights.first, confirmed: j + 1, meanSupport: precision(p.flights.meanSupport) })
    }
    assert.equal(history.length, duration * 40)
    // Report inability to detect a departure explicitly. Never fill in a
    // nominal launch velocity for an animal that does not leave the ground.
    let frame = null,
      first = null
    // A TTMn block can leave a wing-driven departure. In the absence of
    // either leg marker, search from actual onset of oscillation.
    const from = ttm ?? signal ?? firstStroke
    if (from !== null)
      for (let i = 1; i + 20 < history.length; i++) {
        const h = history[i]
        if (h.now < from || h.supported || !history[i - 1].supported) continue
        if (history.slice(i, i + 20).some((r) => r.supported)) continue
        if (history[i + 8].xyz[2] <= h.xyz[2]) continue
        first = h.now
        frame = history.slice(i, i + 9).map((r, k) => {
          const sample = first + k * stepMs
          if (abs(r.now - sample) < 1e-5) return r.xyz
          // In the rare case of an internal step-size change in these 2 ms,
          // resample only this diagnostic trace on a uniform camera clock.
          const adj = history[i + k + (r.now > sample ? -1 : 1)]
          const ratio = (sample - r.now) / (adj.now - r.now)
          assert.ok(ratio >= 0 && ratio <= 1)
          return r.xyz.map((x, j) => precision(x + ratio * (adj.xyz[j] - x)))
        })
        break
      }
    return {
      ...spec,
      durationMs: duration * 10,
      inputMs: scene === 15 ? [550] : [],
      openingMs: precision(prepared),
      driveMs: precision(signal),
      pulseMs: precision(ttm),
      firstFreeMs: precision(first),
      pulseLeadMs: first !== null && ttm !== null ? precision(first - ttm) : null,
      comMm: frame,
      comSpeedMmSec: frame ? precision(speed(frame)) : null,
      bilateralPulses: a.tdt ? [...a.tdt.spikes] : null,
      network: {
        wingCS: a.cord.wingSpikes,
        gfc2: a.cord.gfcSpikes,
        ttmn: a.cord.jumpSpikes,
        ttmnThroughTriggerWindow: atTrigger,
        firstTTMnWindow: firstJumpWindow,
      },
      takeoffs: lift.length,
      confirmed: lift,
      unsupportedOnly: p.flights.unconfirmed + +p.flights.candidate,
      upwardImpulseMicroNs: precision(positive),
      peakMm: precision(peak),
      minimumCosine: precision(minimum),
      invertedMs: stepMs * flips,
      longestInversionMs: stepMs * worst,
      wingContacts: p.wingHits,
      rimTicks: p.bumps,
      escapeCount: w.count.escapes,
      digest: digest.digest('hex'),
    }
  } finally {
    w.rig.dispose()
  }
}

function check(data) {
  assert.equal(data.length, tests.length)
  for (const [j, r] of data.entries()) {
    for (const k of Object.keys(tests[j])) assert.equal(r[k], tests[j][k])
    assert.deepEqual(r.inputMs, r.scene === 15 ? [550] : [])
    if (r.takeoffs > 0) assert.ok(r.comMm, 'Missing velocity for ' + name(r))
    if (r.comMm) {
      assert.equal(r.comMm.length, 9)
      assert.ok(r.comMm.every((row) => row.length === 3 && row.every(Number.isFinite)))
      assert.ok(abs(speed(r.comMm) - r.comSpeedMmSec) < 0.000001)
    } else assert.equal(r.comSpeedMmSec, null)
    assert.ok(r.confirmed.every((f) => f.meanSupport >= supportThreshold))
    if (r.cut === 'noAir') {
      assert.equal(r.upwardImpulseMicroNs, 0)
      assert.equal(r.takeoffs, 0)
    }
    if (r.cut === 'ifm') assert.equal(r.takeoffs, 0)
    if (r.cut === 'TTMn') assert.deepEqual(r.bilateralPulses, [0, 0])
    for (const key of ['wingCS', 'gfc2', 'ttmn'])
      assert.ok(Number.isInteger(r.network[key]) && r.network[key] >= 0)
    if (r.network.ttmnThroughTriggerWindow !== null)
      assert.ok(r.network.ttmnThroughTriggerWindow <= r.network.ttmn)
  }
  for (const scene of [4, 15])
    for (const tdt of [false, true]) {
      const samples = data.filter((r) => r.scene === scene && r.tdt === tdt && r.set === 'test')
      const values = samples.filter((r) => r.comMm).map((r) => r.comSpeedMmSec)
      console.log(
        'New starts',
        scene,
        tdt ? 'TTM twitch' : 'prior',
        samples.length,
        'departures',
        values.length,
        'median mm/s',
        precision(median(values)),
        'inverted',
        samples.filter((r) => r.invertedMs > 0).length,
      )
      assert.equal(samples.length, heldOut.length)
      if (tdt) {
        assert.ok(values.length >= 4 && median(values) >= (scene === 4 ? 180 : 300))
        assert.ok(samples.some((s) => s.network.wingCS > 0 && s.network.ttmn > 0))
      }
    }
}
function name(s) {
  return [s.scene, s.seed, +s.tdt, s.cut].join('-')
}
const cli = process.argv.slice(2).filter((x) => x !== '--basic')
const folder = process.env.TRIAL_DIR
if (cli.includes('--check')) check(JSON.parse(await readFile(file, 'utf8')))
else if (cli.includes('--collect')) {
  const data = await Promise.all(
    tests.map(async (s) => JSON.parse(await readFile(resolve(folder, name(s) + '.json'), 'utf8'))),
  )
  check(data)
  await writeFile(file, JSON.stringify(data, null, 2) + '\n')
} else {
  const engine = await loadRuntime(true),
    rows = []
  for (const s of tests) {
    if (
      cli.length &&
      !cli.includes(name(s)) &&
      !cli.includes(s.set) &&
      !cli.includes(s.tdt ? 'twitch' : 'prior')
    )
      continue
    const r = measure(engine, s)
    console.log(
      name(s),
      r.comSpeedMmSec,
      r.pulseLeadMs,
      r.takeoffs,
      r.invertedMs,
      r.peakMm,
      r.rimTicks,
      r.bilateralPulses,
    )
    if (folder) await writeFile(resolve(folder, name(s) + '.json'), JSON.stringify(r, null, 2) + '\n')
    rows.push(r)
  }
  assert.ok(rows.length > 0)
  if (!cli.length) {
    check(rows)
    await writeFile(file, JSON.stringify(rows, null, 2) + '\n')
  }
}
