// Identify the first differences, keeping every unchanged channel and
// controls in which stifling a relay by itself alters the response.
import { graph } from './native_node.mjs'
import { release } from '../radial/scenes.mjs'
import { IrRoom } from './ir52_room.mjs'
import { treatments } from './ir52_conditions.mjs'
import { verifyInput } from './ir52_receptor.mjs'
import { readout } from './rivals.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
verifyInput(graph)
const dir = new URL('../results/unified/central/', import.meta.url).pathname
const raw = JSON.parse(readFileSync(dir + 'encounters.json'))
const groups = JSON.parse(readFileSync(dir + 'ir52.json')).groups
const names = [
  'LgLG2',
  'WG1',
  'AN05B102d',
  'AN05B023a',
  'ANXXX151',
  'LC1',
  'DC1',
  'LH007m',
  'LH008m',
  'AN05B102a',
  'GNG101',
  'pC1_',
  'pIP10',
  'Tk',
  'AIP',
  'left',
  'right',
  'DA1_lPN',
  'VA1v_adPN',
  'v2LN36',
  'ORN_VA1v',
]
const types = names.map((k) => groups[k] ?? readout[k])
const metrics = [
  'x',
  'y',
  'z',
  'yaw',
  'food',
  'water',
  'takeoff',
  'VA1v',
  'pC1',
  'P1',
  'song',
  'chem',
  'speed',
  'pressure',
  'hydration',
  'energy',
  'wingL',
  'wingR',
  'grip',
  'pip',
  'poseContact',
  'wingNeuronL',
  'wingNeuronR',
  'singing',
  'engaged',
  ...names.map((k) => 'spikes_' + k),
]
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const check = process.argv.includes('--check'),
  file = dir + 'effects.json',
  pending = process.env.CYBER_IR ?? file + '.partial'
const f = (x) => +x.toFixed(8) + 0
function trace(id, arm, block) {
  const w = new IrRoom(release(id), treatments[arm])
  const frames = []
  const digest = createHash('sha256')
  if (block) {
    for (const a of w.flies)
      if (a.sex === 'M') {
        const ending = a.rival.skin,
          original = ending.drive.bind(ending)
        ending.drive = (n, ...args) => {
          for (const j of groups[block]) n.silent[j] = 1
          original(n, ...args)
        }
      }
  }
  for (let t = 1; t <= 450; t++) {
    w.step()
    const snap = w.flies.map((a) => {
      const n = a.rival.core
      const y = [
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
        a.body.left,
        a.body.right,
        a.brain.grip,
        a.brain.pip,
        a.stimulus.sites.length,
        a.rival.left,
        a.rival.right,
        +(a.muscle.song > 0.2),
        +w.links[0].seal.engaged,
        ...types.map((g) => (n ? g.reduce((x, i) => x + n.spikes[i], 0) : 0)),
      ]
      assert.ok(y.length === metrics.length && y.every(Number.isFinite))
      return y
    })
    frames.push(snap)
    digest.update(JSON.stringify(snap.map((z) => z.slice(0, 16).map(f))))
  }
  const expected = raw.find((q) => q.spec.name === id && q.spec.test === arm)
  const signature = digest.digest('hex')
  if (!block) assert.equal(signature, expected.body)
  return { frames, signature }
}
function compare(a, b) {
  const rows = []
  for (let i = 0; i < a.frames[0].length; i++) {
    const diff = {}
    for (const [j, k] of metrics.entries()) {
      let rate = 0,
        delta = 0,
        first = null,
        max = 0,
        when = null
      for (let t = 0; t < 450; t++) {
        const x = a.frames[t][i][j],
          y = b.frames[t][i][j],
          z = y - x
        if (!z) continue
        rate++
        if (first === null) first = [(t + 1) * 10, x, y]
        if (Math.abs(z) > max) {
          max = Math.abs(z)
          when = (t + 1) * 10
        }
        delta += z
      }
      diff[k] = { first, rate, max, when, delta }
    }
    const distance = Math.max(
      ...a.frames.map((s, t) => Math.hypot(...s[i].slice(0, 3).map((v, j) => b.frames[t][i][j] - v))),
    )
    rows.push({ i, distance, diff })
  }
  return { a: a.signature, b: b.signature, rows }
}
const changed = raw.filter(
  (q) =>
    !['original', 'off', 'restore'].includes(q.spec.test) &&
    q.body !== raw.find((z) => z.spec.name === q.spec.name && z.spec.test === 'off').body,
)
const tests = []
for (const id of new Set(changed.map((q) => q.spec.name))) {
  for (const arm of new Set([...changed.filter((q) => q.spec.name === id).map((q) => q.spec.test), 'full']))
    tests.push({ id, arm, block: null })
  for (const block of ['AN05B102d', 'AN05B023a', 'ANXXX151', 'LC1']) tests.push({ id, arm: 'full', block })
}
const data = check
  ? JSON.parse(readFileSync(file))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(pending))
    : []
function save(path) {
  writeFileSync(path + '.tmp', JSON.stringify(data) + '\n')
  renameSync(path + '.tmp', path)
}
let previous, baseline
for (const [i, s] of tests.entries()) {
  if (!data[i] || (check && (i === 0 || process.argv.includes('--all')))) {
    assert.ok(!check || data[i])
    if (previous !== s.id || s.block) baseline = trace(s.id, 'off', s.block)
    previous = s.block ? null : s.id
    const result = { ...s, ...compare(baseline, trace(s.id, s.arm, s.block)) }
    if (check) assert.equal(hash(result), hash(data[i]))
    else {
      data.push(result)
      save(pending)
    }
  }
  const r = data[i]
  assert.deepEqual([r.id, r.arm, r.block], [s.id, s.arm, s.block])
  console.log(
    i,
    s.id,
    s.arm,
    s.block,
    r.rows
      .map((q) =>
        [
          q.distance,
          q.diff.chem.first?.[0],
          q.diff.P1.max,
          q.diff.spikes_left.delta,
          q.diff.singing.delta,
        ].join('/'),
      )
      .join(' '),
  )
}
assert.equal(data.length, tests.length)
if (!check) save(file)
