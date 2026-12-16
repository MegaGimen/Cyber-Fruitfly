// Mechanical co-simulation service on stdin/stdout. Only this adapter translates
// MuJoCo measurements into the units used by the same neural model as Pages.
import { createInterface } from 'node:readline'
import { ingest } from '../endocrine/feeding.mjs'
import { World, dt } from '../endocrine/life.mjs'
const { min, abs, sin } = Math
let w, a, scene
function reset(conf) {
  scene = conf.scene
  w = new World(conf.seed, 'empty')
  w.flies = []
  w.serial = 0
  w.enclosed = false // MuJoCo has an infinite support plane, no rectangular rim
  a = w.addFly(0, 0, 'M', 0, 0.58)
  if (scene === 'odor') w.addFood(29, 5)
  w.cut = Object.fromEntries(conf.cuts.map((key) => [key, true]))
}
function cycle(q) {
  w.t += dt
  const { x, y, yaw, z, contact, rotation, speed } = q
  Object.assign(a, { x, y, yaw, z, turn: rotation, speed })
  if (scene === 'point') w.lure = { x: 31 + 24 * w.t, y: 6 * sin(3 * w.t + 0.4) }
  if (scene === 'loom' && q.threat) w.loom(...q.threat)
  if (w.threat && w.t - w.threat.start > 0.36) w.threat = null
  const b = a.brain,
    p = a.body
  w.secrete(a)
  const s = w.sense(a)
  s.foot = contact.reduce((v, x) => v + x, 0) / 6
  // Real pad contact replaces the thin ground estimate for this preparation.
  s.pads = contact
  const lipZ = min(...q.lips.map((v) => v[2]))
  const f = w.food[0]
  const patch = ([x, y, z]) => f && f.amount > 0 && Math.hypot(x - f.x, y - f.y) < f.r && z < 0.25
  const mouth = q.lips.some(patch)
  s.sweet = Number(mouth || q.pads.some((v, i) => contact[i] > 0 && patch(v)))
  const command = b.update(s, a.h, w.cut)
  a.command = command
  const wings = []
  for (let k = 0; k < 10; k++) {
    p.millisecond(command['spike' + k], command, 1, w.cut)
    wings.push([p.frequency, p.left, p.right])
  }
  const { phase, recruit, stride, extension } = b.legs
  p.legWork = min(1, b.legs.impulse.reduce((sum, x) => sum + abs(x), 0) / 75)
  w.expend(a)
  ingest(a, mouth ? f : null)
  return {
    wings,
    phase: [...phase],
    recruit: [...recruit],
    stride: [...stride],
    extension: [...extension],
    coxa: [command.coxaL, command.coxaR],
    jump: [command.ttmL, command.ttmR],
    opening: command.pump,
    hinge: command.hinge,
    lab: [command.labL, command.labR],
    fill: command.suction,
    eaten: a.foodIntake,
    lipZ,
    energy: a.e,
    insulin: a.h.insulin,
    crop: a.digest.crop,
    swallow: command.swallow,
    signals: [s.expansion, b.gf, b.jump, b.power, b.retina, b.pn, b.legs.activity, b.alarm],
  }
}
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity })
for await (const line of lines) {
  const q = JSON.parse(line)
  if (q.start) {
    reset(q.start)
    continue
  }
  process.stdout.write(JSON.stringify(cycle(q)) + '\n')
}
