import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment } from '../habitat/daily.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { extend } from '../dimming/contact.mjs'
import { manifest } from './trial.mjs'
const root = new URL('../results/survival2/', import.meta.url)
const ref = JSON.parse(await readFile(new URL('3-01-normal.json', root)))
assert.equal((await manifest()).revision, ref.revision)
const make = () => halfDirect(install(new Habitat(structuredClone(ref.cfg)), lock.parameters))
const start = 41 * 3600000,
  end = start + 300000
const dir = join(process.env.CYBER_V2_STORE ?? join(tmpdir(), 'cyber-v2'), ref.signature)
let w
try {
  const buf = await readFile(join(dir, start + '.v8.gz'))
  w = restoreTree(buf, () => ({ w: make() }), ref.signature).w
} catch (e) {
  if (e.code !== 'ENOENT') throw e
  w = make()
  while (w.ms < start && w.flies[0].alive) w.stepUntil(environment(w, start))
}
assert.equal(w.ms, start)
const snap = saveTree(w, ref.signature)
const copy = (x) => JSON.parse(JSON.stringify(x))
const init = copy(sample(w))
assert.deepEqual(
  ref.trace.find((q) => q.second === start / 1000),
  init,
)
const arms = {
  original: {},
  remove: {},
  BiT: { BiT: true },
  taste: { ppk28: true },
  initiation: { initiation: true },
  lit: {},
  antenna: {},
  compass: { noContrast: true },
}
const h = createHash('sha256')
for (const k of ['FAILURE.md', 'failure.mjs', '../dimming/contact.mjs'])
  h.update(await readFile(new URL(k, import.meta.url)))
const version = h.digest('hex')
const path = new URL('failure.json', root)
const rows = []
if (process.argv.includes('--resume'))
  try {
    const d = JSON.parse(await readFile(path))
    assert.equal(d.version, version)
    assert.equal(d.signature, ref.signature)
    rows.push(...d.rows)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
for (const [arm, cut] of Object.entries(arms).slice(rows.length)) {
  const v = restoreTree(snap, make, ref.signature)
  const a = v.flies[0],
    f = v.food[1],
    b = v.food[2]
  assert.ok(f.amount > 0 && !f.pure && b.pure && v.food[0].amount === 0)
  if (arm === 'remove') {
    b.removed = (b.removed ?? 0) + b.amount
    b.amount = 0
  }
  if (arm === 'antenna') extend(v, { noLeg: true })
  for (const entry of [v.cut, v.dark, a.brain.wings.noContrast]) Object.assign(entry, cut)
  const initial = copy(a.reserves)
  let len = 0,
    flight = 0,
    tarsal = 0,
    lips = 0,
    water = 0,
    near = Infinity,
    minZ = Infinity,
    bit = 0,
    next = 0
  const track = []
  while (v.ms < end && a.alive) {
    const x = a.x,
      y = a.y,
      barrier = environment(v, end)
    if (arm === 'lit') v.light = 1
    const dt = v.stepUntil(barrier),
      s = a.stimulus
    if (a.physical.support) len += Math.hypot(x - a.x, y - a.y)
    if (a.thorax.activeFlight) flight += dt
    if (s.tarsal.some((q) => q > 0)) tarsal += dt
    if (s.lipTouch.some((q) => q > 0)) lips += dt
    if (s.waterLips.some((q) => q > 0)) water += dt
    bit += s.biT * dt
    if (f.amount > 0) {
      const distance = Math.hypot(a.x - f.x, a.y - f.y)
      if (distance < near) {
        near = distance
        minZ = a.z
      }
    }
    if (v.ms - start >= next) {
      track.push(
        [
          v.ms,
          a.x,
          a.y,
          a.z,
          a.e,
          a.thermal.water,
          a.stats.foodNL,
          a.stats.waterNL,
          s.biT,
          a.brain.hunger,
          a.thorax.air.total,
        ].map((q) => +q.toFixed(7)),
      )
      next += 1000
    }
  }
  const finish = copy(sample(v))
  if (arm === 'original')
    assert.deepEqual(
      finish,
      ref.trace.find((q) => q.second === end / 1000),
    )
  assert.ok(v.maxError < 1e-5)
  const cost = Object.fromEntries(
    ['basal', 'stroke', 'walking'].map((k) => [k, (a.reserves[k] - initial[k]) * 4100]),
  )
  rows.push({
    arm,
    track,
    near,
    minZ,
    tarsal,
    lips,
    water,
    bit,
    len,
    flight,
    cost,
    finish,
    error: v.maxError,
  })
  await writeFile(
    path.pathname + '.part',
    JSON.stringify({ version, signature: ref.signature, init, arms, rows }) + '\n',
  )
  await rename(path.pathname + '.part', path)
  console.log(
    arm,
    flight,
    tarsal,
    lips,
    water,
    a.stats.foodNL - init.flies[0].consumed,
    a.stats.waterNL - init.flies[0].drank,
    a.e,
  )
}
