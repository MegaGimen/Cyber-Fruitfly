import {positionFemur} from '../thirst_circuit/jump_pose.mjs'
import {wingPosture} from './wing_posture.mjs'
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
  const live = a.thirstCandidate?.liveStance ? b.legs : null
  const step = live ? live.activity : clip(u.gait ?? 0)
  for (let i = 0; i < 6; i++) {
    if (live) {
      leg[i] = live.phase[i]
      leg[i + 6] = live.recruit[i]
      leg[i + 12] = live.stride[i]
      const lift=r.engagement?.terminal?.foreForce[i]??0
      const reach=Math.max(a.thorax.flex,live.extension[i])
      leg[i+18]=reach+(1-reach)*lift
      leg[i + 26] = clip(1.075 * live.rev[i])
      continue
    }
    leg[i] = m.swing + ([1, 2, 5].includes(i) ? PI : 0)
    leg[i + 6] = step
    leg[i + 12] = clip(1 - 0.48 * (i & 1 ? -1 : 1) * ((u.left ?? 0) - (u.right ?? 0)), 0.45, 1.4)
    leg[i + 18] = a.thorax.flex
    leg[i + 26] = clip(3 * (u.reverse ?? 0))
  }
  if (m.stance) leg.set(b.legs.lean, 24)
  // Wing excursion can precede tarsal release. A loaded preparation
  // carries its weight on the stance solver even when its wings beat.
  const suspended = a.thirstCandidate?.wingPower ? clip(1 - m.foot) : undefined
  const wing = max(p.left, p.right)
  const pose = {
    ...(suspended === undefined ? {} : { suspended }),
    ...(m.stance ? { t2: m.stance.angles(b.legs.lean, step, wing * (suspended ?? 1)) } : {}),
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
  // Use the same seven joint targets as the cleaning contact quadrature.
  // A posterior sweep must not lift the forelegs. Keep legacy poses intact.
  if (a.thirstCandidate?.circuit?.maintenance) {
    pose.groom = 0
    if (a.clean.active) {
      pose.debris = a.clean.head
      pose.notumDust = [...a.clean.back.load]
    }
    if (a.clean?.reach >= 0.001) {
      const target = new Float32Array(42),
        pads = new Float32Array(6).fill(1)
      a.clean.care.reach(target, pads)
      a.clean.back.reach(target, pads)
      pose.wipe = { target, pads }
    }
  }
  if(a.thirstCandidate?.direction)wingPosture(pose)
  a.jaw?.orient(pose, a)
  const lips=a.thirstCandidate?.circuit?.lobes
  if(lips?.independent)pose.lipPitch=lips.pitch.slice()
  const shaft=a.thirstCandidate?.circuit?.gustation
  if(shaft){
    pose.abduct=.0873*shaft.deflection
    if(pose.oralAngles)pose.oralAngles.haustellum_abduct=pose.abduct
  }
  positionFemur(pose,m,a.thirstCandidate?.wingPower?.takeoff)
  m.stance?.constrain(pose, a)
  return pose
}
