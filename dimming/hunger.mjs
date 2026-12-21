import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { sample, environment } from '../habitat/daily.mjs'
import { Habitat } from '../habitat/world.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import origin from '../night/freeze.json' with { type: 'json' }

const hash = (x) => createHash('sha256').update(x).digest('hex')
const copy = (x) => JSON.parse(JSON.stringify(x))
const read = async (p) => JSON.parse(await readFile(p))
const code = hash(await readFile(new URL('../night/extended.mjs', import.meta.url)))
const arms = {
  revert: {},
  composite: { composite: true },
  direct: { direct: true },
  remove: { composite: true, direct: true },
}
const version = hash(
  await Promise.all(
    ['hunger.mjs', 'HUNGER.md', '../motor/initiation.mjs'].map((k) =>
      readFile(new URL(k, import.meta.url), 'utf8'),
    ),
  ).then((parts) => parts.join('')),
)
assert.deepEqual(await seal(), lock)
const args = process.argv.slice(2)
const spec = origin.crossing.find((v) => v.id === args[0]),
  hour = Number(args[1])
assert.ok(spec && [16, 39].includes(hour))
const start = hour * 3600000,
  stop = start + 300000
const tag = hash(JSON.stringify([lock.tag, lock.hashes, lock.parameters, code, spec]))
const make = () => install(new Habitat(structuredClone(spec.cfg)), lock.parameters)
const out = new URL('../results/night/hunger-' + spec.id + '-' + hour + '.json', import.meta.url)
const setup = { tag, id: spec.id, hour, version, arms }
let rows = []
if (args.includes('--resume')) {
  try {
    const { rows: prev, ...header } = await read(out)
    assert.deepEqual(header, setup)
    rows = prev
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
const dir = process.env.CYBER_FLIGHT_STATES
let w
if (dir) {
  const buffer = await readFile(join(dir, spec.id + '.' + start + '.v8.gz'))
  w = restoreTree(buffer, () => ({ w: make(), book: {} }), tag).w
} else {
  w = make()
  while (w.ms < start && w.flies[0].alive) w.stepUntil(environment(w, start))
}
if (!w.flies[0].alive) {
  console.log(spec.id, 'died before window', hour, w.ms)
  process.exit(0)
}
assert.equal(w.ms, start)
const blob = saveTree(w, tag)
for (const [arm, opts] of Object.entries(arms).slice(rows.length)) {
  const v = restoreTree(blob, make, tag)
  const init = copy(sample(v))
  const a = v.flies[0],
    t = a.thorax
  const gate = a.brain.environment.flight
  const read = gate.afferents.bind(gate)
  const meter = { oa: 0, hunger: 0, akhr: 0, ground: 0 }
  let stamp = v.ms
  if (opts.composite) gate.hunger = 0
  gate.afferents = (brain, s, cut) => {
    const dt = v.ms - stamp
    stamp = v.ms
    meter.akhr += dt * brain.akhr
    meter.hunger += dt * brain.hunger
    const keep = brain.akhr
    if (opts.direct) brain.akhr = 0
    try {
      read(brain, s, cut)
    } finally {
      brain.akhr = keep
    }
    meter.oa += dt * gate.oa
  }
  const events = t.activeFlight ? [t.activeFlight] : []
  const carry = events.length
  let air = 0,
    wall = 0,
    until = start
  const path = []
  while (v.ms < stop && a.alive) {
    const px = a.x,
      py = a.y
    const count = t.air.total
    const dt = v.stepUntil(environment(v, stop))
    if (count < t.air.total) events.push(t.activeFlight ?? t.events.at(-1))
    if (a.physical.support) meter.ground += Math.hypot(a.x - px, a.y - py)
    if (a.mech.strike) wall += dt
    if (t.air.airborne) air += dt
    if (v.ms >= until + 1000) {
      until += 1000
      path.push(
        [
          v.ms,
          a.x,
          a.y,
          a.z,
          a.e,
          a.thermal.water,
          a.stats.foodNL,
          a.stats.waterNL,
          t.air.total,
          t.landed,
          meter.ground,
        ].map((x) => +x.toFixed(7)),
      )
    }
  }
  assert.ok(v.maxError < 1e-5)
  rows.push({ arm, init, finish: copy(sample(v)), wall, air, meter, events, carry, path, error: v.maxError })
  await writeFile(out.pathname + '.part', JSON.stringify({ ...setup, rows }) + '\n')
  await rename(out.pathname + '.part', out)
  console.log(
    spec.id,
    hour,
    arm,
    wall,
    air,
    events.length - carry,
    a.stats.foodNL - init.flies[0].consumed,
    a.e,
  )
}
