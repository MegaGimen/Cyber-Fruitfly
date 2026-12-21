import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { manifest } from './trial.mjs'
const dir = new URL('../results/survival2/', import.meta.url)
const ref = JSON.parse(await readFile(new URL('3-10-normal.json', dir)))
assert.equal((await manifest()).revision, ref.revision)
const make = () => halfDirect(install(new Habitat(structuredClone(ref.cfg)), lock.parameters))
const start = 47 * 3600000,
  end = start + 600000
const temp = join(process.env.CYBER_V2_STORE ?? join(tmpdir(), 'cyber-v2'), ref.signature)
let w
try {
  w = restoreTree(await readFile(join(temp, start + '.v8.gz')), () => ({ w: make() }), ref.signature).w
} catch (e) {
  if (e.code !== 'ENOENT') throw e
  w = make()
  while (w.ms < start && w.flies[0].alive) w.stepUntil(environment(w, start))
}
const copy = (x) => JSON.parse(JSON.stringify(x))
const sampleAt = (ms) => ref.trace.find((q) => q.second === ms / 1000)
assert.deepEqual(copy(sample(w)), sampleAt(start))
const init = copy(sample(w)),
  snap = saveTree(w, ref.signature)
const arms = { original: {}, remove: {}, move: {}, perBrake: { perBrake: true }, taste: { taste: true } }
const h = createHash('sha256').update(ref.signature)
for (const k of ['edge.mjs', 'EDGE.md']) h.update(await readFile(new URL(k, import.meta.url)))
const version = h.digest('hex'),
  file = new URL('edge.json', dir)
let rows = []
if (process.argv.includes('--resume'))
  try {
    const d = JSON.parse(await readFile(file))
    assert.equal(d.version, version)
    rows = d.rows
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
for (const [arm, cut] of Object.entries(arms).slice(rows.length)) {
  const v = restoreTree(snap, make, ref.signature)
  const a = v.flies[0],
    f = v.food[1],
    b = a.brain
  const x0 = f.x,
    y0 = f.y,
    x = a.x,
    y = a.y
  assert.ok(f.amount > 0 && v.food[0].amount === 0)
  if (arm === 'remove') {
    f.removed = (f.removed ?? 0) + f.amount
    f.amount = 0
  }
  if (arm === 'move') {
    f.x = v.food[0].x
    f.y = v.food[0].y
  }
  for (const obj of [v.cut, v.dark, b.wings.noContrast]) Object.assign(obj, cut)
  const initial = a.thermal.fluid.spentEnergy
  const track = []
  let maxDistance = 0,
    contact = 0,
    pressed = 0,
    walk = 0,
    step = 0,
    longest = 0,
    first = null,
    awake = 0,
    near = 0,
    lip = 0,
    foot = 0,
    next = 0
  while (v.ms < end && a.alive) {
    const px = a.x,
      py = a.y
    const ms = v.stepUntil(environment(v, end))
    const displacement = Math.hypot(a.x - x, a.y - y),
      distance = Math.hypot(a.x - x0, a.y - y0)
    maxDistance = Math.max(displacement, maxDistance)
    if (displacement >= 5) first ??= v.ms
    if (a.mech.strike) pressed += ms
    if (a.sleep.wake > 0.8) awake += ms
    if (displacement < 1) near += ms
    const d = Math.hypot(a.x - px, a.y - py)
    if (a.physical.support) {
      contact += ms
      walk += d
    }
    step = a.physical.support && distance > f.r && d / (ms * 0.001) > 0.1 ? step + ms : 0
    longest = Math.max(longest, step)
    if (a.stimulus.tarsal.some((x) => x > 0)) foot += ms
    if (a.stimulus.sweet > 0) lip += ms
    if (v.ms - start >= next) {
      track.push(
        [
          v.ms,
          a.x,
          a.y,
          a.z,
          distance,
          a.e,
          a.thermal.water,
          a.stats.foodNL,
          a.stats.waterNL,
          b.hunger,
          b.brake,
          b.halt,
          b.mouth.pump,
          a.proboscis,
          +a.physical.support,
          a.thorax.air.total,
          walk,
        ].map((k) => +k.toFixed(7)),
      )
      next += 1000
    }
    if (arm === 'original' && v.ms % 300000 === 0) assert.deepEqual(copy(sample(v)), sampleAt(v.ms))
  }
  assert.ok(v.maxError < 1e-5)
  const spent = (a.thermal.fluid.spentEnergy - initial) * 4100
  rows.push({
    arm,
    finish: copy(sample(v)),
    maxDistance,
    first,
    longest,
    contact,
    pressed,
    walk,
    near,
    foot,
    lip,
    awake,
    spent,
    track,
    error: v.maxError,
  })
  await writeFile(
    file.pathname + '.part',
    JSON.stringify({ version, init, x0, y0, radius: f.r, arms, rows }) + '\n',
  )
  await rename(file.pathname + '.part', file)
  console.log(arm, maxDistance, first, longest, walk, spent)
}
