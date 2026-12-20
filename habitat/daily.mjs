// External forcings are functions of simulation time, never of intake,
// location or behavior. Coordinates are in millimetres and times in seconds.
import { daytime } from '../physiology/sleep.mjs'
import { Habitat, target } from './world.mjs'
import { weather, ambient } from '../observe/world/weather.mjs'
const { cos, sin, max, min, PI, hypot } = Math
export const H = 3600,
  D = 24 * H
export function culture(seed, control = 'normal', layout = 0) {
  const water = control !== 'noWater',
    food = control !== 'noFood',
    caloric = control !== 'sweetOnly'
  const servings = [
    target(-15, 12, { acv: 1, units: food ? 2.2 : 0, molarity: 1, caloric }),
    target(25, -11, { acv: 1, units: food ? 15 : 0, protein: 0.7, channel: 1, molarity: 0.7, caloric }),
    target(3, 15, { water: true, units: water ? 20 : 0 }),
  ]
  return {
    seed,
    control,
    layout,
    env: { temperature: 24, humidity: 42 },
    food: servings,
    boxes: [{ left: 4, right: 6, bottom: -21, top: 1, height: 9 }],
    flies: [{ energy: 0.68, water: 0.74, x: -12, y: 0 }],
    events: [
      { at: 2 * H, type: 'shadow', x: 0, y: 5 },
      { at: 9 * H, type: 'move', index: 2, x: 34, y: 18 },
      { at: 14 * H, type: 'remove', index: 0 },
      { at: 26 * H, type: 'move', index: 1, x: -27, y: -10 },
      { at: 33 * H, type: 'shadow', x: 13, y: 5 },
      { at: 39 * H, type: 'move', index: 2, x: -25, y: 15 },
    ],
  }
}
export function forcing(cfg, time) {
  const c = cos(2 * PI * (time / D - 14 / 24))
  const t = cfg.env.temperature + 2 + 2.3 * c
  const humidity = cfg.env.humidity - 4 - 9 * c
  return weather(
    ambient({
      ...cfg.env,
      temperature: t,
      humidity,
      gradient: 2.5,
      windX: 1.4 * sin(time / 981),
      windY: 0.9 * cos(time / 813),
    }),
    time,
  )
}
export function environment(w, until) {
  const events = w.cfg.events ?? []
  w.nextEvent ??= 0
  while (w.nextEvent < events.length && w.ms >= events[w.nextEvent].at * 1000) {
    const e = events[w.nextEvent++],
      f = w.food[e.index]
    if (e.type === 'move') {
      f.x = e.x
      f.y = e.y
    } else if (e.type === 'remove') {
      f.removed = f.amount
      f.amount = 0
    } else if (e.type === 'dust') {
      for (const a of w.flies) a.clean?.add(e.load)
    } else if (e.type === 'vibration') w.shakeUntil = w.t + e.duration
    else if (e.type === 'shadow') w.loom(e.x, e.y)
    else throw Error('unknown perturbation')
  }
  const next = events[w.nextEvent]?.at ?? Infinity
  if (w.weatherTick !== Math.floor(w.ms / 1000)) {
    w.weatherTick = Math.floor(w.ms / 1000)
    w.env = forcing(w.cfg, w.weatherTick)
    if (w.cfg.blackout) w.light = daytime(w.weatherTick)
  }
  return min(until, next * 1000, (w.weatherTick + 1) * 1000)
}
export function sample(w) {
  return {
    second: w.t,
    light: w.light ?? daytime(w.t),
    temperature: w.env.temperature,
    humidity: w.env.humidity,
    stock: w.food.map((f) => f.amount),
    flies: w.flies.map((a) => ({
      x: a.x,
      y: a.y,
      z: a.z,
      e: a.e,
      w: a.thermal.water,
      ak: a.h.akh,
      i: a.h.insulin,
      mn: a.brain.mn,
      speed: a.speed,
      bodyTemp: a.thermal.thorax,
      bodyRH: a.thermal.humidity ?? w.env.humidity,
      events: a.brain.tonicNoise?.events,
      consumed: a.stats.foodNL,
      drank: a.stats.waterNL,
      dist: a.mech.travel,
      slept: a.stats.asleep,
      awake: a.sleep.wake,
      pressure: a.sleep.pressure,
      itp: a.h.itp,
      NPFR: a.demand?.value,
      crop: a.digest.crop,
      hunger: a.brain.hunger,
      thirst: a.stimulus.thirst,
      glucose: a.reserves.sugar,
      lipid: a.reserves.lipid,
      glycogen: a.reserves.glycogen,
      tension: a.drive.reverse,
      jam: a.monitor?.jammed,
      flights: a.stats.flights,
      air: a.mech.timeAir,
      collisions: a.mech.hits,
      motor: a.thorax
        ? {
            sustained: a.thorax.air.total,
            air: a.thorax.air.air * 0.01,
            landings: a.thorax.landed,
            legs: a.thorax.legsOut,
            slowing: a.thorax.decelerating,
            ceiling: a.thorax.ceilingHits,
            roofSeconds: a.thorax.roofSeconds,
            wallSeconds: a.thorax.wallSeconds,
            longest: a.thorax.maxDuration,
            spikes: a.thorax.spikes,
            repeat: a.thorax.repeat,
            resolved: a.thorax.resolved,
            impact: a.thorax.preImpact,
          }
        : null,
      alive: a.alive,
      capacity: a.vital.capacity,
    })),
  }
}
export function advance(w, untilSeconds, write) {
  const until = Math.round(untilSeconds * 1000)
  while (w.ms < until && w.flies.some((a) => a.alive)) {
    w.stepUntil(environment(w, until))
    if (w.ms % 300000 === 0) write?.(sample(w))
  }
}
export function summary(w) {
  return {
    ms: w.ms,
    steps: w.steps,
    interaction: w.interaction,
    maxError: w.maxError,
    errors: w.errors,
    stock: w.food,
    flies: w.flies.map((a) => ({
      ...a.stats,
      arousalPulses: a.arousal?.pulses,
      cleaning: a.clean
        ? {
            head: a.clean.head,
            back: a.clean.back.load,
            exposure: a.clean.deposited,
            removed: a.clean.contact,
          }
        : null,
      monitor: a.monitor,
      alive: a.alive,
      e: a.e,
      water: a.thermal.water,
      dist: a.mech.travel,
      timeAir: a.mech.timeAir,
      collisions: a.mech.hits,
      motor: a.thorax
        ? {
            sustained: a.thorax.air.total,
            air: a.thorax.air.air * 0.01,
            landings: a.thorax.landed,
            legs: a.thorax.legsOut,
            slowing: a.thorax.decelerating,
            ceiling: a.thorax.ceilingHits,
            roofSeconds: a.thorax.roofSeconds,
            wallSeconds: a.thorax.wallSeconds,
            longest: a.thorax.maxDuration,
            spikes: a.thorax.spikes,
            repeat: a.thorax.repeat,
            resolved: a.thorax.resolved,
            impact: a.thorax.preImpact,
          }
        : null,
      death: a.vital.cause,
      failedAt: a.vital.failedAt,
      budget: a.reserves,
      fluid: a.thermal.fluid,
      meals: a.stats.foodMeals.filter((x) => x.nL >= 1).length,
      drinks: a.stats.waterMeals.filter((x) => x.nL >= 1).length,
    })),
  }
}
