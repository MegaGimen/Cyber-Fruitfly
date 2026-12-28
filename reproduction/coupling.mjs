// Two somatic motor pools share an anatomical contact, never hormone
// variables. Only the physical layer has access to both body transforms.
import female from './female.json' with { type: 'json' }
import { mean, clip, vec } from '../motor/connect.mjs'
import { mix } from '../endocrine/brain.mjs'
const { min, max, hypot, sin, cos, tanh, exp, atan2 } = Math
function relay(key, signal, post, gain) {
  const e = female.edges[key]
  for (let k = 0; k < e.length; k += 3) post[e[k]] += signal * e[k + 2] * gain
}
export class Rejection {
  constructor() {
    this.reject = vec(2)
    this.pulse = this.extension = this.open = 0
  }
  update(b, s, load, cut, dt) {
    // The pC2l-like and vpoEN inputs use the measured sound envelope.
    // Ovulation modulates efficacy at the descending output.
    this.pulse = mix(this.pulse, cut.pC2 || cut.hearing ? 0 : clip(s.sound), 0.07, dt)
    this.reject.fill(0)
    relay('pulse>reject', this.pulse, this.reject, 1 / 460)
    relay('vpo>reject', cut.vpoEN || cut.hearing ? 0 : b.sound, this.reject, 1 / 230)
    for (let i = 0; i < 2; i++) this.reject[i] = cut.DNp13 ? 0 : tanh(this.reject[i])
    const extrusion = mean(this.reject) * clip(0.08 + 0.85 * b.spr + 0.9 * load)
    this.extension = mix(this.extension, extrusion, 0.12, dt)
    this.open = mix(this.open, b.vpo * (1 - this.extension), 0.075, dt)
  }
}
export class Seal {
  constructor() {
    this.clasp = this.seal = this.engaged = 0
    this.separation = this.shear = this.pressure = 0
    this.align = this.height = this.close = this.lateral = 0
    this.events = []
    this.broken = this.gaps = 0
    this.longest = this.duration = this.coupled = 0
    this.before = this.transferred = this.first = null
  }
  closeAt(a, f, shear, cut, dt) {
    const ta = a.reproductive,
      tb = f.reproductive
    const dx = f.x - a.x,
      dy = f.y - a.y
    const c = cos(f.yaw),
      s = sin(f.yaw)
    const v = dx * c + dy * s
    const side = c * dy - s * dx
    const dz = a.z - f.z
    const d = hypot(dx, dy, dz)
    const normal = cos(f.yaw - a.yaw)
    const apposition = clip((normal - 0.58) / 0.27)
    const anterior = clip((v - 0.85) / 0.63)
    const contact = clip((2.46 - d) / 0.49) * clip(1 - abs(dz) / 0.42)
    const grip = clip(a.command.grip)
    const muscle = cut.clasper ? 0 : grip
    this.clasp = mix(this.clasp, muscle, 0.041, dt)
    // Only the male can curl his terminal segments forward. Estimate the
    // distal tips from flexion. The geometry is approximate, not a mesh.
    const reach = -1.08 + 1.8 * this.clasp
    const gap = hypot(dx - 1.16 * c - reach * cos(a.yaw), dy - 1.16 * s - reach * sin(a.yaw), dz)
    const closed = clip((0.56 - gap) / 0.24)
    this.separation = gap
    this.shear = shear
    this.align = normal
    this.height = dz
    this.close = v
    this.lateral = side
    const before = this.engaged
    // The clasp has mechanical hysteresis. Breaking contact disables
    // movement of material immediately, independent of the neural trace.
    if (this.engaged) {
      if (!closed || !apposition || !contact || this.clasp < 0.4 || shear > 0.75 || !a.alive || !f.alive)
        this.engaged = 0
    } else if (
      this.clasp > 0.56 &&
      tb.valve.open > 0.46 &&
      closed > 0.15 &&
      apposition > 0.45 &&
      anterior > 0.6 &&
      contact > 0.35 &&
      shear < 0.25 &&
      a.physical.support &&
      f.physical.support
    ) {
      this.engaged = 1
    }
    if (before !== this.engaged) {
      this.events.push({
        at: a.life,
        locked: !!this.engaged,
        open: tb.valve.open,
        grip: this.clasp,
        shear,
        gap,
        d,
        normal,
        v,
        dz,
        release: a.command.release,
        sperm: tb.tract.spermReceived,
      })
      if (!this.engaged) this.broken++
      else this.first ??= a.life
    }
    const q = this.engaged * contact * apposition * closed * clip(this.clasp / 0.6)
    this.pressure = q
    this.seal = q * clip(1 - 2 * shear)
    this.duration = this.engaged ? this.duration + dt : 0
    this.coupled += dt * this.engaged
    this.longest = max(this.longest, this.duration)
    const moved = ta.store.move(tb.tract, this.seal, a.command.transfer, dt, cut)
    if (moved > 0) {
      if (!this.seal) throw Error('transfer across an open seal')
      this.transferred ??= a.life
    }
    if (!this.engaged) return
    // Equal-and-opposite spring and angular impulses. They do not set
    // either body pose, route, release time or recipient preference.
    const force = (extension, speed) => dt * q * (420 * extension + 23 * speed)
    const fx = force(dx - 1.82 * c, f.body.vx - a.body.vx)
    const fy = force(dy - 1.82 * s, f.body.vy - a.body.vy)
    a.body.vx += fx
    f.body.vx -= fx
    a.body.vy += fy
    f.body.vy -= fy
    const torque = dt * q * (76 * sin(f.yaw - a.yaw) + 14 * (f.body.rot - a.body.rot))
    a.body.rot += torque
    f.body.rot -= torque
  }
}
const abs = Math.abs

