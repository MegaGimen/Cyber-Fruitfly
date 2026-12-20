// Verify the state sent to the browser against the independent 30 s
// recording. Review can never advance the stored world or draw new noise.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { Record, length, create } from '../observe/pair/engine.mjs'
import { cases } from '../observe/pair/config.mjs'
import { motorRevision } from '../reproduction/continuous.mjs'
const rows = JSON.parse(
  await readFile(new URL('../results/reproduction/short-motor.json', import.meta.url), 'utf8'),
)
const trace = rows.find((r) => r.key === 'develop')
assert.equal(motorRevision, trace.revision)
const index = new Map(trace.history.map((x) => [Math.round(100 * x[0]), x]))
const s = new Record('encounter', cases.encounter.seed, 'intact')
assert.deepEqual(s.w.cfg, trace.cfg)
let checked = 0
for (let i = 0; i <= length + 40; i++) {
  if (i) s.advance()
  const f = s.read().frame
  assert.equal(f.tick, i)
  assert.equal(f.mass, 0)
  assert.ok([...f.female, ...f.male, ...f.state, ...f.cell].every(Number.isFinite))
  const use = index.get(i)
  if (use) {
    const c = Object.fromEntries(trace.columns.map((k, j) => [k, use[j]]))
    const [m, v] = f.poses
    const pairs = {
      x1: m.x,
      y1: m.y,
      z1: m.z,
      yaw1: m.yaw,
      x2: v.x,
      y2: v.y,
      z2: v.z,
      yaw2: v.yaw,
      P1: f.male[1],
      song: f.male[3],
      seal: f.male[6],
      CDN: f.male[9],
      request: f.male[10],
      release: f.male[12],
      sperm: f.transferred,
      stored: f.stored,
      oviDN: f.female[7],
      CMU_L: f.female[9],
      CMU_R: f.female[10],
    }
    for (const [k, x] of Object.entries(pairs)) assert.ok(Math.abs(x - c[k]) < 1e-6, 'tick ' + i + ' ' + k)
    checked++
  }
}
assert.ok(checked >= 120)
const last = s.read()
assert.equal(last.end - last.first, length - 1)
s.seek(0)
assert.equal(s.read().frame.tick, last.first)
s.seek(last.end - 1)
const old = s.w.seed
s.advance()
assert.deepEqual(s.read(), last)
assert.equal(s.w.seed, old)
assert.equal(s.w.ms, last.end * 10)
const infertile = new Record('virgin', 53417, 'intact').read().frame
const fertile = new Record('laying', 53417, 'intact').read().frame
assert.equal(infertile.uterus, '未受精卵')
assert.equal(fertile.uterus, '受精卵')
assert.equal(infertile.used, 0)
assert.equal(fertile.used, 1)
assert.throws(() => create('encounter', -1, 'intact'))
assert.throws(() => create('encounter', 1, 'nonexistent'))
console.log('Verified', checked, 'independently recorded samples and', length, 'browser history frames.')
