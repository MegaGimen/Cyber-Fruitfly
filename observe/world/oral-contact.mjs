// The feeding trajectory can change before mouth contact. Capture the
// afferent traces from free motion, then replay them into separate oral
// preparations. No replay can write to the live animal.
import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { World } from '../../endocrine/life.mjs'
import { oralSenses, ingest } from '../../endocrine/feeding.mjs'
import { OralFeedback } from '../../motor/oral.mjs'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'

const root = new URL('../../results/world/', import.meta.url)
const file = new URL('oral-contact.json', root)
const read = async (p) => JSON.parse(await readFile(p))
const write = (p, v) => writeFile(p, JSON.stringify(v) + '\n')
const protocols = [false, true].flatMap((frontAdapt) =>
  ['scene-1', 'oldOral-1'].map((t) => ({
    trial: t,
    seed: 495,
    scene: 1,
    steps: 900,
    tdt: true,
    grip: 'feedback',
    frontAdapt,
    ...(t === 'oldOral-1' ? { cut: 'oldOral' } : {}),
  })),
)
const cols = ['lipLeft', 'lipRight', 'gustatory', 'mn', 'tempo']
function measure(engine, spec) {
  const tape = []
  let food
  const r = trial(
    engine,
    spec,
    (w, k) => {
      const a = w.flies[0],
        s = a.physical.stimulus
      if (k === 1) {
        const { nutrition, protein, sweetness, amount } = w.food[0]
        food = { nutrition, protein, sweetness, amount }
      }
      assert.equal(
        !!a.physical.mouth,
        s.lipTouch.some((v) => v > 0),
      )
      tape.push([...s.lipTouch, a.brain.gustatory, a.brain.mn, a.thermal.tempo])
    },
    { subframes: false },
  )
  return { ...r, food, tape }
}
function replay(record, circuit, drive = 'recorded', short = false) {
  const a = new World(32, 'empty').flies[0]
  const patch = { ...record.food }
  const { mouth, feeding } = a.brain
  const cut = { [circuit]: true }
  const s = {}
  if (!cut.oldOral) s.oral = new OralFeedback()
  a.thermal = {}
  a.e = 0.58
  let first = null,
    wet = 0,
    run = 0,
    maxRun = 0,
    count = 0,
    open = null
  for (const [j, [L, R, taste, mn, tempo]] of record.tape.entries()) {
    // Two wet samples in the brief clamp, preserving their original timing,
    // side and extension inputs. The freely moving tests are never clipped.
    const dry = short && wet >= 2
    const present = !dry && !!(L || R)
    s.lipTouch = dry ? [0, 0] : [L, R]
    if (present) {
      if (!run) count++
      wet++
      maxRun = Math.max(maxRun, ++run)
    } else run = 0
    a.thermal.tempo = tempo
    a.endocrine.secrete(a, cut)
    oralSenses(a, s)
    s.oral?.input(s, cut)
    mouth.update(drive === 'recorded' ? taste : 1, drive === 'recorded' ? mn : 1, cut, s.oral)
    feeding.update(s, mouth.pump, cut)
    const u = {}
    mouth.write(u)
    feeding.write(u)
    a.command = u
    ingest(a, present ? patch : null)
    if (mouth.open > 0.05) open ??= j + 1
    if (a.foodIntake > 0) first ??= j + 1
  }
  assert.ok(Math.abs(patch.amount + a.foodIntake + a.digest.volume - record.food.amount) < 1e-7)
  return {
    circuit,
    drive,
    short,
    wet,
    episodes: count,
    longest: maxRun,
    firstSpread: open,
    firstIngestion: first,
    ingested: +a.foodIntake.toFixed(6),
    residual: +a.digest.volume.toFixed(6),
    sips: a.digest.sips,
  }
}
function comparisons(record) {
  const out = []
  for (const drive of ['recorded', 'fixed'])
    for (const circuit of ['intact', 'oldOral', 'labellarTouch', 'MN11']) {
      out.push(replay(record, circuit, drive), replay(record, circuit, drive, true))
    }
  return out
}
async function check(data) {
  assert.deepEqual(data.columns, cols)
  assert.equal(data.rows.length, protocols.length)
  const transfer = await read(new URL('oral-transfer.json', root))
  const reference = [
    await read(new URL('twitch.json', root)),
    await read(new URL('contrast-primary.json', root)),
  ]
  for (const [i, row] of data.rows.entries()) {
    for (const [k, v] of Object.entries(protocols[i])) assert.equal(row[k], v)
    const full = reference[+row.frontAdapt].find((t) => t.trial === row.trial)
    const a = row.animals[0]
    assert.equal(row.poseDigest, full.poseDigest)
    assert.deepEqual(row.animals, full.animals)
    assert.equal(row.tape.length, row.steps)
    assert.ok(row.tape.every((t) => t.length === cols.length && t.every(Number.isFinite)))
    assert.deepEqual(row.replay, comparisons(row))
    const native = row.replay.find(
      (t) => t.circuit === (row.cut || 'intact') && t.drive === 'recorded' && !t.short,
    )
    assert.equal(native.wet, a.tasteTicks)
    assert.equal(native.sips, a.gulps)
    assert.equal(native.firstIngestion, a.firstIngestion)
    assert.equal(native.firstSpread, a.firstSpread)
    assert.equal(native.ingested, a.intake)
    assert.equal(native.residual, a.oralBolus)
    if (row.cut === 'oldOral') {
      const forecast = transfer[row.frontAdapt ? 'changed' : 'source']
      assert.equal(forecast.contactSamples, native.wet)
      assert.equal(forecast.intake, native.ingested)
      assert.equal(forecast.replicated, native.wet > 0 && native.ingested === 0)
    }
    for (const r of row.replay) {
      if (r.circuit === 'labellarTouch' || r.circuit === 'MN11') assert.equal(r.ingested, 0)
      if (r.short) assert.equal(r.wet, Math.min(2, a.tasteTicks))
      if (r.short && r.drive === 'fixed') {
        if (r.circuit === 'oldOral') assert.ok(r.ingested === 0 && r.residual > 0)
        if (r.circuit === 'intact') assert.ok(r.ingested > 0 && r.residual < 1e-6)
      }
    }
    console.log(
      row.frontAdapt ? 'L2' : 'static',
      row.trial,
      'contact samples',
      native.wet,
      'episodes',
      native.episodes,
      'longest',
      native.longest,
      'actual',
      a.intake,
      'replayed intact/old',
      row.replay[0].ingested,
      row.replay[2].ingested,
    )
  }
}
if (process.argv.includes('--check')) await check(await read(file))
else {
  const cache = process.env.TRIAL_DIR
  if (cache) await mkdir(cache, { recursive: true })
  const rows = []
  let runtime
  for (const spec of protocols) {
    const path = cache && resolve(cache, spec.trial + '-' + spec.frontAdapt + '.json')
    let record
    if (path && process.argv.includes('--resume')) {
      try {
        record = await read(path)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    if (!record) {
      runtime ??= await loadRuntime(true)
      record = measure(runtime, spec)
      if (path) await write(path, record)
    }
    const replayed = comparisons(record)
    rows.push({ ...record, replay: replayed })
    console.log(
      spec.trial,
      spec.frontAdapt,
      record.animals[0].intake,
      replayed[0].ingested,
      replayed[2].ingested,
    )
  }
  const data = { columns: cols, rows }
  await check(data)
  await write(file, data)
}
