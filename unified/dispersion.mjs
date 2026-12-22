import './native_node.mjs'
// Diagnostic release, not a continuation of the 75 min trace. No motor interventions.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { writeFile, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/social/dispersion.json', import.meta.url)
function trial(d) {
  const cfg = setup('orchard')
  const [male, female] = cfg.flies
  Object.assign(female, { sperm: 4000, stored: 800, fluid: 1 })
  if (d === null) cfg.flies = [female]
  else if (!d) cfg.flies = [male]
  else male.x = -d
  const w = new Community(cfg)
  const record = w.flies.map((a) => ({
    sex: a.sex,
    air: 0,
    landed: 0,
    near: 0,
    walk: 0,
    rest: 0,
    pressure: 0,
    social: 0,
  }))
  let far = 0,
    close = 0
  while (w.t < 60) {
    w.step()
    for (const [i, a] of w.flies.entries()) {
      const r = record[i]
      r.air = a.thorax.air.total
      r.landed = a.thorax.landed
      r.near += Number(a.stimulus.near > 0.5)
      r.social += a.brain.environment.social
      r.pressure += a.socialPressure
      r.walk += a.speed * 0.01
      r.rest += Number(a.speed < 0.1)
    }
    if (w.flies.length === 2) {
      const [m, f] = w.flies
      const dist = Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z)
      far = Math.max(far, dist)
      close += Number(dist < 4)
    }
    assert.ok(w.maxError < 1e-5)
  }
  return { d, record, far, close }
}
const ds = [0, null, 2, 12, 35]
const check = process.argv.includes('--check')
const rows = check ? JSON.parse(await readFile(dest)) : ds.map(trial)
assert.deepEqual(
  rows.map((r) => r.d),
  ds,
)
console.log(rows.map((r) => [r.d, r.far, r.close, r.record.map((a) => a.air)]))
if (!check) await writeFile(dest, JSON.stringify(rows, null, 2) + '\n')
