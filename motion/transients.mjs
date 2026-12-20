// Independent dynamical assay. A two-second direct activation should
// recruit a transient flightless retreat, followed by a reduced response.
import { Approach } from './circuit.mjs'
import { Panorama } from './retina.mjs'
import { VisualLegs } from './physiology.mjs'
import { mean } from '../motor/connect.mjs'
import { record } from './archive.mjs'
const { atan2, PI, max, min } = Math
const rows = []
const temporal = process.argv.includes('--highpass')
function response(scale, depression, direct, dim) {
  const opt = {
    edges: true,
    rapid: true,
    tripod: true,
    scale,
    ...(temporal ? { highpass: depression } : { depression }),
  }
  const a = new Approach(opt),
    v = new Panorama(),
    legs = new VisualLegs()
  legs.image = a
  let peak = 0,
    first = null,
    two = 0,
    late = 0,
    release = 0
  const s = { foot: 0.58, bristleL: 0, bristleR: 0 }
  for (let k = 0; k <= 250; k++) {
    if (direct) {
      a.approach.fill(k >= 25 && k < 225 ? 1 : 0)
      a.project(0.01, {})
    } else {
      const t = min(1, max(0, (k - 25) * 0.01)),
        size = (2 * atan2(0.16, 1.04 - t) * 180) / PI
      v.square(0, size, size)
      if (dim) for (let j = 0; j < v.dark.length; j++) v.dark[j] *= 0.15
      a.read(v, 0, 0.01, {})
    }
    legs.touchDrive(s, {})
    const q = mean(legs.rev)
    if (q >= 1 / 2.15) {
      first ??= k * 0.01
      release = k * 0.01
    }
    peak = max(peak, q)
    if (k === 224) two = q
    if (k === 250) late = q
  }
  return { peak, first, two, late, release }
}
for (const scale of [1, 1.5, 2, 3, 4])
  for (const depression of temporal
    ? [0, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 1]
    : [0, 3, 6, 12, 24, 48, 96]) {
    const direct = response(scale, depression, true, false),
      loom = response(scale, depression, false, false),
      dim = response(scale, depression, false, true)
    const adequate =
      direct.first != null &&
      direct.two < 1 / 2.15 &&
      loom.first !== null &&
      loom.first < 1.29 &&
      dim.first === null
    rows.push({ scale, depression, direct, loom, dim, adequate })
    console.log(
      scale,
      depression,
      +direct.peak.toFixed(3),
      +direct.two.toFixed(3),
      loom.first,
      dim.first,
      adequate,
    )
  }
await record(
  new URL('../results/life/motion-filter' + (temporal ? '-temporal' : '') + '.json', import.meta.url),
  JSON.stringify({ rows, ...(temporal ? { parameter: 'highpassSeconds' } : {}) }) + '\n',
)
