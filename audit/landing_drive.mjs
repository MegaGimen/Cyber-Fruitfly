// Passive comparison of the two landing DN types. External disks only.
// Stored activity and motion streams have disjoint summaries.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const [repo, out, trial = 'standard', ticks = '240', mask = ''] = process.argv.slice(2)
const N = Number(ticks)
assert.ok(out && !existsSync(out) && N > 0)
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const hash = () => createHash('sha256')
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const { diskLab } = await load('radial/disk')
const { airReadout } = await load('thirst_circuit/air_readout')
const { project } = await load('motor/connect')
const { max, abs } = Math
const v = new Float64Array(4)
const h = git('rev-parse', 'HEAD')
const d = {
  gitHead: h,
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  trial,
  ticks: N,
  scope:
    'Signal sizes are model units. Motion is unconstrained. Touchdown after a confirmed flight, taking off again, and front tarsal reach are distinct readouts. Response conditional on flight is not identified by comparing unmatched trajectories.',
  rows: [],
  complete: false,
}
assert.ok(!d.gitDirty)
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const params = {
  ground: { rv: 20, still: true },
  reverse: { rv: 20, reverse: true },
  rapid: { rv: 20 },
  slow: { rv: 80 },
  dim: { rv: 20, light: 1 },
  forward: { rv: 20, el: 0 },
  above: { rv: 20, el: 65 },
}
const cfgFor = (k) => (params[k] ? diskLab(params[k]) : prepare(k))
function measure(k, cut) {
  const cfg = cfgFor(k)
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    t = a.thirstCandidate,
    f = a.brain.wings
  const row = {
    scene: k,
    cut,
    initial: cfg,
    peak: {},
    rest: {},
    air: {},
    after: {},
    steps: { rest: 0, air: 0, after: 0 },
    trace: [],
    first: {},
    touchdownMS: null,
    reflyMS: null,
  }
  const neural = hash(),
    motion = hash(),
    optic = hash()
  let airborne = false,
    seen = 0
  for (let j = 0; j < N; j++) {
    w.step()
    const z = airReadout(a)
    const s = a.stimulus,
      b = t.wingPower,
      L = b.descent
    project['loom>land'](f.expanding, v.fill(0), 1 / 850)
    const air = a.thorax.air.total
    if (air > seen) {
      if (row.touchdownMS) row.reflyMS ??= w.ms
      row.first.confirmed ??= w.ms
      airborne = true
    }
    if (airborne && a.mech.foot > 0 && a.z <= 1e-7) {
      row.touchdownMS ??= w.ms
      airborne = false
    }
    seen = air
    const state = airborne ? 'air' : !seen ? 'rest' : 'after'
    row.steps[state]++
    const r = {
      ms: w.ms,
      LPLC4: z[0],
      PS058: z[1],
      DNp07: z[2],
      DNp10: z[3],
      DNp47: z[4],
      T1: z[10],
      z: a.z,
      stroke: a.body.stroke,
      speed: a.speed,
      foot: a.mech.foot,
      contact: max(...f.contact),
      moon: max(...f.moon),
      antenna: b.antenna?.atRelay ? max(...b.antenna.atRelay) : 0,
      raw07: max(v[0], v[1]),
      raw10: max(v[2], v[3]),
      combined07: max(f.buf.land[0], f.buf.land[1]),
      combined10: max(f.buf.land[2], f.buf.land[3]),
      direct07: max(f.land[0], f.land[1]),
      direct10: max(f.land[2], f.land[3]),
      eyes: max(...f.expanding),
      groundGain: f.unloaded,
      vents: f.ventral,
      OA: max(...a.brain.environment.flight.oct),
      start: max(...a.brain.environment.flight.drive),
      GF: max(...f.gf),
      long: max(...f.long),
      boost: max(...f.boost),
      wing: max(...f.drive),
      IFM: max(...f.power.rate),
      raise: max(...f.raise),
      jump: max(...f.jump),
      flights: air,
      water: a.stats.waterNL,
      food: a.stats.foodNL,
    }
    const c = b.landingState
    if (c)
      Object.assign(r, {
        exposure: max(...c.exposure),
        baseline07: max(...c.baseline.subarray(0, 2)),
        baseline10: max(...c.baseline.subarray(2)),
        visual07: max(...c.adjusted.subarray(0, 2)),
        visual10: max(...c.adjusted.subarray(2)),
      })
    for (const [key, x] of Object.entries(r)) {
      assert.ok(Number.isFinite(x), key)
      if (x > 0) row.first[key] ??= w.ms
      row.peak[key] = max(row.peak[key] ?? -Infinity, x)
      row[state][key] = max(row[state][key] ?? -Infinity, x)
    }
    row.columns ??= Object.keys(r)
    row.trace.push(Object.values(r).map((x) => Number(x.toPrecision(9))))
    neural.update(JSON.stringify([...f.land, ...L.rate, ...f.buf.land]))
    motion.update(JSON.stringify([a.x, a.y, a.z, a.yaw, r.stroke, r.T1, ...a.brain.legs.mn, r.flights]))
    optic.update(JSON.stringify([...f.expanding]))
  }
  row.balance = w.maxError
  row.neural = neural.digest('hex')
  row.motion = motion.digest('hex')
  row.optic = optic.digest('hex')
  row.end = row.trace.at(-1)
  console.log(
    k,
    JSON.stringify(cut),
    row.peak.flights,
    row.peak.z.toFixed(3),
    row.touchdownMS,
    row.reflyMS,
    ['direct07', 'direct10', 'raw07', 'raw10', 'OA', 'wing', 'IFM']
      .map((k) => row.peak[k].toFixed(4))
      .join(' '),
  )
  return row
}
const primary = ['ground', 'reverse', 'rapid', 'slow', 'forward', 'landStop', 'landLight', 'landShade']
const scenes = trial === 'standard' ? primary : trial.split(',')
for (const k of scenes) {
  const cut = Object.fromEntries(
    mask
      .split(',')
      .filter(Boolean)
      .map((x) => [x, true]),
  )
  d.rows.push(measure(k, cut))
  save()
  global.gc?.()
}
d.integrity =
  clean() && git('rev-parse', 'HEAD') === h && d.rows.every((r) => r.balance < 1e-5 && r.trace.length === N)
d.complete = true
save()
if (!d.integrity) process.exitCode = 1
