import { OpticRoom } from './room.mjs'
import { periphery } from './platform.mjs'
import { setup } from '../unified/scenes.mjs'
import { anatomy } from './motion.mjs'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/radial/body.json', import.meta.url).pathname
const check = process.argv.includes('--check')
const ms = process.env.CYBER_MOVE_PROGRESS ?? dest + '.partial'
const plan = []
const arms = [
  'intact',
  'noMotion',
  'T5',
  'noInput',
  'occluded',
  'link',
  'oldLaunch',
  'raw',
  'population',
  'restore',
]
for (const c of [
  {},
  { seed: 174011, direction: -1, v: 144, y: 1.3, x: 47.7, yaw: -0.12 },
  { seed: 552451, v: 97, y: 3.1, x: 47.2, yaw: 0.17 },
  { seed: 882617, direction: -1, v: 206, y: 4.2, x: 46, yaw: 0.06 },
]) {
  for (const arm of arms) plan.push({ arm, c })
}
for (const direction of [-1, 1])
  for (const arm of ['intact', 'noMotion', 'T5', 'noInput'])
    plan.push({ c: { across: true, direction }, arm })
function trial({ c, arm }) {
  const cfg = periphery({ ...c, ...(arm === 'noMotion' ? { v: 0 } : {}), shield: arm === 'occluded' })
  const o = {
    reference: arm === 'population' || arm === 'raw' ? arm : undefined,
    oldLaunch: arm === 'oldLaunch',
    link: arm === 'link',
  }
  const w = new OpticRoom(cfg, o),
    [a] = w.flies,
    b = a.brain,
    f = b.environment.flight
  if (arm === 'T5') w.cut.T5 = true
  if (arm === 'noInput') w.cut.LPLC2 = true
  if (arm === 'restore') {
    w.cut.T5 = true
    delete w.cut.T5
  }
  const q = a.optics,
    t = a.thorax
  let first = null,
    unloaded = null,
    peakt = -1,
    peak = 0,
    max = 0,
    dn = 0,
    gf = 0,
    signal = 0,
    events = 0
  const series = []
  const round = (x) => +x.toPrecision(9)
  while (w.ms < 1500) {
    w.step()
    const v = Math.max(...q.motion.out)
    if (w.ms === 10) assert.equal(v, 0)
    if (v > peak) {
      peak = v
      peakt = w.ms
    }
    max = Math.max(max, ...q.max)
    if (v > 1e-8) events++
    dn = Math.max(dn, f.driveMean)
    gf = Math.max(gf, b.gf)
    signal = Math.max(signal, f.output)
    if (t.air.total) first ??= w.ms
    if (!a.physical.support) unloaded ??= w.ms
    if (w.ms % 30 === 0)
      series.push([w.ms, a.x, a.y, a.z, a.yaw, q.sum[0], q.sum[1], b.gf, f.driveMean, f.output].map(round))
    assert.ok(w.maxError < 1e-5)
  }
  return {
    c,
    arm,
    first,
    unloaded,
    peak: round(peak),
    response: round(max),
    dn: round(dn),
    signal: round(signal),
    gf: round(gf),
    peakt,
    events,
    flight: t.air.total,
    peakZ: round(t.altitude),
    series,
  }
}
const data = check
  ? JSON.parse(readFileSync(dest))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(ms))
    : []
function save(file) {
  writeFileSync(file + '.part', JSON.stringify(data) + '\n')
  renameSync(file + '.part', file)
}
for (const [j, p] of plan.entries()) {
  if (!data[j]) {
    assert.ok(!check)
    data.push(trial(p))
    save(ms)
  }
  const r = data[j]
  if (check && j < 10) assert.deepEqual(trial(p), r)
  assert.equal(r.arm, p.arm)
  assert.deepEqual(r.c, p.c)
  if (r.arm === 'restore') assert.deepEqual({ ...r, arm: 'intact' }, data[j - arms.length + 1])
  if (r.arm === 'noInput') assert.equal(r.peak, 0)
  console.log(j, r.arm, r.peak, r.peakt, r.response, r.dn, r.signal, r.gf, r.first, r.peakZ)
}
assert.equal(data.length, 48)
if (!check) save(dest)
