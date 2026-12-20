import { ImagePlane, H, W } from './image.mjs'
import { axis, sight } from './axes.mjs'
import { Retina, propagate, vision, benchMean } from './channels.mjs'
import { VisualDrive, reference, angles } from '../steering/field.mjs'
import g from './geometry.json' with { type: 'json' }
import src from '../steering/inputs.json' with { type: 'json' }
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const almost = (x, y, tol = 1e-6) => assert.ok(Math.abs(x - y) <= tol, [x, y])
const round = (x) => +x.toFixed(8) || 0
const [az, el, s] = axis(0, 0)
almost(az, g.origin[0], 0.00001)
almost(el, g.origin[1], 0.00001)
assert.equal(s, 1)
for (const row of src.groups.columns.map((i) => src.cells[i])) {
  const a = sight(row)
  assert.ok(a.every(Number.isFinite) && a[2] > 0 && a[2] <= 1)
  const b = sight(row, true)
  almost(row[5], b[0])
  almost(row[6], b[1])
}
const newField = new ImagePlane()
const raw = newField.rectangle(45, 30, 34).slice(),
  other = newField.rectangle(-45, 30, 34)
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    almost(raw[y * W + x], other[y * W + ((W - x) % W)], 1e-12)
  }
assert.ok(raw[(W * (H - 1)) / 2 + 90] > 0.999)
const world = { boxes: [{ left: -5, right: -3, bottom: -4.5, top: 2.7, height: 39.9 }], cut: {} }
const fly = { x: -12, y: 0, z: 0, yaw: 0 }
const edge = newField.screen(world, fly)
assert.ok(edge[((H - 1) * W) / 2 + W / 2] > 0.95)
assert.ok(newField.screen(world, fly, true).every((x) => !x))
world.light = 0
assert.ok(newField.screen(world, fly).every((x) => !x))
world.light = 1
world.cut.blind = true
assert.ok(newField.screen(world, fly).every((x) => !x))
const options = {
  main: {},
  old: { old: true },
  plus: { shift: 1 },
  minus: { shift: -1 },
  darkAdapt: { width: 9.65 },
}
const scenes = {
  blank: () => [0, 0, 0],
  left: () => [90, 180, 180],
  right: () => [-90, 180, 180],
  front: () => [0, 30, 42],
  outwardL: (t) => [t * 160, 16, 40],
  outwardR: (t) => [-t * 160, 16, 40],
  inwardL: (t) => [96 - t * 160, 16, 40],
  inwardR: (t) => [-96 + t * 160, 16, 40],
}
let identities = 0
for (const cut of [
  {},
  { DNa01: true },
  { DNa02: true },
  { DNa03: true },
  { LLPC1: true },
  { noDirect: true },
  { noRelay: true },
  { disconnect: true },
]) {
  const previous = new VisualDrive(),
    now = new VisualDrive()
  for (let k = 0; k < 240; k++) {
    const dt = [0.01, 0.02, 0.04, 0.03][k % 4]
    const image = angles.map((a) => (k > 15 && k < 180 ? Math.max(0, Math.cos(a * 3 - k * 0.14)) : 0))
    const x = previous.signal(image, dt, cut)
    now.projection.set(previous.projection)
    const y = propagate(now, dt, cut)
    assert.equal(x, y)
    for (const key of ['output', 'relay']) assert.deepEqual(now[key], previous[key])
    ++identities
  }
}
const rows = [],
  clipped = {}
for (const [mode, p] of Object.entries(options)) {
  for (const [scene, image] of Object.entries(scenes)) {
    const c = new VisualDrive(),
      eye = new Retina(p),
      trace = []
    clipped[mode] = eye.location.n
    for (let k = -39; k <= 85; k++) {
      const input = k <= 0 || k > 60 ? [0, 0, 0] : image(k * 0.01)
      const view = eye.plane.rectangle(...input)
      const y = vision(c, eye.update(view, 0.01), 0.01)
      if (k <= 0 || scene === 'blank') assert.equal(y, 0)
      const z = [k * 10, c.low, c.high, c.delta, c.current, y, ...benchMean(c)]
      assert.ok(z.every(Number.isFinite))
      if (k >= 0) trace.push(z.map(round))
    }
    rows.push({ mode, scene, trace })
    if (scene === 'left' || scene === 'right') console.log(mode, scene, trace[15][5], trace[45][5])
  }
}
const output = {
  reference,
  options,
  grid: [W, H],
  clipped,
  identities,
  columns: 'ms low high transient current signal LT51_L LT51_R LC33_L LC33_R LLPC1_L LLPC1_R'.split(' '),
  rows,
}
console.log('bounds', clipped, 'samples checked', identities)
const name = new URL('../results/life/aperture-current.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(output, JSON.parse(await readFile(name)))
else await writeFile(name, JSON.stringify(output) + '\n')
