import { graph } from './native_node.mjs'
import { checkContacts } from './song_current.mjs'
import { withCompartments } from './arbors.mjs'
import { release } from '../radial/scenes.mjs'
import { ConvergenceRoom } from './song_room.mjs'
import { checkCuticle } from './cuticle.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = new URL('../results/unified/', import.meta.url).pathname
const ref = JSON.parse(readFileSync(root + 'radial/room.json'))
const output = root + 'central/behavior.json'
checkContacts(withCompartments(graph))
const pending = process.env.CYBER_CENTRAL ?? output + '.partial',
  check = process.argv.includes('--check')
const starts = [
  [131887, 3.5, 0.17],
  [852367, 4.15, -0.16],
  [992257, 4.65, 0.22],
]
const arms = {
  original: null,
  base: { base: true },
  all: {},
  noPipe: { noPair: ['LH007m', 2] },
  noE: { LH008m: true },
  suppress: { only: ['LH007m'], oneStage: 2 },
  pairLater: { only: ['LH007m', 'LH008m'], noStage: 0 },
  restore: {},
}
const plan = starts.flatMap(([seed, d, yaw]) =>
  ['scentMM', 'scentBare', 'scentMF', 'scentAdded'].flatMap((id) =>
    Object.keys(arms).map((arm) => ({ arm, id, d, yaw, seed })),
  ),
)
const rows = check
  ? JSON.parse(readFileSync(output))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(pending))
    : []
const round = (x) => +x.toFixed(8) + 0
function run(test) {
  const { arm, id, d, yaw, seed } = test
  const cfg = release(id)
  cfg.seed = seed
  for (const [j, a] of cfg.flies.entries()) {
    a.x = (j - 0.5) * d
    a.yaw = (j ? Math.PI : 0) + yaw
  }
  if (seed === 131887) assert.deepEqual(cfg, release(id))
  const w = new ConvergenceRoom(cfg, arms[arm])
  const data = w.flies
    .filter((a) => a.sex === 'M')
    .map(() => ({ sing: 0, first: null, support: 0, peak: 0, chem: 0, exposure: 0, tc: 0, contacts: 0 }))
  const hasher = createHash('sha256')
  const frames = [],
    previous = ref.find((v) => v.id === id)
  while (w.ms < 4500) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    const snap = [w.ms]
    for (const [i, a] of w.flies.entries()) {
      assert.ok(checkCuticle(a.coat) < 1e-6)
      const p = [
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.stats.foodNL,
        a.stats.waterNL,
        a.thorax.air.total,
        a.rival.sum.VA1v_adPN ?? 0,
        a.rival.sum.pC1cluster ?? 0,
      ].map(round)
      snap.push(p)
      if (a.sex !== 'M') continue
      const z = data[i],
        b = a.brain
      if (a.muscle.song > 0.2) {
        z.sing++
        z.first ??= w.ms
      }
      if (a.stimulus.sites.length) z.contacts++
      z.support += +a.physical.support
      z.peak = Math.max(z.peak, b.P1)
      z.chem += b.chem * 0.01
      z.exposure += b.pip * 0.01
      z.tc += a.rival.counts.v2LN36
      p.push(...[b.P1, b.chem, b.pip, a.muscle.song, a.speed].map(round))
    }
    if (w.ms % 500 === 0) {
      if (arm === 'original' && seed === 131887) {
        const v = previous.poses.find((k) => k[0] === w.ms)
        for (const [j, p] of snap.slice(1).entries()) assert.deepEqual(p.slice(0, 9), v[j + 1].slice(0, 9))
      }
      frames.push(snap)
    }
    hasher.update(JSON.stringify(snap))
  }
  for (const v of data) for (const k of ['peak', 'chem', 'exposure']) v[k] = round(v[k])
  return {
    ...test,
    actors: data,
    events: w.links.flatMap((k) => k.seal.events.map((x) => round(x.at))),
    frames,
    digest: hasher.digest('hex'),
  }
}
function save(p) {
  writeFileSync(p + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(p + '.tmp', p)
}
for (const [idx, t] of plan.entries()) {
  if (!rows[idx]) {
    assert.ok(!check)
    rows.push(run(t))
    save(pending)
  }
  const r = rows[idx]
  for (const k in t) assert.deepEqual(r[k], t[k])
  if (t.arm === 'base' || t.arm === 'restore') {
    const arm = t.arm === 'base' ? 'original' : 'all'
    assert.deepEqual(
      { ...r, arm },
      rows.find((z) => z.id === t.id && z.seed === t.seed && z.arm === arm),
    )
  }
  if (check && ([0, 2, 43, 91].includes(idx) || process.argv.includes('--all'))) assert.deepEqual(run(t), r)
  console.log(
    idx,
    t.id,
    t.seed,
    t.arm,
    r.actors.map((v) => v.sing).join('/'),
    r.actors.map((v) => v.peak.toFixed(3)).join('/'),
    r.events.length,
  )
}
assert.equal(rows.length, 96)
if (!check) save(output)
