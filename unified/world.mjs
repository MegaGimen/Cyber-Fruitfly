import { samplePeerMouth } from '../thirst_circuit/engagement.mjs'
import { transfer7 } from './cuticle.mjs'
import { prepareLegs } from './leg_surface.mjs'
import { initializeRival, rivalry } from './rivals.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { initialize, physiology, modulate } from './maturation.mjs'
// One 10 ms neural clock, one muscular integration and one resource ledger.
// Only initial geometry and body states enter this constructor.
import { Habitat, target } from '../habitat/world.mjs'
import { integrate } from '../habitat/facility.mjs'
import { sense } from '../habitat/sense.mjs'
import { prepare, contact } from '../habitat/contact.mjs'
import { collision } from '../habitat/wing-contact.mjs'
import { heat, ambient, weather } from '../observe/world/weather.mjs'
import { guard, rhythm } from '../physiology/embodiment.mjs'
import { daytime } from '../physiology/sleep.mjs'
import { die } from '../physiology/vital.mjs'
import { verticalImage } from '../motor/retina.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
import { spend } from '../endocrine/reserves.mjs'
import { ingest } from '../endocrine/feeding.mjs'
import { mean, clip } from '../motor/connect.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { probe } from '../dimming/contact.mjs'
import { hit } from '../observe/barriers.mjs'
import { CourtshipWings } from '../motor/periphery.mjs'
import { Engagement, ReceptiveBrain, CourtshipFilter } from '../reproduction/engagement.mjs'
import { LocalCord } from '../reproduction/detachment.mjs'
import { Ovaries, SeminalStore } from '../reproduction/organs.mjs'
import { Rejection, Seal, SexCombs } from '../reproduction/coupling.mjs'
import { CompliantTip, ProbeCircuit } from '../reproduction/burrow/probe.mjs'
import { clockFor, develop, offspring } from './time.mjs'
const { sin, cos, hypot, max, min, abs, exp, PI } = Math
const dt = 0.01,
  ms = 10
