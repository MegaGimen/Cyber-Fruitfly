// A 360 mm flight chamber. Compare a uniform wall against a horizontal
// texture with identical geometry. No ground truth position or event
// timing is ever supplied to a motor. Score free-space flight separately.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'
import { cube, period } from './chamber.mjs'
import { extractCircuit, FlightModulation } from '../../motor/maintenance.mjs'

const read = async (p) => JSON.parse(await readFile(p))
const save = (path, v) => writeFile(path, JSON.stringify(v) + '\n')
const limitStudy = process.argv.includes('--transmission')
const followup = process.argv.includes('--followup')
assert.ok(!followup || !limitStudy)
const folder = new URL('../../results/world/', import.meta.url)
const file = new URL(
  followup ? 'extended-chamber.json' : limitStudy ? 'transmission.json' : 'chamber.json',
  folder,
)
const seeds = [
  495,
  ...Array.from({ length: 6 }, (_, j) =>
    createHash('sha256')
      .update('Cyber-Fruitfly/0.4/chamber/' + j)
      .digest()
      .readUInt32LE(),
  ),
]
assert.equal(new Set(seeds).size, 7)
const cases = []
for (const seed of seeds)
  for (const state of ['ordinary', 'modulated', 'noDNa10'])
    for (const habitat of ['cube', 'bands']) {
      cases.push({
        scene: 4,
        steps: 1200,
        seed,
        habitat,
        state,
        frontAdapt: true,
        tdt: true,
        grip: 'feedback',
        ...(state === 'modulated' ? { cut: 'slowPAM' } : state === 'noDNa10' ? { cut: 'DNa10' } : {}),
      })
    }
if (limitStudy) {
  const list = cases.splice(0)
  // Measure the original six demonstration cases and repeat every
  // condition with the same upper limit applied before steering as well.
  for (const item of list) {
    if (item.seed === 495) cases.push({ ...item, prelimit: false })
    cases.push({ ...item, prelimit: true })
  }
}
if (followup) {
  // Previously observed 495 is a duration extension, never a holdout.
  // Evaluate the original design under a breeze with six separate seeds.
  const fixed = cases.find((r) => r.seed === 495 && r.state === 'modulated' && r.habitat === 'bands')
  const independent = Array.from({ length: 6 }, (_, j) =>
    createHash('sha256')
      .update('Cyber-Fruitfly/0.4/airborne-validation/' + j)
      .digest()
      .readUInt32LE(),
  )
  assert.equal(new Set([...seeds, ...independent]).size, 13)
  cases.length = 0
  cases.push({ ...fixed, steps: 7500, prelimit: true })
  for (const seed of independent)
    for (const state of ['ordinary', 'modulated', 'noDNa10']) {
      for (const prelimit of state === 'noDNa10' ? [true] : [false, true]) {
        cases.push({
          seed,
          state,
          prelimit,
          scene: 18,
          steps: 3000,
          frontAdapt: true,
          grip: 'feedback',
          habitat: 'bands',
          tdt: true,
          ...(state === 'ordinary' ? {} : { cut: state === 'modulated' ? 'slowPAM' : 'DNa10' }),
        })
      }
    }
}
const label = (r) =>
  [
    r.seed,
    r.state,
    r.habitat,
    ...(limitStudy || followup ? [r.prelimit ? 'upstream' : 'combined'] : []),
  ].join('-')
