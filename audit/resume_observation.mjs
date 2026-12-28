// Read-only instrumented branch from an authenticated survival_pilot state.
// No new stimulus or depleted reserve. No write access to the source files.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const [rootArg, dirArg, output, secondsArg = '60', probe = 'native'] = process.argv.slice(2)
if (!rootArg || !dirArg || !output)
  throw Error(
    'usage: node audit/resume_observation.mjs FROZEN_TREE CHECKPOINT_FOLDER NEW_REPORT SECONDS [native|seekFlight|InR|DopEcR|noHistory]',
  )
const root = resolve(rootArg),
  dir = resolve(dirArg)
const seconds = Number(secondsArg)
assert.ok(Number.isSafeInteger(seconds) && seconds > 0)
const file = (p) => join(root, p)
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const sha = (x) => createHash('sha256').update(x).digest('hex')
const h = JSON.parse(readFileSync(join(dir, 'state.json')))
assert.equal(h.format, 'cand-ckpt-v2')
assert.equal(h.initEnergy, null)
assert.equal(h.initWater, null)
assert.equal(h.compat.node, process.versions.node)
const tree = git('rev-parse', 'HEAD')
assert.equal(tree, git('rev-parse', h.gitHead + '^{commit}'))
assert.equal(git('status', '--porcelain', '--untracked-files=no'), '')
assert.equal(h.name, String(h.ms) + '.v8.gz')
for (const [key, p] of Object.entries({
  candidate: 'thirst_circuit/candidate.mjs',
  circuit: 'thirst_circuit/circuit.json',
  checkpoint: 'thirst_circuit/checkpoint.mjs',
  world: 'unified/world.mjs',
})) {
  assert.equal(sha(readFileSync(file(p))), h.compat[key + 'Sha256'])
}
const get = (name) => import(pathToFileURL(file(name)).href)
const { CandidateRoom } = await get('thirst_circuit/candidate.mjs')
const { restoreCandidate } = await get('thirst_circuit/checkpoint.mjs')
const { scene } = await get('survival3/layout.mjs')
const cfg = scene(1, 1, h.mode)
assert.equal(cfg.seed, h.seed)
const create = () => ({ w: new CandidateRoom(cfg), meta: {} })
const data = readFileSync(join(dir, h.name))
const { w, meta } = restoreCandidate(data, create, h.tag)
assert.equal(w.ms, h.ms)
assert.equal(meta.compatTag, h.tag)
const a = w.flies[0],
  b = a.brain,
  c = a.thirstCandidate.circuit,
  f = b.environment.flight
// Only the named receptor or branch may be silenced. Record the first
// frame before and after the physical response. No initial-state editing.
assert.ok(['native', 'InR', 'DopEcR', 'seekFlight', 'noHistory'].includes(probe))
if (probe !== 'native') {
  const cutName = probe === 'noHistory' ? 'odorHistory' : probe
  for (const target of [w.cut, w.dark]) target[cutName] = true
}
const { hypot, max, min, abs, atan2, sin, cos } = Math
const peakCell = (ix) => {
  let p = 0
  for (const k of ix) p = max(p, c.v[k])
  return p
}
const pose = () => [a.x, a.y, a.z, a.yaw]
const state = () => ({
  ms: w.ms,
  pose: pose(),
  energy: a.e,
  water: a.thermal.water,
  foodNL: a.stats.foodNL,
  waterNL: a.stats.waterNL,
  alive: a.alive,
  flights: a.thorax?.air?.total ?? a.stats.flights,
})
const origin = state(),
  windows = [],
  digest = createHash('sha256')
const compact = (x) => +x.toFixed(8)
const dishes = w.food.map(({ x, y, r, pure }) => ({ x, y, r, pure }))
const source = () => Array.from(a.stats.intakeBySource)
const chamber = a.digest.volume
let last = pose()
const sum = {},
  peak = {},
  low = {}
