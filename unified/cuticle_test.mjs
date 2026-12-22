import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { Cuticle, transfer7, checkCuticle } from './cuticle.mjs'
import profile from './chemical_profile.json' with { type: 'json' }
import { Peripheral, contactRates, field, sensitivity } from './tarsal_input.mjs'
import { Antennae } from './antenna.mjs'
import { place } from './leg_surface.mjs'
import { skinPose } from './skin_pose.mjs'
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { SeminalStore, Ovaries } from '../reproduction/organs.mjs'
const file = new URL('../results/unified/contact/physical.json', import.meta.url)
const hour = 3600
function insect(sex, h = 96) {
  const q = {
    sex,
    age: h * hour,
    reproductive: sex === 'F' ? { tract: new Ovaries() } : { store: new SeminalStore() },
  }
  q.coat = new Cuticle(q, {})
  return q
}
const describe = (c) => [
  c.sevenNg,
  c.hdNg,
  c.cvaSurface + c.outsideNg,
  c.tractNg,
  c.effluxNg,
  c.sent,
  c.deposited,
  c.lost,
]
const steady = []
for (const h of [0, 4, 12, 18, 24, 36, 48, 72, 96, 168]) {
  const m = insect('M', h),
    f = insect('F', h)
  steady.push({
    h,
    m: describe(m.coat),
    f: describe(f.coat),
    palmitoleic: sensitivity(m.age),
    tarsal: contactRates(m.age),
  })
}
assert.deepEqual(steady[8].m.slice(0, 3), [454, 0, 90])
assert.deepEqual(steady[8].f.slice(0, 3), [21.7, 384.9, 0])
assert.ok(Math.abs(field(4) / field(11) - profile.rangeHz[0] / profile.rangeHz[1]) < 1e-9)
function transport(pressure, seal, pump) {
  const male = insect('M'),
    female = insect('F')
  const a = male.coat,
    b = female.coat
  const store = male.reproductive.store
  const ov = female.reproductive.tract
  const data = []
  let maxErr = 0
  const read = (seconds) =>
    data.push({
      seconds,
      source: describe(a),
      recipient: describe(b),
      sperm: ov.spermReceived,
      stored: ov.stored,
      excessLost: ov.lost,
      dose: ov.received,
    })
  const update = (t, dt) => {
    ov.mobility(dt, {})
    a.refresh(male, dt)
    b.refresh(female, dt)
    maxErr = Math.max(
      maxErr,
      checkCuticle(a),
      checkCuticle(b),
      Math.abs(a.sent - b.deposited),
      Math.abs(a.sevenNg + b.sevenNg + b.lost - 475.7),
    )
    assert.equal(ov.spermReceived, store.ejected)
    assert.ok(maxErr < 1e-6)
    ov.check()
  }
  read(0)
  // Clamp apposition and duct pressure only in an isolated validation.
  // The live room computes them from ongoing motor and body feedback.
  for (let t = 1; t <= 120000; t++) {
    transfer7(a, b, pressure, 0.01)
    store.move(ov, seal, pump, 0.01)
    update(t * 0.01, 0.01)
    if ([6000, 12000, 60000, 120000].includes(t)) read(t * 0.01)
  }
  for (let t = 1201; t <= 6 * hour; t++) {
    update(t, 1)
    if ([3600, 7200, 21600].includes(t)) read(t)
  }
  if (pressure === 0) assert.equal(b.deposited, 0)
  if (!seal || !pump) assert.equal(b.outsideNg + b.tractNg + b.effluxNg, 0)
  if (pressure === 1) assert.ok(Math.abs(b.deposited - (142.9 - 21.7)) < 1e-6)
  return { pressure, seal, pump, data, maxErr }
}
const physical = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 1],
  [1, 1, 1],
  [0.35, 0.5, 1],
].map((a) => transport(...a))
const w = new Community(setup('orchard'))
const [m, f] = w.flies
const receiver = place(skinPose(m), 0)
const s0 = skinPose(f)
const sender = place(s0, 0)
const pad = receiver.proximal.find((q) => q.leg === 0 && q.segment === 1)
const q = pad.center.clone().sub(sender.abdomen.center)
s0.x += q.x
s0.y += q.y
s0.z += q.z
const shape = place(s0, 0, sender)
function sample(sex, coat, blocked) {
  const s = { coating: new Float64Array(6), sites: [], social: 0 }
  const raw = new Map()
  const c = new Peripheral(),
    n = new Antennae()
  const donor = { sex, coat, cuticle: shape, id: 42 }
  const a = { cuticle: receiver, age: 96 * hour }
  c.reset(s)
  c.sample(s, a, donor, 0, blocked)
  n.sample(receiver, shape, coat)
  const record = {
    inject(i, v) {
      if (v) raw.set(i, (raw.get(i) ?? 0) + 1)
    },
  }
  for (let i = 0; i < 100; i++) {
    c.drive(record, s, a, {}, 0.01)
    n.drive(record, 0.01, {})
  }
  return {
    sides: [s.paL, s.paR],
    cva: [n.left, n.right],
    hd: [...s.hd],
    seven: [...s.ppkSeven],
    gr32a: [...s.coating],
    n: s.sites.length,
    current: [...raw],
  }
}
const male = sample('M', m.coat, false)
const virgin = sample('F', f.coat, false)
assert.deepEqual(sample('F', m.coat, false), male)
assert.deepEqual(sample('M', f.coat, false), virgin)
assert.deepEqual(male.sides, virgin.sides)
assert.ok(male.cva[0] > 0 && virgin.cva[0] === 0)
assert.equal(virgin.hd[0], 1)
assert.equal(male.hd[0], 0)
const wall = sample('F', f.coat, true)
assert.equal(wall.n, 0)
assert.ok(wall.hd.every((x) => !x) && wall.seven.every((x) => !x))
const result = { steady, physical, swap: { male, virgin, wall } }
if (process.argv.includes('--check')) assert.deepEqual(result, JSON.parse(await readFile(file)))
else await writeFile(file, JSON.stringify(result) + '\n')
console.log(
  'transport',
  physical.map((q) => [q.data.at(-1).sperm, q.maxErr]),
  'identical skin swap',
)
