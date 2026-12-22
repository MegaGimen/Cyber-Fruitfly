// Same incident frames feed the voltage responses and motion branches.
// Fixed retinal input isolates relay effects from changes in body pose.
import { anatomy, Motion } from './motion.mjs'
import { Velocity, profiles, projection as mediate } from './velocity.mjs'
import { id, projection } from '../motor/connect.mjs'
import { locations, normal, apertureSigma } from './stimulus.mjs'
import units from './unit.json' with { type: 'json' }
import data from '../results/unified/radial/lc4.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const dest = new URL('../results/unified/radial/crossed.json', import.meta.url)
const audit = process.argv.includes('--check')
const rows = audit ? JSON.parse(readFileSync(dest)) : []
const gf = projection('loom>gf')
const vec = (n) => new Float64Array(n)
const tidy = (x) => +x.toFixed(9)
function measure({ input, duration, result }, hold = false) {
  const { rv, az, mode = 'dark', constant } = input
  const D = locations(az, 0, anatomy.rays)
  const D2 = locations(-az, 0, anatomy.rays)
  const end = duration + 1
  const x = vec(D.length)
  const m = new Motion(),
    l = new Velocity()
  const LC = vec(id.loom.length),
    T = vec(id.loom.length),
    both = vec(id.loom.length)
  const dL = vec(2),
    dT = vec(2)
  const tags = ['none', 'PVLP151', 'AMMCA1', 'PVLP122', 'DNp11Relay', 'noRelay', 'restore']
  const relays = tags.map((key) => ({ key, u: vec(2), prev: vec(2), peak: vec(2), time: vec(2) }))
  const high = vec(2),
    highT = vec(2),
    time = vec(2)
  const ref = vec(2),
    perCell = vec(id.loom.length)
  let total = 0,
    largest = 0
  for (let j = 0; j * 0.01 < end; j++) {
    const t = j * 0.01
    const th = constant
      ? Math.min(31.5, 5 + constant * 0.5 * t)
      : (Math.atan2(0.001 * rv, (0.001 * rv) / Math.tan((31.5 * Math.PI) / 180) + Math.max(0, duration - t)) *
          180) /
        Math.PI
    const a = mode === 'static' ? 5 : mode === 'blank' ? 0 : mode === 'recede' ? 36.5 - th : th
    for (let i = 0; i < D.length; i++) {
      const r = mode === 'dual' ? Math.min(D[i], D2[i]) : D[i]
      x[i] =
        anatomy.rays[3 * i] < 0
          ? 0
          : mode === 'dim'
            ? -((a / 31.5) ** 2)
            : (mode === 'bright' ? 1 : -1) *
              (normal((a - r) / apertureSigma) - normal((-a - r) / apertureSigma))
    }
    if (hold && j === 0) {
      l.prime(x)
      m.prime(x)
    }
    l.step(x)
    m.step(x)
    let n = 0,
      mean = 0
    for (const p of profiles)
      for (let k = 0; k < p.loc.length; k++) {
        const loc = p.loc[k],
          v = l.raw[n++]
        perCell[loc] = v
        largest = Math.max(largest, v)
        mean += v
      }
    total = Math.max(total, mean / n)
    gf(perCell, ref.fill(0))
    for (let k = 0; k < 2; k++) high[k] = Math.max(high[k], ref[k])
    l.project(LC)
    for (let i = 0; i < anatomy.map.length; i++) T[anatomy.map[i]] = Math.min(1, m.out[i] / units.peak)
    for (let i = 0; i < LC.length; i++) both[i] = LC[i] + T[i]
    gf(LC, dL.fill(0))
    gf(T, dT.fill(0))
    for (let k = 0; k < 2; k++) {
      if (dT[k] > highT[k]) {
        highT[k] = dT[k]
        time[k] = j * 10
      }
    }
    for (const r of relays) {
      mediate(both, r.u, { [r.key]: true })
      for (let k = 0; k < 2; k++) {
        const received = dT[k] + dL[k] + r.prev[k]
        if (received > r.peak[k]) {
          r.peak[k] = received
          r.time[k] = j * 10
        }
        r.prev[k] = r.u[k]
      }
    }
  }
  assert.deepEqual(relays[0].peak, relays.at(-1).peak)
  let delta = null
  if (!hold) {
    delta = Math.max(
      Math.abs(largest - result.both.maximum),
      Math.abs(total - result.both.mean),
      ...high.map((v, i) => Math.abs(v - result.both.gf[i])),
    )
    assert.ok(
      delta < 1e-5,
      JSON.stringify([input, delta, largest, result.both.maximum, [...high], result.both.gf]),
    )
  }
  return {
    input,
    hold,
    delta,
    maximum: tidy(largest),
    lc4: Array.from(high, tidy),
    lplc: Array.from(highT, tidy),
    when: Array.from(time),
    relay: Object.fromEntries(
      relays.map((z) => [z.key, { peak: Array.from(z.peak, tidy), ms: Array.from(z.time) }]),
    ),
  }
}
const plan = data.flatMap((d) =>
  d.input.mode === 'recede' || d.input.mode === 'dark' || d.input.mode === 'static'
    ? [
        [d, false],
        [d, true],
      ]
    : [[d, false]],
)
for (const [j, p] of plan.entries()) {
  if (!audit) rows.push(measure(...p))
  else if ([0, 1, 2, 4, 7, 10, 15, 28, 46, 50].includes(j)) assert.deepEqual(measure(...p), rows[j])
  const r = rows[j]
  console.log(
    j,
    r.input.mode ?? 'speed',
    r.hold,
    r.input.rv,
    r.input.az,
    r.relay.noRelay.peak,
    r.relay.none.peak,
    r.relay.PVLP151.peak,
    r.relay.none.ms,
  )
}
assert.equal(rows.length, plan.length)
if (!audit) writeFileSync(dest, JSON.stringify(rows) + '\n')
