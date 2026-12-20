import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { sample, environment } from '../habitat/daily.mjs'
import { Habitat } from '../habitat/world.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import { mean } from '../motor/connect.mjs'
import { audit } from '../sustained/matched.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import origin from '../night/freeze.json' with { type: 'json' }
const columns =
  'ms x y z vx vy vz supported peakStroke frequency force extraBody obstruction tonic DNgDrive boost arrest unloaded DNa10 transfer legData reach lower upper near front OA odor brake pressure contact hunger wake temp pulse calcium windX windY startDrive raise ifm wingLoss gain wingCS power verticalWind ev'.split(
    ' ',
  )
const read = async (p) =>
  JSON.parse(await readFile(new URL('../results/night/' + p + '.json', import.meta.url)))
const h = createHash('sha256')
for (const f of [
  'descent.mjs',
  'DESCENT.md',
  '../sustained/matched.mjs',
  '../wake/registration.json',
  '../night/freeze.json',
])
  h.update(await readFile(new URL(f, import.meta.url)))
const version = h.digest('hex')
const folder = new URL('../results/night/', import.meta.url)
const fromFile = process.env.CYBER_FLIGHT_STATES
const large = { x: 152, y: 132, z: 138 }
const create = (spec, room) =>
  install(
    new Habitat({ ...structuredClone(spec.cfg), ...(room ? { limits: { ...large } } : {}) }),
    lock.parameters,
  )
async function atomic(path, b) {
  await writeFile(path + '.part', b)
  await rename(path + '.part', path)
}
function measure(w) {
  const a = w.flies[0],
    f = a.brain.wings,
    g = a.brain.environment.flight
  const v = [
    ...audit(w),
    g.driveMean,
    mean(f.raise),
    mean(f.ifm),
    a.thorax.loss,
    a.physical.sweepGain ?? 1,
    mean(f.wingCS),
    a.thermal.metabolic,
    mean(a.thorax.airflow.vertical),
    g.evidence,
  ]
  assert.ok(v.length === columns.length && v.every(Number.isFinite))
  return v.map((x) => +x.toFixed(8))
}
async function reconstruct(spec, room) {
  const key = room ? 'day' : String(spec.cfg.layout)
  const dest = new URL('descent-' + key + '.json', folder).pathname
  const tag = version + key
  const local = join(tmpdir(), 'cf21-descent-' + tag)
  const make = () => create(spec, room)
  const ref = room
    ? await read('room100/days/' + spec.id)
    : (await read('space')).rows.find((v) => v.id === spec.id && v.hour === 16 && v.arm === 'large')
  const history = room ? ref.book.events.map((q) => q.episode) : ref.events.map((q) => q.event)
  const expected = history.filter((q) => q.touch !== null).reduce((a, b) => (a.impact > b.impact ? a : b))
  const stop = Math.round(expected.touch * 1000),
    start = stop - 5000
  let w
  try {
    w = restoreTree(await readFile(local), make, tag)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  if (!w) {
    if (!room && fromFile) {
      const blob = await readFile(join(fromFile, spec.id + '.57600000.v8.gz'))
      w = restoreTree(blob, () => ({ w: make(), book: {} }), ref.tag).w
    } else w = make()
  }
  const step = () => w.stepUntil(environment(w, 1800000 * (1 + Math.floor(w.ms / 1800000))))
  if (!room) {
    while (w.ms < 57600000) step()
    assert.deepEqual(JSON.parse(JSON.stringify(sample(w))), ref.init)
    w.limits = { ...large }
  }
  let checked = 0
  const trace = room ? new Map(ref.book.trace.map((v) => [v.second, v])) : null
  while (w.ms < start) {
    step()
    if (room && w.ms % 300000 === 0) {
      assert.deepEqual(JSON.parse(JSON.stringify(sample(w))), trace.get(w.t))
      checked++
      if (w.ms % 1800000 === 0) {
        await atomic(local, saveTree(w, tag))
        console.log(key, w.ms / 3600000, checked, process.resourceUsage().maxRSS)
      }
    }
  }
  assert.equal(w.ms, start)
  await atomic(local + '.start', saveTree(w, tag))
  const rows = [measure(w)]
  while (w.ms < stop) {
    step()
    rows.push(measure(w))
  }
  assert.equal(w.ms, stop)
  const actual = w.flies[0].thorax.events.at(-1)
  assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected)
  if (room) {
    const shot = ref.book.events.find((e) => e.start === actual.start)
    for (const [ms, vz, force, reach] of shot.tail) {
      const z = rows.find((a) => a[0] === ms)
      assert.ok(
        Math.abs(z[6] - vz) < 1e-6 && Math.abs(z[10] - force) < 1e-6 && Math.abs(z[20] - reach) < 1e-6,
      )
    }
  }
  await atomic(
    dest,
    JSON.stringify({ version, tag, columns, id: spec.id, room, start, stop, actual, rows }) + '\n',
  )
  console.log('verified', key, stop, actual.impact)
}
assert.deepEqual(await seal(), lock)
for (const name of process.argv.slice(2)) {
  assert.ok(['1', '2', 'day'].includes(name))
  await reconstruct(origin.crossing[name === '2' ? 1 : 0], name === 'day')
}
