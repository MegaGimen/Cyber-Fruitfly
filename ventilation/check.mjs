// Independent budget and face residuals, evaluated on the actual float32
// array used by the two antennae. No reliance on a C++ pass flag.
import { Field, installFlow } from './field.mjs'
import { Habitat, target } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { screen } from '../observe/world/screens.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { abs, hypot, min, max } = Math
const close = (x, y, tol = 1e-6) => assert.ok(abs(x - y) <= tol, JSON.stringify([x, y, tol]))
const rnd = (x) => +x.toPrecision(8)
function balances(field) {
  const { meta: m, east, north, x, y, solid, scent: c, n } = field
  const { nx, ny, nz, dz, D, spacing: h } = m
  assert.equal(nx * h, 104)
  assert.equal(ny * h, 64)
  assert.equal(nz * dz, 40)
  assert.ok(
    m.flowChange <= 0.0001 && m.mach < 0.2 && m.divergence < 1e-5 && m.wallFlux === 0 && m.residual < 1e-8,
  )
  const box = screen(m.form, 1)
  let wall = 0,
    div = 0,
    mass = 0,
    emit = 0,
    escape = 0,
    peak = 0,
    residual = 0,
    small = Infinity,
    big = 0
  const offsets = [1, -1, nx, -nx]
  const flux = new Float64Array(4)
  const cellVolume = h * h * dz
  for (let i = 0; i < n; i++) {
    const ix = i % nx,
      iy = Math.floor(i / nx)
    const X = (ix + 0.5) * h - 52,
      Y = (iy + 0.5) * h - 32
    const blocked = m.form !== 'empty' && X >= box.left && X < box.right && Y >= box.bottom && Y < box.top
    assert.equal(+blocked, solid[i])
    flux[0] = east[i]
    flux[1] = ix ? -east[i - 1] : 8
    flux[2] = north[i]
    flux[3] = iy ? -north[i - nx] : 2.7
    if (blocked) {
      assert.ok(x[i] === 0 && y[i] === 0)
      for (const u of flux) wall = max(wall, abs(u))
      for (let k = i; k < c.length; k += n) assert.equal(c[k], 0)
      continue
    }
    close((flux[0] - flux[1]) / 2, x[i], 2e-6)
    close((flux[2] - flux[3]) / 2, y[i], 2e-6)
    peak = max(peak, hypot(x[i], y[i]))
    div = max(div, abs(flux[0] + flux[1] + flux[2] + flux[3]) / h)
    const liquid = hypot(X - 6, Y - 3.2) < 4.9
    const edge = [ix === nx - 1, !ix, iy === ny - 1, !iy]
    for (let z = 0; z < nz; z++) {
      const k = i + z * n,
        v = c[k]
      const release = liquid && z === 0 ? 13 * (1 - v) : 0
      small = min(small, v)
      big = max(big, v)
      mass += v * cellVolume
      emit += release * cellVolume
      let net = release - 0.012 * v
      for (let j = 0; j < 4; j++) {
        const f = flux[j] / h
        if (edge[j]) {
          net -= max(0, f) * v
          escape += max(0, f) * v * cellVolume
        } else if (!solid[i + offsets[j]]) {
          const neighbor = c[k + offsets[j]]
          net += (D * (neighbor - v)) / (h * h) - f * (f >= 0 ? v : neighbor)
        } else wall = max(wall, abs(f))
      }
      if (z) net += (D * (c[k - n] - v)) / (dz * dz)
      if (z + 1 < nz) net += (D * (c[k + n] - v)) / (dz * dz)
      residual = max(residual, abs(net))
    }
  }
  const error = abs(emit - escape - 0.012 * mass) / emit
  close(wall, 0, 0)
  assert.ok(div <= 1e-5 && error <= 1e-5)
  assert.ok(small >= 0 && big <= 1 && residual < 0.000015)
  close(big, m.maximum)
  close(mass, m.mass, 0.0001)
  close(emit, m.emitted, 0.0002)
  close(escape, m.outflow, 0.0001)
  if (m.form === 'empty') {
    for (let i = 0; i < n; i++) {
      close(x[i], -8)
      close(y[i], -2.7)
    }
  }
  return Object.fromEntries(
    Object.entries({
      wall,
      div,
      error,
      residual,
      peak,
      small,
      big,
      mass,
      emit,
      escape,
      decay: 0.012 * mass,
    }).map(([k, v]) => [k, rnd(v)]),
  )
}
function fieldTests(form, coarse) {
  const field = new Field(form, 1, coarse),
    other = new Field(form, -1, coarse)
  const rows = []
  const checks = balances(field)
  for (let i = -50; i <= 50; i += 2)
    for (let j = -30; j <= 30; j += 2) {
      const [a, b, c] = field.at(i, j, 1.15),
        [u, v, d] = other.at(i, -j, 1.15)
      close(a, u, 0)
      close(b, -v, 0)
      close(c, d, 0)
    }
  for (const x of [-18, -12, -8, -6, -2, 1, 6, 14]) {
    const [u, v, c] = field.at(x, 0, 1.15)
    const [, , l] = field.at(x, 0.13, 1.15),
      [, , r] = field.at(x, -0.13, 1.15)
    rows.push([x, u, v, c, l, r].map(rnd))
  }
  let impulse = []
  for (const local of [false, true]) {
    const e = ambient({ temperature: 25, windX: -8, windY: -2.7 })
    const w = new Habitat(
      integrate({
        seed: 8402,
        flies: [{ x: -12, y: 0, energy: 0.32, water: 0.94 }],
        food: [target(6, 3.2, { r: 4.9 })],
        env: e,
        boxes: form === 'empty' ? [] : [screen(form, 1)],
      }),
    )
    const sample = installFlow(w, field, local)
    w.env = weather(e, 0)
    w.stepUntil(10)
    const t = w.flies[0].stimulus
    for (const [v, k] of [
      [sample.left, 'left'],
      [sample.right, 'right'],
    ]) {
      close(t[k], (2.5 * v[2]) / (1 + 1.5 * v[2]))
      close(t[k], (k === 'left' ? t.odorL : t.odorR)[0])
    }
    impulse.push([t.left, t.right, t.driftL, t.driftR].map(rnd))
    w.food[0].amount = 0
    assert.throws(() => w.stepUntil(20), /stationary/)
  }
  assert.deepEqual(impulse[0].slice(0, 2), impulse[1].slice(0, 2))
  return { form, coarse, field: field.meta.field, checks, rows, impulse }
}
const test = process.argv.includes('--coarse')
const set = []
for (const small of test ? [true] : [true, false])
  for (const f of ['empty', 'high', 'wide']) {
    const x = fieldTests(f, small)
    console.log(f, small, x.checks.error, x.checks.div, x.rows[1].slice(1, 5))
    set.push(x)
  }
const file = new URL('../results/life/ventilation/check.json', import.meta.url)
if (!test) {
  if (process.argv.includes('--check')) assert.deepEqual(set, JSON.parse(await readFile(file)))
  else await writeFile(file, JSON.stringify(set, null, 2) + '\n')
}
