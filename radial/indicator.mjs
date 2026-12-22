// Observers only. Estimate how a slow calcium indicator changes the curve
// seen in imaging. Never apply the filter to the descending projection.
import { Motion, anatomy, integrate } from './motion.mjs'
import { slide } from './stimulus.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/radial/indicator.json', import.meta.url)
const check = process.argv.includes('--check')
const modes = ['product', 'pairs', 'net']
const rows = check ? JSON.parse(readFileSync(dest)) : []
const onRight = Array.from(anatomy.leftTarget, (v, i) => (v ? -1 : i)).filter((i) => i >= 0)
function test(rv, kind) {
  const source = slide({ rv, kind })
  const m = new Motion()
  const tick = () => ({
    trace: new Float64Array(anatomy.map.length),
    peak: 0,
    total: 0,
    ca: 0,
    highest: 0,
    caWhen: null,
    rawWhen: null,
    pre: 0,
  })
  const observations = modes.map(tick)
  const gain = -Math.expm1(-0.01 / 0.36)
  let v0 = source.next(-1)
  for (let j = -200; j <= source.end + 200; j++) {
    m.step(j < 0 ? v0 : source.next(j))
    for (let k = 0; k < observations.length; k++) {
      const o = observations[k]
      integrate(o.trace, m.ex, m.inh, 1, modes[k])
      let a = 0
      for (const i of onRight) a += o.trace[i]
      a /= onRight.length
      o.ca += gain * (a - o.ca)
      if (j < 0) o.pre += o.ca / 200
      else {
        const at = (j - source.end) * 10
        if (o.ca - o.pre > o.highest) {
          o.highest = o.ca - o.pre
          o.caWhen = at
        }
        if (a > o.peak) {
          o.peak = a
          o.rawWhen = at
        }
        o.total += a * 0.01
      }
    }
  }
  return {
    rv,
    kind,
    ms: 360,
    readout: Object.fromEntries(observations.map(({ trace, ...o }, i) => [modes[i], o])),
  }
}
let index = 0
for (const kind of ['dark', 'bright', 'dim', 'recede'])
  for (const rv of [10, 40, 80, 160, 320]) {
    if (!check) rows.push(test(rv, kind))
    else if ([1, 2, 5, 11].includes(index)) assert.deepEqual(rows[index], test(rv, kind))
    const v = rows[index++].readout.product
    console.log(kind, rv, v.peak.toExponential(4), v.highest.toExponential(4), v.rawWhen, v.caWhen)
  }
assert.equal(rows.length, 20)
if (!check) writeFileSync(dest, JSON.stringify(rows, null, 2) + '\n')
