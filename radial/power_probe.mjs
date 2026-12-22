// Compare antagonistic asynchronous power muscle recruitment. Use all
// original front and rear scenes, without reusing any recorded neural inputs.
import { ElevationRoom } from './elevation.mjs'
import { types } from '../motor/connect.mjs'
import { diskLab } from './disk.mjs'
import { periphery } from './platform.mjs'
import { setup } from '../unified/scenes.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const dir = new URL('../results/unified/radial/', import.meta.url).pathname
const original = ['convergence', 'rear'].flatMap((z) =>
  JSON.parse(readFileSync(dir + z + '.json')).rows.filter((x) => x.arm === 'intact'),
)
const file = dir + 'power.json'
const partial = process.env.CYBER_DISK_PROGRESS ?? file + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(partial))
    : []
const schedule = []
for (const [index, source] of original.entries())
  for (const arm of ['oldDvm', 'common', 'dvmGap', 'noTransient', 'fine', 'static'])
    schedule.push({ index, arm })
const weight = 0.98462147 * 9.81
const dlm = types.ifm.map((k) => k.startsWith('DLMn'))
const round = (x) => +x.toFixed(8)
function run({ arm, index }) {
  const reference = original[index],
    { kind, params, total } = reference
  const cfg =
    kind === 'disk'
      ? diskLab({ ...params, still: arm === 'static' })
      : periphery({ ...params, ...(arm === 'static' ? { v: 0 } : {}) })
  const opts = arm === 'fine' ? { substeps: 20 } : { [arm]: true }
  const w = new ElevationRoom(cfg, opts),
    [a] = w.flies,
    f = a.brain.wings,
    p = a.body,
    t = a.thorax
  const times = {},
    counts = Array(24).fill(0)
  let force = 0,
    stroke = 0,
    z = 0,
    above = 0,
    steps = 0
  const list = [],
    track = arm === 'common' || arm === 'oldDvm'
  const tick = (k, active, t) => {
    if (active && times[k] === undefined) times[k] = t
  }
  const millisecond = p.millisecond.bind(p)
  p.millisecond = (mask, u, rho, cut, freq) => {
    const ms = w.ms - 9 + (steps % 10)
    steps++
    let d = 0,
      e = 0
    if (mask)
      for (let j = 0; j < 24; j++)
        if ((mask >> j) & 1) {
          counts[j]++
          if (dlm[j]) d++
          else e++
        }
    tick('dlm', d, ms)
    tick('dvm', e, ms)
    millisecond(mask, u, rho, cut, freq)
    tick('quarter', p.stroke > 0.25, ms)
    tick('beat', p.stroke > 0.75, ms)
    tick('weight', p.fl + p.fr > weight, ms)
    if (track && mask) list.push([ms, mask, round(p.stroke)])
  }
  while (w.ms < total) {
    w.step()
    tick('jump', a.mech.tdt.spikes[0] + a.mech.tdt.spikes[1], w.ms)
    tick('free', !a.physical.support, w.ms)
    tick('ground', times.free !== undefined && a.physical.support, w.ms)
    tick('sustained', t.air.total, w.ms)
    tick('lift', t.force > weight, w.ms)
    force = Math.max(t.force, force)
    z = Math.max(z, a.z)
    stroke = Math.max(p.stroke, stroke)
    if (t.force > weight) above++
    assert.ok(w.maxError < 1e-5)
  }
  const end = [a.x, a.y, a.z, a.yaw].map(round)
  const sp = counts.reduce(
    (a, b, i) => {
      a[+!dlm[i]] += b
      return a
    },
    [0, 0],
  )
  if (arm === 'oldDvm') {
    assert.deepEqual(end, reference.end)
    assert.equal(reference.peak.force, round(force))
    assert.equal(reference.first.free, times.free)
    assert.equal(reference.flights, t.air.total)
  }
  return {
    arm,
    index,
    kind,
    params,
    total,
    force: round(force),
    above,
    z: round(z),
    stroke: round(stroke),
    d: sp[0],
    v: sp[1],
    counts,
    times,
    flights: t.air.total,
    confirmedMs: 10 * t.air.air,
    landed: t.landed,
    repeat: t.repeat,
    end,
    list,
  }
}
function save(p) {
  writeFileSync(p + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(p + '.tmp', p)
}
assert.equal(original.length, 39)
for (const [i, test] of schedule.entries()) {
  if (!rows[i]) {
    assert.ok(!check)
    rows.push(run(test))
    save(partial)
  }
  const r = rows[i],
    t = r.times
  assert.equal(r.index, test.index)
  assert.equal(r.arm, test.arm)
  assert.equal(
    r.counts.reduce((k, v) => k + v, 0),
    r.d + r.v,
  )
  if (
    check &&
    ([10, 2].includes(test.index) ||
      (test.arm === 'common' && [17, 22, 31, 36].includes(test.index)) ||
      process.argv.includes('--all'))
  )
    assert.deepEqual(run(test), r)
  console.log(
    i,
    r.index,
    r.arm,
    t.dlm,
    t.dvm,
    t.jump,
    t.free,
    t.ground,
    t.beat,
    t.lift,
    r.force,
    r.z,
    r.d,
    r.v,
    r.flights,
  )
}
assert.equal(rows.length, schedule.length)
if (!check) save(file)
