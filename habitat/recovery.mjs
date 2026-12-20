import { writeFile } from 'node:fs/promises'
import { Habitat } from './world.mjs'
import { integrate } from './facility.mjs'
const { hypot, atan2, PI, min, max, abs } = Math
const revised = process.argv.includes('--revision')
const seeds = revised ? [36215, 96012] : [46180, 72753],
  dev = process.argv.includes('--dev')
const rows = []
function trial(seed, scene, delta, arm) {
  const pocket = scene >= 4
  const sx = scene % 2 ? -1 : 1,
    sy = scene % 4 >= 2 ? -1 : 1
  const x = pocket ? sx * 5.8 : sx * 51.1,
    y = pocket ? 0 : sy * 31.1
  const barriers = [
    { left: -9, right: 9, top: 6, bottom: 4, height: 39.9 },
    { left: -9, right: 9, top: -4, bottom: -6, height: 39.9 },
    { left: sx > 0 ? 7 : -9, right: sx > 0 ? 9 : -7, top: 4, bottom: -4, height: 39.9 },
  ]
  const cfg = integrate({
    seed,
    food: [],
    boxes: pocket ? barriers : [],
    cut: { [arm]: true },
    flies: [{ energy: 0.58, water: 0.88, x, y, yaw: atan2(pocket ? 0 : sy, sx) + delta }],
  })
  const w = new Habitat(cfg),
    a = w.flies[0]
  const r = {
    seed,
    scene,
    delta,
    arm,
    x,
    y,
    exit: null,
    reverse: 0,
    push: 0,
    contacts: 0,
    along: 0,
    maxSpeed: 0,
    series: [],
  }
  let i = 0,
    clock = 0
  while (w.t < 30) {
    const old = [a.x, a.y]
    const dt = w.stepUntil(30000) * 0.001
    const m = a.mech,
      t = a.thorax
    const away = pocket
      ? a.x * sx < -9.86 && abs(a.y) < 4
      : hypot(a.x - x, a.y - y) > 8 && a.x * sx < 50 && a.y * sy < 30
    const backward = a.stimulus.forward < -0.5 && a.stimulus.foot > 0.5
    if (away) r.exit ??= w.t
    if (backward) r.reverse += dt
    if (m.strike) r.push += dt
    if (m.tip) r.contacts += dt
    r.maxSpeed = max(r.maxSpeed, a.speed)
    if (m.strike && m.foot > 0.5) r.along += hypot(a.x - old[0], a.y - old[1])
    if (w.t >= clock) {
      clock += 0.2
      r.series.push(
        [
          w.t,
          a.x,
          a.y,
          a.z,
          a.speed,
          m.tip,
          a.drive.reverse,
          a.stimulus.forward,
          a.stimulus.foot,
          t.air.total,
        ].map((x) => +x.toFixed(4)),
      )
    }
    i++
  }
  const m = a.monitor
  Object.assign(r, {
    maxHold: m.maxHold,
    jam: m.jammed,
    still: m.still,
    steps: i,
    error: w.maxError,
    episodes: a.thorax.air.total,
    repeat: a.thorax.repeat,
    cost: a.thermal.fluid.spentEnergy,
  })
  return r
}
for (const arm of ['intact', 'flight', 'uniformTouch']) {
  for (const seed of dev ? [452] : seeds) {
    const list = []
    for (let scene = 0; scene < 6; scene++)
      for (const dir of [1, -1]) list.push(trial(seed, scene, dir * 0.28, arm))
    rows.push(...list)
    console.log(
      arm,
      seed,
      list.map((x) => x.exit?.toFixed(1) ?? 'x').join(','),
      list.filter((x) => x.reverse > 0).length,
      max(...list.map((x) => x.jam)),
    )
  }
}
await writeFile(
  new URL(
    '../results/habitat/corners' + (revised ? '-profile' : '') + (dev ? '-dev' : '') + '.json',
    import.meta.url,
  ),
  JSON.stringify({ rows }) + '\n',
)
