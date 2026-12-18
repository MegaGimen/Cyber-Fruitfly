// Fixed before these runs. Test both the default breezy scene and the still
// room. In the fruit scene cross fluid availability with nutrient content.
// Do not condition inclusion on the fly's success in taking off or eating.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'
import { protocols } from './protocols.mjs'
import { supportThreshold } from './flights.mjs'

const validation = process.argv.includes('--validation')
const feedback = validation || process.argv.includes('--feedback') || !process.argv.includes('--basic')
assert.ok(!(feedback && process.argv.includes('--basic')))
const file = validation ? 'validation.json' : feedback ? 'replication.json' : 'baseline/replication.json'
const out = new URL('../../results/world/' + file, import.meta.url)
const digest = () => createHash('sha256')
const seeds = Array.from({ length: 6 }, (_, j) =>
  digest()
    .update((validation ? 'Cyber-Fruitfly/0.4/traction/' : 'Cyber-Fruitfly/0.4/replication/') + j)
    .digest()
    .readUInt32LE(),
)
assert.equal(new Set(seeds).size, seeds.length)
assert.ok(!protocols.some((test) => seeds.includes(test.seed)))
const cases = []
for (const seed of seeds) {
  if (!validation)
    for (const portion of [0.01, 0.1]) {
      for (const scene of [1, 12]) cases.push({ scene, seed, portion, steps: 2400, tdt: true })
    }
  for (const scene of [18, 4]) cases.push({ scene, seed, steps: 7500, tdt: true })
}

if (feedback) for (const c of cases) c.grip = 'feedback'
// One row of running sums per second. Keep no body poses or graph
// buffers here. Include wall contact and locomotion during quiet periods.
function recordOpenField(runtime, spec) {
  const columns = [
    'rim',
    'supported',
    'still',
    'inverted',
    'anteriorContact',
    'near',
    'front',
    'mdn',
    'backwards',
    'rest',
    'halt',
    'brake',
    'arousal',
    'flightDrive',
    'grip',
    'speedMmSec',
  ]
  const samples = []
  let bin
  const result = trial(
    runtime,
    spec,
    (w, k) => {
      if (k % 100 === 1) bin = new Float64Array(columns.length)
      const a = w.flies[0],
        p = a.physical,
        b = a.brain,
        u = p.stimulus,
        f = b.environment.flight
      const obs = [
        +(p.rim > 0),
        +!!p.support,
        +(!p.airborne && p.support && p.travel < 1),
        +(p.up < 0),
        +!!(u.bristleL || u.bristleR),
        u.near,
        u.front,
        b.legs.mdn.reduce((s, v) => s + v, 0) / b.legs.mdn.length,
        b.legs.rev.reduce((s, v) => s + v, 0) / 6,
        b.rest,
        b.halt,
        b.brake,
        f.oa,
        f.output,
        a.grip.fraction,
        p.travel,
      ]
      for (let j = 0; j < bin.length; j++) {
        if (!Number.isFinite(obs[j])) throw Error('Invalid open-field sample ' + columns[j])
        bin[j] += obs[j]
      }
      if (k % 100 === 0) samples.push(Array.from(bin, (v) => +(v / 100).toFixed(6)))
    },
    { subframes: false },
  )
  return { ...result, perSecond: { columns, samples } }
}
function measure(runtime, spec) {
  if (!spec.portion) return feedback ? recordOpenField(runtime, spec) : trial(runtime, spec)
  const prefix = digest()
  const samples = {}
  let touch = null,
    sip = null
  const result = trial(runtime, spec, (w, tick) => {
    const a = w.flies[0]
    const p = a.physical
    if (!touch) prefix.update(Float32Array.from(p.pose))
    function sample(name) {
      if (samples[name]) return
      const round = (x) => +x.toFixed(7)
      samples[name] = {
        tick,
        remaining: round(w.food[0].amount),
        intake: round(a.foodIntake),
        reserve: round(a.e),
        crop: round(a.digest.crop),
        insulin: round(a.h.insulin),
        akh: round(a.h.akh),
        tyramine: round(a.h.tyramine),
        hunger: round(a.brain.hunger),
        tarsal: round(Math.max(...p.tastePads)),
        odor: p.olfactory.map(round),
        arousal: round(a.brain.environment.flight.oa),
        brake: round(a.brain.wings.arrest),
      }
    }
    if (p.mouth && !touch) {
      touch = tick
      sample('touch')
    }
    if (a.intake > 0 && !sip) {
      sip = tick
      sample('swallow')
    }
    if (w.food[0].amount <= 0) sample('empty')
    if (sip && tick === sip + 100) sample('after1s')
    if (sip && tick === sip + 500) sample('after5s')
    if (tick === spec.steps) sample('end')
  })
  return { ...result, throughContactSHA256: prefix.digest('hex'), samples }
}

