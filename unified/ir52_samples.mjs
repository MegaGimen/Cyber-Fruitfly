// Geometry-only fixtures for independent forward kinematics. Live sensor
// checks are separate. No neural activity or action sequence is prescribed.
import { once } from 'node:events'
import { place } from './leg_surface.mjs'
import { wingFrame, Exposure } from './ir52_touch.mjs'
import assert from 'node:assert/strict'
const { sin, cos, PI } = Math
function pose(j) {
  const phase = j * 0.736
  const leg = new Float64Array(32)
  for (let i = 0; i < 6; i++) {
    leg[i] = phase + i * 1.2
    leg[6 + i] = 0.5 + 0.5 * cos(phase * 0.4)
    leg[12 + i] = 1 + 0.22 * sin(phase + PI * i)
    leg[18 + i] = 0.5 + 0.5 * sin(phase * 0.5)
    leg[26 + i] = 0.5 + 0.5 * cos(phase + 1)
  }
  return {
    leg,
    x: 0,
    y: 0,
    z: 0.5 + 0.41 * sin(phase * 0.6),
    pitch: 0.2 * sin(phase),
    yaw: phase,
    beat: (j + 0.375) / 100,
    wingL: j % 3 ? Math.abs(sin(phase)) : 0,
    wingR: j % 3 ? Math.abs(cos(phase)) : 0,
    displays: [0.5 + 0.5 * sin(phase * 0.1), 0.5 + 0.5 * cos(phase * 0.7)],
    turn: sin(phase * 0.4),
    flexion: 0.4,
    hinge: 0.5,
    pump: 0.3,
    groom: 0.1,
    jump: 0.2,
  }
}
function build(p, r) {
  return wingFrame(p, place(p, 0, r?.source), r)
}
function frame(r) {
  const v = r.source.transforms[0]
  return {
    root: v.x.toArray(),
    rot: v.q.toArray(),
    angles: { ...r.source.angles, ...r.angles },
    wings: r.wings.map((z) => z.points.map((station) => station.map((p) => p.toArray()))),
  }
}
const exp = new Exposure()
let a, b
for (let i = 0; i < 240; i++) {
  const p = pose(i),
    q = pose(i + 28)
  a = build(p, a)
  b = build(q, b)
  const k = i % 4
  const focus =
    k === 3
      ? a.legs[Math.floor(i / 4) % 30].center
      : a.wings[(i >> 2) & 1].points[(i * 7 + Math.floor(i / 4)) % 40][k]
  const obj = b.targets[(i * 13 + Math.floor(i / 8)) % b.targets.length]
  const displacement = focus.clone().sub(obj.center)
  q.x += displacement.x
  q.y += displacement.y
  q.z += displacement.z
  for (const far of [false, true]) {
    if (far) q.x += 15
    b = build(q, b)
    const layers = []
    for (let which = 0; which < 3; which++) {
      exp.reset()
      exp.sample(a, b, 0.25, which)
      exp.sample(a, b, 1, which)
      const control = Array.from(exp.load)
      exp.sample(a, b, 0.5, which)
      assert.deepEqual(Array.from(exp.load), control)
      if (far) assert.ok(!control.some(Boolean))
      for (let j = 0; j < 8; j++) assert.ok(exp.cover[j] <= 1 + 1e-12 && +!!exp.cover[j] === exp.peak[j])
      layers.push(control)
    }
    const str = JSON.stringify({ i, k, far, a: frame(a), b: frame(b), layers }) + '\n'
    if (!process.stdout.write(str)) await once(process.stdout, 'drain')
  }
}
