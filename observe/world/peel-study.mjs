// External horizon and gravity rotate relative to the substrate. Coordinates
// remain plane-fixed. Compare against the earlier plane-fixed sky, measuring
// force both along the normal and along the physical vertical.
import { createPhysical, loadRuntime } from './node.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import { supportThreshold } from './flights.mjs'
const { cos, sin, hypot, PI, max, min } = Math
const base = new URL('../../results/life/', import.meta.url)
const { selected } = JSON.parse(await readFile(new URL('incline.json', base)))
const dev = process.argv.includes('--dev'),
  large = process.argv.includes('--large')
const seeds = dev ? [28407, 506] : [63883, 56919, 90181, 44357]
const rt = await loadRuntime(false)
const rows = []
function trial(seed, angle, condition) {
  const r = {
    seed,
    angle,
    condition,
    series: [],
    air: 0,
    free: 0,
    preload: 0,
    vertical: 0,
    normal: 0,
    peak: 0,
    grounded: null,
    peel: null,
    cleared: null,
    confirmed: null,
    edge: null,
    rotated: null,
  }
  const w = createPhysical(rt, 4, seed, {
    tdt: true,
    frontAdapt: true,
    pulvilli: selected,
    initialEnergy: 0.55,
    habitat: large ? 'bands' : 'room',
  })
  try {
    const a = w.flies[0],
      p = a.physical,
      sk = w.rig.solver
    let ticks = 0,
      imp = 0,
      con = 0,
      alt = 0
    for (let k = 1; k <= (dev ? 110 : 170); k++) {
      const g = ((angle * PI) / 180) * min(1, max(0, (k - 10) / 25))
      sk.opt.gravity.set([-981 * sin(g), 0, -981 * cos(g)])
      if (condition === 'horizon') w.rig.sky = [sin(g), 0, cos(g)]
      w.step()
      const attached = p.pads.filter((x) => x > 0.5).length
      const lift = p.airForce[0] * sin(g) + p.airForce[2] * cos(g)
      const align = sk.flies[0].d.xmat[rt.G.bodyID * 9 + 2] * sin(g) + p.up * cos(g)
      if (k >= 35) {
        if (attached >= 3 && p.up > 0.65) {
          r.preload++
          r.grounded ??= k
        }
        if (p.rim) r.edge ??= k
        if (r.preload >= 15 && attached === 0 && p.thZ > 1.9 && !p.support) {
          r.peel ??= k
          ticks++
          imp += lift
          con += p.airForce[2]
          r.free = max(r.free, ticks)
          if (ticks >= 5) r.cleared ??= k
          if (ticks >= 5 && a.body.stroke > 0.25 && !r.edge) {
            r.vertical = max(r.vertical, imp / ticks)
            r.normal = max(r.normal, con / ticks)
            if (imp / ticks >= supportThreshold && p.thZ >= 2.07) r.confirmed ??= k
          }
          if (align > 0.75) r.rotated ??= k
        } else ticks = imp = con = 0
        r.air += +p.airborne
        r.peak = max(r.peak, p.thZ)
      }
      r.series.push(
        [
          k,
          a.x,
          a.y,
          p.thZ,
          p.up,
          align,
          attached,
          a.body.stroke,
          lift,
          p.airForce[2],
          +p.support,
          p.rim,
          p.pitch,
          a.speed,
        ].map((v) => +v.toFixed(5)),
      )
    }
    r.normalBouts = p.flights.total
    console.log(
      seed,
      angle,
      condition,
      r.preload,
      r.peel,
      r.cleared,
      r.edge,
      r.confirmed,
      r.rotated,
      r.normalBouts,
      +r.normal.toFixed(2),
      +r.vertical.toFixed(2),
    )
    rows.push(r)
  } finally {
    w.rig.dispose()
  }
}
for (const seed of seeds) {
  for (const tilt of dev || large ? [90] : [35, 90])
    for (const arm of ['fixed', 'horizon']) trial(seed, tilt, arm)
  await writeFile(
    new URL('peel' + (large ? '-large' : '') + (dev ? '-dev' : '') + '.json', base),
    JSON.stringify({ seeds, selected, rows }) + '\n',
  )
}
