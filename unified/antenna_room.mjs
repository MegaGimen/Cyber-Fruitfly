import { archiveSkin } from './archive_skin.mjs'
import { pointCell } from './archive_odor.mjs'
import './native_node.mjs'
import { readout } from './rivals.mjs'
import { Community } from './world.mjs'
import { setup, contactStarts } from './scenes.mjs'
import { membrane } from './nerve_readout.mjs'
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
import history from '../results/unified/identity/rivals.json' with { type: 'json' }
import contact from '../results/unified/identity/tarsal.json' with { type: 'json' }
const added = [
  [164809, 0.71, -0.4, 0.3],
  [294079, -1.84, 0.2, -0.6],
  [377129, 0.26, 0.5, 0.2],
  [501409, 2.45, -0.3, -0.1],
  [684793, -2.09, 0.1, 0.5],
  [871213, 1.69, -0.2, -0.4],
]
const plan = [
  ...history.rows.map(({ seed, arm, theta, d }) => ({ seed, arm, theta, d })),
  ...contactStarts.map(([seed], j) => ({ seed, arm: 'contact' + 'ABCD'[j] })),
  ...added.flatMap(([seed, yaw, x, y]) => ['novel', 'noOdor'].map((arm) => ({ seed, arm, yaw, x, y }))),
]
const point = process.argv.includes('--point')
const file = new URL(
  '../results/unified/antenna/' + (point ? 'room' : 'local_room') + '.json',
  import.meta.url,
)
const phaseKeys = [
  'ORN_DA1_L',
  'ORN_DA1_R',
  'ORN_DA1_unknown',
  'DA1_lPN_L',
  'DA1_lPN_R',
  'il3LN6',
  ...(point ? [] : ['il3LN6_L', 'il3LN6_R']),
  'M_lvPNm45',
  'M_lvPNm43',
  'DA1_vPN',
]
const round = (v) => +v.toFixed(6)
function room({ seed, arm, d, theta, yaw, x, y }) {
  const config = setup(arm.startsWith('contact') ? arm : ['trio', 'familiar'].includes(arm) ? arm : 'rivals')
  config.seed = seed
  for (const [i, a] of config.flies.slice(0, 2).entries()) {
    if (yaw != null) {
      const u = a.x * Math.cos(yaw) - a.y * Math.sin(yaw)
      const v = a.x * Math.sin(yaw) + a.y * Math.cos(yaw)
      a.x = u + x
      a.y = v + y
      a.yaw += yaw
    } else if (d != null) {
      a.x = ((i ? 1 : -1) * d) / 2 - (arm === 'trio' ? Math.max(0, d / 2 - 2) : 0)
      a.yaw += theta
    }
    if (['no7T', 'noCoat'].includes(arm)) a.tricosene = 0
    if (['noCoat', 'noOdor'].includes(arm)) a.cva = 0
  }
  const w = archiveSkin(new Community(config))
  if (point) pointCell(w)
  for (const c of [w.cut, w.dark]) c[arm] = true
  const flies = w.flies.slice(0, 2).map(() => ({
    drive: [0, 0],
    maxDifference: 0,
    counts: Object.fromEntries(phaseKeys.map((k) => [k, 0])),
    first: {},
    contacts: [],
    minPPN1: -52,
    trace: [],
  }))
  const positions = []
  for (let j = 0; j < 300; j++) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    for (const [i, f] of flies.entries()) {
      const a = w.flies[i],
        n = a.rival.core
      const nose = a.rival.nose
      const li = nose.left,
        ri = nose.right
      f.drive[0] += li * 0.01
      f.drive[1] += ri * 0.01
      f.maxDifference = Math.max(f.maxDifference, Math.abs(li - ri))
      f.trace.push([li, ri].map(round))
      for (const k of phaseKeys) {
        const v = readout[k].reduce((s, id) => s + n.spikes[id], 0)
        f.counts[k] += v
        if (v) f.first[k] ??= w.ms
      }
      for (const k of ['AN05B023a', 'LgAG1', 'AN05B102a', 'Tk', 'AIP', 'SS59911', 'SS86900', 'left', 'right'])
        if (a.rival.counts[k]) f.first[k] ??= w.ms
      for (const id of readout.AN05B102a) f.minPPN1 = Math.min(f.minPPN1, membrane(n, id))
      for (let k = 0; k < 6; k++)
        if (a.stimulus.coating[k])
          f.contacts.push([w.ms, ['1L', '1R', '2L', '2R', '3L', '3R'][k], a.stimulus.coating[k]])
    }
    if (j % 5 === 4)
      positions.push(w.flies.map((a) => [a.x, a.y, a.z, a.rival.left, a.rival.right].map(round)))
  }
  for (const [i, f] of flies.entries()) {
    f.drive = f.drive.map(round)
    f.maxDifference = round(f.maxDifference)
    f.minPPN1 = round(f.minPPN1)
    for (const key of phaseKeys)
      if (key in w.flies[i].rival.sum) assert.equal(f.counts[key], w.flies[i].rival.sum[key])
    Object.assign(f.counts, w.flies[i].rival.sum)
    assert.equal(f.counts.ORN_DA1, f.counts.ORN_DA1_L + f.counts.ORN_DA1_R + f.counts.ORN_DA1_unknown)
    assert.equal(f.counts.DA1_lPN, f.counts.DA1_lPN_L + f.counts.DA1_lPN_R)
    if (['Or67d', 'noCoat', 'noOdor'].includes(arm)) assert.equal(f.counts.ORN_DA1, 0)
    if (arm === 'noOdor') assert.deepEqual(f.drive, [0, 0])
  }
  const prior = history.rows.find((q) => q.seed === seed && q.arm === arm)
  const match = prior
    ? positions.filter((p, i) => JSON.stringify(p) === JSON.stringify(prior.trace[i])).length
    : null
  const tarsal = arm.startsWith('contact')
    ? contact.rows
        .filter((q) => q.seed === seed)
        .map((q, i) => JSON.stringify(flies[i].contacts) === JSON.stringify(q.contacts))
    : null
  return { seed, arm, match, tarsal, error: w.maxError, flies, positions }
}
const check = process.argv.includes('--check')
const resume = process.argv.includes('--resume')
const path = process.env.CYBER_ANTENNA_PROGRESS
const result = check
  ? JSON.parse(await readFile(file))
  : resume
    ? JSON.parse(await readFile(path))
    : { plan, rows: [] }
assert.deepEqual(plan, result.plan)
for (const [i, p] of plan.entries()) {
  if (check && ![0, 2, 3, 38, 42, 43].includes(i)) continue
  if (!check && i < result.rows.length) {
    assert.equal(result.rows[i].seed, p.seed)
    assert.equal(result.rows[i].arm, p.arm)
    continue
  }
  const row = room(p)
  if (check) assert.deepEqual(row, result.rows[i])
  else {
    result.rows.push(row)
    if (path) {
      await writeFile(path + '.part', JSON.stringify(result))
      await rename(path + '.part', path)
    }
  }
  console.log(
    i,
    p.seed,
    p.arm,
    row.match,
    row.flies
      .map((f) =>
        [
          f.counts.ORN_DA1,
          f.counts.DA1_lPN,
          f.counts.il3LN6,
          f.counts.LgAG1,
          f.counts.AN05B023a,
          f.counts.SS59911,
          f.counts.Tk,
          f.counts.left + f.counts.right,
        ].join('/'),
      )
      .join('  '),
  )
}
assert.equal(result.rows.length, plan.length)
if (!check) await writeFile(file, JSON.stringify(result) + '\n')
