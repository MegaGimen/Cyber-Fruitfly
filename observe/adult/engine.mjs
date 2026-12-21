// Browser access to one registered life, with bounded read-only history.
// Never pass animation time or a renderer deadline to the numerical solver.
import registry from '../../results/cohort/frozen.json' with { type: 'json' }
import { rooms, spanning, living, paired } from './pressure.mjs'
import { flights, chamber, illuminate } from './lighting.mjs'
import { Habitat } from '../../habitat/world.mjs'
import { environment, summary, H } from '../../habitat/daily.mjs'
import { grade } from '../../habitat/grades.mjs'
import { mealNL } from '../../endocrine/hydration.mjs'
import { daytime } from '../../physiology/sleep.mjs'
import { mean, clip } from '../../motor/connect.mjs'
export const length = 1201
export const fate = registry.revision
const { max, min, PI } = Math
export const configurations = registry.cases.map(({ id, cfg }) => ({
  id,
  layout: cfg.layout,
  control: cfg.control,
  seed: cfg.seed,
  flies: cfg.flies.length,
  boxes: cfg.boxes,
  events: cfg.events,
}))
const count = (x) => x.reduce((n, y) => n + Number(y.nL >= 1), 0)
function animal(a, previous) {
  const b = a.brain,
    s = a.stimulus,
    p = a.body,
    u = a.drive,
    w = a.thermal,
    f = a.stats,
    m = a.mech
  const leg = new Float32Array(32)
  // The long-life preparation resolves cycle-averaged forces, not
  // individual joints. The skin shows the observed phase and drive.
  const step = clip(u.gait ?? 0)
  for (let i = 0; i < 6; i++) {
    const side = i & 1 ? -1 : 1
    leg[i] = m.swing + ([1, 2, 5].includes(i) ? PI : 0)
    leg[i + 6] = step
    leg[i + 12] = clip(1 - 0.48 * side * ((u.left ?? 0) - (u.right ?? 0)), 0.45, 1.4)
    leg[i + 18] = a.thorax.flex
    leg[i + 26] = clip(3 * (u.reverse ?? 0))
  }
  const pose = {
    x: a.x,
    y: a.y,
    z: a.z,
    sex: a.sex,
    yaw: a.yaw,
    turn: a.turn ?? 0,
    alive: a.alive,
    leg,
    wingL: p.left,
    wingR: p.right,
    beat: p.beats,
    pitch: p.pitch,
    jump: m.tension,
    hinge: a.proboscis,
    pump: b.mouth.pump,
    gulp: b.feeding.swallow,
    bolus: b.feeding.fill,
    groom: b.grooming,
    song: 0,
  }
  const water = f.waterNL,
    food = f.foodNL
  const taken = f.intakeBySource.reduce((x, y) => x + y, 0)
  const body = [
    a.e,
    w.water,
    a.h.insulin,
    a.h.akh,
    a.h.tyramine,
    a.h.itp,
    a.h.dh31,
    a.digest.crop,
    a.sleep.pressure,
    a.vital.capacity,
  ]
  const nerves = [
    b.hunger,
    s.thirst ?? 0,
    a.demand?.value ?? 0,
    a.sleep.wake,
    s.waterFoot ?? 0,
    s.sweet ?? 0,
    max(...s.lipTouch),
    b.mn,
    b.mouth.hinge,
    b.mouth.pump,
    b.feeding.swallow,
    u.left ?? 0,
    u.right ?? 0,
    mean(b.legs.mdn),
    b.wings.tonic,
    b.alarm,
    mean(b.wings.vertical),
    mean(b.wings.land),
    b.wings.unloaded,
    b.environment.flight.oa,
  ]
  return {
    pose,
    body,
    nerves,
    food,
    water,
    taken,
    draw: taken - (previous?.taken ?? 0),
    sipFood: food - (previous?.food ?? 0),
    sipWater: water - (previous?.water ?? 0),
    fluidIn: w.fluid.swallowed,
    mouthNL: a.digest.volume * mealNL,
    source: [...f.intakeBySource],
    meals: count(f.foodMeals),
    drinks: count(f.waterMeals),
    contacts: f.contacts,
    speed: a.speed,
    flights: f.flights,
    repeat: a.thorax.repeat,
    air: m.timeAir,
    wingHz: p.frequency,
    flight: {
      vz: a.vz,
      airborne: a.thorax.air.airborne,
      foot: m.foot,
      extension: a.thorax.flex,
      force: m.wingForce,
      ground: m.floorField
        ? {
            support: m.floorField.bodyForce,
            induced: m.floorField.wake,
            maximum: m.floorField.maxExtra,
          }
        : null,
      contacts: a.thorax.landed,
      slowed: a.thorax.decelerating,
      both: a.thorax.resolved,
      legs: a.thorax.legsOut,
      ceilingSteps: a.thorax.ceilingHits,
      stance: !!a.physical.support,
      tm9: s.dim ?? null,
      wind: s.windSense ? [...s.windSense.deflection] : null,
    },
    active: a.thorax.air.airborne,
    spikes: a.thorax.spikes,
    stopped: m.strike ?? 0,
    collisions: m.hits,
    temperature: w.thorax,
    humidity: w.humidity ?? null,
    spent: w.fluid.spentEnergy * 4.1,
    asleep: f.asleep,
    wakes: f.awakenings,
    reason: a.vital.cause ?? null,
  }
}
function capture(w, previous, done, short = false) {
  const frame = {
    ms: w.ms,
    dt: w.ms - (previous?.ms ?? 0),
    tick: w.steps,
    light: w.light ?? daytime(w.t),
    temperature: w.env.temperature,
    humidity: w.env.humidity,
    rho: w.env.rho,
    wind: [w.env.windX, w.env.windY],
    events: w.nextEvent ?? 0,
    shadow: !!w.threat,
    error: w.maxError,
    food: w.food.map((f) => ({
      x: f.x,
      y: f.y,
      r: f.r,
      stock: f.amount * mealNL,
      initial: f.initial * mealNL,
      pure: f.pure,
    })),
    flies: w.flies.map((a, i) => animal(a, previous?.flies[i])),
    done,
  }
  if (done && !short) frame.grades = grade(summary(w))
  return frame
}
export class AdultRecord {
  constructor(id) {
    this.trial = flights.find((r) => r.id === id) ?? rooms.find((r) => r.id === id)
    const supplementary = spanning.find((r) => r.id === id) ?? paired.find((r) => r.id === id)
    const item = this.trial ?? supplementary ?? registry.cases.find((r) => r.id === id)
    if (!item) throw RangeError('没有登记该场景')
    this.id = id
    this.w = this.trial
      ? chamber(item)
      : supplementary
        ? living(item)
        : new Habitat(structuredClone(item.cfg))
    this.cfg = this.w.cfg
    this.horizon = this.trial ? item.condition.seconds * 1000 : item.hours * H * 1000
    this.current = this.end = 0
    this.frames = new Array(length)
    this.frames[0] = capture(this.w, null, false)
  }
  get first() {
    return max(0, this.end - length + 1)
  }
  get live() {
    return this.frames[this.end % length]
  }
  get view() {
    return this.frames[this.current % length]
  }
  seek(tick) {
    this.current = min(this.end, max(this.first, Number.isFinite(tick) ? Math.trunc(tick) : this.end))
  }
  read() {
    return { id: this.id, frame: this.view, first: this.first, end: this.end }
  }
  advance() {
    if (this.current < this.end) {
      this.current++
      return true
    }
    const prev = this.live,
      w = this.w
    if (prev.done) return false
    const next = min(this.horizon, (Math.floor(w.ms / (H * 1000)) + 1) * H * 1000)
    w.stepUntil(this.trial ? illuminate(w, this.trial.condition) : environment(w, next))
    const done = w.ms >= this.horizon || !w.flies.some((a) => a.alive)
    this.current = ++this.end
    const f = capture(w, prev, done, !!this.trial)
    if (!(f.dt > 0 && f.dt <= 500 && f.tick === this.end)) throw Error('积分步与读数不同步')
    this.frames[this.end % length] = f
    return true
  }
}
