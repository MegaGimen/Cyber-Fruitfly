// Compare a contact-weighted, adapting eye signal with static frontal
// scene occupancy. Only the voluntary visual input changes. Neither arm
// receives a looming stimulus, target, flight command or assigned timing.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { trial } from './study.mjs'
import { loadRuntime } from './node.mjs'
import { W, H } from '../../endocrine/brain.mjs'
import { supportThreshold } from './flights.mjs'
import { halfLife } from '../../motor/front.mjs'
const dir = new URL('../../results/world/', import.meta.url)
const read = async (file) => JSON.parse(await readFile(file))
const save = async (file, v) => writeFile(file, JSON.stringify(v) + '\n')
const file = new URL('contrast.json', dir)
const cohort = ['replication', 'validation']
const archived = new Map()
const conditions = []
for (const name of cohort) {
  const previous = (await read(new URL(name + '.json', dir))).filter((x) => x.scene === 4 || x.scene === 18)
  assert.equal(previous.length, 12)
  for (const v of previous) {
    archived.set(v.seed + '-' + v.scene, v)
    conditions.push({ seed: v.seed, scene: v.scene, cohort: name, frontAdapt: true })
  }
}
const fresh = Array.from({ length: 6 }, (_, i) =>
  createHash('sha256')
    .update('Cyber-Fruitfly/0.4/contrast/' + i)
    .digest()
    .readUInt32LE(),
)
const primary = await read(new URL('twitch.json', dir))
assert.equal(new Set(fresh).size, 6)
for (const seed of fresh) {
  assert.ok(!archived.has(seed + '-4') && !primary.some((v) => v.seed === seed))
  for (const scene of [4, 18])
    for (const frontAdapt of [false, true])
      conditions.push({ seed, scene, cohort: 'independent', frontAdapt })
}
const specs = conditions.map((r) => ({ ...r, steps: 7500, tdt: true, grip: 'feedback' }))
const id = (t) => [t.seed, t.scene, t.frontAdapt ? 'l2' : 'static'].join('-')
const columns = [
  'front',
  'inhibitoryInput',
  'l2Tonic',
  'l2Transient',
  'arousal',
  'advance',
  'nearWall',
  'rim',
  'supported',
  'inverted',
  'speedMmSec',
  'still',
]
function measure(engine, spec) {
  let bin
  const samples = []
  let first = null
  const r = trial(
    engine,
    spec,
    (w, k) => {
      const a = w.flies[0],
        b = a.brain,
        p = a.physical,
        s = p.stimulus,
        eye = a.eye.front
      assert.equal(!!eye, spec.frontAdapt)
      const signal = s.frontContrast ?? s.front
      if (s.front > 0) first ??= k
      assert.ok(0 <= signal && signal <= s.front + 1e-10)
      if (eye) assert.ok(eye.tone + 1e-12 >= eye.transient && eye.input === s.front)
      if (k % 100 === 1) bin = new Float64Array(columns.length)
      const near = Math.min(W - Math.abs(a.x), H - Math.abs(a.y)) < 5
      const obs = [
        s.front,
        signal,
        eye?.tone || 0,
        eye?.transient || 0,
        b.environment.flight.oa,
        b.advance,
        +(near && p.support && p.up > 0.78),
        +(p.rim > 0),
        +!!p.support,
        +(p.up < 0),
        p.travel,
        +(!p.airborne && p.support && p.travel < 1),
      ]
      for (let i = 0; i < columns.length; i++) {
        assert.ok(Number.isFinite(obs[i]))
        bin[i] += obs[i]
      }
      if (k % 100 === 0) samples.push(Array.from(bin, (v) => +(v / 100).toFixed(6)))
    },
    { subframes: false },
  )
  return {
    ...r,
    firstFront: first,
    halfLifeS: spec.frontAdapt ? halfLife : null,
    perSecond: { columns, samples },
  }
}
function checkOne(r, spec) {
  for (const [k, v] of Object.entries(spec)) assert.equal(r[k], v)
  assert.deepEqual(r.stimulus, [])
  assert.ok(!r.bodyOnly && !r.cut && !r.repeat && r.animals.length === 1)
  assert.deepEqual(r.remaining, [])
  assert.equal(r.environment.gust, r.scene === 18 ? 12 : 0)
  assert.equal(r.halfLifeS, spec.frontAdapt ? halfLife : null)
  assert.deepEqual(r.perSecond.columns, columns)
  const a = r.animals[0]
  assert.ok(a.cns.spikes > 0 && a.cns.motor > 0)
  assert.equal(a.takeoffs, a.flights.length)
  assert.equal(
    a.airTicks,
    a.flights.reduce((n, b) => n + b.air, 0),
  )
  assert.equal(r.perSecond.samples.length, r.steps / 100)
  for (const f of a.flights)
    assert.ok(f.peak >= 0.75 && f.air >= 5 && f.upwardMicroN >= supportThreshold - 1e-6)
  for (const t of r.perSecond.samples) {
    assert.ok(t.length === columns.length && t.every(Number.isFinite))
    assert.ok(t[0] >= t[1] && t[1] >= 0 && t[2] >= t[3])
    if (!spec.frontAdapt) assert.ok(t[0] === t[1] && t[2] === 0 && t[3] === 0)
  }
  for (const [label, summary] of [
    ['rim', 'rimTicks'],
    ['inverted', 'invertedTicks'],
    ['still', 'stationary'],
  ]) {
    assert.equal(
      Math.round(r.perSecond.samples.reduce((n, v) => n + v[columns.indexOf(label)] * 100, 0)),
      a[summary],
    )
  }
}
function compare(results) {
  assert.equal(results.length, specs.length)
  results.forEach((r, i) => checkOne(r, specs[i]))
  const byID = new Map(results.map((r) => [id(r), r]))
  for (const r of results.filter((v) => v.frontAdapt)) {
    const ref = archived.get(r.seed + '-' + r.scene) ?? byID.get(id({ ...r, frontAdapt: false }))
    assert.deepEqual(ref.environment, r.environment)
    assert.equal(ref.steps, r.steps)
    if (!r.firstFront) assert.equal(r.poseDigest, ref.poseDigest)
  }
  for (const name of [...cohort, 'independent']) {
    for (const scene of [18, 4]) {
      const baseline =
        name === 'independent'
          ? results.filter((v) => !v.frontAdapt && v.scene === scene)
          : [...archived.values()].filter(
              (v) => v.scene === scene && byID.get(id({ ...v, frontAdapt: true })).cohort === name,
            )
      const altered = results.filter((v) => v.scene === scene && v.frontAdapt && v.cohort === name)
      for (const [label, rows] of [
        ['static', baseline],
        ['L2', altered],
      ]) {
        assert.equal(rows.length, 6)
        const all = rows.filter(
          (v) => new Set(v.animals[0].flights.map((f) => Math.floor((f.start - 1) / 2500))).size === 3,
        )
        console.log(name, scene, label, 'all windows', all.length, '/ 6')
      }
    }
  }
}
if (process.argv.includes('--check')) compare(await read(file))
else if (process.argv.includes('--list')) console.log(specs.map(id).join(' '))
else {
  const cache = process.env.TRIAL_DIR
  const chosen = process.argv.slice(2).filter((v) => !v.startsWith('--'))
  const collect = process.argv.includes('--collect')
  assert.ok(!chosen.length || (cache && !collect))
  if (cache) await mkdir(cache, { recursive: true })
  const tests = chosen.length ? chosen.map((k) => specs.find((s) => id(s) === k)) : specs
  assert.ok(tests.every(Boolean) && new Set(tests).size === tests.length)
  let runtime
  const rows = []
  for (const test of tests) {
    const path = cache && resolve(cache, id(test) + '.json')
    let r
    if (cache && (collect || process.argv.includes('--resume'))) {
      try {
        r = await read(path)
      } catch (err) {
        if (collect || err.code !== 'ENOENT') throw err
      }
    }
    if (!r) {
      assert.ok(!collect)
      runtime ??= await loadRuntime(true)
      r = measure(runtime, test)
      if (path) await save(path, r)
    }
    checkOne(r, test)
    const a = r.animals[0]
    console.log(
      id(test),
      a.takeoffs,
      'flights, last',
      a.flights.at(-1)?.start,
      'inverted',
      a.invertedTicks,
      'rim',
      a.rimTicks,
    )
    rows.push(r)
  }
  if (!chosen.length) {
    compare(rows)
    await save(file, rows)
  }
}
