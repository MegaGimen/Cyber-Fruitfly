// Read-only evidence collected separately for each body. No quantity in
// this object is fed into the environment, brain or mechanical solver.
import { radius } from './mechanics.mjs'
const { hypot, max, min, abs } = Math
export class Monitor {
  constructor() {
    this.wait = this.blocked = this.jammed = this.still = 0
    this.wake = this.activity = 0
    this.hold = this.maxHold = this.maxSurface = 0
    this.firstAir = this.lastAir = this.firstSit = this.firstWake = null
    this.peak = this.airPower = this.contactTime = 0
    this.longestQuiet = 0
    this.maxWater = 0
    this.minWater = 1
    this.eventTimes = []
    this.peakC = -Infinity
    this.lowC = Infinity
    this.spendFrames = 0
    this.lastEvent = -1
    this.lastLive = 0
  }
  observe(w, a, dt) {
    const m = a.mech,
      t = a.thorax,
      b = a.brain,
      h = a.thermal
    this.longestQuiet = max(this.longestQuiet, a.sleep.quiet)
    this.peak = max(this.peak, t?.air.total ?? 0)
    this.peakC = max(h.thorax, this.peakC)
    this.lowC = min(h.thorax, this.lowC)
    if (!(h.metabolic > 0)) throw Error('missing activity expenditure on live step')
    this.spendFrames++
    this.maxWater = max(this.maxWater, h.water)
    this.minWater = min(this.minWater, h.water)
    this.maxSurface = max(this.maxSurface, m.lastImpact)
    this.airPower += dt * m.wingForce
    this.contactTime += dt * (m.strike || 0)
    this.activity += dt * +(a.speed > 0.5)
    this.wake += dt * +(a.sleep.wake > 0.8)
    const stopped = a.sleep.wake > 0.5 && !a.vital.coma && a.speed < 0.1 && a.body.stroke < 0.1
    const slow = stopped && a.intake < 1e-9
    const pressed = slow && m.strike && (a.drive.gait > 0.2 || b.alarm > 0.3)
    this.wait = slow ? this.wait + dt : 0
    this.still = max(this.still, this.wait)
    this.hold = m.strike ? this.hold + dt : 0
    this.maxHold = max(this.maxHold, this.hold)
    this.blocked = pressed ? this.blocked + dt : 0
    this.jammed = max(this.jammed, this.blocked)
    if (a.sleep.quiet >= 300) this.firstSit ??= w.t
    if (this.firstSit !== null && a.sleep.wake > 0.8 && a.speed > 0.5) this.firstWake ??= w.t
    if (t?.air.airborne) {
      this.firstAir ??= w.t
      this.lastAir = w.t
    }
    if (this.lastEvent !== w.nextEvent) {
      this.lastEvent = w.nextEvent
      if (w.nextEvent) {
        const e = w.cfg.events[w.nextEvent - 1]
        this.eventTimes.push({
          at: e.at,
          type: e.type,
          exposed: 0,
          alarm: 0,
          gf: 0,
          wingAfter: 0,
          displacement: 0,
          start: [a.x, a.y, a.z],
          firstMove: null,
          firstSip: null,
          tookWater: null,
          tookFood: null,
          water: a.stats.waterNL,
          food: a.stats.foodNL,
          temperature: w.env.temperature,
          humidity: w.env.humidity,
        })
      }
    }
    const r = this.eventTimes.at(-1)
    if (r) {
      if (a.speed > 0.5) r.firstMove ??= w.t
      if (a.intake > 0) r.firstSip ??= w.t
      if (a.stats.foodNL - r.food >= 1) r.tookFood ??= w.t
      if (a.stats.waterNL - r.water >= 1) r.tookWater ??= w.t
      if (w.threat) {
        r.exposed = max(r.exposed, a.stimulus.expansion)
        r.gf = max(r.gf, ...b.wings.gf)
        r.alarm = max(r.alarm, b.alarm)
      }
      if (w.t - r.at < 5) {
        r.wingAfter = max(r.wingAfter, a.body.stroke)
        r.displacement = max(r.displacement, hypot(a.x - r.start[0], a.y - r.start[1], a.z - r.start[2]))
      }
    }
    // The center may land on the top of an obstacle but cannot reside in it.
    const { x, y, z } = a,
      tol = 1e-7
    if (
      abs(x) > w.limits.x - radius + tol ||
      abs(y) > w.limits.y - radius + tol ||
      z < 0 ||
      z > w.limits.z + tol
    )
      throw Error('outside chamber')
    for (const b of w.boxes)
      if (
        x > b.left - radius + tol &&
        x < b.right + radius - tol &&
        y > b.bottom - radius + tol &&
        y < b.top + radius - tol &&
        z < b.height - tol
      )
        throw Error('inside obstacle')
    if (
      !Number.isFinite(
        this.airPower +
          this.jammed +
          this.activity +
          a.body.vx +
          a.body.vy +
          a.vz +
          a.yaw +
          a.sleep.wake +
          a.speed +
          a.turn +
          b.pn +
          b.hunger +
          b.steer +
          b.advance +
          a.h.insulin +
          a.h.akh +
          b.environment.flight.evidence,
      )
    )
      throw Error('non-finite activity')
    this.lastLive = w.t
  }
}
