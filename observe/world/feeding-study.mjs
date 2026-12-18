// Fixed sweet tarsal + extension inputs. Change only the wet labellar
// contact and the indicated sensory or motor pathway. No body movements
// or simulated seconds are used to instruct an animal in the observation UI.
import assert from 'node:assert/strict'
import { writeFile, readFile } from 'node:fs/promises'
import { World } from '../../endocrine/life.mjs'
import { oralSenses, ingest } from '../../endocrine/feeding.mjs'
import { OralFeedback } from '../../motor/oral.mjs'

function run(contactMs, intervention = 'intact', side = 'both', perfusion = false) {
  const w = new World(32, 'empty'),
    a = w.flies[0],
    s = {}
  w.addFood(0, 0, 25)
  const f = w.food[0],
    pump = a.brain.feeding,
    mouth = a.brain.mouth
  const cut = { [intervention]: true }
  a.e = 0.3
  a.thermal = {}
  if (!cut.oldOral) s.oral = new OralFeedback()
  let open = null,
    firstDraw = null,
    firstSwallow = null,
    peak = 0,
    removed = 0
  const steps = perfusion ? 1100 : 150
  for (let i = 0; i < steps; i++) {
    const ms = i * 10
    const touch = ms >= 200 && ms < 200 + contactMs
    s.lipTouch = [+(touch && side !== 'right'), +(touch && side !== 'left')]
    oralSenses(a, s)
    s.oral?.input(s, cut)
    // Both extension inputs are maintained even after the droplet is gone.
    mouth.update(1, 1, cut, s.oral)
    pump.update(s, mouth.pump, cut)
    const u = {}
    mouth.write(u)
    pump.write(u)
    a.command = u
    ingest(a, touch ? f : null)
    if (mouth.open > 0.05) open ??= ms
    if (f.amount < 25) firstDraw ??= ms
    if (a.foodIntake > 0) firstSwallow ??= ms
    peak = Math.max(peak, a.digest.volume)
    a.digest.foregut *= Math.exp(-0.01 / 0.14)
    if (perfusion) {
      removed += a.digest.crop
      a.digest.crop = 0
      a.e = 0.3
    }
    assert.ok(Math.abs(25 - f.amount - a.digest.volume - a.foodIntake) < 1e-10)
    assert.ok(Math.abs(removed + a.digest.crop - a.foodIntake) < 1e-10)
    if (!perfusion) assert.ok(Math.abs(a.e - 0.3 - 0.042 * a.foodIntake) < 1e-10)
  }
  return {
    contactMs,
    intervention,
    side,
    perfusion,
    firstSpreadMs: open,
    firstDrawMs: firstDraw,
    firstSwallowMs: firstSwallow,
    drawn: 25 - f.amount,
    ingested: a.foodIntake,
    peakOral: peak,
    residualOral: a.digest.volume,
    sips: a.digest.sips,
    frequencyHz: perfusion ? a.digest.sips / 10.8 : null,
  }
}
const conditions = ['intact', 'oldOral', 'labellarTouch', 'aPhM', 'MN9', 'MN11', 'MN12', 'mdC', 'IN1']
const table = []
for (const ms of [0, 20, 40, 60, 80, 120, 260, 510]) for (const cut of conditions) table.push(run(ms, cut))
for (const side of ['left', 'right']) for (const ms of [40, 80, 260]) table.push(run(ms, 'intact', side))
for (const cut of conditions) table.push(run(10800, cut, 'both', true))
const output = JSON.parse(JSON.stringify(table, (_, x) => (typeof x === 'number' ? +x.toFixed(8) : x)))
for (const v of output) {
  if (v.intervention !== 'oldOral' && v.firstSpreadMs !== null) assert.ok(v.firstSpreadMs >= 200)
  if (['labellarTouch', 'MN9', 'MN11', 'MN12'].includes(v.intervention) || !v.contactMs)
    assert.equal(v.ingested, 0)
  if (v.intervention === 'intact' && v.contactMs >= 80) {
    assert.ok(v.ingested > 0)
    assert.ok(v.firstDrawMs <= v.firstSwallowMs)
  }
}
const frequency = output.find((x) => x.perfusion && x.intervention === 'intact').frequencyHz
assert.ok(frequency > 5 && frequency < 8)
const brief = (condition) =>
  output.find((x) => x.contactMs === 20 && x.side === 'both' && x.intervention === condition)
assert.ok(brief('intact').ingested > 0 && brief('intact').residualOral < 1e-6)
assert.ok(brief('oldOral').drawn > 0 && brief('oldOral').ingested === 0)
assert.ok(brief('intact').firstSwallowMs > 220)
console.log('Oral contact and material balance', output.length, 'assays', frequency, 'Hz')
const path = new URL('../../results/world/feeding.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(await readFile(path)), output)
else await writeFile(path, JSON.stringify(output, null, 2) + '\n')
