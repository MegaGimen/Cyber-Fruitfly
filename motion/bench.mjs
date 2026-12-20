// Fixed-velocity, fixed-contrast laboratory panoramas. Calibrate the
// response to expansion independently of free-body screen encounters.
import { Approach } from './circuit.mjs'
import { Panorama } from './retina.mjs'
import { VisualLegs } from './physiology.mjs'
import { mean } from '../motor/connect.mjs'
import { record } from './archive.mjs'
const { max, min, PI, atan2 } = Math
const rapid = process.argv.includes('--rapid')
const tripod = process.argv.includes('--tripod')
const modes = ['still', 'expanding', 'small', 'tall', 'dim', 'steadyFlight']
const options = [
  {},
  ...[0.5, 1, 1.5, 2, 3, 4, 6].map((scale) => ({
    edges: true,
    scale,
    ...(rapid ? { rapid: true } : {}),
    ...(tripod ? { tripod: true } : {}),
  })),
]
const rows = []
for (const o of options)
  for (const type of modes) {
    const v = new Panorama(),
      c = new Approach(o),
      legs = new VisualLegs()
    legs.image = c
    const s = { foot: type === 'steadyFlight' ? 0 : 0.58, bristleL: 0, bristleR: 0 }
    let peak = 0,
      retreat = 0,
      halt = 0,
      earliest = null,
      area = 0
    const series = []
    for (let k = 0; k < 200; k++) {
      const duration = min(1, max(0, (k - 25) * 0.01))
      const radius = (atan2(0.16, 1.04 - duration) * 180) / PI
      if (type === 'small') v.square(100 - duration * 60, 10, 10)
      else if (type === 'tall') v.square(100 - duration * 60, 10, 100)
      else if (type === 'still') v.square(0, 65, 85)
      else {
        v.square(0, radius * 2, radius * 2)
        if (type === 'dim') for (let j = 0; j < v.dark.length; j++) v.dark[j] *= 0.15
      }
      c.read(v, 0, 0.01, {})
      legs.touchDrive(s, {})
      const engage = mean(legs.rev)
      if (engage > 0.465) earliest ??= k * 0.01
      peak = max(peak, c.observation)
      retreat = max(retreat, engage)
      halt = max(halt, c.slowing)
      area += 0.01 * engage
      if (k % 4 === 0) series.push([k, mean(legs.mdn), engage, c.slowing].map((x) => +x.toFixed(5)))
    }
    console.log(
      o.scale ?? 'old',
      type,
      ...[peak, retreat, halt, earliest, area].map((x) => (x == null ? '-' : +x.toFixed(3))),
    )
    rows.push({ o, type, peak, retreat, halt, earliest, area, series })
  }
await record(
  new URL(
    '../results/life/motion-gain' + (rapid ? '-rapid' : '') + (tripod ? '-tripod' : '') + '.json',
    import.meta.url,
  ),
  JSON.stringify({ rows }) + '\n',
)
