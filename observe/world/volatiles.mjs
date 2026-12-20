// Cartesian chamber field in mm and seconds. One concentration per source.
// Upwind advection and centred diffusion of a dilute scalar. Prescribed
// horizontal flow, reflecting solids and clean inlet. This does not solve
// Navier–Stokes or flow separation behind a wall.
import { W, H } from '../../endocrine/life.mjs'
import { temperatureAt } from './weather.mjs'
import { roof } from './solver.mjs'
const { abs, exp, max, min, hypot, ceil, floor } = Math
const dx = 2
const nx = (2 * W) / dx,
  ny = (2 * H) / dx,
  nz = roof / dx
const layer = nx * ny,
  size = layer * nz
const index = (x, y, z) => x + nx * y + layer * z
const clip = (x, lim) => min(lim - 1, max(0, x))
const loss = 0.012 // fitted background exchange, s^-1
const release = 13 // exchange with the moist source, s^-1
const ref = 298.15

// Isoamyl acetate is a reference volatile, not an analysis of the mix.
// Pressure and temperature scaling follows Fuller et al. Dref is estimated.
// 46.4 kJ/mol is the standard molar enthalpy of evaporation from NIST.
export const diffusivity = (c, kPa) => (7.2 * ((c + 273.15) / ref) ** 1.75 * 101.325) / kPa
export const vapour = (c) => exp((46400 / 8.31446262) * (1 / ref - 1 / (c + 273.15)))

function grid(walls) {
  const valid = new Uint8Array(size + 1)
  const active = []
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) {
        const i = index(x, y, z),
          X = (x + 0.5) * dx - W,
          Y = (y + 0.5) * dx - H
        if (
          walls.some((b) => b.height > z * dx && X >= b.left && X <= b.right && Y >= b.bottom && Y <= b.top)
        )
          continue
        active.push(i)
        valid[i] = 1
      }
  const offsets = [-1, 1, -nx, nx, -layer, layer]
  const neighbors = new Uint32Array(size * 6)
  for (const i of active) {
    const x = i % nx,
      y = floor(i / nx) % ny,
      z = floor(i / layer)
    const outer = [x === 0, x === nx - 1, y === 0, y === ny - 1, z === 0, z === nz - 1]
    for (let a = 0; a < 6; a++) {
      const j = i + offsets[a]
      neighbors[6 * i + a] = outer[a] || !valid[j] ? i : j
    }
  }
  return { active: Uint32Array.from(active), valid, neighbors }
}
function coefficients({ windX: x, windY: y, temperature, pressure }) {
  const d = diffusivity(temperature, pressure) / (dx * dx)
  const left = d + max(0, x) / dx,
    right = d + max(0, -x) / dx
  const back = d + max(0, y) / dx,
    front = d + max(0, -y) / dx
  return { d, left, right, back, front, sum: left + right + back + front + 2 * d + loss }
}

