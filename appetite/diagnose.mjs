// Compare identical copies of the pre-existing body and environment.
// No state is written to a registered trial.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { resume, revision } from '../habitat/checkpoint.mjs'
import { Habitat } from '../habitat/world.mjs'
import { environment, sample, advance } from '../habitat/daily.mjs'
import { freeze } from '../habitat/checkpoint.mjs'
import lock from '../results/cohort/frozen.json' with { type: 'json' }
import assert from 'node:assert/strict'
const { max, min, hypot } = Math
const r = (x) => +x.toFixed(6)
const id = '3-02-normal',
  hour = 3600000
const cfg = lock.cases.find((q) => q.id === id).cfg
const cache = process.env.CYBER_FOREGUT_STATE
let bytes
if (cache) bytes = await readFile(cache)
else {
  const w = new Habitat(cfg)
  advance(w, 3600)
  bytes = freeze(w)
}
const matched = resume(bytes, cfg)
assert.equal(matched.ms, hour)
assert.deepEqual(matched.cfg, cfg)
const start = sample(matched)
const span = 12
const rows = []
const columns =
  'second x y height energy water hunger thirst sugarFoot pureFoot BiT mnTaste mn proboscis pump lipHeight lipContact inMouth foodNL waterNL'.split(
    ' ',
  )
for (const arm of ['intact', 'BiT', 'Nan', 'MN9', 'restore']) {
  const trial = resume(bytes, cfg)
  const a = trial.flies[0]
  if (!['intact', 'restore'].includes(arm)) trial.cut[arm] = true
  const b = a.brain,
    s = a.stimulus
  let foot = 0,
    lip = 0,
    reached = 0,
    first = null,
    entry = null,
    last = 0,
    tip = 10,
    maxMN = 0,
    peakHinge = 0
  const history = []
  while (trial.ms < hour + span * 1000) {
    const z = a.z + max(0.015, 0.68 - 0.77 * a.proboscis - 0.1 * b.brake * a.mech.foot)
    const dt = 0.001 * trial.stepUntil(environment(trial, hour + span * 1000))
    const sugar = max(...s.tarsal),
      touch = max(...s.lipTouch)
    if (sugar > 0) foot += dt
    if (touch) lip += dt
    if (trial.food.some((f) => f.amount > 0 && hypot(a.x - f.x, a.y - f.y) < f.r && a.z <= 0.25))
      reached += dt
    if (a.digest.volume > 0) entry ??= trial.t - 3600
    if (a.intake > 0) first ??= trial.t - 3600
    tip = min(tip, z)
    maxMN = max(maxMN, b.mn)
    peakHinge = max(peakHinge, a.proboscis)
    if (trial.ms - last >= 50 || trial.ms === hour + span * 1000) {
      history.push(
        [
          trial.t - 3600,
          a.x,
          a.y,
          a.z,
          a.e,
          a.thermal.water,
          b.hunger,
          s.thirst,
          sugar,
          s.waterFoot,
          s.biT,
          b.rawMN9,
          b.mn,
          a.proboscis,
          b.mouth.pump,
          z,
          touch,
          a.digest.volume * 150,
          a.stats.foodNL,
          a.stats.waterNL,
        ].map(r),
      )
      last = trial.ms
    }
  }
  const row = {
    foot: r(foot),
    lip: r(lip),
    reached: r(reached),
    first,
    entry,
    tip: r(tip),
    maxMN: r(maxMN),
    peakHinge: r(peakHinge),
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    maxError: trial.maxError,
    history,
  }
  if (arm === 'restore') {
    const { arm: label, ...other } = rows[0]
    assert.deepEqual(other, row)
  }
  rows.push({ arm, ...row })
  console.log(arm, r(foot), r(lip), r(tip), r(maxMN), r(peakHinge), entry, first, r(row.food), r(row.water))
}
const report = { revision, id, span, start, columns, rows }
const dst = new URL('../results/habitat/approach-3-02.json', import.meta.url)
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(JSON.stringify(report)), JSON.parse(await readFile(dst)))
else await writeFile(dst, JSON.stringify(report) + '\n')

