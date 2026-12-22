// Controlled single-body tests. All readouts are downstream observations.
// For a single animal the same local connectome circuits as the live worker run.
import { VentralRoom } from './ventral.mjs'
import { CompoundRoom } from './room.mjs'
import { periphery } from './platform.mjs'
import { diskLab } from './disk.mjs'
import { id, types } from '../motor/connect.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const rear = process.argv.includes('--posterior')
const extended = rear || process.argv.includes('--ventral')
const file = rear ? 'rear' : extended ? 'convergence' : 'coupled'
const dest = new URL('../results/unified/radial/' + file + '.json', import.meta.url).pathname
const control =
  extended && !rear
    ? JSON.parse(readFileSync(new URL('../results/unified/radial/coupled.json', import.meta.url))).rows
    : null
const additional = [
  'lower',
  'inhibit',
  'legIN',
  'postR',
  'postL',
  'Vleft',
  'Vright',
  'TDTleft',
  'TDTright',
  'DNp11',
  'DNp02',
  'DNp06',
]

const check = process.argv.includes('--check')
const ms = process.env.CYBER_DISK_PROGRESS ?? dest + '.partial'
const plan = []
const arms = [
  'intact',
  'stop',
  'away',
  'occluded',
  'LC4',
  'LPLC2',
  'T5',
  'gf',
  'long',
  'TTMn',
  'noRelay',
  'PVLP151',
  'neither',
  'restore',
]
for (const az of [0, -45, 45])
  for (const rv of [8, 14, 40, 70, 140])
    plan.push({
      params: { az, rv },
      kind: 'disk',
      arms: az === 0 || rv === 40 ? arms : ['intact', 'stop', 'LC4', 'LPLC2', 'gf', 'long'],
    })
for (const p of [
  { az: 23, rv: 14, dx: 1.3, dy: -3.1, seed: 860839, yaw: 0.08 },
  { az: -32, rv: 40, dx: -3, dy: 1.17, yaw: -0.16, seed: 333467 },
])
  plan.push({ params: p, kind: 'disk', arms })
for (const p of [
  {},
  { seed: 174011, direction: -1, v: 144, y: 1.3, x: 47.7, yaw: -0.12 },
  { seed: 552451, v: 97, y: 3.1, x: 47.2, yaw: 0.17 },
  { seed: 882617, direction: -1, v: 206, y: 4.2, x: 46, yaw: 0.06 },
  { across: true, direction: -1 },
  { across: true, direction: 1 },
])
  plan.push({
    params: p,
    kind: 'ball',
    arms: arms.filter((t) => t !== 'away' && (!p.across || t !== 'occluded')),
  })
if (extended)
  for (const [j, op] of plan.entries()) {
    op.arms = [
      'intact',
      'historical',
      'orientation',
      'poolOnly',
      'joinOnly',
      'inhibitoryTTM',
      'dnp11IN',
      'longOutput',
      'stop',
    ]
    if ([0, 2, 5, 7, 10, 12, 15, 16, 17, 18, 21].includes(j)) {
      op.arms.push(
        'legIN',
        'long_inhibit',
        'long_lower',
        'long_legIN',
        'IN07B023',
        'IN21A026',
        'IN21A027',
        'AN18B001',
        'oldOrder',
        'gf',
        'long',
        'TTMn',
        'LC4',
        'LPLC2',
        'restore',
      )
      if (op.kind === 'disk') op.arms.push('away', 'occluded')
    }
  }