// Bilateral fore-tarsal sex combs can transmit tension only on a
// contacted surface. Two point-pairs, never a target pose or snap.
// The stiffness and moment of inertia are effective assay parameters.
export class SexCombs {
  constructor() {
    this.contact = vec(2)
    this.grasp = this.time = this.peak = 0
  }
  update(a, f, shear, cut, dt) {
    const ca = cos(a.yaw),
      sa = sin(a.yaw),
      cf = cos(f.yaw),
      sf = sin(f.yaw)
    const muscle = a.reproductive.engagement
    const load = clip(muscle.tap + muscle.lick + muscle.pressure) * (1 - a.command.release)
    let fx = 0,
      fy = 0,
      ma = 0,
      mf = 0
    for (let i = 0; i < 2; i++) {
      const lateral = i ? 0.46 : -0.46
      const ax = 1.12 * ca - lateral * sa,
        ay = 1.12 * sa + lateral * ca
      const bx = -0.73 * cf - lateral * sf,
        by = -0.73 * sf + lateral * cf
      const x = f.x + bx - a.x - ax,
        y = f.y + by - a.y - ay
      const gap = hypot(x, y, a.z - f.z)
      const contact = clip((0.84 - gap) / 0.3) * clip((ca * cf + sa * sf - 0.2) / 0.5)
      const force = muscle.terminal
        ? clip(muscle.terminal.foreForce[i] + muscle.pressure) * (1 - a.command.release)
        : load
      const drive = cut.sexCombs ? 0 : force * contact * clip(1 - 1.6 * shear)
      const g = (this.contact[i] = mix(this.contact[i], drive, 0.022, dt))
      if (!contact || !g) continue
      const vx = f.body.vx - f.body.rot * by - a.body.vx + a.body.rot * ay
      const vy = f.body.vy + f.body.rot * bx - a.body.vy - a.body.rot * ax
      const jx = dt * 0.5 * g * (1220 * x + 11 * vx),
        jy = dt * 0.5 * g * (1220 * y + 11 * vy)
      fx += jx
      fy += jy
      ma += ax * jy - ay * jx
      mf -= bx * jy - by * jx
    }
    this.grasp = mean(this.contact)
    this.peak = max(this.peak, this.grasp)
    this.time += dt * this.grasp
    a.body.vx += fx
    a.body.vy += fy
    f.body.vx -= fx
    f.body.vy -= fy
    a.body.rot += ma / 0.68
    f.body.rot += mf / 0.68
  }
}
