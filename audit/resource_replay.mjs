// Observe the same body in the deployed thirstSolo geometry. Seeds supplied
// on the command line are explicit regressions, not a blind validation set.
import '../unified/native_node.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { patchObserver } from './patch_events.mjs'
const args = process.argv.slice(2)
const [output, ...rest] = args
const seeds = rest.map(Number)
assert.ok(output && seeds.length && seeds.every(Number.isSafeInteger) && seeds.length === new Set(seeds).size)
const head = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const report = {
  gitHead: head('rev-parse', 'HEAD'),
  gitDirty: !!head('status', '--porcelain', '--', 'thirst_circuit', 'unified', 'audit', 'reproduction'),
  scene: 'thirstSolo',
  seconds: 60,
  seeds,
  rows: [],
}
function run(seed) {
  const cfg = prepare(report.scene)
  cfg.seed = seed
  const w = new CandidateRoom(cfg)
  assert.equal(w.flies.length, 1)
  const a = w.flies[0],
    b = a.brain
  const patch = w.food.reduce((best, d, k) => (d.x < w.food[best].x ? k : best), 0)
  const watch = patchObserver(w, a, patch)
  const h = createHash('sha256')
  let path = 0,
    stance = 0,
    flight = null,
    peakMN9 = 0,
    peakReach = 0
  const bouts = [],
    samples = []
  for (let i = 1; i <= 6000; i++) {
    const { x, y, z } = a
    w.step()
    watch.tick()
    path += Math.hypot(a.x - x, a.y - y, a.z - z)
    if (a.physical.support) stance++
    if (!a.physical.support && a.body.stroke > 0.25) {
      if (!flight) {
        flight = { start: w.ms, ms: 0, peak: 0 }
        bouts.push(flight)
      }
      flight.ms += 10
      flight.peak = Math.max(flight.peak, a.z)
    } else if (flight) {
      flight.end = w.ms
      flight = null
    }
    peakMN9 = Math.max(peakMN9, b.mn)
    peakReach = Math.max(peakReach, b.mouth.hinge)
    const sample = [
      w.ms,
      a.x,
      a.y,
      a.z,
      b.mn,
      b.mouth.hinge,
      a.stats.foodNL,
      a.stats.waterNL,
      a.e,
      a.thermal.water,
    ]
    h.update(JSON.stringify(sample))
    if (i % 100 === 0) samples.push(sample)
  }
  assert.ok(Number.isFinite(path) && w.maxError < 1e-5 && a.alive)
  const r = watch.finish()
  assert.ok(r.unattributedPureNL < 1e-6)
  return {
    seed,
    ...r,
    peakMN9,
    peakReach,
    path,
    stanceS: stance / 100,
    flights: a.thorax.air.total,
    bouts,
    samples,
    hash: h.digest('hex'),
  }
}
report.columns = 'ms x y z mn9 hinge foodNL waterNL energy water'
for (const seed of seeds) {
  globalThis.gc?.()
  const r = run(seed)
  console.log(
    '[body]',
    seed,
    'pure',
    r.waterNL.toFixed(2),
    'dwell',
    r.leftDwellS.toFixed(2),
    'flight',
    r.flights,
    'peakMN9',
    r.peakMN9.toFixed(3),
    r.outcome,
  )
  report.rows.push(r)
  report.complete = report.rows.length === seeds.length
  writeFileSync(output + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(output + '.part', output)
}
