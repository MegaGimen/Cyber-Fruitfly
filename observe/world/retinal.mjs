// Angles subtended by surfaces in a finite fly arena. Only local image
// changes and contact features cross the sensory boundary.
import { FrontalContrast } from '../../motor/front.mjs'
import { hit } from '../barriers.mjs'
import { W, H, clamp, turn } from '../../endocrine/brain.mjs'
import { roof } from './solver.mjs'
const { cos, sin, min, max, hypot, abs, atan2, exp, tanh, PI } = Math
const rays = Array.from({ length: 19 }, (_, i) => (i - 9) * 0.154)
const ctr = Array.from({ length: 180 }, (_, i) => ((2 * i - 179) * PI) / 180)

export class Retina {
  constructor(adapt = false) {
    this.front = adapt ? new FrontalContrast() : null
    this.motion = 0
    this.near = 0
    this.contrast = 0
    this.speed = 0
    this.slip = 0
    this.lastAz = null
    this.lastYaw = 0
    this.gaze = 0
    this.turn = 0
    this.roomL = 0
    this.roomR = 0
  }
  sense(w, a, s) {
    const v = a.body,
      eye = a.physical.thZ
    const visual = !w.cut.blind
    const halfX = w.bounds?.x ?? W,
      halfY = w.bounds?.y ?? H
    const barriers = w.variant === 'touch' || w.variant === 'passive' ? [] : w.boxes || []
    const stroke = s.stroke
    this.speed += 0.19 * (hypot(v.vx, v.vy) - this.speed)
    const gain = clamp(stroke) * clamp((this.speed - 18) / 45)
    let left = 0,
      right = 0,
      front = 0,
      over = 0,
      rate = 0,
      pan = 0,
      weight = 0
    let column = 0
    for (const phi of rays) {
      const dx = cos(a.yaw + phi),
        dy = sin(a.yaw + phi)
      let d = w.enclosed
        ? min(
            (Math.sign(dx || 1) * halfX - a.x) / (dx || 1e-9),
            (Math.sign(dy || 1) * halfY - a.y) / (dy || 1e-9),
          )
        : Infinity
      let top = w.bounds?.roof ?? roof,
        relative = 0
      for (const wall of barriers) {
        const gap = hit(a.x, a.y, dx, dy, wall)
        if (gap < d && wall.height > eye - 0.06) {
          d = gap
          top = wall.height
          relative = dx * (wall.vx ?? 0) + dy * (wall.vy ?? 0)
        }
      }
      const upper = clamp(atan2(top - eye, max(0.1, d)) / 0.78)
      const cover = clamp(atan2(top - eye, d) + atan2(eye, d))
      const approach = max(0, dx * v.vx + dy * v.vy - relative)
      const expansion = approach / max(1, d)
      // Angular expansion of the nearest visible surface. A frontal
      // approach drives leg extension, lateral expansion also recruits DNp03.
      const close = cover * gain * clamp((expansion - 2.4) / 7.5)
      pan += phi * close
      weight += close
      const amplitude =
        cover * clamp((9 + upper * 8 + gain * 13 - d) / (7 + gain * 12)) * (0.28 + 0.72 * upper)
      if (phi > 0) left += amplitude / 9
      if (phi < 0) right += amplitude / 9
      if (abs(phi) < 0.47) {
        if (this.front)
          this.front.column(column++, visual ? amplitude : 0, atan2(top - eye, d), atan2(eye, d))
        over = max(over, upper * amplitude)
        front = max(front, amplitude)
        rate = max(rate, clamp((expansion - 3) / 8) * gain * cover)
      }
    }
    // Direction-selective filters accumulate over tens of ms. Reafference
    // from turning the eyes is subtracted from the object's angular change.
    let x = 0,
      y = 0,
      angle = 0
    if (visual)
      for (const k of s.pixels) {
        x += cos(ctr[k])
        y += sin(ctr[k])
        angle = max(angle, s.radius[k])
      }
    const az = hypot(x, y) > 0.2 ? atan2(y, x) : null
    const delta =
      az !== null && this.lastAz !== null ? turn(az - this.lastAz + turn(a.yaw - this.lastYaw)) : 0
    this.lastAz = az
    this.lastYaw = a.yaw
    this.gaze += 0.16 * (delta * 100 - this.gaze)
    this.motion += 0.09 * (clamp((abs(this.gaze) - 0.09) / 0.42) - this.motion)
    this.near += 0.3 * (clamp((angle - 4.8) / 5.5) - this.near)
    this.roomL += 0.31 * (left - this.roomL)
    this.roomR += 0.31 * (right - this.roomR)
    this.slip += 0.25 * (rate - this.slip)
    s.flowSide = visual ? this.roomR - this.roomL : 0
    s.surface = visual ? max(over, this.slip) : 0
    s.motion = visual ? this.motion : 0
    s.near = visual ? this.near : 0
    if (visual) {
      const approach = clamp(weight / 7) * stroke
      if (!w.cut.airloom && approach > s.expansion) {
        s.loomAngle = pan / (weight + 1e-9)
        s.expansion = approach
        s.expandL = approach * (1 + min(0, sin(s.loomAngle)))
        s.expandR = approach * (1 - max(0, sin(s.loomAngle)))
      }
      s.wallL = max(s.wallL, this.roomL)
      s.wallR = max(s.wallR, this.roomR)
      s.front = max(s.front, front)
    } else {
      // World.sense also samples the outer boundary. Remove that visual
      // component when the retina is silenced. Leave bristle input intact.
      s.wallL = s.wallR = s.front = 0
    }
    if (this.front) s.frontContrast = this.front.sample(visual ? s.front : 0)
  }
}
