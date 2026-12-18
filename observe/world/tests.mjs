// Fast deterministic checks; longer trials live in study.mjs.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadRuntime, createPhysical } from './node.mjs'
import { NerveCord } from './cns.mjs'
import { ambient, air, weather, heat, thermalBody, sweepLoad } from './weather.mjs'
import { Flight, strokeNames } from '../../motor/flight.mjs'
import { JumpMuscle, twitchMs } from '../../motor/jump.mjs'
import { Volatiles, diffusivity, vapour } from './volatiles.mjs'
import { FlightRecord } from './flights.mjs'
import { Retina } from './retinal.mjs'
import { BodyLog } from './log.mjs'
import { cells } from '../activity.mjs'
import { eye, resistance } from './whole.mjs'
import { cube, ChamberImage, rangeToSide, contrast } from './chamber.mjs'
import { MotionVision, imageBuffer } from '../../motor/retina.mjs'
import { sweepAmplitude } from '../../native_fly/web/plant.mjs'
import { scenes } from '../catalog.mjs'
import { initiationStats } from './audit.mjs'
import { verifyLiftPaths } from '../../tools/lift-paths.mjs'
import { id as pool } from '../../motor/connect.mjs'
import { EnvironmentCircuit } from '../../motor/periphery.mjs'
import { FrontalContrast, halfLife } from '../../motor/front.mjs'
import { FlightModulation, extractCircuit } from '../../motor/maintenance.mjs'
import eyeWiring from '../../motor/front.json' with { type: 'json' }