const avg = (v) => v.reduce((x, y) => x + y, 0) / v.length
const columns = [
  'thoraxHeightMm',
  'xMm',
  'yMm',
  'LPT',
  'DNa10',
  'stroke',
  'support',
  'rim',
  'upCos',
  'light',
  'airForceZ',
]
const clearance = 4
function measure(engine, test) {
  const samples = []
  const firstTwelve = followup ? createHash('sha256') : null
  const sweep = {
    activeMs: 0,
    combinedLimitedMs: 0,
    changedTargetMs: 0,
    sumRaw: 0,
    sumApplied: 0,
    sumSteering: 0,
    highDriveMs: 0,
    highLimitedMs: 0,
    highApplied: 0,
    highRaw: 0,
  }
  const interval = []
  let current = [0, 0, 0, 0, 0, 0]
  let bin,
    ceil = 0,
    lastX,
    lastY
  const vertical = [],
    center = [],
    free = [],
    horizontal = []
  const measured = trial(
    engine,
    test,
    (w, k) => {
      const a = w.flies[0],
        p = a.physical,
        b = a.brain,
        s = p.stimulus
      const h = p.thZ
      if (firstTwelve && k <= 1200) firstTwelve.update(Float32Array.from(p.pose))
      assert.ok(w.bounds === cube && w.rig.solver.bounds === cube)
      assert.equal(s.chamberLight.length, 4107)
      assert.ok(Math.abs(a.x) < cube.x + 2 && Math.abs(a.y) < cube.y + 2 && h < cube.roof + 2 && h > -2)
      const inside = Math.min(cube.x - Math.abs(a.x), cube.y - Math.abs(a.y), h, cube.roof - h)
      free.push(+!!(!p.support && a.body.stroke > 0.25 && a.alive))
      center.push(+(inside >= clearance && !p.rim))
      vertical.push(h)
      horizontal.push(k === 1 ? 0 : Math.hypot(lastX - a.x, lastY - a.y))
      lastX = a.x
      lastY = a.y
      if (k % 5 === 1) bin = new Float64Array(columns.length)
      const vals = [
        h,
        a.x,
        a.y,
        avg(b.wings.flow),
        avg(b.wings.vertical),
        a.body.stroke,
        +!!p.support,
        +!!p.rim,
        p.up,
        avg(s.chamberLight),
        p.airForce[2],
      ]
      for (let j = 0; j < vals.length; j++) {
        assert.ok(Number.isFinite(vals[j]))
        bin[j] += vals[j]
      }
      if (k % 5 === 0) samples.push(Array.from(bin, (v) => +(v / 5).toFixed(6)))
      if (limitStudy && k % 5 === 0) {
        interval.push(current.map((v) => +v.toFixed(6)))
        current = [0, 0, 0, 0, 0, 0]
      }
    },
    {
      subframes: false,
      setup: (w) => {
        const a = w.flies[0]
        if (test.state === 'noDNa10')
          a.brain.environment.flight.maintenance = new FlightModulation(
            a.cord.core,
            extractCircuit(engine.graph),
          )
        assert.equal(!!a.brain.environment.flight.maintenance, test.state !== 'ordinary')
        w.rig.solver.onCanopy = () => ceil++
        if (limitStudy) {
          a.hinge.prelimit = test.prelimit
          w.rig.inspectWing = (animal, transfer) => {
            const recruited = avg(animal.brain.wings.drive) > 0.4
            return (active, raw, amp) => {
              if (!active) return
              const saturated = +(raw >= 1.13)
              const changed = +(Math.abs(amp - Math.min(1.13, raw)) > 1e-8)
              // Standard sea-level conditions: there is no load gain.
              assert.ok(amp >= 0 && amp <= 1.13 + 1e-8)
              sweep.activeMs++
              sweep.combinedLimitedMs += saturated
              sweep.changedTargetMs += changed
              sweep.sumRaw += raw
              sweep.sumApplied += amp
              sweep.sumSteering += transfer
              if (recruited) {
                sweep.highDriveMs++
                sweep.highLimitedMs += saturated
                sweep.highRaw += raw
                sweep.highApplied += amp
              }
              current[0]++
              current[1] += saturated
              current[2] += changed
              current[3] += raw
              current[4] += amp
              current[5] += transfer
            }
          }
        }
      },
    },
  )
  const flights = measured.animals[0].flights
  let airborne = 0,
    insideCount = 0,
    longest = 0,
    travel = 0,
    altitude = 0
  for (const f of flights) {
    let run = 0
    for (let j = f.start - 1; j < f.last; j++) {
      if (free[j]) airborne++
      if (free[j] && center[j]) {
        insideCount++
        longest = Math.max(longest, ++run)
        if (run > 1) travel += horizontal[j]
        altitude += vertical[j]
      } else run = 0
    }
  }
  assert.equal(airborne, measured.animals[0].airTicks)
  return {
    ...measured,
    metrics: {
      airborne,
      insideCount,
      longest,
      travelMm: +travel.toFixed(5),
      meanHeightMm: insideCount ? +(altitude / insideCount).toFixed(5) : null,
      peakMm: +Math.max(...vertical).toFixed(6),
      ceilingSamples: ceil,
    },
    samples,
    ...(firstTwelve ? { through12: firstTwelve.digest('hex') } : {}),
    ...(limitStudy ? { sweep, interval } : {}),
  }
}
function checkOne(r, spec) {
  for (const [k, v] of Object.entries(spec)) assert.equal(r[k], v)
  assert.deepEqual(r.stimulus, [])
  assert.deepEqual(r.remaining, [])
  assert.equal(r.samples.length * 5, r.steps)
  assert.ok(r.samples.every((t) => t.length === columns.length && t.every(Number.isFinite)))
  assert.ok(!r.bodyOnly && r.animals.length === 1 && r.animals[0].cns.spikes > 0)
  const a = r.animals[0],
    m = r.metrics
  assert.equal(a.airTicks, m.airborne)
  assert.ok(m.insideCount <= m.airborne && m.longest <= m.insideCount && m.longest >= 0)
  assert.ok(m.peakMm < cube.roof + 2 && m.travelMm >= 0)
  assert.equal(Math.round(r.samples.reduce((z, t) => z + t[7] * 5, 0)), a.rimTicks)
  if (spec.state === 'noDNa10') assert.ok(r.samples.every((t) => t[4] === 0))
  if (limitStudy) {
    assert.equal(r.interval.length, r.samples.length)
    for (const [j, k] of [
      'activeMs',
      'combinedLimitedMs',
      'changedTargetMs',
      'sumRaw',
      'sumApplied',
      'sumSteering',
    ].entries()) {
      assert.ok(Math.abs(r.interval.reduce((s, v) => s + v[j], 0) - r.sweep[k]) < 0.0005, k)
    }
    if (!spec.prelimit) assert.equal(r.sweep.changedTargetMs, 0)
  }
}
async function check(out) {
  assert.deepEqual(out.cube, cube)
  assert.equal(out.period, period)
  assert.deepEqual(out.columns, columns)
  assert.equal(out.clearance, clearance)
  assert.equal(out.rows.length, cases.length)
  out.rows.forEach((r, i) => checkOne(r, cases[i]))
  if (followup) {
    const original = await read(new URL('hall-power.json', folder))
    const [long, ...held] = out.rows
    assert.equal(long.through12, original.poseDigest)
    assert.equal(long.steps, 7500)
    assert.equal(held.length, 30)
    for (const r of held) {
      assert.equal(r.environment.windX, -6)
      assert.equal(r.environment.gust, 12)
      assert.match(r.through12, /^[a-f0-9]{64}$/)
    }
    const target = held.filter((r) => r.state === 'modulated' && r.prelimit)
    assert.equal(target.length, 6)
    const clear = target.filter((r) => r.metrics.longest >= 500)
    // Check actual supporting contact between distinct bouts. A bin is
    // 50 ms and must be wholly between the two flight endpoints.
    for (const row of [long, ...target]) {
      const events = row.animals[0].flights
      assert.ok(events.length >= 2)
      for (let j = 1; j < events.length; j++) {
        const first = Math.ceil(events[j - 1].last / 5)
        const last = Math.floor((events[j].start - 1) / 5)
        const supported = row.samples.slice(first, last).filter((t) => t[columns.indexOf('support')] === 1)
        assert.ok(supported.length >= 20, 'Less than one second of verified support before relaunch')
      }
    }
    assert.equal(clear.length, target.length)
    assert.ok(target.every((r) => r.metrics.ceilingSamples === 0 && r.animals[0].invertedTicks === 0))
    console.log(
      '75 s sample',
      long.animals[0].takeoffs,
      'flights, longest with clearance',
      long.metrics.longest / 100,
    )
    console.log('New breeze trials with at least 5 s uninterrupted interior flight', clear.length, '/ 6')
    console.log(
      'New breeze trials over 1 s continuously inverted',
      target.filter((r) => r.animals[0].longestInversion > 100).length,
    )
    return
  }
  if (limitStudy) {
    const earlier = await read(new URL('chamber.json', folder))
    assert.equal(earlier.rows.length, 42)
    for (const r of out.rows) {
      const old = earlier.rows.find(
        (t) => t.habitat === r.habitat && t.state === r.state && t.seed === r.seed,
      )
      assert.deepEqual(r.environment, old.environment)
      if (!r.sweep.changedTargetMs) {
        assert.equal(r.poseDigest, old.poseDigest)
        assert.deepEqual(r.animals, old.animals)
        assert.deepEqual(r.metrics, old.metrics)
      }
    }
  }
  for (const state of ['ordinary', 'modulated', 'noDNa10'])
    for (const habitat of ['cube', 'bands']) {
      const group = out.rows.filter((r) => r.habitat === habitat && r.state === state && r.seed !== 495)
      assert.equal(group.length, 6)
      console.log(
        state,
        habitat,
        'mean time with clearance',
        avg(group.map((r) => r.metrics.insideCount)) / 100,
        'max uninterrupted',
        Math.max(...group.map((r) => r.metrics.longest)) / 100,
        'ceiling',
        group.filter((r) => r.metrics.ceilingSamples).length,
      )
    }
}
if (process.argv.includes('--check')) await check(await read(file))
else if (process.argv.includes('--list')) console.log(cases.map(label).join(' '))
else {
  const d = process.env.TRIAL_DIR
  if (d) await mkdir(d, { recursive: true })
  const collect = process.argv.includes('--collect')
  const subset = process.argv.slice(2).filter((k) => !k.startsWith('--'))
  if (subset.length) assert.ok(d && !collect)
  const rows = []
  let runtime
  for (const s of subset.length ? subset.map((k) => cases.find((r) => label(r) === k)) : cases) {
    assert.ok(s)
    const path = d && resolve(d, label(s) + '.json')
    let r
    if (path && (process.argv.includes('--resume') || collect)) {
      try {
        r = await read(path)
      } catch (e) {
        if (collect || e.code !== 'ENOENT') throw e
      }
    }
    if (!r) {
      assert.ok(!collect)
      runtime ??= await loadRuntime(true)
      r = measure(runtime, s)
      if (path) await save(path, r)
    }
    checkOne(r, s)
    rows.push(r)
    console.log(
      label(s),
      'air',
      r.metrics.airborne,
      'interior',
      r.metrics.insideCount,
      'longest',
      r.metrics.longest,
      'peak',
      r.metrics.peakMm,
      'ceiling',
      r.metrics.ceilingSamples,
      'inverted',
      r.animals[0].invertedTicks,
    )
  }
  if (!subset.length) {
    const result = { cube, period, clearance, columns, rows }
    await check(result)
    await save(file, result)
  }
}
