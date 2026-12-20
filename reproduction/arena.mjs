// A single female or a pair with a local Brain, sex-specific projections,
// proprioceptive leg rhythm and 1 ms thoracic integration. It
// does not enter or change the single-adult survival runs.
import { Habitat } from '../habitat/world.mjs'
import { sense } from '../habitat/sense.mjs'
import { guard, rhythm } from '../physiology/embodiment.mjs'
import { heat } from '../observe/world/weather.mjs'
import { ingest } from '../endocrine/feeding.mjs'
import { spend } from '../endocrine/reserves.mjs'
import { CourtshipWings } from '../motor/periphery.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { mean, clip } from '../motor/connect.mjs'
import { Engagement, ReceptiveBrain, CourtshipFilter } from './engagement.mjs'
import { AbdominalCord } from './abdominal.mjs'
import { ReproductiveCircuit, Ovipositor } from './oviposition.mjs'
import { Ovaries, SeminalStore } from './organs.mjs'
import { Rejection, Seal, SexCombs } from './coupling.mjs'
import { prepare, contact } from '../habitat/contact.mjs'
const { max, min, abs, hypot, sin, cos, exp, sqrt } = Math
const dt = 0.01
const views = new WeakMap()
export class ReproductivePair extends Habitat {
  get surround() {
    if (!views.has(this)) {
      const view = Object.create(this)
      view.flies = []
      view.rand = () => this.rand()
      views.set(this, view)
    }
    return views.get(this)
  }
  constructor(cfg) {
    super(cfg)
    if (this.boxes.length) throw Error('pair chamber has a flat substrate')
    this.link = new Seal()
    this.combs = new SexCombs()
    this.female = this.flies.at(-1)
    this.male = this.flies.length === 2 ? this.flies[0] : null
    const a = this.male,
      b = this.female
    if (this.flies.length > 2 || (a && a.sex !== 'M') || b.sex !== 'F') throw Error('expected F or M,F')
    this.substrates = structuredClone(cfg.substrates ?? [])
    if (this.substrates.some((x) => !(x.r > 0 && x.compliance >= 0 && x.compliance <= 1 && x.sucrose >= 0)))
      throw RangeError('invalid physical surface')
    this.substrates.forEach((x, j) => (x.index = j))
    b.brain = new ReceptiveBrain(b.brain)
    if (a)
      a.reproductive = {
        filter: cfg.aggregate ? null : new CourtshipFilter(),
        cord: cfg.aggregate ? null : new AbdominalCord(),
        engagement: new Engagement(),
        song: new CourtshipWings(),
        store: new SeminalStore(cfg.male),
      }
    b.reproductive = { tract: new Ovaries(cfg.female), valve: new Rejection() }
    if (!cfg.aggregate) {
      b.reproductive.sensor = new Ovipositor()
      b.brain.banc = new ReproductiveCircuit()
    }
    b.reproductive.tract.receive(cfg.female?.preSperm ?? 0, cfg.female?.preFluid ?? 0, this.cut)
    this.shear = this.peakSignal = 0
    // World.sense already renders the other fly. Do not render it a
    // second time as a stationary wall moving at the observer's speed.
  }
  social(a, s) {
    // Only public emissions, silhouettes and physical pressure. Turn and
    // food/flight responses are computed by the original nervous system.
    const shadow = a.expanded
    const k = this.sense(a)
    a.expanded = shadow
    s.pixels = this.cut.blind ? [] : k.pixels
    s.elevation = a.elevation
    s.radius = a.radius
    s.sound = k.sound
    s.vibration = k.vibration
    s.pressure = this.link.pressure
    s.social = k.social
    let angular = 0
    for (const column of s.pixels) angular = max(angular, a.radius[column])
    s.near = max(s.near, clip((angular - 4.8) / 5.5))
    const change = a.reproductive.angular == null ? 0 : angular - a.reproductive.angular
    a.reproductive.angular = angular
    // Expanding silhouette. The relevant open angles are sampled from the
    // eye rather than from the mate's velocity or command.
    const rise = clip((change - 0.65) / 4.6)
    s.expansion = max(s.expansion, rise)
    s.expandL = max(s.expandL, rise)
    s.expandR = max(s.expandR, rise)
    const b = this.flies[0] === a ? this.flies[1] : this.flies[0]
    const d = b ? hypot(a.x - b.x, a.y - b.y, a.z - b.z) : Infinity
    s.touch = max(a.mech.otherContact ?? 0, clip((3 - d) / 1.28), this.combs.grasp)
    // The same leg reach and body contact as in the free habitat, not the 5 mm video cue.
    s.dust = s.groomReflex = s.recovery = 0
    s.texture = s.sweet
    s.dopamineGain = a.brain.akhr * (1 - a.h.tyramine)
    a.oral.input(s, this.cut)
  }
  stepUntil() {
    throw new Error('reproductive preparation advances via stepPair() only')
  }
  stepPair(shear = 0) {
    const a = this.male,
      f = this.female,
      cut = this.cut
    this.ms += 10
    this.t = this.ms / 1000
    if (this.threat && this.t - this.threat.start > 0.36) this.threat = null
    prepare(this, 10)
    for (const v of this.flies) {
      if (!v.alive) continue
      heat(v, this.env, cut, dt)
      guard(this, v, dt)
      v.endocrine.secrete(v, cut, dt)
      if (v === f) f.reproductive.tract.advance(f, dt, cut)
      else a.h.satiety = a.reproductive.engagement.report(this.link.pressure, cut, dt)
      const s = v.stimulus
      v.mouthSource = sense(this.surround, v, this.env, dt)
      s.panorama = v.panorama
      this.social(v, s)
      if (v === f && f.brain.banc) {
        const t = v.reproductive
        Object.assign(s, t.sensor.sense(v, this.substrates, v.brain.banc, t.tract, dt))
        s.hunger = f.brain.hunger
        s.alarm = f.brain.alarm
        f.brain.banc.step(s, v.h, cut, dt)
      }
      if (v === a) v.reproductive.filter?.step(v.brain, v.reproductive.engagement, s, cut, dt)
      rhythm(this, v, s, dt)
      v.command = v.brain.update(s, v.h, cut)
    }
    for (const v of this.flies) {
      if (!v.alive) continue
      const u = v.command
      const b = v.brain
      if (v === f) {
        const { valve, tract, sensor } = f.reproductive
        const c = b.banc
        if (c) {
          valve.open = c.aperture
          valve.pulse = c.envelope
          valve.extension = c.extrusion
          valve.reject.set(c.reject)
          tract.deposit(v, sensor.contact, c.contraction, dt, cut)
        } else valve.update(b, v.stimulus, tract.tension, cut, dt)
      } else {
        const wing = v.reproductive.song
        wing.update(b, cut)
        const spinal = v.reproductive.cord
        if (spinal) {
          spinal.step(v.stimulus.pressure, b.alarm, cut, dt)
          // The legacy synthetic abdominal variables do not reach either
          // tract. The live cord supplies gland, grasp and release inputs.
          b.vCrz = spinal.population
          b.ssft = spinal.ssft
          b.copGABA = spinal.activity
          b.release = spinal.release
        }
        v.command = Object.freeze({
          ...u,
          transfer: b.ssft,
          release: b.release,
          grip: v.reproductive.engagement.update(b, wing, v.stimulus, cut, dt),
        })
        let rms = 0
        for (let i = 0; i < 10; i++) rms += wing.vibration(0.001, v.thermal.wbf) ** 2 / 10
        v.muscle.song = clip(sqrt(rms) * max(wing.left, wing.right) * 4.5) * clip(1 - v.body.stroke * 1.6)
        this.peakSignal = max(this.peakSignal, v.muscle.song)
      }
      // Shear is an optional external mechanical perturbation. Equal
      // and opposite loads on the two external cuticles, not a pose reset.
      v.body.vy += (v === a ? 1 : -1) * dt * max(0, shear - this.shear) * 6000
      v.body.step(v, v.command, cut, 0, 0, 0)
      // Sensilla report one integration interval; a wall impact or
      // a new collision updates them for the next step.
      v.mech.side = v.mech.tip = 0
      const { x, y, z } = this.limits
      if (abs(v.x) > x - radius) {
        v.x = Math.sign(v.x) * (x - radius)
        v.mech.impact(v, -Math.sign(v.x), 0)
      }
      if (abs(v.y) > y - radius) {
        v.y = Math.sign(v.y) * (y - radius)
        v.mech.impact(v, 0, -Math.sign(v.y))
      }
      if (v.z > z) {
        v.z = z
        v.vz = min(0, v.vz)
      }
      v.physical.support = +(v.z < 0.1)
      v.physical.travel = v.speed
      v.mech.foot = clip(1 - v.z / 0.15)
      v.mech.clearance = v.z
      v.mech.limb[4] = b.activity
      v.mech.swing = b.legs.phase[0]
      v.proboscis += 0.23 * (b.mouth.hinge - v.proboscis)
      spend(v, (v.thermal.metabolic * dt) / 4.1, dt)
      ingest(v, v.mouthSource)
      v.life += dt
      v.mech.travel += hypot(v.x - v.mech.x0, v.y - v.mech.y0)
    }
    if (a) {
      contact(this, dt)
      this.combs.update(a, f, shear, cut, dt)
      this.link.closeAt(a, f, shear, cut, dt)
    }
    this.shear = shear
    if ((a && !a.alive) || !f.alive) throw Error('terminal state during short assay')
    return this
  }
}