const close = (a, b, e = 1e-7) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b)
const standard = ambient()
for (const steering of [0.55, 0.8, 1, 1.2]) {
  for (const power of [0, 0.83, 1.09, 1.13, 1.27, 1.62]) {
    const combined = power * steering
    assert.equal(sweepAmplitude(combined, 1), Math.min(1.13, combined))
    close(sweepAmplitude(combined, 1, steering), Math.min(1.13, Math.min(power, 1.13) * steering))
    assert.ok(sweepAmplitude(combined, 1.3, steering) <= 1.34)
  }
}
const gas = weather(standard, 0)
close(gas.rho, 1.1763, 0.001)
close(gas.mu * 1e6, 18.38, 0.06)
close(air(29, 60, 84).rho, 0.958, 0.0006)
assert.ok(air(25, 5, 100).rho > air(25, 95, 100).rho)
assert.ok(air(35, 55, 101).mu > air(15, 55, 101).mu)
assert.ok(vapour(30) > vapour(25) && diffusivity(25, 90) > diffusivity(25, 100))
assert.throws(() => ambient({ temperature: 399 }), RangeError)
{
  const wing = new Flight()
  assert.deepEqual(strokeNames, [
    'b1L',
    'b1R',
    'b2L',
    'b2R',
    'b3L',
    'b3R',
    'i1L',
    'i1R',
    'i2L',
    'i2R',
    'ps1L',
    'ps1R',
    'tp2L',
    'tp2R',
  ])
  close(sweepLoad(gas.rho, 1), 1)
  close(sweepLoad(gas.rho * 0.8, 0.9), 0.8 * 0.9 ** 2)
  const s = { stroke: 1, sweepSpeed: [965, 964], sweepLoad: 1 }
  close(wing.sweepResponse(s, {}), 1)
  s.sweepLoad = 0.8
  const gain = wing.sweepResponse(s, {})
  assert.ok(gain > 1 && gain < 1.22)
  const v = wing.sweepMN
  const reduction = 1 / Math.sqrt(0.8) - 1
  close(
    v.reduce((x, y) => x + y),
    -6204 * reduction,
  )
  for (const cut of ['sweep', 'wingCS', 'steeringMN']) close(wing.sweepResponse(s, { [cut]: true }), 1)
  close(wing.sweepResponse({ ...s, stroke: 0 }, {}), 1)
  close(wing.sweepResponse({ ...s, sweepSpeed: [0, 0] }, {}), 1)
  assert.ok(wing.sweepResponse({ ...s, sweepLoad: 0.5 }, {}) > gain)
  assert.ok(wing.sweepResponse({ ...s, sweepSpeed: [0, 105] }, {}) < gain)
}
const ref = JSON.parse(await readFile(new URL('../../results/world/literature.json', import.meta.url)))
const T = ref.flight.groups
{
  const rates = ref.thermal.groups
  assert.equal(rates.TLHON_warm[2].hz.median, 25)
  assert.equal(rates.TLHON_warm[0].hz.median, 0)
  const heat = (speed, diff = 0, cut = {}) => {
    const b = new EnvironmentCircuit()
    for (let j = 0; j < 40; j++) {
      const t = 30 + ((j - 39) * speed) / 100
      b.sense({ temperature: [t + diff / 2, t - diff / 2], humidity: [55, 55], thirst: 0 }, cut)
    }
    return b
  }
  assert.equal(heat(0).turn, 0)
  assert.equal(heat(0.8).turn, 0)
  assert.ok(heat(0.8).thermal.salience > heat(0.1).thermal.salience)
  assert.ok(heat(-0.8).thermal.salience > heat(-0.1).thermal.salience)
  assert.equal(heat(0.8, 0.15, { TLHON: true }).thermal.salience, 0)
  assert.equal(heat(0.8, 0.15, { thermo: true }).turn, 0)
  for (const delta of [0.1, -0.1]) {
    const current = heat(0.75, delta)
    assert.ok(delta * current.turn < 0)
    assert.ok(Math.abs(current.turn) > Math.abs(heat(0.75, delta, { slowThermal: true }).turn))
  }
}
const rates = T.slice(0, 2).map((x) => {
  const a = {
    sex: 'M',
    alive: true,
    x: 0,
    y: 0,
    z: 0,
    vz: 0,
    physical: { support: 1 },
    body: { vx: 0, vy: 0, legWork: 0, frequency: 0, stroke: 0 },
  }
  a.thermal = thermalBody(a, x.meanAmbientC)
  heat(a, weather({ ...standard, temperature: x.meanAmbientC }, 0))
  assert.ok(a.thermal.water < 0.94 && a.thermal.loss > 0)
  return a.thermal.wbf
})
close(rates[1] / rates[0], T[1].hz.median / T[0].hz.median, 0.0001)
const F = { x: 21, y: 0, r: 5.8, amount: 1 }
const env = { ...gas, windX: -36 }
const horizontal = new Volatiles([F], [], env)
const wall = new Volatiles([F], [{ left: -2, right: 2, bottom: -32, top: 32, height: 40 }], env)
const at = [-12, 0, 1]
assert.equal(wall.sample(F, at), 0)
const smell = horizontal.sample(F, at)
assert.ok(smell > 0.04 && smell > horizontal.sample(F, [38, 0, 1]))
const past = horizontal.image()
horizontal.advance({ ...gas, windX: 100 })
assert.ok(horizontal.sample(F, at) > smell * 0.5, 'reversing wind must not instantly erase the plume')
for (let i = 0; i < 120; i++) horizontal.advance({ ...gas, windX: 100 })
assert.ok(horizontal.sample(F, at) < 0.1 * smell)
assert.notEqual(horizontal.image(), past)
console.log('Moist gas, thermal kinetics and transport passed')

// No count for a standing buzz, a jump, short contact flicker or a step.
const flight = new FlightRecord()
let tick = 0
function exposure(n, height, onGround, stroke, lift = 9.7) {
  for (let i = 0; i < n; i++) flight.update(++tick, height, onGround, stroke, true, lift)
}
exposure(20, 1.2, true, 0.8)
exposure(10, 2.6, false, 0)
exposure(10, 1.2, true, 0)
exposure(8, 1.48, false, 0.7)
exposure(12, 1.2, true, 0)
exposure(18, 21.3, false, 0.98, 0)
exposure(9, 1.2, true, 0)
assert.equal(flight.unconfirmed, 1)
exposure(9, 4.2, false, 0.7, 1.7)
exposure(9, 1.2, true, 0)
assert.equal(flight.unconfirmed, 2)
assert.equal(flight.total, 0)
exposure(10, 1.2, true, 0)
exposure(8, 2.2, false, 0.6)
exposure(1, 1.2, true, 0.9)
exposure(7, 3.2, false, 0.7)
assert.equal(flight.total, 1)
exposure(15, 1.2, true, 0.12)
exposure(6, 3, false, 0.6)
assert.equal(flight.total, 2)
console.log('Flight observer passed')

