// Visual stimulation calibrates the inputs only. Voluntary motion,
// collisions and feeding are tested independently in screen_trials.mjs.
import { Panorama } from './retina.mjs'
import { Approach } from './circuit.mjs'
import { record } from './archive.mjs'
import { mean } from '../motor/connect.mjs'
const { min, max, abs } = Math
const initialSurround = process.argv.includes('--early')
export function stimulate(from, to, width, height, cut = {}) {
  const a = new Approach({ initialSurround }),
    view = new Panorama()
  const sample = {}
  for (let k = -20; k <= 100; k++) {
    const u = clip(k / 100)
    view.square(from + (to - from) * u, width > 0 ? width : 6 + 80 * u, height)
    a.read(view, 0, 0.01, cut)
    if (k <= 0) continue
    for (const [key, value] of Object.entries({
      LPLC1: mean(a.integrator),
      PLP219: mean(a.slow),
      LC16: mean(a.approach),
      MDN: a.observation,
      candidate: a.mapped,
      net: a.parallel,
      halt: a.slowing,
    })) {
      const q = (sample[key] ??= { mean: 0, max: 0 })
      q.mean += 0.01 * value
      q.max = max(q.max, value)
    }
  }
  return { from, to, width, height, cut, sample }
}
function clip(k) {
  return min(1, max(k, 0))
}
const rows = []
for (const side of [-1, 1])
  for (const [a, b] of [
    [100, 40],
    [40, 100],
    [1, 61],
    [61, 1],
  ]) {
    for (const h of [4, 10, 20, 40, 100])
      for (const c of ['normal', 'T4T5', 'LPLC1', 'PLP219', 'parallelStop', 'haltIN']) {
        const r = stimulate(a * side, b * side, 10, h, { [c]: true })
        rows.push(r)
        if (c === 'normal' && a > 10 && b > 10)
          console.log(
            side,
            a,
            b,
            h,
            ...['LPLC1', 'PLP219', 'candidate', 'net', 'halt', 'MDN'].map(
              (n) => +r.sample[n].mean.toFixed(4),
            ),
          )
      }
  }
for (const c of ['normal', 'LC16', 'visualRelay', 'MDN']) {
  const r = stimulate(0, 0, 0, 46, { [c]: true })
  rows.push(r)
  console.log(c, r.sample.MDN)
}
await record(
  new URL('../results/life/motion-optics' + (initialSurround ? '-early' : '') + '.json', import.meta.url),
  JSON.stringify({ rows }) + '\n',
)