function check(results, requested) {
  assert.equal(results.length, requested.length)
  const prefixes = new Map()
  for (const [j, r] of results.entries()) {
    const spec = requested[j]
    for (const [k, v] of Object.entries(spec)) assert.equal(r[k], v)
    assert.equal(r.portion, spec.portion)
    assert.equal(r.grip, spec.grip)
    assert.equal(!!r.animals[0].traction, feedback)
    assert.ok(r.animals.length === 1 && r.animals[0].cns?.spikes > 0)
    assert.ok(!r.bodyOnly && !r.cut && !r.stimulus.length && !r.repeat && !r.env)
    assert.match(r.poseDigest, /^[0-9a-f]{64}$/)
    const a = r.animals[0]
    assert.equal(a.flights.length, a.takeoffs)
    assert.equal(
      a.airTicks,
      a.flights.reduce((sum, f) => sum + f.air, 0),
    )
    let last = 0
    for (const f of a.flights) {
      assert.ok(f.start > last && f.last <= r.steps)
      assert.ok(f.start + 4 <= f.confirmed && f.confirmed <= f.last)
      assert.ok(f.air >= 5 && f.peak >= 0.75 && f.upwardMicroN >= supportThreshold - 1e-6)
      last = f.last
    }
    if (r.scene === 18) assert.equal(r.environment.gust, 12)
    else assert.equal(r.environment.gust, 0)
    if (!spec.portion) {
      assert.equal(a.intake, 0)
      assert.deepEqual(r.remaining, [])
      if (feedback) {
        const { samples, columns } = r.perSecond
        assert.equal(samples.length * 100, r.steps)
        for (const row of samples) assert.ok(row.length === columns.length && row.every(Number.isFinite))
        for (const [k, name] of [
          ['rim', 'rimTicks'],
          ['still', 'stationary'],
          ['inverted', 'invertedTicks'],
        ]) {
          const i = columns.indexOf(k)
          assert.equal(Math.round(samples.reduce((z, b) => z + b[i], 0) * 100), a[name])
        }
      }
      continue
    }
    assert.equal(r.remaining.length, 1)
    assert.ok(Math.abs(r.portion - r.remaining[0] - a.oralBolus - a.intake) < 4e-6)
    assert.equal(r.samples.touch?.tick ?? null, a.firstLipContact)
    assert.equal(r.samples.swallow?.tick ?? null, a.firstIngestion)
    assert.equal(r.samples.empty?.tick ?? null, a.foodDepleted)
    assert.equal(r.samples.end.tick, r.steps)
    assert.ok(!a.firstIngestion || (a.firstLipContact && a.firstIngestion >= a.firstLipContact))
    for (const dt of [1, 5]) {
      const t = a.firstIngestion && a.firstIngestion + 100 * dt
      assert.equal(r.samples['after' + dt + 's']?.tick ?? null, t && t <= r.steps ? t : null)
    }
    const sig = [a.firstLipContact, r.throughContactSHA256]
    assert.match(sig[1], /^[0-9a-f]{64}$/)
    if (!prefixes.has(spec.seed)) prefixes.set(spec.seed, sig)
    assert.deepEqual(sig, prefixes.get(spec.seed), 'Food variants must agree through first contact')
  }
}

// Extension of the six-seed blank-room check. Require repeated activity
// throughout a run (three non-overlapping 25 s windows), not clustered
// takeoffs in the first seconds. Save every case even on prediction failure.
function recurrence(results) {
  for (const scene of [18, 4]) {
    const group = results.filter((r) => r.scene === scene)
    assert.equal(group.length, seeds.length)
    const recurring = group.filter((r) => {
      const windows = new Set(r.animals[0].flights.map((f) => Math.floor((f.start - 1) / 2500)))
      return windows.size === 3
    })
    console.log('Lift across three windows', scene, recurring.length, '/', group.length)
    assert.ok(recurring.length >= 4, 'Activity missing from a 25 s window in most trials')
  }
}
const cache = process.env.TRIAL_DIR
const pathFor = (s) => resolve(cache, [s.seed, s.scene, s.portion ?? 0].join('-') + '.json')
const read = async (p) => JSON.parse(await readFile(p))
const save = async (p, r) => writeFile(p, JSON.stringify(r, null, 2) + '\n')
if (process.argv.includes('--check')) {
  const rows = await read(out)
  check(rows, cases)
  recurrence(rows)
  console.log(
    validation
      ? 'Independent validation: 12 open-field runs'
      : 'Replication: 12 long open-field runs and 24 matched feeding runs',
  )
} else if (process.argv.includes('--list')) {
  console.log(seeds.join(' '))
} else {
  const seed = process.argv.find((arg) => arg.startsWith('--seed='))
  const selected = seed ? cases.filter((s) => s.seed === Number(seed.slice(7))) : cases
  assert.ok(selected.length && (!seed || cache), 'Use TRIAL_DIR and --list to run one of the six seeds')
  const collect = process.argv.includes('--collect')
  if (collect) assert.ok(cache && !seed)
  if (cache) await mkdir(cache, { recursive: true })
  let runtime
  const runs = []
  for (const s of selected) {
    let row
    if (cache && (collect || process.argv.includes('--resume'))) {
      try {
        row = await read(pathFor(s))
      } catch (e) {
        if (e.code !== 'ENOENT' || collect) throw e
      }
    }
    if (!row) {
      runtime ??= await loadRuntime(true)
      row = measure(runtime, s)
      if (cache) await save(pathFor(s), row)
    }
    const a = row.animals[0]
    console.log(
      s.seed,
      s.scene,
      s.portion ?? '-',
      'flights',
      a.takeoffs,
      'air',
      a.airTicks,
      'swallow',
      a.firstIngestion,
      'intake',
      a.intake,
      'inverted',
      a.invertedTicks,
    )
    runs.push(row)
  }
  check(runs, selected)
  if (!seed) {
    await save(out, runs)
    recurrence(runs)
  }
}
