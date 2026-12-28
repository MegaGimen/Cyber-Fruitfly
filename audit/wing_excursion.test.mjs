import test from 'node:test'
import assert from 'node:assert/strict'
import { place } from '../unified/leg_surface.mjs'
import { wingFrame } from '../unified/ir52_touch.mjs'
import { hingeCoordinates, wingPosture } from '../unified/wing_posture.mjs'
import raw from '../unified/ir52_shapes.json' with { type: 'json' }
const { abs, hypot, atan2, PI } = Math
const pose = (l, r, stroke = 0) => ({
  x: 0,
  y: 0,
  z: 0,
  leg: new Float32Array(32),
  pitch: 0,
  yaw: 0,
  wingL: stroke,
  wingR: stroke,
  pump: 0,
  hinge: 0,
  turn: 0,
  alive: true,
  jump: 0,
  beat: 0,
  flexion: 0,
  groom: 0,
  song: 0,
  displays: [l, r],
})
const angles = (p) => {
  const body = place(p, 0)
  const root = body.transforms[0].x
  const view = wingFrame(p, body)
  return view.wings.map((w, j) => {
    const v = w.points.flat().reduce((v, r) => (r.distanceToSquared(w.x) > v.distanceToSquared(w.x) ? r : v))
    const x = v.x - root.x,
      y = v.y - root.y
    return {
      x,
      y,
      z: v.z - root.z,
      relative: v.z - w.x.z,
      length: hypot(v.x - w.x.x, v.y - w.x.y, v.z - w.x.z),
      deg: (atan2((j ? -1 : 1) * y, -x) * 180) / PI,
    }
  })
}
test('both rigid wings cover the transverse range with continuously bounded hinge angles', () => {
  const start = angles(wingPosture(pose(0, 0)))
  let prev = start
  for (let i = 0; i <= 200; i++) {
    const f = i / 200
    const p = wingPosture(pose(f, f)),
      values = angles(p)
    for (let j = 0; j < 2; j++) {
      const c = hingeCoordinates(j, f)
      for (let k = 0; k < c.length; k++) {
        const [, , [lo, hi], , rest] = raw.wings[j].joints[k]
        assert.ok(c[k] >= lo && c[k] <= hi)
        assert.equal(p.hingeWing[3 * j + k], c[k])
        if (!i) assert.equal(c[k], rest)
      }
      const e = values[j],
        a = start[j]
      assert.ok(abs(e.length - a.length) < 1e-6)
      assert.ok(abs(e.deg - (a.deg * (1 - f) + 90 * f)) < 1e-4, [j, i, e.deg, a.deg].join(' '))
      assert.ok(e.deg >= prev[j].deg - 1e-7)
      assert.ok(e.z >= 0)
    }
    assert.ok(abs(values[0].deg - values[1].deg) < 0.01)
    prev = values
  }
})
test('unloaded side stays folded, full flight retains original stroke', () => {
  const rest = angles(wingPosture(pose(0, 0)))
  assert.deepEqual(angles(wingPosture(pose(0.9, 0)))[1], rest[1])
  assert.deepEqual(angles(wingPosture(pose(0, 0.9)))[0], rest[0])
  const flying = angles(wingPosture(pose(0, 0, 1))),
    open = angles(wingPosture(pose(0.8, 0.5, 1)))
  for (const i of [0, 1])
    assert.ok(hypot(flying[i].x - open[i].x, flying[i].y - open[i].y, flying[i].z - open[i].z) < 1e-12)
})
