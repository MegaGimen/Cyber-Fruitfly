// Measured peripheral adaptation vs histories with a single organ held
// at its initial response. No condition tests actor position in the brain.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import { patchObserver } from './patch_events.mjs'
import { writeFileSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const arg = (key, v) => (process.argv.includes(key) ? process.argv[process.argv.indexOf(key) + 1] : v)
const out = arg('--out'),
  seconds = Number(arg('--seconds', 30)),
  seed = Number(arg('--seed', 4119))
assert.ok(out && Number.isInteger(seconds) && seconds > 0 && Number.isInteger(seed))
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'unified'),
  seed,
  seconds,
  scene: 'thirstSolo',
  scope:
    'Preserve left-patch accounting. Detect uninterrupted no-lip and no-transfer bouts independently on every surface. The observer never feeds back.',
  columns:
    'ms x y z yaw tarsusIndex tarsusMM afferent exposure lipMask MN9 FG BB DNg100_L DNg100_R power foodNL pureNL bodyWater energy',
  arms: {},
  complete: false,
}
function save() {
  writeFileSync(out + '.tmp', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.tmp', out)
}
function run(label, cut) {
  const cfg = prepare(report.scene)
  cfg.seed = seed
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    c = a.thirstCandidate.circuit,
    b = a.brain
  const patch = w.food.reduce((j, d, k) => (d.x < w.food[j].x ? k : j), 0)
  const watch = patchObserver(w, a, patch)
  const samples = [],
    q = c.gustation
  let path = 0
  for (let j = 1; j <= seconds * 100; j++) {
    const x = a.x,
      y = a.y,
      z = a.z
    w.step()
    watch.tick()
    path += Math.hypot(a.x - x, a.y - y, a.z - z)
    if (j % 20 === 0) {
      const k = q.tarsal.indexOf(Math.max(...q.tarsal))
      const r = [
        w.ms,
        a.x,
        a.y,
        a.z,
        a.yaw,
        k,
        a.stimulus.distalMM[k],
        q.tarsal[k],
        q.adapt[k],
        a.stimulus.lipTouch[0] + 2 * a.stimulus.lipTouch[1],
        c.mn9,
        c.gng458,
        c.bluebell,
        b.legs.r[0],
        b.legs.r[1],
        b.power,
        a.stats.foodNL,
        a.stats.waterNL,
        a.thermal.water,
        a.e,
      ]
      assert.ok(r.every(Number.isFinite))
      samples.push(r.map((n) => +n.toFixed(6)))
    }
  }
  const row = watch.finish()
  const result = { cut, ...row, samples, path, conserved: w.maxError, alive: a.alive }
  assert.ok(a.alive && w.maxError < 1e-5 && row.unattributedPureNL < 1e-6)
  console.log(
    '[access]',
    label,
    'water',
    row.waterNL,
    'food',
    row.foodNL,
    'feet',
    row.dishes.map((d) => d.longestFootWithoutLipTicks),
    'mm',
    path,
  )
  return result
}
for (const [name, mask] of Object.entries({
  both: {},
  footStatic: { legAdaptation: true },
  lipStatic: { lipAdaptation: true },
  static: { legAdaptation: true, lipAdaptation: true },
})) {
  report.arms[name] = run(name, mask)
  save()
  globalThis.gc?.()
}
const check = report.arms.both
report.complete = true
report.gates = {
  observed25: seconds >= 25,
  noFootOnly: check.prolongedFootOnlyDishes.length === 0,
  noContactOnly: check.prolongedContactNoDrawDishes.length === 0,
  // Keep the 25 s criteria separate. Right-censored trials stay unresolved.
  footOnlyClosed: check.censoredFootOnlyDishes.length === 0,
  oldLeft: !check.prolongedDwell,
  pureWater: check.waterNL > 0,
}
report.allPassed = Object.values(report.gates).every(Boolean)
save()
if (!report.allPassed) process.exitCode = 1
