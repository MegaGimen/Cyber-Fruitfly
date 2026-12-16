// Isolated perturbations. All stimuli live here, not in the neural model.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { preparation, treadmill } from './assays.mjs'
import { create } from '../observe/scenes.mjs'
import { mean, project as P, vector } from './connect.mjs'
import { Flight } from './flight.mjs'
import { Legs } from './legs.mjs'
import { localLoom } from './retina.mjs'
import { World } from '../endocrine/life.mjs'
import { oralSenses, ingest } from '../endocrine/feeding.mjs'
const { max, abs, PI } = Math
const report = {}
function trial(key, opts = {}) {
  return preparation({ [key]: true }, opts)
}
const data = (report.motion = {})
for (const key of [
  'intact',
  'direct',
  'DNg02',
  'DNp31',
  'tect',
  'gap',
  'haltere',
  'ifm',
  'DNa10',
  'parallel',
  'noAir',
  'stretch',
]) {
  data[key] = [trial(key, { flow: -1.6 }), trial(key), trial(key, { flow: 1.6 })]
}
const [up, rest, down] = data.intact
assert(up.amp > rest.amp && rest.amp > down.amp)
assert(up.alt < rest.alt && rest.alt < down.alt)
assert(rest.hz > 180 && rest.hz < 260 && rest.spikeHz > 3 && rest.spikeHz < 12)
assert(down.t4 > 0 && down.t5 > 0 && up.t4 === 0 && up.t5 === 0)
assert(data.DNa10[1].amp > rest.amp)
const attenuation = 1 - (data.DNa10[1].amp - data.DNa10[2].amp) / (rest.amp - down.amp)
assert(attenuation > 0.15 && attenuation < 1)
assert(rest.lift > data.DNg02[1].lift && rest.lift > data.tect[1].lift)
assert(rest.ifm > data.direct[1].ifm)
assert.equal(data.noAir[1].lift, 0)
assert.equal(data.noAir[1].hz, rest.hz)
assert.equal(data.ifm[1].spikeHz, 0)
assert.equal(data.ifm[1].lift, 0)
assert(data.stretch[1].lift < 0.1)
const bank = (report.bank = {})
for (const key of ['intact', 'DNa04', 'DNp03', 'haltere', 'chin']) {
  const z = (bank[key] = {})
  for (const s of [-1, 1]) {
    z['turn' + s] = trial(key, { turn: s * 0.33 }).diff
    z['loom' + s] = trial(key, { sideBias: s, stimulus: 0.12 }).diff
    z['rot' + s] = trial(key, { rotation: s * 5 }).diff
  }
}
const slope = (key, k) => bank[key][k + '1'] - bank[key][k + '-1']
assert(slope('intact', 'turn') > 0)
assert(slope('DNa04', 'turn') < slope('intact', 'turn'))
assert(slope('intact', 'loom') < 0)
assert(abs(slope('DNp03', 'loom')) < abs(slope('intact', 'loom')))
assert(slope('intact', 'rot') < 0)
assert(abs(slope('haltere', 'rot')) < 1e-8)

const walking = (report.walking = {})
for (const key of [
  'intact',
  'E1',
  'E2',
  'DNg100',
  'legMN',
  'proprioception',
  'coupling',
  'legPremotor',
  'I2',
  'aux',
]) {
  walking[key] = treadmill({ [key]: true })
}
const normal = walking.intact
assert(normal.hz.every((v) => v >= 5 && v <= 25))
assert(normal.lock > 0.65 && normal.lock > walking.coupling.lock)
assert(normal.left > 3 && normal.right > 3)
for (const key of ['E1', 'E2', 'legMN', 'DNg100']) assert(walking[key].recruit.every((x) => x < 0.01))
const toward = (report.steering = {})
for (const key of ['intact', 'DNa02', 'DNg13']) {
  const v = (toward[key] = treadmill({ [key]: true }, 0.57, 0.3))
  v.diff = v.right - v.left
}
assert(toward.intact.diff > 0 && toward.intact.diff > toward.DNa02.diff)
assert(toward.intact.right > toward.DNg13.right)
const other = treadmill({}, 0.57, -0.3)
assert(other.right < other.left)
const touch = (report.contact = {})
for (const key of ['intact', 'MDN', 'TLA', 'LBL40', 'IN07B010']) {
  const v = (touch[key] = []),
    legs = new Legs()
  let meanVelocity = 0
  for (let k = 0; k < 480; k++) {
    const strength = +(k >= 150 && k < 320)
    legs.touchDrive({ bristleL: strength, bristleR: strength, foot: 1 }, { [key]: true })
    legs.update(0.57, 0, 0, 1, { [key]: true })
    meanVelocity += mean(legs.impulse)
    if (k % 80 === 79) {
      v.push(meanVelocity / 80)
      meanVelocity = 0
    }
  }
}
assert(touch.intact[0] > 0 && touch.intact[3] < 0 && touch.intact[5] > 0)
assert(touch.MDN[3] > 0 && touch.TLA[3] > 0)
const map = (report.visualMap = [])
for (const az of [0, 30, 60, 90, 120, 150, 180]) {
  const cells = vector('loom'),
    legs = new Legs(),
    wings = new Flight()
  localLoom((az * PI) / 180, [1, 1, 0, 0, 0, 0, 0, 0], cells)
  const current = P['loom>long'](cells, vector('long'))
  // Separate test in which all four loom-selective populations are active.
  const s = { foot: 1, expansion: 0.09, loomAngle: (az * PI) / 180 }
  for (let k = 0; k < 8; k++) {
    wings.afferents(s, legs, {})
    legs.postureDrive(wings.long, {})
  }
  map.push({ az, dnp02: current[0] + current[1], dnp11: current[6] + current[7], t2: mean(legs.lean) })
}
assert(map[0].dnp02 > map.at(-1).dnp02 && map[0].dnp11 < map.at(-1).dnp11)
assert(map[0].t2 < 0 && map.at(-1).t2 > 0)
const reflex = (report.loom = {})
for (const key of ['intact', 'axo', 'LC4', 'gf', 'long', 'escape', 'flight']) {
  const f = new Flight(),
    leg = new Legs()
  let peak = 0,
    raise = 0
  for (let i = 0; i < 12; i++) {
    f.afferents({ expansion: 0.11, foot: 1, loomAngle: 0 }, leg, { [key]: true })
    peak = max(peak, mean(f.gf))
    raise = max(raise, mean(f.raise))
  }
  reflex[key] = { peak, raise, jump: mean(f.jump) }
}
assert(reflex.intact.peak > reflex.axo.peak && reflex.intact.peak > reflex.LC4.peak)
assert(reflex.long.raise < reflex.intact.raise && reflex.gf.raise > 0)
assert.equal(reflex.flight.jump, 0)
assert.equal(reflex.escape.jump, 0)

