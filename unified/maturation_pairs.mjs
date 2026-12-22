import { archiveSkin } from './archive_skin.mjs'
import './native_node.mjs'
// Follow-up after all four new seed controls failed to engage within 3 s.
// Keep those four, add a fixed distance / orientation grid with new noise.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { hour } from './time.mjs'
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/social/maturation_pairs.json', import.meta.url)
const samples = [
  [76483, 3, 0],
  [112019, 3, 0],
  [387127, 3, 0],
  [677531, 3, 0],
]
for (const d of [2.5, 3.5, 4.5])
  for (const yaw of [-0.2, 0.2]) samples.push([757233 + samples.length * 37, d, yaw])
const arms = [
  [18, false],
  [36, false],
  [36, true],
  [96, false],
]
const seconds = 12
function trial([seed, d, yaw], [h, noLKR]) {
  const s = setup('orchard')
  s.seed = seed
  Object.assign(s.flies[0], { x: -d, yaw })
  Object.assign(s.flies[1], { age: h * hour, ripe: 0 })
  const w = archiveSkin(new Community(s)),
    [m, f] = w.flies
  f.maturation.intervention = { noLKR }
  let opening = 0,
    song = 0
  const counts = { open: 0, gripped: 0, gap: 0, aligned: 0 }
  while (w.t < seconds) {
    w.step()
    const z = w.links[0].seal
    if (f.reproductive.valve.open > 0.46) {
      counts.open++
      if (z.clasp > 0.56) {
        counts.gripped++
        if (z.separation < 0.56 - 0.15 * 0.24) {
          counts.gap++
          if (z.align > 0.58 + 0.45 * 0.27 && z.close > 0.85 + 0.6 * 0.63) counts.aligned++
        }
      }
    }
    opening = Math.max(opening, f.reproductive.valve.open)
    song = Math.max(song, m.muscle.song)
  }
  assert.ok(w.maxError < 1e-5)
  return { counts, opening, song, first: w.links[0].seal.first }
}
const check = process.argv.includes('--check')
const report = check
  ? JSON.parse(await readFile(dest))
  : { seconds, arms, samples, rows: samples.map((s) => arms.map((a) => trial(s, a))) }
assert.deepEqual(report.samples, samples)
assert.deepEqual(report.arms, arms)
assert.equal(report.seconds, seconds)
assert.equal(report.rows.length, samples.length)
for (const [i, arm] of arms.entries()) {
  const cases = report.rows.map((r) => r[i])
  assert.ok(cases.every((z) => Number.isFinite(z.opening) && Number.isFinite(z.song)))
  console.log(arm, cases.map((z) => z.first?.toFixed(2) ?? '-').join(' '))
}
if (!check) await writeFile(dest, JSON.stringify(report, null, 2) + '\n')
