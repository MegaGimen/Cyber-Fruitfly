import { GroundFlow, influence } from './field.mjs'
import m from './geometry.json' with { type: 'json' }
import { ambient } from '../observe/world/weather.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const near = m.reference.near,
  far = m.reference.far
const env = ambient({ temperature: 25, windX: 0, windY: 0, gust: 0 })
const w = 9.81 * 0.98462147
const results = []
for (const disk of [false, true]) {
  assert.equal(influence(near, disk), 1)
  assert.equal(influence(far, disk), 0)
  for (let i = 1; i <= 350; i++) assert.ok(influence(i / 100, disk) <= influence((i - 1) / 100, disk))
}
for (const [condition, params] of Object.entries({
  base: {},
  disk: { disk: true },
  secondary: { secondary: true },
  removeBody: { removeBody: true },
  removeWing: { removeWing: true },
  slow: { cycles: 9 },
})) {
  for (const height of [near, 0.55, 0.75, 1, 1.5, far, 3]) {
    const q = new GroundFlow(params)
    const a = {
      z: height * m.effectiveMM - m.COMproxyMM,
      vz: 0,
      body: { frequency: 218, pitch: 0.057, vx: 0, vy: 0 },
      thorax: { force: w },
    }
    for (let k = 1; k <= 108; k++) {
      q.step(a, env, 1 / 218, {})
      const wing = q.wingForce / w
      const total = (q.wingForce + q.bodyForce) / w
      if ([1, 6, 10, 27, 108].includes(k))
        results.push({ condition, height, beat: k, wing, total, wake: q.wake })
      assert.ok(q.wake >= 0 && q.wake <= 1 && q.bodyForce >= 0)
      if (height >= far) assert.ok(Math.abs(total - 1) < 1e-8)
      if (height === near && k === 108) {
        assert.ok(Math.abs(wing - 1 - q.wing) < 1e-5)
        assert.ok(Math.abs(total - 1 - q.body - q.wing) < 1e-5)
      }
    }
    a.thorax.force = 0
    q.step(a, env, 0.01, {})
    assert.equal(q.bodyForce, 0)
    assert.equal(q.wingForce, 0)
  }
}
const dest = new URL('../results/night/floor-response.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(results, JSON.parse(await readFile(dest)))
else await writeFile(dest, JSON.stringify(results) + '\n')
console.log(
  'Checked static force, transient approach to equilibrium, wing separation and unpowered response',
  results.length,
)
