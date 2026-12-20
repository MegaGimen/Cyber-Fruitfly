// Never reuse an action from a recording. Air, walls, cut inputs and
// initial conditions stay fixed in each paired comparison.
import { writeFile } from 'node:fs/promises'
import { Habitat } from './world.mjs'
import { weather, ambient } from '../observe/world/weather.mjs'
import { integrate } from './facility.mjs'
const dev = process.argv.includes('--dev'),
  temp = process.argv.includes('--temperature')
const extended = process.argv.includes('--hall')
const variant = process.argv.includes('--revision')
const label = (extended ? 'hall' : 'room') + (variant ? '-profile' : '')
const seeds = dev
  ? [40000, 40173, 40346]
  : variant
    ? [331177, 621732, 913181, 476773, 680642, 701749]
    : [168283, 213384, 300217, 178505, 901810, 740399]
const rows = []
const duration = 75
const cuts = dev
  ? ['intact']
  : extended
    ? ['intact', 'PAM', 'landing', 'flowLift', 'DNa10', 'airFeedback']
    : ['intact', 'flight']
const conditions = temp ? [23.7, 26, 28.3] : [25]
function flight(seed, wind, cut, temperature) {
  const env = ambient({ windX: wind ? -6 : 0, gust: wind ? 12 : 0, temperature })
  const cfg = integrate({
    seed,
    food: [],
    limits: extended ? { x: 180, y: 180, z: 360 } : undefined,
    env,
    cut: { [cut]: true },
    flies: [{ x: -12, y: 0, energy: 0.49, water: 0.94 }],
  })
  const w = new Habitat(cfg)
  const a = w.flies[0],
    b = a.brain,
    t = a.thorax,
    m = a.mech
  let peak = 0,
    top = 0,
    touch = 0,
    low = 0,
    serial = 0,
    frame = 0,
    clock = 0
  const trace = []
  while (w.ms < duration * 1000) {
    w.env = weather(env, w.t)
    const dt = w.stepUntil(duration * 1000) * 0.001
    if (a.z >= w.limits.z - 1e-4) top += dt
    touch += dt * m.strike
    if (t.activeFlight && m.clearance > 0) low = Math.max(low, t.activeFlight.peakDown)
    if (t.air.total !== serial) serial = t.air.total
    if (w.t >= clock) {
      clock += 0.1
      trace.push(
        [
          w.t,
          a.x,
          a.y,
          a.z,
          a.vz,
          a.body.stroke,
          m.wingForce,
          b.wings.tonic,
          t.flex,
          t.air.total,
          a.physical.support,
          a.speed,
          b.wings.arrest,
          t.air.airborne ? 1 : 0,
          a.thermal.thorax,
          m.strike,
          b.wings.vertical[0],
        ].map((x) => +x.toFixed(4)),
      )
    }
    peak = Math.max(peak, m.wingForce)
    frame++
  }
  const windows = [0, 1, 2].map((k) => t.air.starts.filter((x) => x > k * 2500 && x <= (k + 1) * 2500).length)
  const res = {
    seed,
    wind,
    cut,
    temperature,
    steps: frame,
    windows,
    flights: t.air.total,
    repeat: t.repeat,
    air: t.air.air * 0.01,
    longest: t.maxDuration,
    landed: t.landed,
    legs: t.legsOut,
    resolved: t.resolved,
    slowing: t.decelerating,
    ceiling: top,
    rim: touch,
    hitMs: t.ceilingHits,
    peak,
    airImpulse: a.monitor.airPower,
    low,
    altitude: t.altitude,
    wall: m.hits,
    maxImpact: t.preImpact,
    spikes: t.spikes,
    maxError: w.maxError,
    events: t.events,
    trace,
  }
  rows.push(res)
  const longest = t.events.reduce((x, y) => Math.max(x, y.clear), 0)
  console.log(
    label,
    seed,
    wind,
    cut,
    temperature,
    windows.join('/'),
    ...[res.air, longest, t.landed, t.legsOut, t.resolved, t.repeat, top, t.altitude, t.preImpact].map(
      (x) => +x.toFixed(2),
    ),
  )
}
for (const seed of seeds) {
  for (const wind of temp ? [0] : [0, 1])
    for (const cut of cuts) for (const temperature of conditions) flight(seed, wind, cut, temperature)
  await writeFile(
    new URL(
      '../results/habitat/' + label + (temp ? '-temperature' : '') + (dev ? '-dev' : '') + '.json',
      import.meta.url,
    ),
    JSON.stringify({ seeds, cuts, conditions, duration, rows }) + '\n',
  )
}