const engine = await loadRuntime()
const { graph, G, mj } = engine
console.log('Verified MaleCNS graph', graph.n, graph.edges, graph.contacts)
await initiationStats(graph)
await verifyLiftPaths(graph)
{
  close(rangeToSide(0, 0, 0), 180)
  close(rangeToSide(30, -10, Math.PI / 2), 190)
  close(rangeToSide(30, -10, Math.PI), 210)
  close(contrast(80, true), -1)
  close(contrast(120, true), 1)
  close(contrast(120, false), 0)
  const stimulus = (habitat, vertical) => {
    const chamber = new ChamberImage(habitat, eye)
    const view = { panorama: imageBuffer() }
    const model = new MotionVision(),
      out = new Float64Array(4)
    let level = 0
    for (let j = 0; j < 40; j++) {
      chamber.sense({ x: 0, y: 0, yaw: 0, physical: { thZ: 180 + vertical * (j - 19.5) } }, view)
      assert.ok(view.chamberLight.every((c) => c > 0.09 && c <= 1))
      model.update(view.panorama, out, {})
      if (j >= 10) level += out.reduce((s, v) => s + v, 0) / (out.length * 30)
    }
    return level
  }
  const stationary = stimulus('bands', 0),
    fall = stimulus('bands', -3.5),
    rise = stimulus('bands', 3.5)
  close(stimulus('cube', 3.5), stationary, 1e-4)
  assert.ok(rise > stationary && stationary > fall)
  assert.throws(() => createPhysical(engine, 1, 495, { habitat: 'bands' }), RangeError)
  for (const habitat of ['cube', 'bands']) {
    const w = createPhysical(engine, 4, 495, { habitat, frontAdapt: true, tdt: true })
    try {
      w.step()
      const solver = w.rig.solver
      assert.equal(solver.bounds, cube)
      close(Math.abs(solver.m.geom_pos[3]) * 10, 181)
      close((solver.m.geom_pos[5 * 3 + 2] - solver.m.geom_size[5 * 3 + 2]) * 10, 360)
      assert.equal(w.rig.snapshot().habitat, habitat)
      const s = w.flies[0].physical.stimulus
      assert.equal(s.chamberLight.length, eye.length)
      assert.equal(s.front, 0)
    } finally {
      w.rig.dispose()
    }
  }
  console.log('Cube, geometry and LPT response to vertical translation', rise, stationary, fall)
}
{
  const c = extractCircuit(graph)
  const { paths, groups } = c
  assert.equal(groups.relay.length, 57)
  assert.deepEqual(
    Object.values(groups).map((v) => v.length),
    [37, 34, 9, 57, 22],
  )
  const count = (k) => paths[k].reduce((v, e) => v + e[2], 0)
  assert.equal(count('oa'), 34)
  assert.equal(count('pam'), 377)
  const core = { spikes: new Uint16Array(graph.n) }
  const blank = () => new Float64Array(groups.drive.length)
  const loop = new FlightModulation(core, c)
  const u = blank()
  loop.add(u, 1)
  assert.deepEqual(u, blank())
  for (const i of groups.oa) core.spikes[i] = 1
  loop.add(u, 0)
  assert.deepEqual(u, blank())
  assert.ok(loop.pam.some((x) => x > 0))
  for (const cut of ['OAMB', 'PAM', 'MBON']) {
    const blocked = new FlightModulation(core, c, { block: cut })
    blocked.add(u, 1)
    assert.deepEqual(u, blank())
  }
  core.spikes.fill(0)
  const last = loop.pam.slice()
  loop.add(u, 1)
  assert.ok(u.some((x) => x > 0))
  for (const [j, x] of loop.pam.entries()) close(x, last[j] * Math.exp(-0.01 / 5.9))
  const w = createPhysical(engine, 4, 495, { tdt: true, frontAdapt: true, cut: 'slowPAM', trace: true })
  try {
    const log = new BodyLog(w, 1, 0.1)
    log.advance()
    assert.deepEqual(w.flies[0].brain.environment.flight.maintenance.data.groups, c.groups)
    const when = log.sample(0, true)
    assert.equal(when.meters.length, 40)
    assert.equal(when.flies[0].modulation.peakReturn, 0)
  } finally {
    w.rig.dispose()
  }
  console.log('Slow modulation: contacts, decay, individual blocks and UI export passed')
}
{
  const { fields, lamina, links } = eyeWiring
  assert.deepEqual([fields.length, lamina.length, links.length], [163, 93, 170])
  for (const [i, body] of [...fields, ...lamina]) assert.equal(graph.ids[i], body)
  let total = 0
  for (const [src, dst, count] of links) {
    const i = fields[src][0],
      j = lamina[dst][0]
    let actual = 0
    for (let p = graph.ptr[i]; p < graph.ptr[i + 1]; p++) {
      if ((graph.links[p] & 262143) === j) actual += graph.links[p] >>> 18
    }
    assert.equal(actual, count)
    total += actual
  }
  assert.equal(total, 6202)
  const front = new FrontalContrast()
  const full = (value) => {
    for (let k = 0; k < 7; k++) front.column(k, value, Math.PI / 2, Math.PI / 2)
  }
  full(1)
  close(front.sample(1), 1)
  assert.ok(front.phasic.every((v) => v > 0))
  for (let i = 0; i < Math.round(halfLife * 100); i++) front.sample(1)
  close(front.response, 0.5)
  for (let i = 0; i < Math.round(halfLife * 100); i++) front.sample(1)
  close(front.response, 0.25)
  full(0)
  for (let i = 0; i < 300; i++) close(front.sample(0), 0)
  full(1)
  close(front.sample(1), 1 - (1 - 0.25 * Math.exp((-Math.LN2 * 0.01) / halfLife)) * 0.25)
  assert.equal(new FrontalContrast().response, 0)
  console.log('Frontal vision: 6,202 contacts, onset, half-decay, recovery')
}
{
  for (const adapt of [false, true]) {
    const eye = new Retina(adapt)
    const subject = { x: 50, y: 0, yaw: 0, body: { vx: 0, vy: 0 }, physical: { thZ: 1.3 } }
    const sense = {
      front: 1,
      wallL: 1,
      wallR: 1,
      bristleL: 0.4,
      bristleR: 0.9,
      stroke: 0,
      pixels: [],
      expansion: 0,
    }
    const w = { enclosed: true, boxes: [], cut: {} }
    eye.sense(w, subject, sense)
    assert.equal(sense.front, 1)
    if (adapt) assert.equal(sense.frontContrast, 1)
    w.cut.blind = true
    eye.sense(w, subject, sense)
    assert.equal(sense.front + sense.wallL + sense.wallR, 0)
    if (adapt) assert.equal(sense.frontContrast, 0)
    assert.deepEqual([sense.bristleL, sense.bristleR], [0.4, 0.9])
  }
}
assert.deepEqual([Math.min(...resistance.values()), Math.max(...resistance.values())], [150, 700])
const counts = [...graph.motor].reduce((x, y) => x + y)
assert.ok(counts > 400)
for (const [i, z] of graph.motor.entries()) if (z) assert.equal(graph.sensory[i], 0)
// A compact feed-forward circuit is used here only to check the integrator,
// delay line, refractory period and spike encoding against a dense update.
function denseTest() {
  const q = {
    n: 3,
    sign: [1, -1, 1],
    ptr: [0, 2, 3, 3],
    links: [1 | (100 << 18), 2 | (51 << 18), 2 | (105 << 18)],
    fanIn: [0, 100, 156],
    sensory: [1, 0, 0],
    motor: [0, 0, 1],
  }
  const core = new NerveCord(q, 0.4)
  const v = new Float32Array(3),
    g = new Float32Array(3),
    r = [0, 0, 0],
    queue = []
  const A = Math.exp(-0.1 / 20),
    B = Math.exp(-0.1 / 5)
  let got = 0
  for (let i = 0; i < 4096; i++) {
    const current = i <= 550 ? 26 : i < 1290 ? 0 : i < 2050 ? 15 : i < 3100 ? 33 : 18
    core.inject(0, current)
    core.advance(1)
    const spike = []
    for (let j = 0; j < 3; j++) {
      if (r[j]) r[j]--
      if (!r[j]) {
        v[j] = A * v[j] + (1 - A) * (j === 0 ? current : 0) + (g[j] * (A - B)) / 3
        g[j] *= B
        if (v[j] > 7) spike.push(j)
      }
    }
    queue.push(spike)
    if (queue.length > 18)
      for (const src of queue.shift()) {
        for (let k = q.ptr[src]; k < q.ptr[src + 1]; k++) {
          const post = q.links[k] & 262143
          if (!r[post]) g[post] += q.sign[src] * 0.4 * (q.links[k] >>> 18)
        }
      }
    for (const src of spike) {
      r[src] = 22
      v[src] = g[src] = 0
    }
    for (let j = 0; j < 3; j++) {
      assert.equal(core.spikes[j], +spike.includes(j))
      close(core.voltage(j) + 52, v[j], 0.0001)
    }
    for (const event of core.raster()) {
      assert.ok(spike.includes(event & 262143))
      assert.equal((event >> 18) & 63, 1)
      got++
    }
  }
  console.log('Dense comparison', got, 'events')
  assert.ok(got > 20)
}
denseTest()
console.log('Delay, inhibition, synchrony, refractoriness and raster passed')