if (rear) {
  plan.length = 0
  for (const sign of [-1, 1])
    for (const az of [70, 90, 115, 135])
      for (const rv of [14, 40]) {
        plan.push({
          kind: 'disk',
          params: { az: sign * az, rv },
          arms: [
            'intact',
            'historical',
            'orientation',
            'poolOnly',
            'joinOnly',
            'inhibitoryTTM',
            'dnp11IN',
            'longOutput',
            'stop',
            'away',
            'gf',
            'long',
            'TTMn',
            'restore',
          ],
        })
      }
}
const schedule = plan.flatMap(({ params, kind, arms }, trial) =>
  arms.map((arm) => ({ trial, params, kind, arm })),
)
const rounded = (x) => +x.toFixed(8)
const key = [
  'LC4L',
  'LC4R',
  'LPLC2L',
  'LPLC2R',
  'inR',
  'inL',
  'gfR',
  'gfL',
  'long',
  'jump',
  'tdt',
  'ifm',
  'stroke',
  'force',
  'z',
  'support',
]
if (extended) key.push(...additional)
function run({ params, kind, arm, trial }) {
  const shield = arm === 'occluded'
  const cfg =
    kind === 'disk'
      ? diskLab({ ...params, still: arm === 'stop', reverse: arm === 'away', shield })
      : periphery({ ...params, shield, ...(arm === 'stop' ? { v: 0 } : {}) })
  const w = extended
      ? new VentralRoom(cfg, {
          oldLong: ['historical', 'orientation', 'poolOnly'].includes(arm),
          oldPool: ['historical', 'orientation', 'joinOnly'].includes(arm),
          oldOrder: ['historical', 'oldOrder'].includes(arm),
        })
      : new CompoundRoom(cfg),
    [a] = w.flies,
    b = a.brain,
    f = b.wings,
    t = a.thorax,
    q = a.optics
  if (['T5', 'LC4', 'LPLC2', 'gf', 'long', 'TTMn', 'noRelay', 'PVLP151'].includes(arm)) w.cut[arm] = true
  if (
    extended &&
    [
      'inhibitoryTTM',
      'dnp11IN',
      'longOutput',
      'legIN',
      'long_inhibit',
      'long_lower',
      'long_legIN',
      'IN07B023',
      'IN21A026',
      'IN21A027',
      'AN18B001',
    ].includes(arm)
  )
    w.cut[arm] = true
  if (arm === 'neither') Object.assign(w.cut, { LC4: true, LPLC2: true })
  if (arm === 'restore') {
    w.cut.LC4 = true
    w.cut.LPLC2 = true
    delete w.cut.LC4
    delete w.cut.LPLC2
  }
  const first = {},
    peak = {},
    when = {},
    series = []
  const total = kind === 'disk' ? Math.ceil(Math.max(1100, params.rv * 6.596 + 610) / 10) * 10 : 1500
  while (w.ms < total) {
    w.step()
    const vals = [
      ...q.velocity.sum,
      ...q.sum,
      ...f.buf.gf,
      ...f.gf,
      Math.max(...f.long),
      Math.max(...f.jump),
      a.mech.tdt.spikes[0] + a.mech.tdt.spikes[1],
      t.spikes,
      a.body.stroke,
      t.force,
      a.z,
      +a.physical.support,
    ]
    if (extended) {
      const l = b.environment.flight,
        tdt = a.mech.tdt
      vals.push(
        Math.max(...l.lower),
        Math.max(...l.inhibit),
        Math.max(...l.legIN),
        ...l.buf.jump,
        ...tdt.voltage,
        ...tdt.spikes,
        Math.max(...f.long.slice(6)),
        Math.max(...f.long.slice(0, 2)),
        Math.max(...f.long.slice(4, 6)),
      )
    }
    if (w.ms === 10) assert.ok(Math.max(...vals.slice(0, 4)) < 1e-12)
    for (const [j, k] of key.entries()) {
      const v = vals[j]
      assert.ok(Number.isFinite(v))
      if (v > 1e-7) first[k] ??= w.ms
      if (!(k in peak) || v > peak[k]) {
        peak[k] = v
        when[k] = w.ms
      }
    }
    if (!a.physical.support) first.free ??= w.ms
    if (t.air.total) first.flight ??= w.ms
    if (arm === 'intact' || arm === 'restore') series.push([w.ms, ...vals.map(rounded)])
    assert.ok(w.maxError < 1e-5)
  }
  for (const k in peak) peak[k] = rounded(peak[k])
  return {
    trial,
    params,
    kind,
    arm,
    total,
    peak,
    first,
    when,
    series,
    flights: t.air.total,
    air: t.air.air,
    repeat: t.repeat,
    landed: t.landed,
    end: [a.x, a.y, a.z, a.yaw].map(rounded),
  }
}
const data = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(ms))
    : { key: ['ms', ...key], gf: id.gf, long: types.long, rows: [] }
const { rows } = data
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(data) + '\n')
  renameSync(file + '.tmp', file)
}
assert.deepEqual(data.key, ['ms', ...key])
for (const [index, test] of schedule.entries()) {
  if (!rows[index]) {
    assert.ok(!check)
    rows.push(run(test))
    save(ms)
  }
  const r = rows[index],
    p = r.peak
  for (const k of Object.keys(test)) assert.deepEqual(r[k], test[k])
  if (
    check &&
    (test.trial === 2 ||
      ([5, 7, 15, 17, 21].includes(test.trial) && test.arm === 'intact') ||
      process.argv.includes('--all'))
  )
    assert.deepEqual(run(test), r)
  if (test.arm === 'restore')
    assert.deepEqual(
      { ...r, arm: 'intact' },
      rows.find((v) => v.trial === test.trial),
    )
  if (test.arm === 'historical' && control) {
    const reference = control.find((v) => v.trial === test.trial && v.arm === 'intact')
    for (const k of ['first', 'peak', 'when'])
      for (const [metric, value] of Object.entries(reference[k])) assert.equal(r[k][metric], value)
    for (const k of ['end', 'flights', 'air', 'repeat', 'landed']) assert.deepEqual(r[k], reference[k])
  }
  if (test.arm === 'longOutput')
    assert.deepEqual(
      { ...r, arm: 'poolOnly' },
      rows.find((v) => v.trial === test.trial && v.arm === 'poolOnly'),
    )
  if (test.arm === 'LC4' || test.arm === 'neither') assert.equal(p.LC4L + p.LC4R, 0)
  if (test.arm === 'LPLC2' || test.arm === 'neither') assert.equal(p.LPLC2L + p.LPLC2R, 0)
  if (test.arm === 'gf') assert.equal(p.gfR + p.gfL, 0)
  if (test.arm === 'TTMn') assert.equal(p.tdt, 0)
  console.log(
    index,
    test.trial,
    test.arm,
    ...[
      p.LC4L,
      p.LC4R,
      p.LPLC2L,
      p.LPLC2R,
      p.inR,
      p.inL,
      p.gfR,
      p.gfL,
      p.long,
      p.jump,
      p.tdt,
      p.ifm,
      p.force,
      p.z,
    ].map((x) => +x.toFixed(4)),
    r.flights,
  )
}
assert.equal(rows.length, schedule.length)
if (!check) save(dest)
