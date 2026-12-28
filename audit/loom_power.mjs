// Reproduce natural sensory recruitment from a moving disk. May point at
// a clean isolated checkout. The fly only receives the normal optical image.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
const argv = process.argv.slice(2)
const arg = (k, v) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : v)
const root = resolve(arg('--source', '.')),
  out = arg('--out')
assert.ok(out)
const source = (k) => import(pathToFileURL(resolve(root, k)).href)
const { prepare } = await source('integrated/room_catalog.mjs')
const { CandidateRoom } = await source('thirst_circuit/candidate.mjs')
const { types, mean } = await source('motor/connect.mjs')
const { diskLab } = await source('radial/disk.mjs')
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const hash = () => createHash('sha256')
const rows = Object.fromEntries(
  ['LC4', 'LPLC2'].map((k) => [k, types.loom.flatMap((t, i) => (t === k ? [i] : []))]),
)
const reference = prepare('loom')
assert.deepEqual(diskLab(), reference)
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git(
    'status',
    '--porcelain',
    '--',
    'thirst_circuit',
    'motor',
    'unified',
    'habitat',
    'integrated',
    'labella',
    'radial',
  ),
  assaySha256: hash()
    .update(readFileSync(fileURLToPath(import.meta.url)))
    .digest('hex'),
  scope:
    'Exploratory speed profile and within-start interventions. The 20 ms radius/speed ratio was already observed. No cell is forced. Configuration is constant except for disk trajectory and stated lesions. No speed here is a holdout.',
  seed: reference.seed,
  base: reference,
  columns:
    'ms LC4 LPLC2 GFinput GF long upper caudal initiation IFM jump spikes stroke force_uN z foot contactL contactR flight x y yaw',
  complete: false,
  arms: {},
}
assert.ok(!report.gitDirty)
const update = () => {
  writeFileSync(out + '.tmp', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.tmp', out)
}
const total = (x, key) => rows[key].reduce((s, i) => s + x[i], 0)
function trial(name, { rv = 20, cut = {}, still = false, reverse = false, el = 45, az = 0, ticks = 100 }) {
  const cfg = diskLab({ rv, still, reverse, el, az })
  const { disks, ...base } = cfg
  const { disks: ignore, ...other } = reference
  assert.deepEqual(base, other)
  const w = new CandidateRoom(cfg, { cut })
  const a = w.flies[0],
    b = a.brain,
    f = b.wings,
    g = b.environment.flight,
    p = a.body,
    t = a.thorax
  const record = [],
    at = {},
    peak = {},
    metric = hash(),
    wing = hash(),
    brain = hash()
  let support = null,
    firstFlight = null,
    lastGround = null
  const ticksFrom = () => {
    let spikes = 0
    for (let v of f.power.spikes) {
      while (v) {
        spikes++
        v &= v - 1
      }
    }
    return spikes
  }
  for (let i = 0; i < ticks; i++) {
    w.step()
    const v = {
      LC4: total(f.expanding, 'LC4'),
      LPLC2: total(f.expanding, 'LPLC2'),
      GFinput: Math.max(...f.buf.gf),
      GF: Math.max(...f.gf),
      long: Math.max(...f.long),
      upper: mean(g.upper),
      caudal: (g.upper[1] + g.upper[2]) / 2,
      initiation: mean(g.drive),
      IFM: mean(f.ifm),
      jump: mean(f.jump),
      spikes: ticksFrom(),
      stroke: p.stroke,
      force_uN: t.force,
      z: a.z,
      foot: a.mech.foot,
      contactL: a.mech.stance.contact[0],
      contactR: a.mech.stance.contact[1],
      flight: t.air.total,
      x: a.x,
      y: a.y,
      yaw: a.yaw,
    }
    assert.ok(a.alive && Object.values(v).every(Number.isFinite))
    for (const [k, y] of Object.entries(v)) {
      if (y > 1e-6) at[k] ??= w.ms
      peak[k] = Math.max(peak[k] ?? -Infinity, y)
    }
    if (v.foot > 0.5) lastGround = w.ms
    if (t.air.total > 0 && firstFlight === null) {
      firstFlight = w.ms
      support = t.air.meanSupport
    }
    metric.update(JSON.stringify([a.x, a.y, a.z, a.yaw, p.left, p.right, p.frequency, t.force, t.moment, a.vz]))
    wing.update(JSON.stringify([Array.from(f.power.spikes), Array.from(f.jump), Array.from(f.steerMN)]))
    brain.update(JSON.stringify([Array.from(f.gf), Array.from(f.long), Array.from(g.upper), Array.from(g.drive)]))
    if (i < 65 || i % 10 === 9) record.push([w.ms, ...Object.values(v).map((x) => +x.toFixed(6))])
  }
  const result = {
    rv,
    cut,
    disks,
    ticks,
    peak,
    at,
    lastGround,
    firstFlight,
    support,
    flights: t.air.total,
    sustainedMS: t.air.air * 10,
    body: metric.digest('hex'),
    wing: wing.digest('hex'),
    brain: brain.digest('hex'),
    record,
  }
  console.log(
    name,
    firstFlight,
    peak.z.toFixed(3),
    peak.GF.toFixed(3),
    peak.long.toFixed(3),
    peak.stroke.toFixed(3),
    result.body.slice(0, 9),
  )
  return result
}
const matrix = {
  fast: {},
  static: { still: true },
  retreat: { reverse: true },
  standard: { rv: 40 },
  slow: { rv: 80 },
  noLC4: { cut: { LC4: true } },
  noLPLC2: { cut: { LPLC2: true } },
  noGF: { cut: { gf: true } },
  noLong: { cut: { long: true } },
  noInitiation: { cut: { initiation: true } },
  noUpper: { cut: { AN19B001: true } },
  noIFM: { cut: { ifm: true } },
  noTTM: { cut: { TTMn: true } },
  restore: {},
  left: { az: 30 },
  right: { az: -30 },
  below: { el: -30 },
  high: { el: 77 },
  intermediate: { rv: 30 },
  veryFast: { rv: 10 },
  extended: { ticks: 500 },
}
for (const [k, c] of Object.entries(matrix)) {
  report.arms[k] = trial(k, c)
  update()
  globalThis.gc?.()
}
const A = report.arms
const episode = A.fast
report.checks = {
  sensoryOnly: episode.flights > 0 && episode.firstFlight > 0 && episode.support > 0,
  stableControls: A.static.flights === 0 && A.retreat.flights === 0,
  visualDependence: episode.body !== A.noLC4.body && episode.wing !== A.noLC4.wing && A.noLC4.flights === 0,
  noIFM: A.noIFM.flights === 0 && A.noIFM.peak.force_uN === 0,
  restoration: ['body', 'wing', 'brain'].every((k) => episode[k] === A.restore[k]),
  samePrefix: JSON.stringify(episode.record) === JSON.stringify(A.extended.record.slice(0, episode.record.length)),
}
report.cutsPreventingFlight = Object.entries(A)
  .filter(([, v]) => Object.keys(v.cut).length && v.flights === 0)
  .map(([k]) => k)
report.allPassed = Object.values(report.checks).every(Boolean)
report.complete = true
update()
if (!report.allPassed) process.exitCode = 1
