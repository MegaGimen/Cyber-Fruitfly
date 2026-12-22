import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { adapt } from './rivals.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/social/rivals.json', import.meta.url)
const seeds = [4119, 127723, 237733, 357713, 487717, 612311, 728389, 818713, 978031]
const arms = [
  'rivals',
  'familiar',
  'priorOr65aOff',
  'Or67d',
  'Gr32a',
  'CAP',
  'MAP',
  'strikeMuscle',
  'noCoat',
  'trio',
  'Tk',
]
function run(seed, arm) {
  const config = setup(
    ['familiar', 'priorOr65aOff'].includes(arm) ? 'familiar' : arm === 'trio' ? 'trio' : 'rivals',
  )
  const k = seeds.indexOf(seed)
  const d = [4, 3.1, 4.8, 5.7, 6.5, 3.3, 4.1, 5.2, 6.1][k]
  const theta = [0, 0.08, -0.16, 0.23, -0.3, -0.12, 0.25, -0.18, 0.33][k]
  for (const [i, f] of config.flies.slice(0, 2).entries()) {
    f.x = ((i ? 1 : -1) * d) / 2 - (arm === 'trio' ? Math.max(0, d / 2 - 2) : 0)
    f.yaw += theta
    if (arm === 'noCoat') f.tricosene = f.cva = 0
  }
  for (const f of config.flies)
    for (const b of config.boxes ?? [])
      assert.ok(
        f.x <= b.left - 0.86 || f.x >= b.right + 0.86 || f.y <= b.bottom - 0.86 || f.y >= b.top + 0.86,
      )
  const w = new Community({ ...config, seed })
  for (const c of [w.cut, w.dark]) c[arm] = true
  if (arm === 'priorOr65aOff')
    for (const a of w.flies) a.rival.exposure = adapt(0, 0.65, 86400, { Or65a: true })
  const trace = []
  const stats = w.flies.map((a) => ({ peak: [0, 0, 0, 0, 0], swings: [], previous: false }))
  for (let j = 0; j < 300; j++) {
    w.step()
    for (const [i, a] of w.flies.entries()) {
      const r = a.rival,
        t = stats[i]
      const firing = r.force > 0.32
      if (firing && !t.previous) t.swings.push({ start: w.ms, ms: 0, touch: false })
      if (firing) {
        const s = t.swings.at(-1)
        s.ms += 10
        s.touch ||= !!a.mech.otherContact
      }
      t.previous = firing
      const state = [r.da1, r.gr, r.cap, r.map, r.force]
      t.peak = t.peak.map((x, k) => Math.max(x, state[k]))
      assert.ok(state.every(Number.isFinite) && a.alive && w.maxError < 1e-5)
    }
    if (j % 5 === 4) trace.push(w.flies.map((a) => [a.x, a.y, a.z, a.rival.force].map((x) => +x.toFixed(6))))
  }
  return { seed, arm, d, theta, trace, stats, error: w.maxError }
}
const check = process.argv.includes('--check')
const results = check ? JSON.parse(await readFile(file)) : seeds.map((s) => arms.map((a) => run(s, a)))
if (check)
  assert.deepEqual(
    results[0],
    arms.map((arm) => run(4119, arm)),
  )
for (let i = 0; i < arms.length; i++) {
  const rows = results.map((r) => r[i])
  assert.deepEqual(
    rows.map((r) => r.seed),
    seeds,
  )
  const pulses = rows.flatMap((r) => r.stats.flatMap((s) => s.swings))
  console.log(
    arms[i],
    rows.map((r) => r.stats.reduce((n, s) => n + s.swings.length, 0)),
    pulses.filter((p) => p.touch).length,
    pulses.map((p) => p.ms).sort((a, b) => a - b)[pulses.length >> 1],
  )
  if (['Gr32a', 'CAP', 'MAP', 'strikeMuscle', 'noCoat'].includes(arms[i])) assert.equal(pulses.length, 0)
}
for (const row of results) {
  const [base, exposed, recovered, odor, taste, cap, map, muscle] = row
  assert.equal(odor.stats[0].peak[0], 0)
  assert.equal(taste.stats[0].peak[1], 0)
  assert.equal(cap.stats[0].peak[2], 0)
  assert.equal(map.stats[0].peak[3], 0)
  assert.deepEqual(base.trace, recovered.trace)
  if (base.stats[0].swings.length) assert.notDeepEqual(base.trace, muscle.trace)
}
if (!check) await writeFile(file, JSON.stringify(results) + '\n')