// Hold the same articulated pose fixed for an independent physical check.
// mj_forward computes pressure/viscous forces without advancing the root.
const bodyOnly = { ...engine, graph: null }
{
  const w = createPhysical(bodyOnly, 4, 527, { grip: 'feedback', tdt: true })
  const a = w.flies[0],
    rig = w.rig.solver.flies[0]
  const before = rig.d.qpos.slice()
  const contacts = new Float64Array(6).fill(1)
  const targets = new Float64Array(42),
    pads = new Float64Array(6)
  // Isolated stimulation. This exercises the actual signed connections
  // with constant joint feedback, without advancing or correcting pose.
  const r = a.recovery,
    traction = a.grip
  for (let j = 0; j < 32; j++) traction.update(r, contacts, rig, targets, pads)
  assert.equal(traction.fraction, 0)
  assert.equal(traction.force, 0)
  for (let j = 0; j < 42; j++) {
    r.sense([1, 1], w.cut)
    traction.update(r, contacts, rig, targets.fill(0), pads.fill(0))
    if (j === 0) assert.equal(traction.fraction, 0)
  }
  assert.ok(traction.force > 0 && traction.fraction > 0)
  assert.ok(traction.drive.tendons[4] > 0)
  const d = traction.drive
  d.update(r, contacts, rig, { hind15B: true })
  assert.ok(d.flexors[0] > 0 || d.flexors[1] > 0)
  assert.equal(d.tendons[4] + d.tendons[5] + d.flexors[4] + d.flexors[5], 0)
  d.update(r, contacts, rig, { clawTouch: true, clawPosition: true })
  assert.ok(d.joint.every((x) => x === 0) && d.touch.every((x) => x === 0))
  traction.relax(rig)
  assert.equal(traction.force + traction.fraction, 0)
  assert.deepEqual(rig.d.qpos, before)
  for (const j of [0, 1, 4, 5]) {
    close(rig.m.gain[10 * G.adh[j]], 0.985)
    for (let k = 0; k < 7; k++) close(rig.m.gain[10 * G.legs[7 * j + k]], k < 5 ? 0.8 : 0.4)
  }
  w.rig.dispose()
  console.log('Pressure and load recruitment, afferent cuts and claw release passed')
}

