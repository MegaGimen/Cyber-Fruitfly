import { contact as resolveContact, prepare as prepareContacts } from './contact.mjs'
import { Fluctuation } from '../motor/reorient.mjs'
import { WaterDemand } from '../motor/thirst.mjs'
import { collision } from './wing-contact.mjs'
import { Cleaning } from './cleaning.mjs'
import { Monitor } from './monitor.mjs'
import { FlightModulation } from '../motor/maintenance.mjs'
import mod from './modulation.json' with { type: 'json' }
import { ThoraxTransfer } from './thorax.mjs'
import { LocalSearch } from '../motor/local-search.mjs'
import { Forager } from '../learning/forager.mjs'
import { OdorHistory } from '../motor/odor-history.mjs'
import { World } from '../endocrine/life.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { EnvironmentCircuit } from '../motor/periphery.mjs'
import { Initiation } from '../motor/initiation.mjs'
import { hydration, mealNL } from '../endocrine/hydration.mjs'
import { ingest } from '../endocrine/feeding.mjs'
import { reserves, spend } from '../endocrine/reserves.mjs'
import { thermalBody, heat, weather, ambient } from '../observe/world/weather.mjs'
import { bindLife, guard, rhythm } from '../physiology/embodiment.mjs'
import { die } from '../physiology/vital.mjs'
import { verticalImage } from '../motor/retina.mjs'
import { command } from './controller.mjs'
import { atLip, sense, sensors } from './sense.mjs'
import { Mechanics, radius } from './mechanics.mjs'
const { sin, cos, abs, min, max, hypot, PI } = Math
export const target = (x, y, options = {}) => {
  const {
    water = false,
    units = 15,
    molarity = 0.7,
    protein = 0,
    acv = 0,
    aroma = 1,
    r = 5.8,
    caloric = true,
    channel = 0,
    sweetness,
  } = options
  // 1 M sucrose is 342.3 g/liter. Model available energy is normalized to
  // 4.1 J, transfer() multiplies nutrition by .042. Density approximated
  // linearly for this test diet, not a measured fruit composition.
  const solute = molarity * 342.3
  const energy = (solute * (mealNL * 1e-9) * 16500) / 4.1
  return {
    x,
    y,
    r,
    initial: units,
    amount: units,
    protein: water ? 0 : protein,
    nutrition: water || !caloric ? 0 : energy / 0.042,
    sweetness: water ? 0 : (sweetness ?? 1),
    molarity: water ? 0 : molarity,
    channel,
    aroma: water ? 0 : aroma,
    acv: water ? 0 : acv,
    waterFraction: water ? 1 : max(0, 1 - 0.00062 * solute),
    pure: water,
    aqueous: water ? 1 : 0,
  }
}
export class Habitat extends World {
  constructor(cfg = {}) {
    super(cfg.seed ?? 495, 'solo')
    this.cfg = cfg
    this.flies = []
    this.serial = 0
    this.food = structuredClone(cfg.food ?? [target(0, 0, { water: true })])
    this.boxes = structuredClone(cfg.boxes ?? [])
    this.limits = cfg.limits ?? { x: 52, y: 32, z: 38 }
    this.cut = cfg.cut ?? {}
    this.dark = { ...this.cut, blind: true }
    this.ms = 0
    this.steps = 0
    this.maxError = 0
    this.errors = { liquid: 0, water: 0, energy: 0, protein: 0 }
    this.env = weather(ambient(cfg.env), 0)
    this.initialEnv = { ...this.env }
    this.baseStep = cfg.stepMs ?? 40
    this.history = []
    this.threat = null
    for (const f of cfg.flies ?? [{}]) this.spawn(f)
  }
  spawn({ x = -12, y = 0, yaw = 0, sex = 'M', energy = 0.58, water = 0.64, clock }) {
    const a = this.addFly(x, y, sex, yaw, energy)
    a.thermal = thermalBody(a, this.env.temperature)
    hydration(a.thermal, water)
    reserves(a)
    bindLife(this, a, { clock, arousal: this.cfg.arousal })
    a.mech = new Mechanics(this.cut)
    if (this.cfg.integrated) {
      a.thorax = new ThoraxTransfer()
      a.monitor = new Monitor()
    }
    a.mech.clearance = 0
    a.mech.foot = 1
    if (this.cfg.groom) {
      a.clean = new Cleaning()
      if (this.cfg.dust) a.clean.add(this.cfg.dust)
    }
    a.stimulus = sensors()
    if (this.cfg.integrated) a.stimulus.sweepFeedback = this.cfg.sweepFeedback ?? 0.22
    a.odorHistory = new OdorHistory()
    if (this.cfg.fluctuation) a.brain.tonicNoise = new Fluctuation(this.cfg.seed ?? 495, a.id)
    if (this.cfg.osmotic) a.demand = new WaterDemand()
    if (this.cfg.memory) a.memory = new Forager()
    if (this.cfg.spatial) a.brain.searchMap = new LocalSearch()
    a.physical = { support: 1, travel: 0 }
    a.command = {}
    a.proboscis = 0
    a.probe = 0
    a.lateral = 0
    a.drive = {}
    a.oral = new OralFeedback()
    a.brain.environment = new EnvironmentCircuit()
    a.brain.environment.flight = new Initiation()
    if (this.cfg.history) a.brain.environment.flight.history = a.odorHistory
    if (this.cfg.modulation) {
      const init = a.brain.environment.flight
      const block = ['PAM', 'OAMB', 'MBON'].find((key) => this.cut[key])
      init.maintenance = new FlightModulation(null, mod, { gain: this.cfg.modulation, block })
      init.maintenance.rates = init.oct
    }
    a.initial = { energy, water }
    a.stats = {
      foodNL: 0,
      waterNL: 0,
      firstWater: null,
      firstFood: null,
      lastFood: null,
      lastWater: null,
      waterMeals: [],
      foodMeals: [],
      flights: 0,
      contacts: 0,
      intakeBySource: this.food.map(() => 0),
      firstDraw: this.food.map(() => null),
      lastDraw: this.food.map(() => null),

      asleep: 0,
      awakenings: 0,
      wasAsleep: false,
    }
    a.intake = 0
    return a
  }
  stepUntil(maxMs) {
    let ms = min(this.cfg.restMs ?? 500, maxMs - this.ms)
    const live = this.flies
    for (const a of live)
      if (a.alive) {
        const b = a.brain,
          s = a.stimulus
        const quiet = a.sleep.wake === 0 && a.speed < 0.1 && a.z === 0 && a.body.stroke < 0.01 && !this.threat
        // If a resting animal has dry lips and a stationary proboscis,
        // foot contact alone should not require a 0.5 ms swallowing solve.
        // An active bolus and any possible new lip contact retain full rate.
        if (
          quiet &&
          this.cfg.restingContact &&
          !a.thorax?.active &&
          !a.intake &&
          !s.waterFoot &&
          !s.sweet &&
          !s.lipTouch[0] &&
          !s.lipTouch[1] &&
          s.bolus < 1e-7 &&
          Math.abs(a.proboscis - b.mouth.hinge) < 1e-6 &&
          this.t > 1 &&
          a.sleep.quiet > 5 &&
          !atLip(this, a)
        ) {
          ms = min(ms, 250)
          continue
        }
        if (!quiet) ms = min(ms, this.baseStep)
        if (
          (a.thorax &&
            (a.thorax.active ||
              a.mech.tip ||
              a.mech.clearance > 0 ||
              b.wings.tonic > 0.022 ||
              this.food.some((f) => f.amount > 0 && (f.x - a.x) ** 2 + (f.y - a.y) ** 2 < (f.r + 2) ** 2))) ||
          (a.clean && (a.clean.reach > 0.001 || a.clean.drive > 0.28)) ||
          s.waterFoot ||
          s.sweet ||
          s.lipTouch[0] ||
          s.lipTouch[1] ||
          s.tarsal[0] ||
          s.tarsal[1] ||
          s.bolus > 1e-7 ||
          b.mn > 1e-7 ||
          b.gustatory > 1e-7 ||
          a.z > 0.1 ||
          a.body.stroke > 0.1 ||
          b.environment.flight.evidence > 0.4 ||
          this.threat
        )
          ms = min(ms, 10)
      }
    if (live.length > 1) ms = prepareContacts(this, ms)
    if (ms <= 0 || ms % 10 !== 0) throw RangeError('integration requires a positive multiple of 10 ms')
    const env = this.env
    const dt = ms * 0.001
    this.steps++
    this.ms += ms
    this.t = this.ms * 0.001
    if (this.threat && this.t - this.threat.start > 0.36) this.threat = null
    for (const a of live)
      if (a.alive) {
        heat(a, env, this.cut, dt, this.cfg.localVapour ? this.food : null)
        guard(this, a, dt)
        if (!a.alive) continue
        a.endocrine.secrete(a, this.cut, dt)
        const s = a.stimulus
        a.mouthSource = sense(this, a, env, dt)
        // A fixed horizontal grating covers the full height. Avoid
        // treating a tall chamber as a single edge at ground level.
        const pitch = this.cfg.stripes
        s.panorama = pitch
          ? verticalImage(0, a.panorama, (2 * Math.PI * a.z) / (14 * pitch))
          : verticalImage(a.mech.clearance, a.panorama)
        a.clean?.sense(s, this.cut, dt)
        a.demand?.step(s, a.h, dt, this.cut)
        rhythm(this, a, s, dt)
        if (a.thorax) {
          a.thermal.relativeDensity = env.rho / 1.28
          a.thorax.feedback(a, s, this.cut)
          collision(this, a, dt, this.cut)
        }
        const modulation = a.brain.environment.flight.maintenance
        if (modulation) modulation.seconds = dt
        command(a, s, dt, this.light === 0 ? this.dark : this.cut)
        a.clean?.step(a.brain, s, this.cut, dt)
        a.thorax?.activate(a, a.drive, dt, this.cut)
      }
    for (const a of live)
      if (a.alive) {
        const old = a.z
        a.mech.integrate(a, a.drive, env, this.limits, this.boxes, dt)
        if (a.thorax) {
          a.thorax.observe(this, a, dt)
          a.stats.flights = a.thorax.air.total
        } else if (old <= 1 && a.z > 1) a.stats.flights++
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
          const q = a.mouthSource
          if (q && a.stimulus.lipTouch[0] + a.stimulus.lipTouch[1] === 0) throw Error('dry transfer')
          const available = q?.amount
          ingest(a, q)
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
    if (live.length > 1) resolveContact(this, dt)
    for (const a of live) if (a.alive && a.monitor) a.monitor.observe(this, a, dt)
    this.check()
    return ms
  }
  check() {
    let liquid = 0,
      energy = 0,
      protein = 0,
      water = 0
    for (const f of this.food) {
      const amount = f.initial - f.amount - (f.removed ?? 0)
      if (amount < 0 || f.amount < 0) throw Error('invalid supply')
      liquid += amount * mealNL
      energy += amount * f.nutrition * 0.042
      protein += amount * f.protein
      water += amount * mealNL * f.waterFraction
    }
    for (const a of this.flies) {
      const d = a.thermal.fluid,
        q = a.digest,
        r = a.reserves
      liquid -= (q.volume + a.foodIntake) * mealNL
      water -=
        q.waterNL +
        d.gut +
        1000 * a.thermal.waterCapacity * (a.thermal.water - a.initial.water) +
        d.evaporated +
        d.overflow
      energy -=
        q.nutrient * 0.042 + q.stored + a.e + d.spentEnergy + d.unstoredEnergy + r.eggs - a.initial.energy
      protein -= q.protein + r.proteinGut + r.amino
      this.maxError = max(
        this.maxError,
        abs(r.sugar + r.glycogen + r.lipid - a.e),
        abs(d.spentEnergy - r.basal - r.walking - r.stroke),
      )
      if (
        !Number.isFinite(
          a.x + a.y + a.z + a.yaw + a.e + a.thermal.water + a.thermal.thorax + a.body.stroke + a.brain.mn,
        )
      )
        throw Error('non-finite state at ' + this.t)
    }
    const er = this.errors
    er.liquid = max(er.liquid, abs(liquid))
    er.water = max(er.water, abs(water))
    er.energy = max(er.energy, abs(energy))
    er.protein = max(er.protein, abs(protein))
    this.maxError = max(this.maxError, abs(liquid), abs(water), abs(energy), abs(protein))
    if (!(this.maxError < 1e-5))
      throw Error('budget error ' + [this.t, liquid, water, energy, protein, this.maxError])
  }
  run(seconds) {
    const end = this.ms + Math.round(seconds * 1000)
    while (this.ms < end && this.flies.some((a) => a.alive)) this.stepUntil(end)
  }
}
