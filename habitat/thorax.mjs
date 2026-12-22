// A second resolution for the thorax. Use the chamber's real IFM transfer,
// 24 spiking power cells, 1 ms oscillator and bilateral hinge modulations.
// The leg force in free walking still uses a cycle-averaged preparation.
import { mean } from '../motor/connect.mjs'
import { FlightRecord } from '../observe/world/flights.mjs'
const { max, min, abs, cos, exp, tanh } = Math
const clip = (x) => min(1, max(0, x))
export class ThoraxTransfer {
  constructor() {
    this.wing = {}
    this.loss = this.obstruction = this.roofSeconds = this.wallSeconds = 0
    this.force = this.moment = this.residual = this.extension = 0
    this.spikes = 0
    this.pads = new Float64Array(6).fill(1)
    this.air = new FlightRecord()
    this.altitude = this.episodes = this.landed = this.flying = this.leftGround = 0
    this.maxDuration = this.rimHits = this.ceilingHits = this.approach = this.decelerating = this.legsOut = 0
    this.downSpeed = this.lastSpeed = this.lastDown = this.free = this.supported = 0
    this.previous = false
    this.pulses = 0
    this.flex = 0
    this.bump = 0
    this.dwell = this.repeat = this.totalLoad = this.touchdown = this.clear = 0
    this.resolved = this.preImpact = this.unbraked = 0
    this.peakSpeed = this.peakReach = 0
    this.events = []
    this.supportTime = 0
    this.lastThrust = 0
  }
  feedback(a, s, cut) {
    const l = a.brain.legs,
      m = a.mech
    // Averaged support modulated by stance phase. No commanded landing
    // time or desired leg extension. Six tarsal loads reach Moonwalker.
    const moving = clip(m.limb[4] * 1.3)
    for (let i = 0; i < 6; i++) {
      const group = i === 0 || i === 3 || i === 4 ? 1 : -1
      const stance = clip(0.65 + group * cos(m.swing) * 1.2)
      this.pads[i] = m.foot * (1 - moving * (1 - stance))
    }
    if (m.stance && !m.stance.oldLoad)
      for (let j = 0; j < 2; j++) this.pads[2 + j] = m.foot * m.stance.contact[j]
    s.pads = this.pads
    l.touchDrive(s, cut)
  }
  activate(a, u, dt, cut) {
    const b = a.brain,
      f = b.wings,
      l = b.legs
    // Active membrane state decays with the measured residual muscle
    // chemistry. At very weak input we coarse-grain below-threshold signals.
    const drive = max(f.tonic, mean(f.drive), mean(f.boost), mean(f.raise), f.startle)
    const awake = u.capacity * a.sleep.wake
    const p = a.body
    this.residual = max(p.stroke, ...p.calcium)
    this.force = this.moment = this.pulses = 0
    l.landingDrive(f.land)
    this.extension = mean(l.extension)
    // Extend the tarsi through a compliant stance. No contact can be
    // produced before the estimated distal pad reaches the surface.
    this.flex += -Math.expm1(-dt / 0.025) * (this.extension - this.flex)
    const reverse = cut.reverseDrive || cut.walk ? 0 : mean(l.rev)
    u.reverse = reverse
    u.gait = clip(u.gait + 1.1 * reverse * awake)
    u.left += max(0, l.tangent[0] + l.tangent[2]) * awake
    u.right += max(0, l.tangent[1] + l.tangent[3]) * awake
    if (drive * awake < 0.022 && this.residual < 0.0001 && !this.active) {
      p.frequency = p.stroke = p.left = p.right = 0
      return
    }
    let force = 0,
      diff = 0
    const ms = Math.round(dt * 1000)
    for (let tick = 0; tick < ms; tick += 10) {
      f.thoracic(cut)
      const wing = this.wing
      wing.wingBrake = 0
      f.write(wing)
      wing.wingBrake += this.loss
      for (let j = 0; j < 10; j++) {
        const mask = awake > 0 ? f.power.spikes[j] : 0
        this.pulses += +(mask !== 0)
        p.millisecond(mask, wing, cut.noAir ? 0 : a.thermal.relativeDensity, cut, a.thermal.wbf)
        // Truncating the angular excursion reduces the squared velocity
        // term in the aerodynamic force. Disk collisions dissipate energy.
        const accessible = (1 - this.obstruction) ** 2
        force += (p.fl + p.fr) * accessible
        diff += (p.fr - p.fl) * accessible
      }
    }
    this.spikes += this.pulses
    this.active = !!this.pulses || max(...p.calcium, p.stroke) > 0.0001
    const u1 = this.wing
    const fore = 0.5 * ((u1.b1L ?? 0) + (u1.b1R ?? 0)),
      rear = 0.5 * ((u1.b2L ?? 0) + (u1.b2R ?? 0))
    const brake = cut.imageBrake ? 0 : 0.045 * this.extension
    p.pitch += 0.36 * (min(0.106, max(-0.014, 0.175 * (fore + rear - 1.23) + brake)) - p.pitch)
    this.force = force / ms
    this.moment = diff / ms
  }
  observe(w, a, dt) {
    const m = a.mech,
      air = this.air,
      contact = a.physical.support
    const z = a.z
    // Reuse the chamber definition of lift. Stance intervals need both
    // mechanical support and actuator-derived propulsion for the next flight.
    const live = a.body.stroke > 0.25 && !contact
    if (live && this.free > 0 && dt > 0.01001) throw Error('unresolved wing stroke')
    const before = air.total
    if (dt > 0.01001 && !live) {
      air.contact += Math.round(100 * dt) - 1
      if (air.contact > 8) air.sustained = false
    }
    air.update(w.ms / 10, z + 1.32, contact, a.body.stroke, a.alive, m.wingForce)
    this.altitude = max(this.altitude, z)
    if (air.total > before) {
      this.flying = air.first
      this.episodes++
      this.repeat += +(air.total > 1 && this.dwell >= 0.08 - 1e-7)
      this.activeFlight = {
        start: air.first / 100,
        precedingSupport: this.dwell,
        air: 0,
        peak: 0,
        reach: 0,
        peakDown: 0,
        touch: null,
        impulse: air.impulse,
        firstReach: null,
        halo: 0,
        rims: 0,
        actuatorPulses: 0,
        clear: 0,
      }
      this.events.push(this.activeFlight)
      if (this.events.length > 96) this.events.shift()
      this.dwell = 0
    }
    const e = this.activeFlight
    if (e) {
      if (live) e.air += dt
      e.peak = max(e.peak, z)
      e.actuatorPulses += this.pulses
      e.rims += m.strike
      e.halo += +(z >= w.limits.z - 0.25)
      if (!contact) {
        e.peakDown = max(e.peakDown, -a.vz)
        e.reach = max(e.reach, this.extension)
        if (this.extension > 0.025) e.firstReach ??= w.t
        if (
          m.clearance > 4 &&
          w.limits.z - z > 4 &&
          w.limits.x - Math.abs(a.x) > 4 &&
          w.limits.y - Math.abs(a.y) > 4 &&
          !m.strike
        ) {
          this.clear += dt
          e.clear = max(e.clear, this.clear)
        } else this.clear = 0
      }
      if (contact) {
        this.clear = 0
        e.touch = w.t
        e.impact = m.firstImpact ?? max(0, -a.vz)
        e.touchReach = this.flex
        e.finalStroke = a.body.stroke
        e.finalSpeed = a.speed
        e.slowing = +(e.peakDown > 1 && e.impact < 0.9 * e.peakDown)
        e.extension = +(this.flex > 0.025 && e.firstReach !== null && e.firstReach < w.t)
        this.preImpact = max(this.preImpact, e.impact)
        this.decelerating += e.slowing
        this.legsOut += e.extension
        this.landed++
        this.resolved += +(e.slowing && e.extension)
        this.activeFlight = null
      }
      this.maxDuration = max(this.maxDuration, e.air)
    }
    if (contact) {
      this.dwell += dt
      this.supported += dt
      this.free = 0
    } else this.free += dt
  }
}
