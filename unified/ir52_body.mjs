import { graph } from './native_node.mjs'
import { verifyInput } from './ir52_receptor.mjs'
import { LensRoom } from '../radial/active.mjs'
import { release } from '../radial/scenes.mjs'
import { IrRoom } from './ir52_room.mjs'
import { membrane } from './nerve_readout.mjs'
import { checkCuticle } from './cuticle.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { writeFileSync, readFileSync, renameSync } from 'node:fs'
const root = new URL('../results/unified/', import.meta.url).pathname
const dir = root + 'central/'
const out = dir + 'encounters.json',
  tmp = process.env.CYBER_IR ?? out + '.partial'
verifyInput(graph)
const groups = JSON.parse(readFileSync(dir + 'ir52.json')).groups
const reference = JSON.parse(readFileSync(root + 'radial/room.json'))
const current = JSON.parse(readFileSync(dir + 'current.json')).rows
import { treatments } from './ir52_conditions.mjs'
const plan = current.flatMap((v) => Object.keys(treatments).map((test) => ({ name: v.key, test })))
const check = process.argv.includes('--check')
const rows = check
  ? JSON.parse(readFileSync(out))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const names = [
  'LgLG2',
  'WG1',
  'AN05B102d',
  'AN05B023a',
  'AN05B102a',
  'ANXXX151',
  'LC1',
  'DC1',
  'LH007m',
  'LH008m',
  'pC1_',
  'pC1x_a',
  'pIP10',
  'GNG101',
  'SMP712m',
  'AN05B096',
  'AN05B100',
  'AN09B018',
  'oviIN',
  'NPFL1-I',
  'AIP',
  'Tk',
]
const zero = () => Array(8).fill(0)
const f = (x) => +x.toFixed(8) + 0
function run(spec) {
  const { test, name } = spec
  const arm = treatments[test],
    cfg = release(name)
  const w = arm ? new IrRoom(cfg, arm) : new LensRoom(cfg)
  const gt = reference.find((q) => q.id === name)
  const have = current.find((q) => q.key === name)
  const records = w.flies.flatMap((a, i) =>
    a.sex === 'M'
      ? [
          {
            i,
            arms: zero(),
            doses: zero(),
            events: zero(),
            touches: 0,
            song: 0,
            p1: 0,
            neural: Object.fromEntries(names.map((k) => [k, { count: 0, first: null, up: 0, down: 0 }])),
          },
        ]
      : [],
  )
  const motor = createHash('sha256'),
    nerve = createHash('sha256')
  for (let j = 0; j < 450; j++) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    const pose = w.flies.map((a) => {
      assert.ok(checkCuticle(a.coat) < 1e-6)
      return [
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
        a.thorax.air.total,
        a.rival.sum.VA1v_adPN ?? 0,
        a.rival.sum.pC1cluster ?? 0,
        a.brain.P1,
        a.muscle.song,
        a.brain.chem,
        a.speed,
        a.socialPressure,
        a.thermal.water,
        a.e,
      ].map(f)
    })
    if ((test === 'original' || test === 'off') && w.ms % 500 === 0) {
      const v = gt.poses.find((q) => q[0] === w.ms)
      for (const [i, r] of pose.entries()) assert.deepEqual(r.slice(0, 9), v[i + 1].slice(0, 9))
    }
    motor.update(JSON.stringify(pose))
    for (const q of records) {
      const a = w.flies[q.i],
        r = a.rival,
        n = r.core
      assert.ok(n && n.clock === (j + 1) * 100)
      if (arm) {
        for (let t = 0; t < 8; t++) {
          q.arms[t] += r.skin.field.peak[t]
          q.doses[t] += r.skin.field.cover[t]
        }
      }
      q.touches += +(a.stimulus.sites.length > 0)
      q.song += +(a.muscle.song > 0.2)
      q.p1 = Math.max(q.p1, a.brain.P1)
      for (const k of names) {
        const b = q.neural[k]
        for (const i of groups[k]) {
          if (n.spikes[i]) b.first ??= w.ms
          b.count += n.spikes[i]
          const m = membrane(n, i) + 52
          b.up = Math.max(b.up, m)
          b.down = Math.min(b.down, m)
        }
      }
      const codes = n.raster()
      nerve.update(JSON.stringify([n.fired, n.visited, codes.length]))
      nerve.update(Buffer.from(codes.buffer, codes.byteOffset, codes.byteLength))
    }
  }
  for (const [k, q] of records.entries()) {
    const a = w.flies[q.i]
    if (arm) q.events = Array.from(a.rival.skin.channel.events)
    q.p1 = f(q.p1)
    q.doses = q.doses.map(f)
    for (const m of Object.values(q.neural)) {
      m.up = f(m.up)
      m.down = f(m.down)
    }
    if (test === 'original') {
      assert.equal(q.touches, have.actors[k].touches)
      assert.equal(q.song, have.actors[k].song)
      assert.equal(q.neural.pC1_.count, have.actors[k].fired)
    }
  }
  return {
    spec,
    records,
    body: motor.digest('hex'),
    network: nerve.digest('hex'),
    events: w.links.flatMap((t) => t.seal.events.map((v) => f(v.at))),
  }
}
function save(file) {
  writeFileSync(file + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(file + '.tmp', file)
}
for (const [j, T] of plan.entries()) {
  if (!rows[j]) {
    assert.ok(!check)
    rows.push(run(T))
    save(tmp)
  }
  const q = rows[j]
  assert.deepEqual(q.spec, T)
  if (T.test === 'off' || T.test === 'restore') {
    const prior = rows.find(
      (v) => v.spec.name === T.name && v.spec.test === (T.test === 'off' ? 'original' : 'full'),
    )
    const erase = (a) => ({
      ...a,
      spec: null,
      records: a.records.map((b) => ({ ...b, arms: null, doses: null })),
    })
    if (T.test === 'off') assert.deepEqual(erase(q), erase(prior))
    else assert.deepEqual({ ...q, spec: prior.spec }, prior)
  }
  if (check && ([1, 5, 43, 108].includes(j) || process.argv.includes('--all'))) assert.deepEqual(run(T), q)
  console.log(
    j,
    T.name,
    T.test,
    q.records
      .map((a) =>
        [
          a.arms.slice(0, 6).reduce((a, b) => a + b),
          a.arms[6] + a.arms[7],
          ...['LgLG2', 'WG1', 'AN05B102d', 'ANXXX151', 'LC1', 'LH007m', 'pC1_'].map((t) => a.neural[t].count),
          a.song,
        ].join('/'),
      )
      .join(' '),
    q.body.slice(0, 7),
  )
}
assert.equal(rows.length, 117)
if (!check) save(out)