{
  const w = createPhysical(bodyOnly, 4, 381, { startRoll: 180, grip: true, tdt: true, cut: 'noRightingWing' })
  const a = w.flies[0]
  close(a.physical.up, -1)
  assert.deepEqual([...a.grip.hold], [0, 0, 0, 0, 0, 0])
  for (let i = 0; i < 5; i++) w.step()
  assert.ok(a.grip.active && a.recovery.legs > 0 && !a.recovery.wings)
  a.alive = false
  w.step()
  assert.ok(!a.grip.active)
  assert.throws(() => createPhysical(bodyOnly, 4, 381, { startRoll: 500 }), RangeError)
  w.rig.dispose()
}
{
  const scarce = createPhysical(bodyOnly, 1, 495, { portion: 0.1, trace: true })
  assert.equal(scarce.food[0].initial, 0.1)
  assert.equal(scarce.food[0].amount, 0.1)
  assert.deepEqual(scarce.flies[0].oral.touch, [0, 0])
  const log = new BodyLog(scarce, 1, 0.2)
  log.advance()
  log.advance()
  const before = log.detail(0)
  const field = scarce.rig.volatiles
  const patch = scarce.food[0]
  const probe = [patch.x, patch.y, 1]
  const prior = field.sample(patch, probe)
  assert.ok(prior > 0)
  assert.equal(log.setFoodAside(true), true)
  assert.equal(log.setFoodAside(true), false)
  assert.deepEqual(log.detail(0).pose, before.pose)
  assert.deepEqual(log.detail(0).physics.heldFood, [0.1])
  assert.equal(patch.amount, 0)
  assert.equal(field.sample(patch, probe), prior)
  log.advance()
  assert.ok(field.sample(patch, probe) > 0)
  log.seek(1)
  assert.equal(log.setFoodAside(false), false)
  assert.equal(log.detail(0).food[0], 0.1)
  assert.equal(patch.amount, 0)
  log.seek(3)
  log.fine(-1)
  assert.equal(log.setFoodAside(false), false)
  log.seek(3)
  assert.equal(log.setFoodAside(false), true)
  assert.equal(patch.amount, 0.1)
  assert.equal(log.detail(0).physics.heldFood, null)
  log.seek(2)
  assert.equal(log.detail(0).food[0], 0)
  assert.deepEqual(log.detail(0).physics.heldFood, [0.1])
  assert.deepEqual(log.detail(0).physics.foodChange, { tick: 2, away: true })
  scarce.rig.dispose()
  assert.throws(() => createPhysical(bodyOnly, 1, 495, { portion: -1 }), RangeError)
}
{
  const w = createPhysical(bodyOnly, 3, 495, { tdt: true })
  const solver = w.rig.solver
  const [rig, peer] = solver.flies
  const f = w.flies[0].brain.wings
  const Q = rig.d.qpos.slice(),
    V = rig.d.qvel.slice(),
    feet = rig.d.sensordata.slice()
  const cell = new JumpMuscle({ tdtStance: true })
  const twitch = []
  for (let i = 0; i < 100; i++) {
    const input = [+(i === 0), 0]
    const output = cell.step(input, f.raise, Q, V, feet, rig.m, G)
    twitch.push(output)
    cell.apply(rig.m, G, rig.d.ctrl, input, output)
    assert.equal(cell.activation[1], 0)
    assert.equal(peer.m.gain[10 * G.kick[0]], 0.8)
    assert.equal(rig.m.bias[10 * G.kick[0] + 1], -rig.m.gain[10 * G.kick[0]])
    close(output, ((i + 1) / twitchMs) * Math.exp(1 - (i + 1) / twitchMs), 1e-9)
  }
  assert.equal(twitch.indexOf(Math.max(...twitch)) + 1, 8)
  assert.equal(rig.m.gain[10 * G.kick[0]], 0.8)
  assert.deepEqual(cell.spikes, [1, 0])
  assert.deepEqual(rig.d.qpos, Q)
  // Moderate input alone is insufficient. Here a wing signal is
  // provided through simulated sensor arrays, without moving a root.
  function challenge(cut, drive, movement, contact, duration = 12) {
    const t = new JumpMuscle(cut)
    const raise = f.raise.slice().fill(0.8)
    V[G.wl] = V[G.wr] = movement
    feet[G.feet[2]] = feet[G.feet[3]] = contact
    for (let n = 0; n < duration; n++) t.step([drive, drive], raise, Q, V, feet, rig.m, G)
    return t
  }
  assert.deepEqual(challenge({}, 0, 1300, 1).spikes, [0, 0])
  assert.deepEqual(challenge({}, 0.36, 0, 1).spikes, [0, 0])
  const loaded = challenge({}, 0.36, 1300, 1)
  assert.deepEqual(loaded.spikes, [1, 1])
  assert.deepEqual(challenge({ tdtRelay: true }, 0.36, 1300, 1).spikes, [0, 0])
  assert.deepEqual(challenge({ tdtWing: true }, 0.36, 1300, 1).spikes, [0, 0])
  assert.ok(loaded.voltage[0] > challenge({ tdtFoot: true }, 0.36, 1300, 1).voltage[0])
  assert.deepEqual(challenge({ tdtRelay: true }, 1, 0, 0).spikes, [0, 0])
  assert.deepEqual(challenge({ tdtRelay: true }, 1, 0, 1, 22).spikes, [1, 1])
  assert.deepEqual(challenge({ tdtRelay: true, tdtStance: true }, 1, 0, 0).spikes, [1, 1])
  w.rig.dispose()
  console.log('Jump twitch, proprioceptive gating and isolation passed')
}
{
  const w = createPhysical(engine, 4, 495, { tdt: true })
  const a = w.flies[0],
    n = a.cord.core
  a.tdt.wingCS.fill(1)
  w.step()
  for (const i of pool.wingCS) assert.ok(n.current[i] > 7 && graph.sensory[i])
  for (const i of pool.jump) assert.ok(n.current[i] === 0 && graph.motor[i])
  for (const i of pool.gfc) assert.equal(n.current[i], 0)
  const drive = { tdt: a.tdt, jump: [0, 0.36], wings: [[100, 0, 0]] }
  for (const i of pool.jump) a.cord.trace[i] = 1
  a.cord.output(drive)
  assert.equal(drive.jump[0], 0)
  close(drive.jump[1], 0.36 * 1.06)
  w.cut.tdtReturn = true
  a.cord.output(drive)
  close(drive.jump[1], 0.36 * 1.06)
  w.rig.dispose()
  console.log('Wing input, no external TTMn current and bounded motor return passed')
}
{
  const w = createPhysical(bodyOnly, 4, 2)
  const { solver: q } = w.rig
  const original = q.d.qpos.slice()
  function force(state) {
    q.weather(state)
    mj.mj_forward(q.m, q.d)
    assert.deepEqual(q.d.qpos, original)
    return q.d.qfrc_fluid[0] * 10
  }
  const noWind = force(gas)
  const wind = force({ ...gas, windX: 120 })
  const back = force({ ...gas, windX: -120 })
  const thin = force({ ...gas, windX: 120, rho: gas.rho * 0.6 })
  const none = force({ ...gas, windX: 120, rho: 0, mu: 0 })
  const inviscid = force({ ...gas, windX: 120, mu: 0 })
  assert.ok(back < noWind && noWind < thin && thin < wind)
  close(none, 0)
  assert.ok(inviscid < wind)
  console.log('Fluid forces in µN', { noWind, wind, back, thin, none, inviscid })
  q.dispose()
}
{
  const w = createPhysical(engine, 4, 495, { trace: true })
  const log = new BodyLog(w, 1, 0.08)
  for (let k = 0; k < 12; k++) log.advance()
  const state = log.detail(0),
    before = w.rig.solver.d.qpos.slice()
  assert.equal(
    state.network.reduce((s, v) => s + v[1], 0),
    state.pose.cns.fired,
  )
  assert.equal(
    state.network.filter((x) => x[2] === 'motor').reduce((s, v) => s + v[1], 0),
    state.pose.cns.motor,
  )
  assert.equal(state.responses.length, cells.length)
  assert.equal(state.pose.qpos.length, G.nq)
  assert.equal(state.pose.cns.clock, 1200)
  assert.ok(state.pose.cns.total > 0)
  log.fine(-1)
  const micro = log.detail(0)
  close(micro.seconds, 0.1195)
  assert.equal(micro.neuralSeconds, state.seconds)
  assert.notDeepEqual(micro.pose.qpos, state.pose.qpos)
  assert.deepEqual(micro.network, state.network)
  log.fine(1)
  assert.deepEqual(log.detail(0), state)
  log.seek(log.first)
  for (let i = 0; i < 12; i++) log.advance()
  assert.deepEqual(log.detail(0), state)
  assert.deepEqual(w.rig.solver.d.qpos, before)
  const energy = state.pose.energy,
    bodyT = state.pose.bodyTemperature
  log.w.rig.change(ambient({ temperature: 33, windX: 12 }))
  log.record()
  assert.equal(log.detail(0).pose.temperature, 33)
  assert.equal(log.detail(0).pose.bodyTemperature, bodyT)
  log.advance()
  assert.ok(log.detail(0).pose.bodyTemperature > bodyT)
  assert.ok(log.detail(0).pose.energy < energy)
  log.seek(11)
  assert.equal(log.detail(0).pose.temperature, 25)
  assert.equal(log.detail(0).physics.air.windX, 0)
  w.rig.dispose()
}
console.log('Frame synchronisation, climate step, reversible history and export passed')
{
  const w = createPhysical(bodyOnly, 3, 390, { trace: true })
  for (let i = 0; i < 5; i++) w.step()
  const { solver: old } = w.rig
  close(old.d.time, w.t)
  assert.equal(old.m.nq, 2 * G.nq)
  assert.notEqual(w.flies[0].brain, w.flies[1].brain)
  const q = old.d.qpos.slice(),
    v = old.d.qvel.slice()
  w.addFly(-19, -12, 'M')
  w.rig.grow()
  const { solver: many } = w.rig
  assert.deepEqual(many.d.qpos.slice(0, q.length), q)
  assert.deepEqual(many.d.qvel.slice(0, v.length), v)
  assert.equal(many.m.nq, 3 * G.nq)
  w.flies[1].e = 1e-10
  w.step()
  w.step()
  assert.equal(w.flies[1].alive, false)
  assert.ok(many.flies[1].d.ctrl.every((x) => x === 0))
  assert.equal(w.count.deaths, 1)
  w.rig.dispose()
}
console.log('Multi-body isolation, state transfer and passive body passed', scenes.length, 'scenes')