const pump = (report.pump = {})
for (const key of ['intact', 'mdC', 'MN11', 'MN12', 'Gr43a', 'IN1', 'CEM', 'IN1+CEM', 'stn4']) {
  // Open-loop perfusion: keep volume capacity available and extension fixed.
  const cut = Object.fromEntries(key.split('+').map((k) => [k, true]))
  const w = new World(32, 'empty'),
    a = w.flies[0],
    s = {}
  w.addFood(0, 0, 25)
  const f = w.food[0],
    b = a.brain.feeding
  let duct = 0,
    mdc = 0,
    ini = 0,
    flow = 0
  for (let i = 0; i < 1100; i++) {
    oralSenses(a, s)
    b.update(s, 1, cut)
    const u = { hinge: 1, labL: 1, labR: 1 }
    b.write(u)
    a.command = u
    a.e = 0.1
    ingest(a, f)
    a.digest.foregut *= Math.exp(-0.01 / 0.14)
    a.digest.crop *= Math.exp(-0.01 / 0.51)
    if (i >= 100) {
      duct += b.entry / 1000
      mdc += b.mdC / 1000
      ini += mean(b.in1) / 1000
      flow += a.intake / 1000
    }
  }
  assert(abs(25 - f.amount - a.digest.volume - a.foodIntake) < 1e-10)
  pump[key] = { frequency: a.digest.sips / 11, flow, mdc, ini, duct }
}
assert(pump.intact.frequency > 5 && pump.intact.frequency < 7.5)
assert(pump.intact.frequency > pump.mdC.frequency)
assert.equal(pump.MN11.flow, 0)
assert.equal(pump.MN12.flow, 0)
assert(pump.Gr43a.ini < pump.intact.ini && pump.IN1.flow < pump.intact.flow)
assert(pump['IN1+CEM'].flow > pump.IN1.flow)
const feeding = (report.feeding = {})
for (const k of ['intact', 'noncaloric', 'MN9', 'MN11', 'IPC', 'BiT', 'ISN']) {
  const w = new World(371, 'empty')
  w.flies = []
  w.serial = 0
  const a = w.addFly(-24, 0, 'M', 0, 0.36)
  w.cut = { [k]: true, walk: true, flight: true }
  w.addFood(a.x + 1.35, a.y, 9, 0, k === 'noncaloric' ? 0 : 1)
  let high = 0,
    peak = 0
  for (let j = 0; j < 500; j++) {
    w.step()
    high = max(high, a.h.insulin)
    peak = max(peak, mean(a.brain.feeding.in1))
    assert(abs(9 - w.food[0].amount - a.digest.volume - a.foodIntake) < 1e-9)
  }
  feeding[k] = {
    peak,
    high,
    insulin: a.h.insulin,
    energy: a.e,
    ipc: mean(a.endocrine.ipc),
    intake: a.foodIntake,
  }
}
assert(feeding.noncaloric.intake > 0 && feeding.noncaloric.peak > 0.4)
assert(feeding.intact.energy > feeding.noncaloric.energy + 0.25)
assert(feeding.intact.insulin > feeding.noncaloric.insulin + 0.25)
assert(feeding.intact.high > feeding.noncaloric.high + 0.25)
assert(feeding.IPC.ipc === 0 && feeding.MN9.intake === 0 && feeding.MN11.intake === 0)
const transfer = (report.transfer = {})
for (const cut of ['intact', 'vCrz', 'ssft']) {
  const w = create(5, 495)
  w.cut[cut] = true
  let during = 0,
    sp = 0
  for (let j = 0; j < 550; j++) {
    w.step()
    const b = w.flies[1]
    if (b.pair) during = max(during, b.h.sp)
    sp = max(sp, b.h.sp)
  }
  transfer[cut] = { during, sp, pairs: w.count.mates }
  assert(w.count.mates > 0)
}
assert(transfer.intact.during > 0)
assert.equal(transfer.ssft.sp, 0)
assert.equal(transfer.vCrz.sp, 0)
console.log(
  'Matched contrasts passed. DNa10 response attenuation',
  attenuation,
  'Hz',
  rest.spikeHz,
  rest.hz,
  'tripod score',
  normal.lock,
  walking.coupling.lock,
  'pump',
  pump.intact.frequency,
)
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/assays.json', import.meta.url),
    JSON.stringify(report, (k, v) => (typeof v === 'number' ? +v.toFixed(8) : v), 2) + '\n',
  )
