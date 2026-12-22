// New positions and rotations fixed in contact-plan.md. No changes to
// movement rules. Donor treatments are confined to these isolated tests.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { cord, sets } from './va_bench.mjs'
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { readFile, writeFile, rename } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { checkCuticle } from './cuticle.mjs'
const out = new URL('../results/unified/contact/validation.json', import.meta.url)
const releases = [131887, 224717, 365983, 451837, 632687, 768751].map((seed, i) => [
  seed,
  [3.5, 3.9, 4.3, 4.7, 5.1, 5.5][i],
  [0.17, -0.11, 0.24, -0.19, 0.33, -0.28][i],
])
const arms = ['intact', 'outgoing', 'noCVA', 'noOr47b', 'restore', 'pair', 'pairCVA', 'pairCut']
const plan = releases.flatMap(([seed, d, yaw]) => arms.map((arm) => ({ seed, d, yaw, arm })))
const check = process.argv.includes('--check')
const pending = process.env.CYBER_VA_PAIR
const summary = check
  ? JSON.parse(await readFile(out))
  : process.argv.includes('--resume')
    ? JSON.parse(await readFile(pending))
    : { plan, rows: [] }
assert.deepEqual(plan, summary.plan)
function trial({ seed, d, yaw, arm }) {
  const cfg = setup('rivals')
  cfg.seed = seed
  for (const [i, b] of cfg.flies.entries()) {
    b.x = ((i ? 1 : -1) * d) / 2
    b.yaw += yaw
    if (arm === 'noCVA') b.cva = 0
  }
  if (arm.startsWith('pair')) {
    cfg.flies[1].sex = 'F'
    if (arm === 'pairCVA' || arm === 'pairCut') cfg.flies[1].cva = 1
  }
  const w = new Community(cfg)
  const state = w.flies
    .filter((a) => a.sex === 'M')
    .map((a) => {
      if (arm === 'outgoing' || arm === 'pairCut') {
        a.rival.core = cord('outgoing')
        a.rival.photo = new Float32Array(body.eyes.reduce((s, t) => s + t.idx.length, 0))
      }
      return {
        first: null,
        song: 0,
        firstFoot: null,
        firstPN: null,
        tc: 0,
        velocity: 0,
        minSeparation: 1e6,
        frames: [],
        contact: 0,
        p1: 0,
      }
    })
  if (arm === 'noOr47b') w.cut.Or47b = w.dark.Or47b = true
  for (let j = 0; j < 450; j++) {
    w.step()
    assert.ok(w.maxError < 1e-5)
    for (const [i, s] of state.entries()) {
      const a = w.flies[i],
        b = w.flies[1 - i]
      if (a.muscle.song > 0.2) {
        s.first ??= w.ms
        s.song++
      }
      if (a.stimulus.sites.some((v) => v.leg < 2)) {
        s.firstFoot ??= w.ms
        s.contact++
      }
      if (a.rival.counts.VA1v_adPN) s.firstPN ??= w.ms
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      s.minSeparation = Math.min(s.minSeparation, d)
      s.velocity += a.speed * 0.01
      s.tc += sets.v2LN36.reduce((v, k) => v + a.rival.core.spikes[k], 0)
      s.p1 += a.brain.P1 * 0.01
      assert.ok(checkCuticle(a.coat) < 1e-6)
      if (j % 50 === 49)
        s.frames.push([a.x, a.y, a.z, a.speed, a.brain.P1, a.muscle.song, a.rival.sum.VA1v_adPN])
    }
  }
  for (const [i, r] of state.entries()) {
    const a = w.flies[i]
    r.alive = a.alive
    r.spikes = a.rival.sum
    r.seal = w.links.find((l) => l.male === a)?.seal.first ?? null
    r.food = a.stats.foodNL
    r.water = a.stats.waterNL
    if (arm === 'noCVA') assert.equal(r.spikes.ORN_DA1, 0)
    if (arm === 'noOr47b') assert.equal(r.spikes.ORN_VA1v, 0)
  }
  return { state, error: w.maxError }
}
for (const [i, q] of plan.entries()) {
  if (check && ![0, 1, 5, 6, 7].includes(i)) continue
  if (!check && i < summary.rows.length) continue
  const r = trial(q)
  if (check) assert.deepEqual(r, summary.rows[i])
  else {
    summary.rows.push(r)
    if (pending) {
      await writeFile(pending + '.part', JSON.stringify(summary))
      await rename(pending + '.part', pending)
    }
  }
  console.log(
    i,
    q.seed,
    q.arm,
    ...r.state.map((a) => [a.song, a.spikes.VA1v_adPN, a.tc, a.first, a.firstFoot, a.seal].join('/')),
  )
}
assert.equal(summary.rows.length, plan.length)
for (let j = 0; j < plan.length; j += arms.length) assert.deepEqual(summary.rows[j], summary.rows[j + 4])
if (!check) await writeFile(out, JSON.stringify(summary) + '\n')