// A capsule/ellipsoid may precede the static box in a MuJoCo contact.
// Check both directions against a real wall cap and the floor.
{
  const w = createPhysical(bodyOnly, 6, 495)
  const q = w.rig.solver,
    { m, d } = q
  const checkNormal = (onWall, inverted) => {
    d.qpos[0] = onWall ? 0 : -1.2
    d.qpos[1] = 0
    d.qpos[2] = 0.1 * ((onWall ? w.boxes[0].height : 0) + 0.32)
    d.qpos[3] = inverted ? 0 : 1
    d.qpos[4] = inverted ? 1 : 0
    for (const id of G.idx) d.qpos[id] = G.override.qpos_spring[id]
    mj.mj_forward(m, d)
    const observed = {
      support: 0,
      wing: 0,
      wingDepth: 0,
      brush: [0, 0],
      dorsal: [0, 0],
      anterior: [0, 0],
      abdominal: 0,
      walls: new Int32Array(1),
      meet: new Set(),
    }
    const list = d.contact
    let contact = false,
      swapped = false
    for (let k = 0; k < d.ncon; k++) {
      const e = list.get(k)
      const base = onWall ? q.fixed + 1 : 0
      if ((e.geom1 === base || e.geom2 === base) && Math.abs(e.frame[2]) > 0.9) {
        contact = true
        if (e.geom2 === base) swapped = true
      }
      e.delete()
    }
    list.delete()
    assert.ok(contact)
    if (onWall) assert.ok(swapped)
    q.contact([observed])
    assert.equal(observed.support, 1)
    if (inverted) assert.ok(Math.max(...observed.dorsal) > 0.9)
    else assert.equal(Math.max(...observed.dorsal), 0)
  }
  for (const wall of [true, false]) for (const inverted of [false, true]) checkNormal(wall, inverted)
  w.rig.dispose()
}
console.log('Floor and box contact normals passed')
{
  const a = createPhysical(bodyOnly, 4, 495, { groundSteps: 4, initialEnergy: 0.29 })
  const b = createPhysical(bodyOnly, 4, 495, { groundSteps: 12, initialEnergy: 0.92 })
  assert.ok(a.flies[0].h.insulin < b.flies[0].h.insulin)
  a.step()
  b.step()
  assert.equal(a.rig.count, 40)
  assert.equal(b.rig.count, 120)
  close(a.rig.solver.d.time, b.rig.solver.d.time)
  a.rig.dispose()
  b.rig.dispose()
}
console.log('Initial stores and integration clocks passed')
