import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { air } from '../observe/world/weather.mjs'
import { diffusivity } from '../observe/world/volatiles.mjs'
import { screen } from '../observe/world/screens.mjs'
const { abs, min, max, sin, cos, floor } = Math
const root = new URL('../results/life/ventilation/', import.meta.url)
export const checksum = (b) => createHash('sha256').update(b).digest('hex')
const code = checksum(readFileSync(new URL('./solver.cc', import.meta.url)))
const blob = (stem, ext) => readFileSync(new URL(stem + '.' + ext, root))
const clip = (x, size) => max(0, min(size - 1, x))
// Positive-side data only. A reflection reverses the wind's y component,
// the patch location and the physical screen together.
export class Field {
  constructor(form, side = 1, coarse = false) {
    if (!['high', 'wide', 'empty'].includes(form) || ![1, -1].includes(side))
      throw Error('fixed ventilation geometry')
    this.side = side
    const stem = form + (coarse ? '-coarse' : '')
    const data = gunzipSync(blob(stem, 'gz'))
    const m = (this.meta = JSON.parse(blob(stem, 'json')))
    const n = m.nx * m.ny
    if (
      m.form !== form ||
      m.version !== code ||
      m.field !== checksum(data) ||
      data.length !== n * (17 + 4 * m.nz)
    )
      throw Error('different grid')
    this.n = n
    this.x = new Float32Array(data.buffer, data.byteOffset, n)
    this.y = new Float32Array(data.buffer, data.byteOffset + n * 4, n)
    this.east = new Float32Array(data.buffer, data.byteOffset + n * 8, n)
    this.north = new Float32Array(data.buffer, data.byteOffset + n * 12, n)
    this.scent = new Float32Array(data.buffer, data.byteOffset + n * 16, n * m.nz)
    this.solid = new Uint8Array(data.buffer, data.byteOffset + n * (16 + m.nz * 4), n)
  }
  at(x, y, z, out = new Float64Array(3)) {
    const m = this.meta
    const X = clip((x + 52) / m.spacing - 0.5, m.nx)
    const Y = clip((y * this.side + 32) / m.spacing - 0.5, m.ny)
    const Z = clip(z / m.dz - 0.5, m.nz)
    const l = floor(X),
      b = floor(Y),
      down = floor(Z),
      f = Z - down
    let vx = 0,
      vy = 0,
      c = 0,
      q = 0
    for (let j = b; j <= b + 1; j++)
      for (let i = l; i <= l + 1; i++) {
        const w = (1 - abs(i - X)) * (1 - abs(j - Y))
        if (w <= 0) continue
        const k = j * m.nx + i
        if (this.solid[k]) continue
        q += w
        vx += w * this.x[k]
        vy += w * this.y[k]
        const base = down * this.n + k
        c += w * ((1 - f) * this.scent[base] + (f ? f * this.scent[base + this.n] : 0))
      }
    out[0] = q ? vx / q : 0
    out[1] = q ? (vy * this.side) / q : 0
    out[2] = q ? c / q : 0
    return out
  }
}
export function installFlow(w, field, localWind = true) {
  const a = w.flies[0],
    p = w.food[0],
    t = a.thorax
  const side = field.side,
    form = field.meta.form
  const expected = form === 'empty' ? [] : [screen(form, side)]
  const body = new Float64Array(3),
    left = new Float64Array(3),
    right = new Float64Array(3)
  const { mu, rho } = air(25, 55, 101.325)
  if (abs(field.meta.nu - (1e6 * mu) / rho) > 1e-8 || abs(field.meta.D - diffusivity(25, 101.325)) > 1e-12)
    throw Error('incorrect physical coefficients')
  if (w.food.length !== 1 || w.flies.length !== 1 || JSON.stringify(expected) !== JSON.stringify(w.boxes))
    throw Error('unmatched physical layout')
  const before = w.stepUntil.bind(w),
    afferent = t.feedback.bind(t)
  w.stepUntil = (end) => {
    const e = w.env
    if (
      e.temperature !== 25 ||
      e.humidity !== 55 ||
      e.pressure !== 101.325 ||
      e.gradient ||
      e.gust ||
      e.windX !== -8 ||
      e.windY !== -side * 2.7 ||
      w.boxes.length !== expected.length ||
      (expected[0] &&
        ['left', 'right', 'top', 'bottom', 'height'].some((k) => w.boxes[0][k] !== expected[0][k])) ||
      p.x !== 6 ||
      p.y !== 3.2 * side ||
      p.r !== 4.9 ||
      p.amount <= 0 ||
      p.emit === false
    )
      throw Error('stationary field no longer valid')
    field.at(a.x, a.y, a.z + 1.32, body)
    if (localWind) w.env = { ...e, windX: body[0], windY: body[1] }
    const elapsed = before(end)
    w.env = e
    return elapsed
  }
  // Exactly the antenna offsets of habitat/sense. This hook is after
  // sense() and before the next olfactory neuron or the associative readout.
  t.feedback = (fly, s, cut) => {
    const co = cos(fly.yaw),
      si = sin(fly.yaw),
      z = fly.z + 1.15 - 0.5 * fly.proboscis
    const x = fly.x + 0.96 * co,
      y = fly.y + 0.96 * si
    field.at(x - 0.13 * si, y + 0.13 * co, z, left)
    field.at(x + 0.13 * si, y - 0.13 * co, z, right)
    s.left = ((2.5 * left[2]) / (1 + 1.5 * left[2])) * p.aroma
    s.right = ((2.5 * right[2]) / (1 + 1.5 * right[2])) * p.aroma
    s.odorL.fill(0)
    s.odorR.fill(0)
    s.odorL[p.channel] = s.left
    s.odorR[p.channel] = s.right
    s.dm5L = s.left * p.acv
    s.dm5R = s.right * p.acv
    return afferent(fly, s, cut)
  }
  return { body, left, right }
}
