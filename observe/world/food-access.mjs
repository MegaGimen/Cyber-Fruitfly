// Bench-only protocols. The clock changes only the availability of the
// external food patch. The live page does so only on a user operation.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { trial } from './study.mjs'
import { foodTreatments as treatments } from './protocols.mjs'
import { loadRuntime } from './node.mjs'

const root = new URL('../../results/world/', import.meta.url)
const basic = process.argv.includes('--basic')
const file = new URL((basic ? 'baseline/' : '') + 'food-access.json', root)
if (!basic) for (const condition of treatments) condition.grip = 'feedback'
const hash = () => createHash('sha256')
const fixed = (v) => +v.toFixed(7)
const checkpoints = [
  800, 801, 850, 900, 1000, 1001, 1050, 1100, 1200, 1600, 2000, 2400, 3000, 4500, 6000, 7500,
]
function sample(w, tick) {
  const a = w.flies[0]
  const p = a.physical
  return {
    tick,
    patch: fixed(w.food[0].amount),
    setAside: fixed(w.rig.heldFood?.[0] ?? 0),
    lipContact: !!p.mouth,
    tarsal: fixed(Math.max(...p.tastePads)),
    odor: p.olfactory.map(fixed),
    oralBolus: fixed(a.digest.volume),
    intake: fixed(a.foodIntake),
    crop: fixed(a.digest.crop),
    insulin: fixed(a.h.insulin),
    akh: fixed(a.h.akh),
    tyramine: fixed(a.h.tyramine),
    energy: fixed(a.e),
    arousal: fixed(a.brain.environment.flight.oa),
    drive: fixed(a.brain.environment.flight.output),
    wing: fixed(a.body.stroke),
    air: a.physical.flights.airborne,
    takeoffs: p.flights.total,
  }
}
function measure(runtime, caseSpec) {
  const trace = [],
    digest = hash(),
    through = {}
  let held = 0
  const result = trial(runtime, caseSpec, (w, k) => {
    digest.update(Float32Array.from(w.flies[0].physical.pose))
    if ([800, 1000, 2400].includes(k)) through[k] = digest.copy().digest('hex')
    if (checkpoints.includes(k)) trace.push(sample(w, k))
    if (caseSpec.move.includes(k)) {
      const pose = w.flies[0].physical.pose.slice()
      const before = trace.at(-1)
      const away = !w.rig.heldFood
      assert.ok(w.rig.setFoodAside(away))
      const after = sample(w, k)
      assert.deepEqual(w.flies[0].physical.pose, pose)
      assert.deepEqual(after, { ...before, patch: before.setAside, setAside: before.patch })
      held = after.setAside
    }
  })
  return { ...result, through, trace, held }
}
async function archive(name) {
  const text = await readFile(new URL(name + '-tdt.csv', root), 'utf8')
  const d = hash()
  for (const line of text.trim().split('\n').slice(1))
    d.update(Float32Array.from(line.split(',').slice(-109), Number))
  return d.digest('hex')
}
async function check(rows) {
  assert.equal(rows.length, treatments.length)
  const [withdraw, returned, full, tiny] = rows
  assert.equal(full.through[2400], await archive('small-drop'))
  assert.equal(tiny.through[2400], await archive('one-sip'))
  assert.equal(withdraw.through[1000], returned.through[1000])
  for (const [i, r] of rows.entries()) {
    for (const [name, value] of Object.entries(treatments[i])) assert.deepEqual(r[name], value)
    assert.equal(r.animals.length, 1)
    assert.ok(!r.stimulus.length && !r.cut && r.animals[0].cns.spikes > 0)
    const a = r.animals[0]
    assert.equal(a.takeoffs, a.flights.length)
    assert.equal(
      a.flights.reduce((sum, x) => sum + x.air, 0),
      a.airTicks,
    )
    assert.ok(Math.abs(r.remaining[0] + r.held + a.oralBolus + a.intake - r.portion) < 4e-6)
    assert.deepEqual(
      r.trace.map((s) => s.tick),
      checkpoints.filter((k) => k <= r.steps),
    )
    for (const s of r.trace) {
      assert.ok(Math.abs(s.patch + s.setAside + s.intake + s.oralBolus - r.portion) < 5e-7)
      assert.equal(s.setAside > 0, r.move.filter((k) => k < s.tick).length === 1)
      if (s.setAside > 0) assert.equal(s.tarsal, 0)
    }
    if (r.portion === 0.1) {
      assert.equal(r.through[800], full.through[800])
      assert.deepEqual(r.trace[0], full.trace[0])
      assert.ok(a.firstIngestion && a.firstIngestion < 800 && r.trace[0].tarsal > 0)
    }
    if (r.move.length) {
      assert.deepEqual(r.trace[1].tarsal, 0)
      assert.ok(Math.max(...r.trace[1].odor) > 0)
      assert.notEqual(r.poseDigest, full.through[2400])
    }
    console.log(
      r.name,
      a.firstIngestion,
      'remaining',
      ...r.remaining,
      'removed',
      r.held,
      'flights after 8s',
      a.flights.filter((x) => x.start > 800).map((x) => x.start / 100),
    )
  }
  assert.equal(withdraw.animals[0].foodDepleted, null)
  assert.ok(withdraw.held > 0 && returned.held === 0)
}
const cache = process.env.TRIAL_DIR
if (process.argv.includes('--check')) await check(JSON.parse(await readFile(file)))
else {
  const rows = []
  if (cache) await mkdir(cache, { recursive: true })
  let runtime
  for (const spec of treatments) {
    const path = cache && resolve(cache, spec.name + '.json')
    let row
    if (path && process.argv.includes('--resume')) {
      try {
        row = JSON.parse(await readFile(path))
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    if (!row) {
      runtime ??= await loadRuntime(true)
      row = measure(runtime, spec)
      if (path) await writeFile(path, JSON.stringify(row, null, 2) + '\n')
    }
    rows.push(row)
    const a = row.animals[0]
    console.log('completed', spec.name, a.takeoffs, 'flights, intake', a.intake, 'held', row.held)
  }
  await check(rows)
  await writeFile(file, JSON.stringify(rows, null, 2) + '\n')
}
