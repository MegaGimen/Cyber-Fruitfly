// Original 39 inputs and all static twins. The observer never drives the legs.
import { LensRoom } from './active.mjs'
import { StanceRoom, FreeMuscleRoom } from './stance.mjs'
import { diskLab } from './disk.mjs'
import { periphery } from './platform.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = new URL('../results/unified/radial/', import.meta.url).pathname
const ref = JSON.parse(readFileSync(folder + 'power.json')).filter((v) => v.arm === 'common')
const bench = process.argv.includes('--unloaded')
const merged = process.argv.includes('--active')
const Room = merged ? LensRoom : bench ? FreeMuscleRoom : StanceRoom
const file = folder + (merged ? 'stance_active.json' : bench ? 'release.json' : 'stance.json'),
  progress = process.env.CYBER_DISK_PROGRESS ?? file + '.partial'
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(progress))
    : []
const arms = [
  'intact',
  'static',
  'oldLean',
  'DNp02',
  'DNp11',
  'posture',
  'rawPads',
  'zeroRest',
  'oldLoad',
  'oldImpulse',
  'restore',
]
const optical = ['noTlink', 'noLlink', 'noSelf', 'noBack', 'PVLP024', 'LC4', 'LPLC2', 'T5']
if (merged) arms.push(...optical, 'fixedBaseline', 'localTerminal')
const plan = ref.flatMap((v, j) =>
  arms
    .filter(
      (k) =>
        !['zeroRest', 'oldLoad', 'oldImpulse', 'restore'].includes(k) ||
        [0, 2, 5, 7, 10, 11, 15, 17, 21, 23, 25, 26, 29, 31, 33, 36].includes(j),
    )
    .map((k) => ({ index: j, arm: k })),
)
const round = (x) => +x.toFixed(8) + 0
function run({ index, arm }) {
  const { kind, params, total } = ref[index]
  const cfg =
    kind === 'disk'
      ? diskLab({ ...params, still: arm === 'static' })
      : periphery({ ...params, ...(arm === 'static' ? { v: 0 } : {}) })
  const w = new Room(cfg, { [arm]: true }),
    [a] = w.flies,
    m = a.mech,
    s = m.stance,
    b = a.brain
  if (['DNp02', 'DNp11', 'posture', ...optical].includes(arm)) w.cut[arm] = true
  if (arm === 'restore') {
    w.cut.posture = true
    delete w.cut.posture
  }
  const events = [],
    series = []
  let min = 0,
    penetration = 0,
    contact = 0,
    single = 0,
    lean = 0,
    max = 0,
    leanTime = 0,
    old = 0,
    lowest = 0,
    peak = 0
  while (w.ms < total) {
    const x = a.x,
      y = a.y,
      z = a.z,
      yaw = a.yaw
    w.step()
    const amount = m.tdt.spikes[0] + m.tdt.spikes[1]
    const bias = 0.5 * (b.legs.lean[0] + b.legs.lean[1])
    if (Math.abs(bias) > Math.abs(lean)) {
      lean = bias
      leanTime = w.ms
    }
    min = Math.min(min, ...s.depth)
    if (s.depth.some((k) => k < -1e-6)) penetration++
    if (s.contact[0] + s.contact[1] === 1) single++
    if (s.contact[0] && s.contact[1]) contact++
    max = Math.max(max, a.z)
    lowest = Math.min(lowest, s.offset[0])
    peak = Math.max(peak, s.offset[0])
    if (amount !== old || s.impulse) {
      const { x: u, y: v, z: h } = s.force
      const c = Math.cos(yaw),
        d = Math.sin(yaw)
      const fx = c * u + d * v,
        fy = c * v - d * u
      events.push({
        ms: w.ms,
        spikes: m.tdt.spikes.slice(),
        pads: s.contact.slice(),
        depth: s.depth.map(round),
        pressure: s.offset.map(round),
        force: [fx, fy, h].map(round),
        impulse: round(s.impulse),
        flight: [(a.x - x) * c + (a.y - y) * d, (a.y - y) * c - (a.x - x) * d, a.z - z].map(round),
      })
      assert.ok(Number.isFinite(u + v + h))
      if (!s.rawPads && !s.override) assert.ok(!s.impulse || s.contact[0] || s.contact[1])
    }
    old = amount
    if (['intact', 'restore'].includes(arm) && w.ms % 20 === 0)
      series.push([w.ms, bias, ...s.offset, ...s.depth, a.z, a.x, a.y, a.yaw].map(round))
    assert.ok(w.maxError < 1e-5)
  }
  const cur = a.thorax
  return {
    arm,
    index,
    penetration,
    min: round(min),
    contact,
    single,
    lean: round(lean),
    leanTime,
    lowest: round(lowest),
    peak: round(peak),
    pulses: old,
    events,
    series,
    flights: cur.air.total,
    air: cur.air.air,
    landing: cur.landed,
    maxZ: round(max),
    end: [a.x, a.y, a.z, a.yaw].map(round),
  }
}
function save(p) {
  writeFileSync(p + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(p + '.tmp', p)
}
for (const [i, test] of plan.entries()) {
  if (!rows[i]) {
    assert.ok(!check)
    rows.push(run(test))
    save(progress)
  }
  const v = rows[i]
  assert.equal(v.arm, test.arm)
  assert.equal(v.index, test.index)
  if (
    check &&
    (v.index === 10 ||
      (v.arm === 'intact' && [0, 7, 17, 23, 36].includes(v.index)) ||
      process.argv.includes('--all'))
  )
    assert.deepEqual(run(test), v)
  if (v.arm === 'restore')
    assert.deepEqual(
      { ...v, arm: 'intact' },
      rows.find((t) => t.index === v.index),
    )
  if (v.arm === 'posture') assert.equal(v.lean, 0)
  console.log(
    i,
    v.index,
    v.arm,
    v.min,
    v.contact,
    v.lean,
    v.pulses,
    v.events.filter((q) => q.impulse).length,
    v.flights,
    v.maxZ,
  )
}
assert.equal(rows.length, plan.length)
if (!check) save(file)
