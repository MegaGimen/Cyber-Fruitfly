// Reproduce a single time interval exactly. Accept only a local checkpoint
// written by this run. With no snapshot this starts at release and verifies
// the entire prefix against the public samples.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { environment, sample } from '../habitat/daily.mjs'
import { preparation } from './install.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
import { manifest } from './trial.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
const id = '1-01-normal',
  folder = new URL('../results/survival3/', import.meta.url).pathname
const ref = JSON.parse(readFileSync(folder + id + '.json'))
const meta = await manifest()
const q = meta.cases.find((v) => v.id === id)
const signature = createHash('sha256')
  .update(JSON.stringify([meta.revision, q]))
  .digest('hex')
assert.equal(ref.signature, signature)
assert.deepEqual(ref.grade[0].errors, ['waterSessions'])
const make = () => ({ w: preparation(q.cfg), book: [{ events: [], exposure: [0, 0] }], trace: [] })
const copy = process.env.CYBER_LOCAL_HOUR24
const { w } = copy ? restoreTree(readFileSync(copy), make, signature) : make()
const H = 3600000,
  start = 24 * H,
  end = 26.5 * H
if (copy) assert.equal(w.ms, start)
const a = w.flies[0],
  target = w.food[2]
assert.ok(target.pure)
const check = () => assert.deepEqual(JSON.parse(JSON.stringify(sample(w))), ref.trace[w.ms / 300000])
check()
const areas = [],
  marks = []
let footMs = 0,
  lipMs = 0,
  contact = 0,
  draw = 0,
  drink = 0,
  high = 0,
  outside = 0,
  vertical = 0,
  used = 0,
  epochs = 0,
  current
let minimum = Infinity,
  peak = 0
const count = () => ({
  footMs,
  lipMs,
  contact,
  draw,
  drink,
  high,
  outside,
  vertical,
  used,
  epochs,
  minimum,
  peak,
})
// End-of-step position and proboscis state. The sensory sample itself
// is acquired at the start of the step, as in the public trace. Take the
// endpoint even when restoring the checkpoint at exactly 24 hours.
function mark() {
  const s = a.stimulus
  const centre = Math.hypot(a.x - target.x, a.y - target.y) - target.r
  assert.equal(w.ms, start + epochs * 300000)
  marks.push([w.ms, centre, a.z, s.waterFoot, ...s.waterLips, s.thirst, s.biT, a.proboscis, a.sleep.wake])
  epochs++
}
if (w.ms === start) mark()
while (w.ms < end) {
  const until = Math.min(end, (Math.floor(w.ms / H) + 1) * H)
  const x = a.x,
    y = a.y,
    z = a.z,
    theta = a.yaw,
    volume = target.amount,
    water = a.stats.waterNL
  const tip = a.proboscis,
    height = Math.max(0.015, 0.68 - 0.77 * tip - 0.1 * a.brain.brake * a.mech.foot) + z
  const fore = 0.72 - 0.34 * tip + 0.4 * a.probe,
    side = a.lateral * 0.5 * a.probe
  const t = w.ms
  const dt = w.stepUntil(environment(w, until))
  assert.ok(a.alive && w.maxError < 1e-5)
  const s = a.stimulus
  if (w.ms % 300000 === 0) {
    check()
    if (w.ms >= start) mark()
  }
  if (w.ms % H === 0) console.log('verified hour', w.ms / H, count())
  if (t < start) continue
  used++
  const foot = s.waterFoot > 0,
    lip = s.waterLips.some((v) => v > 0)
  const withdrawal = (volume - target.amount) * mealNL,
    delta = a.stats.waterNL - water
  if (withdrawal > 0) assert.ok(lip)
  draw += withdrawal
  drink += delta
  if (!foot && !lip && delta === 0) {
    current = null
    continue
  }
  const c = Math.cos(theta),
    r = Math.sin(theta)
  const horiz = Math.min(
    ...[-0.07, 0.07].map(
      (h) =>
        Math.hypot(x + c * fore - r * (side + h) - target.x, y + r * fore + c * (side + h) - target.y) -
        target.r,
    ),
  )
  assert.equal(lip, height <= 0.25 && horiz < 0)
  const gap = height - 0.25
  if (!current) {
    current = {
      first: t,
      ms: 0,
      foot: 0,
      lip: 0,
      swallow: 0,
      draw: 0,
      minHeight: height,
      minHorizontal: horiz,
      peakTip: tip,
      peakMN: a.brain.mn,
      peakThirst: s.thirst,
      peakBiT: s.biT,
      peakGate: 0,
      lowestBody: a.thermal.water,
      wake: a.sleep.wake,
    }
    areas.push(current)
  }
  const q = current
  q.ms += dt
  q.last = w.ms
  contact += dt
  if (foot) {
    footMs += dt
    q.foot += dt
    if (horiz >= 0) outside += dt
    if (gap > 0) high += dt
    if (horiz < 0 && gap > 0) vertical += dt
    minimum = Math.min(minimum, height)
    peak = Math.max(peak, tip)
  }
  if (lip) {
    lipMs += dt
    q.lip += dt
  }
  q.draw += withdrawal
  q.swallow += delta
  q.peakTip = Math.max(q.peakTip, tip)
  q.peakMN = Math.max(q.peakMN, a.brain.mn)
  q.peakThirst = Math.max(q.peakThirst, s.thirst)
  q.peakBiT = Math.max(q.peakBiT, s.biT)
  q.lowestBody = Math.min(q.lowestBody, a.thermal.water)
  q.minHeight = Math.min(q.minHeight, height)
  q.minHorizontal = Math.min(q.minHorizontal, horiz)
  const u = s.thirst * s.biT
  q.peakGate = Math.max(q.peakGate, (u * u) / (u * u + 0.24 ** 2))
}
assert.equal(epochs, 31)
const result = { id, signature, start, end, summary: count(), marks, areas }
console.log(count(), areas.length)
const path = folder + 'contact.json'
if (process.argv.includes('--check')) assert.deepEqual(result, JSON.parse(readFileSync(path)))
else writeFileSync(path, JSON.stringify(result) + '\n')