const defaults = ambient({ temperature: 25, humidity: 60, windX: 0, windY: 0 })
// The general Brain and the thorax both request these same motor pools.
// Only integrate each pool once, retaining its output for both consumers.
function sharedPool(w, cell, name) {
  const run = cell[name].bind(cell)
  let tick = -1
  cell[name] = (...args) => {
    if (w.steps === tick) return
    tick = w.steps
    run(...args)
  }
}
function bind(w, a, initial) {
  const male = a.sex === 'M'
  if (!male) a.brain = new ReceptiveBrain(a.brain)
  const b = a.brain
  b.memory = { sample: (s, h, cut, seconds) => a.memory.sense(s, seconds, cut) }
  for (const [obj, k] of [
    [b.wings, 'thoracic'],
    [b.legs, 'touchDrive'],
    [b.legs, 'landingDrive'],
  ])
    sharedPool(w, obj, k)
  a.reproductive = male
    ? {
        filter: new CourtshipFilter(),
        cord: new LocalCord(),
        engagement: new Engagement(),
        song: new CourtshipWings(),
        store: new SeminalStore(),
      }
    : {
        tract: new Ovaries({ ripe: initial.ripe ?? 0, developing: initial.developing ?? [] }),
        valve: new Rejection(),
        sensor: new CompliantTip(),
      }
  if (!male) {
    b.banc = new ProbeCircuit()
    const r = a.reproductive.tract
    r.receive(initial.sperm ?? 0, initial.fluid ?? 0, w.cut)
    if (initial.stored) {
      if (initial.stored > r.free) throw RangeError('sperm ledger')
      r.free -= initial.stored
      r.stored += initial.stored
    }
    if (initial.uterusAge != null) {
      if (!r.ripe) throw Error('Mature egg required')
      r.ripe--
      r.ovulated++
      r.uterus = { ovulatedAt: -initial.uterusAge, age: initial.uterusAge, fertilized: false, spermUsed: 0 }
      if (initial.stored) {
        r.stored--
        r.used++
        Object.assign(r.uterus, { passed: true, fertilized: true, spermUsed: 1 })
      }
    }
  }
  a.age = initial.age ?? 345600
  a.lifetime = clockFor(a.sex, a.age, w.draw)
  initialize(a)
  initializeRival(a, initial)
  a.socialPressure = 0
  a.grasp = 0
  a.stimulus.pixels = []
}
function social(w, a, s) {
  const pixels = s.pixels
  pixels.length = 0
  s.elevation = a.elevation
  s.radius = a.radius
  s.pressure = a.socialPressure
  s.touch = max(s.touch, a.grasp)
  s.sound = s.vibration = 0
  s.acoustic?.fill(0)
  a.radius.fill(0)
  s.cva = s.tricosene = 0
  const nose = a.rival.nose
  nose.reset()
  a.rival.skin.reset?.(s)
  s.coating ??= new Float64Array(6)
  s.coating.fill(0)
  s.sites ??= []
  s.sites.length = 0
  let angular = 0
  for (const b of w.flies) {
    if (b === a || !b.alive) continue
    const dx = b.x - a.x,
      dy = b.y - a.y,
      dz = b.z - a.z,
      d = hypot(dx, dy, dz),
      dist = hypot(dx, dy)
    const blocked = w.boxes.some((box) => {
      const f = hit(a.x, a.y, dx, dy, box)
      return f > 0 && f < 1 && a.z + 1.3 + f * dz < box.height
    })
    nose.sample(a.cuticle, b.cuticle, b.coat, d)
    a.rival.skin.sample(s, a, b, d, blocked)
    s.sound += b.muscle.song * exp(-d / 7)
    const signal = b.thirstCandidate?.source?.wave
    if (s.acoustic && signal) {
      const loss = exp(-d / 7)
      for (let i = 0; i < signal.length; i++) s.acoustic[i] += signal[i] * loss
    }
    s.vibration += b.muscle.song * exp(-d / 3)
    if (!blocked) s.touch = max(s.touch, clip((3 - d) / 1.28))
    if (blocked || !w.light || d >= 55 || dist < 0.001) continue
    const phi = Math.atan2(dy, dx) - a.yaw,
      theta = Math.atan2(sin(phi), cos(phi))
    const half = Math.asin(min(0.97, 1.32 / d)),
      deg = (half * 180) / PI
    const elev = (Math.atan2(dz, dist) * 180) / PI
    for (
      let j = Math.ceil(((theta - half) * 90) / PI + 89.5);
      j <= Math.floor(((theta + half) * 90) / PI + 89.5);
      j++
    ) {
      const i = (j + 180) % 180
      if (!a.radius[i]) pixels.push(i)
      if (deg > a.radius[i]) {
        a.radius[i] = deg
        a.elevation[i] = elev
      }
    }
    angular = max(angular, deg)
  }
  s.cva = nose.level
  s.tricosene = max(...s.coating)
  const r = a.reproductive
  const area = (1 - Math.sqrt(1 - ((radius * sin((angular * PI) / 180)) / 1.32) ** 2)) / 2
  const rise = area * clip((angular - (r.angular ?? angular) - 0.65) / 4.6)
  r.angular = angular
  s.near = max(s.near, clip((angular - 4.8) / 5.5))
  s.expansion = max(s.expansion, rise)
  s.expandL = max(s.expandL, rise)
  s.expandR = max(s.expandR, rise)
  s.texture = s.sweet
  s.dopamineGain = a.brain.akhr * (1 - a.h.tyramine)
  s.recovery = 0
  s.dust = 0
  s.groomReflex = 0
}
function decide(w, a) {
  const r = a.reproductive,
    b = a.brain,
    s = a.stimulus,
    cut = w.light ? w.cut : w.dark
  if (r.tract) r.tract.advance(a, dt, cut)
  else a.h.satiety = r.engagement.report(a.socialPressure, cut, dt)
  physiology(a, dt)
  modulate(a, dt)
  // Habitat rays classify nearby bodies as walls. Here the retina already
  // receives body silhouettes, looming and contact on separate channels.
  a.mouthSource = sense(w.staticField, a, w.env, dt)
  if (a.digest.cavity) s.bolus = a.digest.volume / (a.digest.cavity.chamberNL / mealNL)
  if (a.jaw) a.mouthSource = a.jaw.sample(w, a, s)
  s.panorama = verticalImage(0, a.panorama, (2 * PI * a.z) / (14 * w.cfg.stripes))
  social(w, a, s)
  samplePeerMouth(w, a, s)
  rivalry(a, s, dt, cut, w.light, w.flies.length > 1)
  a.clean.sense(s, cut, dt)
  s.groomReflex = a.clean.drive
  a.demand.step(s, a.h, dt, cut)
  if (r.tract) {
    Object.assign(s, r.sensor.sense(a, w.substrates, b.banc, r.tract, dt))
    s.hunger = b.hunger
    s.alarm = b.alarm
    b.banc.step(s, a.h, cut, dt)
  } else r.filter.step(b, r.engagement, s, cut, dt)
  rhythm(w, a, s, dt)
  a.thermal.relativeDensity = w.env.rho / 1.28
  probe(w, a, s, { noLeg: true })
  a.thorax.feedback(a, s, cut)
  if (a.deployment) a.deployment.sweep(collision, w, a, dt, cut)
  else collision(w, a, dt, cut)
  // Cuticle can deflect the labellar bristles too. Never write this contact
  // back into the food-only lipTouch, waterLips, sweet or source ledger.
  const peerLip = r.engagement?.terminal?.lipHits
  if (peerLip && !cut.peerBristles && (peerLip[0] || peerLip[1])) {
    a.oral.input(
      { bolus: s.bolus, lipTouch: [max(s.lipTouch[0], peerLip[0]), max(s.lipTouch[1], peerLip[1])] },
      cut,
    )
  } else a.oral.input(s, cut)
  b.environment.flight.maintenance.seconds = dt
  // The shared pursuit and feeding competition in Brain.update also calls
  // the mushroom body, compass, tarsal CPG and flight circuitry.
  const u = b.update(s, a.h, cut)
  a.clean.motor(b, s, cut, dt)
  a.clean.step(b, s, cut, dt)
  if (r.tract) {
    const c = b.banc
    r.valve.open = c.aperture
    r.valve.pulse = c.envelope
    r.valve.extension = c.extrusion
    r.valve.reject.set(c.reject)
    const egg = r.tract.deposit(a, r.sensor.contact, c.contraction, dt, cut)
    if (egg) w.lay(a, egg)
    r.tract.check()
    a.command = u
  } else {
    r.song.update(b, cut)
    r.cord.step(s.pressure, b.alarm, cut, dt)
    b.vCrz = r.cord.population
    b.ssft = r.cord.ssft
    b.copGABA = r.cord.activity
    b.release = r.cord.release
    a.command = {
      ...u,
      transfer: b.ssft,
      release: b.release,
      grip: r.engagement.update(b, r.song, s, cut, dt),
    }
    let rms = 0
    const source = a.thirstCandidate?.source
    const samples = source?.pending.length ?? 10
    for (let i = 0; i < samples; i++) {
      const movement = r.song.vibration(dt / samples, a.thermal.wbf)
      if (source) source.pending[i] = movement
      rms += movement ** 2 / samples
    }
    a.nextSong = clip(Math.sqrt(rms) * max(r.song.left, r.song.right) * 4.5) * clip(1 - a.body.stroke * 1.6)
    if (source) {
      // Preserve the phase of the mechanical vibration. The near-field
      // conversion from normalized RMS to mm/s is an estimate.
      const scale = rms > 0 ? (10 * a.nextSong) / Math.sqrt(rms) : 0
      for (let j = 0; j < source.pending.length; j++) source.pending[j] *= scale
    }
  }
  const motor = s.capacity * s.wake
  // Increased effective joint stiffness damps loaded feet only. It cannot
  // inhibit wing power, leg thrust for takeoff, or the latent walk command.
  const stance = a.thirstCandidate?.circuit?.maintenance
  const transmission = stance ? 1 / (1 + 4 * stance.support * clip(a.mech.foot)) : 1
  Object.assign(a.drive, {
    gait: b.advance * motor * transmission,
    left: b.turnL * motor * transmission,
    right: b.turnR * motor * transmission,
    leg: mean(b.wings.jump) * motor,
    twitch: b.wings.terminal?.twitch(b.wings.jump) ?? b.wings.jump,
    raise: b.wings.raise,
    lift: clip(b.wings.tonic) * motor,
    flow: s.flow,
    capacity: s.capacity,
  })
  a.proboscis += -Math.expm1(-dt / 0.035) * (b.mouth.hinge - a.proboscis)
  a.probe += -Math.expm1(-dt / 0.12) * (b.mouth.pump * (1 - max(...s.lipTouch)) - a.probe)
  const shaft = a.thirstCandidate?.circuit?.gustation
  if (shaft) a.lateral = shaft.deflection
  else a.lateral +=
    -Math.expm1(-dt / 0.12) *
    (Math.tanh(2 * (s.waterPads[0] + s.tarsal[0] - s.waterPads[1] - s.tarsal[1])) - a.lateral)
  a.thorax.activate(a, a.drive, dt, cut)
}
export class Community extends Habitat {
  transferLiquid(a, supply) {
    return ingest(a, supply)
  }
  constructor({
    flies = [],
    food = [],
    boxes = [],
    substrates = [],
    brood = [],
    initialMs = 0,
    seed = 4119,
    env = null,
    events = null,
    control = undefined,
    layout = undefined,
    limits = undefined,
  }) {
    const baseEnv = env ? ambient(env) : defaults
    // Preserve pre-built target() resource objects from survival2/survival3 layouts
    // (which already carry `amount` and `pure`), while still building raw prepare() specs.
    const builtFood = food.map((item) =>
      'amount' in item && 'pure' in item
        ? structuredClone(item)
        : (({ x, y, ...opts }) => target(x, y, opts))(item),
    )
    const cfgIn = {
      seed,
      flies: [],
      env: baseEnv,
      boxes,
      food: builtFood,
    }
    if (limits !== undefined) {
      const { x, y, z } = limits
      if (![x, y, z].every(Number.isFinite) || x <= radius || y <= radius || z <= 0)
        throw RangeError('Invalid chamber dimensions')
      cfgIn.limits = { x, y, z }
    }
    if (events) cfgIn.events = structuredClone(events)
    if (control !== undefined) cfgIn.control = control
    if (layout !== undefined) cfgIn.layout = layout
    super(integrate(cfgIn))
    this.baseEnv = baseEnv
    this.nextEvent = 0
    this.firedScheduledEvents = []
    this.staticField = Object.assign(Object.create(this), { flies: [], rand: () => this.rand() })
    this.ms = initialMs
    this.t = this.ms / 1000
    this.light = daytime(this.t)
    this.substrates = substrates.map((v, index) => ({ ...v, index }))
    this.links = []
    this.brood = []
    this.offspring = 0
    this.deposited = 0
    this._drawState = (seed ^ 0x51a2f347) >>> 0
    this.draw = () => {
      this._drawState = (Math.imul(this._drawState, 1664525) + 1013904223) >>> 0
      return (this._drawState + 0.5) / 4294967296
    }
    for (const def of flies) this.emerge(def)
    for (const def of brood) this.brood.push(offspring(def, this.draw))
  }
  emerge(initial) {
    const a = this.spawn(initial)
    const list = this.flies
    this.flies = [a]
    try {
      halfDirect(install(this, lock.parameters))
    } finally {
      this.flies = list
    }
    bind(this, a, initial)
    for (const other of this.flies) {
      if (a.sex === other.sex) continue
      const [male, female] = a.sex === 'M' ? [a, other] : [other, a]
      this.links.push({ male, female, seal: new Seal(), comb: new SexCombs() })
    }
    return a
  }
  lay(a, egg) {
    this.deposited++
    this.brood.push(offspring({ x: egg.x, y: egg.y, fertilized: egg.fertilized, mother: a.id }, this.draw))
  }
  step() {
    this.steps++
    this.ms += ms
    this.t = this.ms / 1000
    this.light = daytime(this.t)
    this.env = weather(this.baseEnv, this.t)
    // Expire active looming threat and fire scheduled environmental events exactly once.
    if (this.threat && this.t - this.threat.start > 0.36) this.threat = null
    const sched = this.cfg.events
    if (sched?.length) {
      while (this.nextEvent < sched.length && this.ms >= sched[this.nextEvent].at * 1000) {
        const idx = this.nextEvent++
        const e = sched[idx]
        if (e.type === 'move') {
          const f = this.food[e.index]
          if (f) {
            f.x = e.x
            f.y = e.y
          }
        } else if (e.type === 'remove') {
          const f = this.food[e.index]
          if (f) {
            f.removed = (f.removed ?? 0) + f.amount
            f.amount = 0
          }
        } else if (e.type === 'dust') {
          for (const a of this.flies) a.clean?.add(e.load)
        } else if (e.type === 'shadow') {
          this.threat = { x: e.x, y: e.y, start: this.t }
        } else if (e.type === 'vibration') {
          this.shakeUntil = this.t + (e.duration ?? 0)
        } else {
          throw Error('unknown scheduled event: ' + e.type)
        }
        this.firedScheduledEvents.push({ index: idx, type: e.type, atSec: e.at, firedMs: this.ms })
      }
    }
    for (const a of this.flies) if (a.alive) a.coat.refresh?.(a, dt)
    if (this.flies.length > 1) {
      prepare(this, ms)
      // All contacts are sampled from poses at the same instant.
      prepareLegs(this)
    }
    // Evaluate all optical inputs from the common pre-movement pose.
    this.expose?.()
    for (const a of this.flies)
      if (a.alive) {
        a.age += dt
        if (a.age >= a.lifetime) {
          die(this, a, 'age')
          this.events[0].note = '寿命终点'
          continue
        }
        const thermalStep = this.exchangeHeat ?? heat
        thermalStep(a, this.env, this.cut, dt, this.food)
        guard(this, a, dt)
        if (!a.alive) continue
        a.endocrine.secrete(a, this.cut, dt)
        decide(this, a)
      }
    const live = this.flies
    for (const a of live)
      if (a.alive) {
        a.muscle.song = a.nextSong ?? 0
        // All ears have integrated the last segment before swapping it.
        const source = a.thirstCandidate?.source
        if (source) source.wave.set(source.pending)
        if (a.deployment) a.deployment.integrate(a, this, dt)
        else a.mech.integrate(a, a.drive, this.env, this.limits, this.boxes, dt)
        a.thorax.observe(this, a, dt)
        a.stats.flights = a.thorax.air.total
        a.physical.travel = a.speed
        a.brain.activity = a.mech.limb[4]
        spend(a, (a.thermal.metabolic * dt) / 4.1, dt)
        a.life += dt
        if (a.e <= 0) {
          die(this, a, 'energy')
          continue
        }
        const f = a.thermal.fluid,
          pre = f.pure,
          total = a.foodIntake * mealNL
        if (!a.vital.coma && a.brain.feeding.batch) {
          const q = this.checkInlet ? a.jaw.inlet(this, a, a.mouthSource) : a.mouthSource
          if (q && a.stimulus.lipTouch[0] + a.stimulus.lipTouch[1] === 0) throw Error('dry transfer')
          const available = q?.amount
          this.transferLiquid(a, q)
          if (q && available > q.amount) {
            const j = this.food.indexOf(q)
            if (j === -1 || (a.thorax && ms !== 10)) throw Error('invalid contact interval @ ' + this.t)
            a.stats.intakeBySource[j] += (available - q.amount) * mealNL
            a.stats.firstDraw[j] ??= this.t
            a.stats.lastDraw[j] = this.t
          }
          if (q) a.stats.contacts += dt
        } else a.intake = 0
        const water = f.pure - pre,
          nutrient = a.foodIntake * mealNL - total - water
        const r = a.stats
        for (const [name, kind, volume] of [
          ['water', 'Water', water],
          ['food', 'Food', nutrient],
        ])
          if (volume > 1e-9) {
            r[name + 'NL'] += volume
            const list = r[name + 'Meals']
            let meal = list.at(-1)
            if (!meal || this.t - meal.last >= 60) list.push((meal = { start: this.t, nL: 0 }))
            meal.nL += volume
            meal.last = this.t
            r['first' + kind] ??= this.t
            r['last' + kind] = this.t
          }
        if (a.sleep.quiet >= 300) r.asleep += dt
        if (r.wasAsleep && a.sleep.wake > 0.8) {
          r.awakenings++
          r.wasAsleep = false
        }
        if (a.sleep.quiet >= 300) r.wasAsleep = true
      }
    if (live.length > 1) contact(this, dt)
    const reserved = new Set()
    for (const a of live) {
      a.socialPressure = 0
      a.grasp = 0
    }
    for (const l of this.links)
      if (l.seal.engaged) {
        reserved.add(l.male)
        reserved.add(l.female)
      }
    for (const { male: m, female: f, seal, comb } of this.links) {
      if (!m.alive || !f.alive) {
        seal.engaged = seal.pressure = seal.seal = 0
        continue
      }
      if (!seal.engaged && (reserved.has(m) || reserved.has(f))) continue
      comb.update(m, f, 0, this.cut, dt)
      seal.closeAt(m, f, 0, this.cut, dt)
      if (seal.engaged && m.coat.refresh && f.coat.refresh) transfer7(m.coat, f.coat, seal.pressure, dt)
      if (seal.engaged) {
        reserved.add(m)
        reserved.add(f)
      }
      for (const a of [m, f]) {
        a.socialPressure = max(a.socialPressure, seal.pressure)
        a.grasp = max(a.grasp, comb.grasp)
      }
    }
    this.check()
    develop(this, dt)
  }
  stepUntil(end) {
    if (end - this.ms < ms) throw RangeError('10 ms clock')
    this.step()
    return ms
  }
}
