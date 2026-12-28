import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { advanceGround } from '../thirst_circuit/ground.mjs'
import base from '../thirst_circuit/ground.json' with { type: 'json' }
const { sin, cos, abs, hypot } = Math
const noAir = { windX: 0, windY: 0 }
const feet = () => ({ foot: new Float64Array(6), impulse: new Float64Array(6), load: new Float64Array(6).fill(1) })
const energy = (p) => p.vx ** 2 + p.vy ** 2 + base.yawMM2 * p.rot ** 2
const turn = (p, l, yaw = 0) => advanceGround(p, yaw, l, 1, 1, 0, 0, 0, 0, noAir, 0.01)
test('observed lever arms are ordered and use this body', () => {
  const bytes = readFileSync(new URL('../fly-brain/public/body/fly_physics.xml', import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), base.source)
  assert.ok(base.yawMM2 > 0 && base.mg > 0)
  for (let i = 0; i < 6; i++) assert.ok((i % 2 ? -1 : 1) * base.offsetsMM[i][1] > 0)
})
test('no kinetic energy creation for all 64 passive contact patterns', () => {
  for (let mask = 0; mask < 64; mask++)
    for (let j = 1; j < 80; j++) {
      const p = { vx: 8 * cos(j), vy: 5 * sin(j + 0.7), rot: 7 * sin(2 * j) }
      const l = feet()
      for (let i = 0; i < 6; i++) {
        l.load[i] = ((mask >> i) & 1) * (0.5 + 0.5 * sin(j * i + 0.7))
        l.foot[i] = 0.72 * cos(j + i)
      }
      const before = energy(p)
      turn(p, l, j / 10)
      assert.ok(energy(p) <= before + 1e-9)
    }
})
test('single-leg impulses create opposite yaw on left and right, including reversal', () => {
  for (let i = 0; i < 6; i++) {
    const p = { vx: 0, vy: 0, rot: 0 },
      b = { ...p },
      l = feet()
    l.impulse[i] = 12
    turn(p, l)
    l.impulse[i] = -12
    turn(b, l)
    assert.ok(p.vx > 0 && (i % 2 ? 1 : -1) * p.rot > 0)
    assert.equal(p.vx, -b.vx)
    assert.equal(p.rot, -b.rot)
  }
})
test('world rotation leaves a body-frame trajectory covariant', () => {
  for (let j = 0; j < 12; j++) {
    const a = 0.281 * j,
      c = cos(a),
      s = sin(a)
    const p = { vx: 3, vy: -0.7, rot: 2 }
    const r = { vx: c * p.vx - s * p.vy, vy: s * p.vx + c * p.vy, rot: p.rot },
      l = feet()
    l.impulse.set([12, -4, 0, 1.1, 2, 7])
    l.load.set([0.4, 0, 0.2, 0.3, 0.2, 1])
    turn(p, l)
    turn(r, l, a)
    assert.ok(hypot(r.vx - (c * p.vx - s * p.vy), r.vy - (s * p.vx + c * p.vy)) < 1e-11)
    assert.ok(abs(r.rot - p.rot) < 1e-11)
  }
})
