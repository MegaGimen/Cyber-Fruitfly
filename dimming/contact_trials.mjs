import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { sample } from '../habitat/daily.mjs'
import { build, step, tag } from '../sustained/matched.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { extend } from './contact.mjs'
import { modify } from './gain.mjs'
const dir = new URL('../results/night/', import.meta.url)
const root = JSON.parse(await readFile(new URL('saturation.json', dir)))
assert.deepEqual(await seal(), lock)
const file = new URL('front-touch.json', dir)
const arms = {
  revert: { disabled: true },
  intact: {},
  antenna: { noLeg: true },
  legs: { noAntenna: true },
  noTLA: { cut: { TLA: true } },
  noMDN: { cut: { MDN: true } },
  none: { cut: { bristle: true } },
  unit: { unit: true },
}
const h = createHash('sha256').update(tag)
for (const f of ['contact.mjs', 'contact_trials.mjs', 'CONTACT.md', 'gain.mjs'])
  h.update(await readFile(new URL(f, import.meta.url)))
const setup = { hash: h.digest('hex'), arms, hours: [39, 16], seconds: 300 }
const copy = (x) => JSON.parse(JSON.stringify(x))
let rows = []
if (process.argv.includes('--resume')) {
  try {
    const { rows: before, ...other } = JSON.parse(await readFile(file))
    assert.deepEqual(setup, other)
    rows = before
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const hour of setup.hours) {
  const start = hour * 3600000,
    end = start + 300000,
    ref = root.rows.find((r) => r.arm === 'original' && r.hour === hour)
  let w
  if (process.env.CYBER_FLIGHT_STATES) {
    const blob = await readFile(join(process.env.CYBER_FLIGHT_STATES, '1-12-normal.' + start + '.v8.gz'))
    w = restoreTree(blob, () => ({ w: build(), book: {} }), tag).w
  } else {
    w = build()
    while (w.ms < start) step(w, start)
  }
  assert.deepEqual(copy(sample(w)), ref.initial)
  const bytes = saveTree(w, tag)
  for (const [arm, options] of Object.entries(arms)) {
    if (rows.find((v) => v.hour === hour && v.arm === arm)) continue
    const model = restoreTree(bytes, build, tag)
    const a = model.flies[0],
      t = a.thorax
    const before = t.air.total
    Object.assign(model.cut, options.cut)
    Object.assign(model.dark, options.cut)
    if (options.unit) modify(model, 0)
    const meter = extend(model, options)
    const history = [],
      events = t.activeFlight ? [t.activeFlight] : []
    const carry = events.length
    let time = start,
      rim = 0,
      air = 0
    while (model.ms < end && a.alive) {
      const n = t.air.total
      const dt = step(model, end)
      if (t.air.total !== n) events.push(t.activeFlight ?? t.events.at(-1))
      if (a.mech.strike) rim += dt
      if (t.air.airborne) air += dt
      if (model.ms >= time + 1000) {
        time += 1000
        history.push(
          [
            model.ms,
            a.x,
            a.y,
            a.z,
            a.e,
            a.thermal.water,
            a.stats.foodNL,
            a.stats.waterNL,
            t.air.total,
            t.landed,
            t.resolved,
            meter.changed,
            meter.tla,
            meter.mdn,
          ].map((x) => +x.toFixed(8)),
        )
      }
    }
    const finish = copy(sample(model))
    if (arm === 'revert') {
      assert.deepEqual(finish, ref.finish)
      assert.deepEqual(copy(events), ref.events)
      assert.equal(rim, ref.rim)
      assert.equal(air, ref.air)
    }
    assert.equal(events.length - carry, t.air.total - before)
    assert.ok(model.maxError < 1e-5)
    rows.push({ arm, hour, finish, meter, history, rim, air, carry, events, error: model.maxError })
    await writeFile(file.pathname + '.tmp', JSON.stringify({ ...setup, rows }) + '\n')
    await rename(file.pathname + '.tmp', file)
    console.log(
      hour,
      arm,
      rim,
      air,
      t.air.total - before,
      a.stats.foodNL - ref.initial.flies[0].consumed,
      a.e,
      meter.changed,
    )
  }
}