// Unperturbed continuation. Exact first pump and lip events are retained
// even if they fall between the one-second measurements.
if (process.argv.includes('--follow')) {
  const all = [],
    markers = [],
    regular = [sample(matched)],
    a = matched.flies[0]
  let next = matched.ms + 1000,
    oldFood = a.stats.foodNL,
    oldWater = a.stats.waterNL
  const sources = matched.food.map((f) => ({ x: f.x, y: f.y, pure: f.pure }))
  const contacts = sources.map(() => ({}))
  const named =
    'time x y z water energy hunger thirst insulin akh tyramine itp ISN BiT MN9 proboscis foodFoot waterFoot lipTouch source deltaDraw deltaFood deltaWater food waterNL'.split(
      ' ',
    )
  while (matched.ms < 4200000) {
    const pre = [...a.stats.intakeBySource]
    matched.stepUntil(environment(matched, 4200000))
    const s = a.stimulus,
      b = a.brain
    const f = matched.food.indexOf(a.mouthSource)
    const draw = f < 0 ? 0 : Math.max(0, a.stats.intakeBySource[f] - pre[f])
    const dFood = a.stats.foodNL - oldFood,
      dWater = a.stats.waterNL - oldWater
    const labels = []
    if (f >= 0) {
      if (contacts[f].touch == null) {
        contacts[f].touch = matched.t
        labels.push('touch')
      }
      if (draw > 1e-9 && contacts[f].draw == null) {
        contacts[f].draw = matched.t
        labels.push('draw')
      }
    }
    if (draw > 1e-9) assert.ok(max(...s.lipTouch) > 0)
    if (dWater > 1e-9 && oldWater < 1e-9) labels.push('water')
    if (dFood > 1e-9 && oldFood < 1e-9) labels.push('sugar')
    const snap = [
      matched.t,
      a.x,
      a.y,
      a.z,
      a.thermal.water,
      a.e,
      b.hunger,
      s.thirst,
      a.h.insulin,
      a.h.akh,
      a.h.tyramine,
      a.h.itp,
      Array.from(a.endocrine.isn).reduce((x, y) => x + y, 0) / a.endocrine.isn.length,
      s.biT,
      b.mn,
      a.proboscis,
      max(...s.tarsal),
      s.waterFoot,
      max(...s.lipTouch),
      f,
      draw,
      dFood,
      dWater,
      a.stats.foodNL,
      a.stats.waterNL,
    ]
    assert.equal(named.length, snap.length)
    assert.ok(snap.every(Number.isFinite))
    if (matched.ms >= next || labels.length) {
      all.push(snap.map(r))
      if (labels.length) markers.push({ time: r(matched.t), labels, row: all.length - 1 })
      if (matched.ms >= next) next += 1000
    }
    if (matched.ms % 300000 === 0) regular.push(sample(matched))
    oldFood = a.stats.foodNL
    oldWater = a.stats.waterNL
  }
  const life = JSON.parse(
    await readFile(
      process.env.CYBER_STUDY_302 ?? new URL('../results/cohort/' + id + '.json', import.meta.url),
    ),
  )
  assert.equal(life.id, id)
  assert.equal(life.revision, revision)
  assert.deepEqual(JSON.parse(JSON.stringify(regular)), life.trace.slice(12, 15))
  const end = life.state.flies[0]
  assert.equal(r(end.firstWater), markers.find((x) => x.labels.includes('water')).time)
  assert.equal(r(end.firstFood), markers.find((x) => x.labels.includes('sugar')).time)
  const data = { revision, id, matched: regular, columns: named, sources, contacts, markers, readings: all }
  const file = new URL('../results/habitat/choice-3-02.json', import.meta.url)
  if (process.argv.includes('--check'))
    assert.deepEqual(JSON.parse(JSON.stringify(data)), JSON.parse(await readFile(file)))
  else await writeFile(file, JSON.stringify(data) + '\n')
  console.log('Matched five-minute reference and timing', markers)
}
