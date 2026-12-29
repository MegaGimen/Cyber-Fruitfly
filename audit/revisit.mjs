// Reconstruct a received stimulus from actual tarsal and jaw contact samples.
// Use the same world from time zero. Neither the simulation nor the observer
// is told where to move. Endpoint checks use immutable, independently saved data.
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const [repo, out, end] = process.argv.slice(2)
assert.ok(repo && out && end && !existsSync(out))
const file = resolve(end, 'run.json')
const check = JSON.parse(readFileSync(file))
const goal = check.rows[0]
const state = JSON.parse(readFileSync(resolve(end, 'state.json')))
const hash = () => createHash('sha256')
const git = (...cmd) => execFileSync('git', ['-C', repo, ...cmd], { encoding: 'utf8' }).trim()
const head = git('rev-parse', 'HEAD'),
  clean = () => !git('status', '--porcelain', '--untracked-files=no')
assert.ok(head.startsWith(state.gitHead) && state.gitHead === check.gitHead && clean() && !check.gitDirty)
const get = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const { CandidateRoom } = await get('thirst_circuit/candidate')
const { scene } = await get('survival3/layout')
const cfg = scene(1, 1, state.mode)
assert.equal(cfg.seed, state.seed)
assert.equal(goal.elapsedHours * 3600000, state.ms)
const w = new CandidateRoom(cfg),
  a = w.flies[0],
  s = a.stats
assert.equal(w.flies.length, 1)
const { max, min, hypot, abs } = Math
const streams = w.food.map((f, j) => ({
  j,
  pure: f.pure,
  x: f.x,
  y: f.y,
  r: f.r,
  closest: Infinity,
  nearMS: 0,
  padsMS: 0,
  lipMS: 0,
  valveMS: 0,
  drawMS: 0,
  drawnNL: 0,
  spells: [],
  separations: [],
}))
const d = {
  gitHead: head,
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  targetReport: hash().update(readFileSync(file)).digest('hex'),
  seed: w.cfg.seed ?? cfg.seed,
  ms: state.ms,
  scope:
    'One unchanged animal. Each contact visit is delimited by observed departure of the body centre outside the 5 mm pad search margin. Physical transfer requires the same source both at the lip and the inlet. Short unloaded strides are not departures. Minute-separated swallowing episodes are measured independently.',
  streams,
  complete: false,
  samples: [],
}
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const path = hash(),
  oral = hash()
const previous = w.food.map(() => 0),
  last = w.food.map(() => null)
let swallow = 0
for (let j = 0; j < state.ms / 10; j++) {
  const x = a.x,
    y = a.y,
    pre = a.foodIntake * 150
  w.step()
  const mouth = a.jaw.last,
    feet = a.pads.last
  assert.equal(feet.at, w.ms - 10)
  if (mouth) assert.equal(mouth.at, w.ms - 10)
  assert.ok(w.flies.length === 1 && a.alive)
  const swallowed = a.foodIntake * 150 - pre
  swallow += swallowed
  for (let i = 0; i < w.food.length; i++) {
    const f = w.food[i],
      r = streams[i]
    const gap = hypot(x - f.x, y - f.y) - f.r
    const close = gap <= 5
    const foot = feet.hit.includes(i),
      lip = !!mouth?.hit?.includes(i)
    const valve = mouth?.index === i && !!mouth.valve?.hit?.includes(i)
    const draw = s.intakeBySource[i] - previous[i]
    previous[i] = s.intakeBySource[i]
    assert.ok(draw >= 0 && (!draw || (close && lip && valve)))
    r.closest = min(r.closest, gap)
    r.nearMS += 10 * close
    r.padsMS += 10 * foot
    r.lipMS += 10 * lip
    r.valveMS += 10 * valve
    r.drawMS += 10 * (draw > 0)
    r.drawnNL += draw
    if ((foot || lip) && !last[i]) {
      last[i] = {
        first: w.ms,
        last: w.ms,
        firstPad: null,
        firstLip: null,
        firstDraw: null,
        lastDraw: null,
        maxOutsideFood: gap,
        drawnNL: 0,
        lipMS: 0,
        padMS: 0,
      }
      r.spells.push(last[i])
    }
    if (last[i]) {
      const visit = last[i]
      if (foot) visit.firstPad ??= w.ms
      if (lip) visit.firstLip ??= w.ms
      if (draw > 0) {
        visit.firstDraw ??= w.ms
        visit.lastDraw = w.ms
      }
      if (foot || lip) visit.last = w.ms
      visit.drawnNL += draw
      visit.maxOutsideFood = max(visit.maxOutsideFood, gap)
      visit.padMS += 10 * foot
      visit.lipMS += 10 * lip
      if (!close) {
        assert.ok(!foot && !lip)
        visit.left = w.ms
        last[i] = null
      }
    }
    if (!close && r.spells.length > 0) {
      if (!r.separations.length || r.separations.at(-1).end !== w.ms - 10)
        r.separations.push({ start: w.ms, end: w.ms, peakGap: gap })
      const z = r.separations.at(-1)
      z.end = w.ms
      z.peakGap = max(z.peakGap, gap)
    }
  }
  path.update(JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw]))
  oral.update(JSON.stringify([w.ms, feet.hit, mouth?.hit, s.intakeBySource, swallowed]))
  if (w.ms % 1000 === 0)
    d.samples.push([
      w.ms,
      a.x,
      a.y,
      a.z,
      a.thermal.water,
      a.e,
      s.foodNL,
      s.waterNL,
      a.digest.crop * 150,
      a.digest.volume * 150,
    ])
  if (w.ms % 30000 === 0) {
    console.log(
      w.ms,
      s.foodNL,
      s.waterNL,
      streams.map((r) => r.spells.length),
    )
    save()
  }
}
for (const r of streams) {
  const drinking = r.spells.filter((v) => v.drawnNL > 0)
  r.completeReturns = drinking
    .slice(1)
    .filter((v, i) => drinking[i].left < v.first && v.firstDraw && drinking[i].lastDraw).length
}
d.path = path.digest('hex')
d.oral = oral.digest('hex')
d.swallowed = swallow
d.foodMeals = s.foodMeals
d.waterMeals = s.waterMeals
d.maxError = w.maxError
d.checks = {
  version: clean() && git('rev-parse', 'HEAD') === head,
  clock: w.ms === state.ms,
  conserved: w.maxError < 1e-5,
  mouthStock: abs(previous.reduce((s, x) => s + x, 0) - swallow - a.digest.volume * 150) < 1e-5,
  mealReplay:
    JSON.stringify([s.foodMeals, s.waterMeals]) === JSON.stringify([goal.foodMeals, goal.waterMeals]),
  flightReplay: s.flights === goal.flights,
  bodyReplay: abs(goal.endWater - a.thermal.water) <= 0.000051 && abs(goal.endEnergy - a.e) <= 0.000051,
}
d.integrity = Object.values(d.checks).every(Boolean)
d.complete = true
save()
console.log(
  d.checks,
  streams.map((r) => r.completeReturns),
)
if (!d.integrity) process.exitCode = 1
