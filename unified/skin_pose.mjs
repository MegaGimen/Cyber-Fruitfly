// Pose shared by the renderer and the contact sampler, in millimetres.
import { clip } from '../motor/connect.mjs'
const { max, PI } = Math
export function skinPose(a) {
  const b = a.brain,
    p = a.body,
    r = a.reproductive,
    u = a.drive,
    m = a.mech,
    t = r.tract
  const leg = new Float32Array(32)
  const step = clip(u.gait ?? 0)
  for (let i = 0; i < 6; i++) {
    leg[i] = m.swing + ([1, 2, 5].includes(i) ? PI : 0)
    leg[i + 6] = step
    leg[i + 12] = clip(1 - 0.48 * (i & 1 ? -1 : 1) * ((u.left ?? 0) - (u.right ?? 0)), 0.45, 1.4)
    leg[i + 18] = a.thorax.flex
    leg[i + 26] = clip(3 * (u.reverse ?? 0))
  }
  if (m.stance) leg.set(b.legs.lean, 24)
  const pose = {
    ...(m.stance ? { t2: m.stance.angles(b.legs.lean, step, max(p.left, p.right)) } : {}),
    unfold: [a.rival.left, a.rival.right],
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    turn: a.turn,
    sex: a.sex,
    alive: a.alive,
    leg,
    wingL: p.left,
    wingR: p.right,
    beat: p.beats,
    pitch: p.pitch,
    jump: m.tension,
    hinge: a.proboscis,
    pump: b.mouth.pump,
    labL: a.command.labL ?? 0,
    labR: a.command.labR ?? 0,
    gulp: b.feeding.swallow,
    bolus: b.feeding.fill,
    groom: b.grooming,
    song: a.muscle.song,
    displays: r.song ? [max(r.song.left, a.rival.left), max(r.song.right, a.rival.right)] : [0, 0],
    flexion: t ? r.sensor.angle : r.engagement.curl,
  }
  a.jaw?.orient(pose, a)
  m.stance?.constrain(pose, a)
  return pose
}