for (let s = 0; s < seconds && a.alive; s++) {
  const prior = state(),
    draw = source()
  const row = {
    atMs: w.ms,
    ticks: 0,
    pathMm: 0,
    turnRad: 0,
    absoluteTurnRad: 0,
    airTicks: 0,
    footTicks: dishes.map(() => 0),
    lipTicks: dishes.map(() => 0),
    nearTicks: dishes.map(() => 0),
    stationaryTicks: 0,
  }
  const signal = {}
  for (let j = 0; j < 100 && a.alive; j++) {
    const lastMs = w.ms
    w.step()
    row.ticks++
    assert.equal(w.ms, lastMs + 10)
    const p = pose(),
      ds = hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]),
      angle = atan2(sin(p[3] - last[3]), cos(p[3] - last[3]))
    last = p
    row.pathMm += ds
    row.turnRad += angle
    row.absoluteTurnRad += abs(angle)
    row.stationaryTicks += +(ds < 1e-4)
    row.airTicks += +!!(a.airborne || (a.z > 0.6 && a.stimulus.foot < 0.1 && b.flight > 0.05))
    const feet = a.pads.last,
      lips = a.jaw.last
    for (const [k, d] of dishes.entries()) {
      row.footTicks[k] += +(feet?.at === lastMs && feet.hit.includes(k))
      row.lipTicks[k] += +(lips?.at === lastMs && lips.hit.includes(k))
      row.nearTicks[k] += +(w.food[k].amount > 0 && hypot(p[0] - d.x, p[1] - d.y) <= d.r + 3)
    }
    const obs = {
      sugarTerminalGain: c.sugarTerminalGain,
      legSweet: peakCell(c.lgag2Idx),
      lb3a: peakCell(c.lb3aIdx),
      lb3b: peakCell(c.lb3bIdx),
      isn: peakCell(c.isnIdx),
      bit: peakCell(c.bitIdx),
      clavicle: peakCell(c.clavicleIdx),
      usnea: peakCell(c.usneaIdx),
      fdg: peakCell(c.fdgIdx),
      g2n1: peakCell(c.g2n1Idx),
      roundup: peakCell(c.roundupIdx),
      mn4: c.mn4,
      thirst: a.stimulus.thirst,
      hunger: b.hunger,
      biT: a.stimulus.biT,
      wake: a.sleep.wake,
      retina: b.retina,
      olf: b.olf,
      brake: b.brake,
      advance: b.advance,
      halt: c.gng458,
      walk: c.dng100,
      footSupport: a.stimulus.foot,
      mn9: b.mn,
      pump: b.mouth.pump,
      hinge: b.mouth.hinge,
      gustatory: b.gustatory,
      waterFoot: a.stimulus.waterFoot,
      footSweet: max(...a.stimulus.tarsal),
      lipSweet: a.stimulus.sweet,
      tasteSegment: b.environment.segment,
      food: b.food,
      odorPN: b.pn,
      plume: f.history?.on,
      arousal: b.environment.arousal,
      habituation: f.habituation,
      akhr: b.akhr,
      tyrR: b.tyrR,
      ast: b.ast,
      energy: a.e,
      water: a.thermal.water,
      tyramine: a.h.tyramine,
      insulin: a.h.insulin,
      alarm: b.alarm,
      active: b.activity,
      frontalInhibition: f.frontalInhibition,
      ready: f.ready,
      oa: f.oa,
      evidence: f.evidence,
      threshold: f.threshold,
      drive: f.driveMean,
      reach: b.wings.reach,
      landing: b.landing,
      flight: b.flight,
      power: b.power,
      stroke: a.body.stroke,
    }
    for (const [k, v] of Object.entries(obs)) {
      if (v === undefined) continue
      assert.ok(Number.isFinite(v), k)
      signal[k] = (signal[k] ?? 0) + v
      sum[k] = (sum[k] ?? 0) + v
      peak[k] = max(peak[k] ?? v, v)
      low[k] = min(low[k] ?? v, v)
    }
    digest.update(
      JSON.stringify([
        w.ms,
        p,
        a.e,
        a.thermal.water,
        a.stats.foodNL,
        a.stats.waterNL,
        b.mn,
        b.advance,
        b.flight,
        b.landing,
        feet?.hit,
        lips?.hit,
      ]),
    )
  }
  row.deltaMm = hypot(...last.slice(0, 3).map((q, i) => q - prior.pose[i]))
  row.drawNL = source().map((v, i) => v - draw[i])
  row.end = state()
  row.means = Object.fromEntries(Object.entries(signal).map(([k, v]) => [k, compact(v / row.ticks)]))
  windows.push(row)
  if (s % 60 === 59) console.error('[replay]', s + 1, 'seconds', row.end.ms)
}
const ticks = (w.ms - h.ms) / 10
const total = (k) => windows.reduce((v, t) => v + t[k], 0)
const byDish = (k) => dishes.map((d, i) => windows.reduce((v, t) => v + t[k][i], 0))
const summary = {
  ticks,
  pathMm: total('pathMm'),
  netMm: hypot(...last.slice(0, 3).map((q, i) => q - origin.pose[i])),
  turns: total('turnRad') / (2 * Math.PI),
  absoluteTurns: total('absoluteTurnRad') / (2 * Math.PI),
  stationaryTicks: total('stationaryTicks'),
  airTicks: total('airTicks'),
  nearTicks: byDish('nearTicks'),
  footTicks: byDish('footTicks'),
  lipTicks: byDish('lipTicks'),
  drawNL: byDish('drawNL'),
  signals: Object.fromEntries(
    Object.entries(sum).map(([k, v]) => [k, [compact(low[k]), compact(v / ticks), compact(peak[k])]]),
  ),
}
const report = {
  tree,
  probe,
  checkpoint: h,
  sha256: sha(data),
  traceHash: digest.digest('hex'),
  meaning:
    'Separate branch from the same checkpoint, not additional lifetime. Only native is unperturbed. Signals are min, mean, max. Stationary means <0.01 mm/s. Near means ≤3 mm from rim horizontally. Foot and lip ticks use actual sampled site collisions.',
  dishes,
  origin,
  initialChamberNL: chamber,
  end: state(),
  summary,
  windows,
}
assert.ok(!existsSync(output))
writeFileSync(output, JSON.stringify(report) + '\n', { flag: 'wx' })
console.log(JSON.stringify(summary))
