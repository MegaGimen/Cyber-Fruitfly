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
// The paired interruption arms must use exactly the same free release.
const hold = rows.find((q) => q.key === 'heldA')
for (const [arm, at] of [
  ['intact', Infinity],
  ['separate', 240],
  ['mid', 500],
]) {
  const prepared = new Record('heldA', 52249, arm)
  assert.deepEqual(prepared.w.cfg, hold.cfg)
  assert.equal(prepared.shearAt, at)
  assert.equal(prepared.read().frame.shear, 0)
}
assert.throws(() => create('laying', 53417, 'separate'))
assert.throws(() => create('encounter', 84971, 'ANXXX254'))
const probe = new Record('probe', 52249, 'intact')
assert.deepEqual(probe.w.cfg, hold.cfg)
assert.ok(probe.read().frame.probe.every((x) => x === 0))
const warmed = new Record('probeLaying', 53417, 'intact')
const ref = JSON.parse(await readFile(new URL('../results/reproduction/sites-repeat.json', import.meta.url)))
const i = ref.trials.findIndex((c) => c.seed === 53417 && c.side === 1 && c.arm === 'intact')
assert.deepEqual(warmed.w.cfg, ref.trials[i].cfg)
const history = new Map(
  ref.rows[i].history.map((t) => [
    Math.round(100 * t[0]),
    Object.fromEntries(ref.columns.map((key, k) => [key, t[k]])),
  ]),
)
let matched = 0
for (let k = 1; k <= 1000; k++) {
  warmed.advance()
  const f = warmed.read().frame,
    h = history.get(k)
  if (!h) continue
  const obs = {
    tipX: f.tip[0],
    tipY: f.tip[1],
    tipZ: f.tip[2],
    indent: f.state[6],
    amplitude: f.probe[1],
    penetration: f.probe[4],
    eggSite: f.eggs[0]?.index ?? -1,
  }
  for (const [key, n] of Object.entries(obs)) assert.ok(Math.abs(h[key] - n) < 0.000006, '#' + k + ' ' + key)
  matched++
}
assert.ok(matched >= 100)
assert.equal(warmed.read().frame.eggs.length, 1)
assert.equal(warmed.read().frame.eggs[0].fertilized, true)
warmed.seek(949)
assert.equal(warmed.read().frame.eggs.length, 0)
warmed.advance()
assert.equal(warmed.read().frame.eggs.length, 1)
console.log(
  'Verified identical paired releases and',
  matched,
  'posterior contact samples including the new egg.',
)
