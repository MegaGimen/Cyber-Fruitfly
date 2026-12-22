// Generate position and intersection data for the independent MuJoCo checker.
import './native_node.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { distance } from './antenna.mjs'
import { place, overlap } from './leg_surface.mjs'
import { skinPose } from './skin_pose.mjs'
import assert from 'node:assert/strict'
const room = new Community(setup('rivals'))
const [a, b] = room.flies
const pack = (r) => ({
  antennae: [r.left.toArray(), r.right.toArray()],
  angles: r.angles,
  root: r.transforms[0].x.toArray(),
  rotation: r.transforms[0].q.toArray(),
  geometry: r.surfaces.map((g) => [g.name, ...g.center.toArray(), ...g.rotation.toArray()]),
})
function emit(id, x, y) {
  const touches = x.pads.flatMap((p) =>
    y.surfaces.filter((g) => overlap(p, g)).map((g) => [p.name, g.name, p.leg]),
  )
  if (id === 'live')
    for (let j = 0; j < 6; j++)
      assert.equal(
        touches.some((t) => t[2] === j),
        !!a.stimulus.coating[j],
      )
  console.log(
    JSON.stringify({
      id,
      a: pack(x),
      b: pack(y),
      touches,
      distance: [distance(x.left, y.abdomen), distance(x.right, y.abdomen)],
    }),
  )
}
for (let i = 0; i < 120; i++) {
  room.step()
  emit('live', a.cuticle, b.cuticle)
}
// Extra fixed geometry tests in which limb orientation varies independently.
for (let j = 0; j < 48; j++) {
  const x = skinPose(a),
    y = skinPose(b)
  Object.assign(x, { x: 0, y: 0, yaw: 0, z: 0, turn: 0, wingL: 0, wingR: 0 })
  Object.assign(y, {
    x: 0.8 + 0.22 * (j % 8),
    y: 0.48 * ((j >> 3) - 2.5),
    yaw: Math.PI + j * 0.33,
    z: 0,
    turn: 0,
    wingL: 0,
    wingR: 0,
  })
  emit('fixture', place(x, 0), place(y, 0))
}
// Centre each distal sensor on a body part, then separate the same
// shapes. Test fixtures never enter the observation room.
for (let j = 0; j < 12; j++)
  for (const shape of [
    'head_collision',
    'abdomen_5_collision',
    'abdomen_7_collision',
    'coxa_T2_right_collision',
    'tibia_T3_left_collision',
    'tarsus4_T1_left_collision',
  ]) {
    const x = skinPose(a),
      y = skinPose(b)
    const p = place(x, 0),
      q = place(y, 0)
    const offset = p.pads[j].center.clone().sub(q.surfaces.find((g) => g.name === shape).center)
    y.x += offset.x
    y.y += offset.y
    y.z += offset.z
    emit('fixture', p, place(y, 0, q))
    y.z += 5
    emit('fixture', p, place(y, 0, q))
  }