class Source {
  constructor(f, room) {
    this.data = new Float32Array(size + 1)
    this.buffer = new Float32Array(size + 1)
    this.source = new Uint8Array(size)
    this.patch = f
    this.place(room)
  }
  place(room) {
    const f = this.patch
    this.x = f.x
    this.y = f.y
    this.r = f.r
    this.source.fill(0)
    for (let i = 0; i < layer; i++) {
      const x = ((i % nx) + 0.5) * dx - W,
        y = (floor(i / nx) + 0.5) * dx - H
      if (room.valid[i] && hypot(x - f.x, y - f.y) < f.r) this.source[i] = 1
    }
  }
  update(room, env, seconds = 0) {
    const { source, patch } = this
    // Translate the emitting surface only. The previous plume disperses
    // in the room; moving an object cannot teleport the vapor field.
    if (patch.x !== this.x || patch.y !== this.y || patch.r !== this.r) this.place(room)
    const { active, neighbors: n } = room
    const { d, left, right, back, front, sum } = coefficients(env)
    const k = patch.amount > 0 && patch.emit !== false ? release : 0
    const top = vapour(temperatureAt(env, patch.x, patch.y))
    const wind = abs(env.windX) + abs(env.windY)
    // The room exists before the fly enters. Relax the steady concentration
    // only on initialisation. Later changes travel across the grid in time.
    const initial = !seconds
    const count = initial ? (wind > 0 ? 98 : 168) : max(1, ceil((seconds * (sum + k)) / 0.9))
    const relaxation = wind > 0 ? 1 : 1.81
    const dt = seconds / count
    let a = this.data,
      b = this.buffer
    for (let it = 0; it < count; it++) {
      for (let h = 0; h < active.length; h++) {
        const i = active[h],
          j = i * 6,
          emit = k * source[i]
        const influx =
          left * a[n[j]] +
          right * a[n[j + 1]] +
          back * a[n[j + 2]] +
          front * a[n[j + 3]] +
          d * (a[n[j + 4]] + a[n[j + 5]]) +
          emit * top
        const rate = sum + emit
        if (initial) a[i] = max(0, a[i] + relaxation * (influx / rate - a[i]))
        else b[i] = a[i] + dt * (influx - rate * a[i])
      }
      if (!initial) {
        const old = a
        a = b
        b = old
      }
    }
    this.data = a
    this.buffer = b
  }
  at(room, x, y, z) {
    const X = clip((x + W) / dx - 0.5, nx),
      Y = clip((y + H) / dx - 0.5, ny),
      Z = clip(z / dx - 0.5, nz)
    const left = floor(X),
      back = floor(Y),
      below = floor(Z)
    let v = 0,
      s = 0
    for (let k = 0; k <= 1; k++)
      for (let j = 0; j <= 1; j++)
        for (let i = 0; i <= 1; i++) {
          const w = (1 - abs(X - left - i)) * (1 - abs(Y - back - j)) * (1 - abs(Z - below - k))
          if (!w) continue
          const q = index(left + i, back + j, below + k)
          if (room.valid[q]) {
            v += this.data[q] * w
            s += w
          }
        }
    return s ? v / s : 0
  }
}

export class Volatiles {
  constructor(foods, walls = [], air) {
    this.room = grid(walls)
    this.sources = new Map(foods.map((f) => [f, new Source(f, this.room)]))
    this.tick = 0
    this.slice = null
    this.previous = null
    this.advance(air, 0)
  }
  obstruct(walls) {
    const key = walls
      .map((b) =>
        [
          ceil((b.left + W) / dx - 0.5),
          floor((b.right + W) / dx - 0.5),
          ceil((b.bottom + H) / dx - 0.5),
          floor((b.top + H) / dx - 0.5),
          ceil(b.height / dx),
        ].join('/'),
      )
      .join(',')
    if (key === this.stencil) return
    this.stencil = key
    const next = grid(walls),
      old = this.room
    for (const f of this.sources.values()) {
      // An evacuated voxel starts empty. Only the local mask changes,
      // existing vapor is neither translated with the screen nor reset.
      for (let i = 0; i < size; i++) if (!next.valid[i] || !old.valid[i]) f.data[i] = f.buffer[i] = 0
      f.place(next)
    }
    this.room = next
    this.previous = null
    this.slice = null
  }
  advance(air, dt = 0.01) {
    const { neighbors: n, active } = this.room
    // Inflow boundaries exchange gas with the exterior. Outflow has zero
    // normal concentration gradient. The sentinel at size is clean air.
    const dir = 3 * Math.sign(air.windX) + Math.sign(air.windY)
    if (dir !== this.previous) {
      this.previous = dir
      for (const i of active) {
        const x = i % nx,
          y = floor(i / nx) % ny,
          j = 6 * i
        if (!x) n[j] = air.windX > 0 ? size : i
        if (x === nx - 1) n[j + 1] = air.windX < 0 ? size : i
        if (!y) n[j + 2] = air.windY > 0 ? size : i
        if (y === ny - 1) n[j + 3] = air.windY < 0 ? size : i
      }
    }
    for (const f of this.sources.values()) f.update(this.room, air, dt)
    this.tick++
    if (this.tick % 5 === 1) this.slice = null
  }
  image() {
    if (!this.slice) {
      const values = new Uint8Array(layer)
      for (const { data } of this.sources.values())
        for (let i = 0; i < layer; i++) values[i] = min(255, values[i] + Math.round(255 * Math.sqrt(data[i])))
      this.slice = values
    }
    return this.slice
  }
  sample(patch, point) {
    return this.sources.get(patch).at(this.room, ...point)
  }
}
