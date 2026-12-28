// Test whether an ongoing meal is held by neural memory, ongoing sensory
// input or simple mechanics. Resume an actual meal and compare exactly
// the same pose and fluid inventory. No target or desired food is supplied.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const root = resolve(opt('--source', '.')),
  start = opt('--start'),
  out = opt('--out'),
  ticks = Number(opt('--ticks', 300))
assert.ok(start && out && !existsSync(out) && Number.isInteger(ticks) && ticks >= 100)
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim()
const sha = () => createHash('sha256')
const source = (k) => import(pathToFileURL(resolve(root, k)))
const h = JSON.parse(readFileSync(resolve(start, 'state.json')))
const bin = readFileSync(resolve(start, h.name))
const { scene } = await source('survival3/layout.mjs')
const { restoreCandidate } = await source('thirst_circuit/checkpoint.mjs')
const { CandidateRoom } = await source('thirst_circuit/candidate.mjs')
const current = git('rev-parse', 'HEAD')
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
assert.equal(git('rev-parse', h.gitHead), current)
assert.ok(clean() && h.mode === 'normal')
const cfg = scene(1, 1, h.mode)
assert.equal(h.seed, cfg.seed)
const r = {
  gitHead: current,
  gitDirty: false,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  checkpoint: { ms: h.ms, tag: h.tag, hash: sha().update(bin).digest('hex') },
  ticks,
  scope:
    'Acute interventions on a free animal in the original room. Distinguish source withdrawal and delayed swallow, and the mechanics of crop filling. Sampled presynaptic drive is a structural snapshot, not an integration over a substep.',
  arms: {},
  checks: {},
}
function save() {
  writeFileSync(out + '.part', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max, abs } = Math
const qmean = (x) => x.reduce((s, v) => s + v, 0) / x.length
const peak = (x) => x.reduce((s, v) => max(s, v), 0)
const compact = (v) => +v.toFixed(9)
function trial(cut) {
  const { w } = restoreCandidate(bin, () => ({ w: new CandidateRoom(structuredClone(cfg)), meta: {} }), h.tag)
  assert.ok(w.ms === h.ms && w.flies.length === 1)
  const a = w.flies[0],
    c = a.thirstCandidate.circuit,
    brain = a.brain,
    t = c.gustation,
    p = a.reproductive.engagement
  const get = (k) => Array.from(c.g.byType.get(k) ?? [])
  const summary = (k) => qmean(get(k).map((i) => c.v[i]))
  function afferents(type) {
    const table = {}
    for (const to of get(type)) {
      const denom = c.g.dendriticLoad[to] || c.g.inSum[to]
      for (const [i, n] of c.g.incoming[to]) {
        const k = c.g.nodes[i].type
        table[k] = (table[k] ?? 0) + (c.v[i] * n) / denom
      }
    }
    return Object.entries(table)
      .sort((a, b) => abs(b[1]) - abs(a[1]))
      .slice(0, 9)
  }
  const projection = () =>
    Object.fromEntries(['MN9', 'MN7', 'GNG588', 'GNG228', 'GNG108'].map((t) => [t, afferents(t)]))
  const read = () => ({
    ms: w.ms,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    water: a.thermal.water,
    energy: a.e,
    waterNL: a.stats.waterNL,
    foodNL: a.stats.foodNL,
    sourceNL: a.stats.intakeBySource.reduce((y, v) => y + v, 0),
    oralNL: a.digest.volume * 150,
    cropNL: a.digest.crop * 150,
    gutWaterNL: a.thermal.fluid.gut,
    overflow: a.thermal.fluid.overflow,
    AKH: a.h.akh,
    insulin: a.h.insulin,
    satiety: a.h.satiety,
    ISN: summary('ISN'),
    BiT: summary('PRW004'),
    RA: summary('PRW075'),
    IPC: summary('IPC'),
    tasteWater: peak(t.water),
    lipSugar: peak(t.sweet),
    legSugar: peak(t.tarsal),
    segments: peak(t.segments),
    LB3a: summary('LB3a'),
    LB3b: summary('LB3b'),
    LB3c: summary('LB3c'),
    LgAG2: summary('LgAG2'),
    LgLG4: summary('LgLG4'),
    GNG588: summary('GNG588'),
    GNG228: summary('GNG228'),
    GNG108: summary('GNG108'),
    GNG175: summary('GNG175'),
    GNG458: summary('GNG458'),
    MN9: c.mn9,
    MN4: c.mn4,
    labL: c.labL,
    labR: c.labR,
    gate: a.oral.gate,
    open: brain.mouth.open,
    valve: +!!a.jaw.last?.valve,
    sourceIndex: a.jaw.last?.index ?? -1,
    lips: peak(a.stimulus.lipTouch),
    activity: p.curl,
    aspDrive: peak(c.aspDrive),
    aspLeft: p.terminal.total[0],
    aspRight: p.terminal.total[1],
  })
  const s = {
    cut,
    start: read(),
    incoming: projection(),
    lastDrawMs: null,
    drawTicks: 0,
    lipTicks: 0,
    activeSourceTicks: 0,
    lateDrawNL: 0,
    lateSwallowedNL: 0,
    miss: 0,
    maxError: 0,
    samples: [],
    stock: w.food.map((f) => f.amount),
  }
  if (!r.columns) r.columns = Object.keys(s.start)
  assert.ok(s.start.open > 0 && a.alive, 'Checkpoint must be within an active meal')
  Object.assign(w.cut, cut)
  const sig = sha()
  const beforeSources = [...a.stats.intakeBySource]
  let b = s.start
  for (let step = 0; step < ticks; step++) {
    w.step()
    const t = read(),
      row = Object.values(t)
    if (!row.every(Number.isFinite))
      throw Error('nonfinite fields ' + Object.keys(t).filter((k) => !Number.isFinite(t[k])))
    const draw = t.sourceNL - b.sourceNL
    if (draw > 1e-9) {
      s.drawTicks++
      if (!t.valve || t.sourceIndex < 0 || a.stats.intakeBySource[t.sourceIndex] <= beforeSources[t.sourceIndex])
        s.miss++
      s.lastDrawMs = t.ms
    }
    if (t.lips > 0) s.lipTicks++
    if (t.valve) s.activeSourceTicks++
    if (step >= Math.floor(ticks / 2)) {
      s.lateDrawNL += draw
      s.lateSwallowedNL += t.waterNL + t.foodNL - b.waterNL - b.foodNL
    }
    for (let k = 0; k < w.food.length; k++) beforeSources[k] = a.stats.intakeBySource[k]
    assert.ok(a.alive)
    s.maxError = max(s.maxError, w.maxError)
    sig.update(JSON.stringify(row))
    if (step % 10 === 9 || step < 5) s.samples.push(row.map(compact))
    b = t
  }
  s.digest = sig.digest('hex')
  s.end = b
  s.totalDrawNL = b.sourceNL - s.start.sourceNL
  s.totalSwallowedNL = b.waterNL + b.foodNL - s.start.waterNL - s.start.foodNL
  s.massError = abs(s.totalDrawNL - s.totalSwallowedNL - (b.oralNL - s.start.oralNL))
  s.stockLostNL = s.stock.map((v, j) => (v - w.food[j].amount) * 150)
  s.sourceError = abs(s.stockLostNL.reduce((a, b) => a + b) - s.totalDrawNL)
  s.lastInput = projection()
  return s
}
for (const [name, cut] of Object.entries({
  intact: {},
  noTarsi: { tarsus: true },
  noLips: { labellar: true },
  noTaste: { taste: true },
  noPiezo: { Piezo: true },
  legsOffStretchOff: { tarsus: true, Piezo: true },
  noMN9: { MN9: true },
  noRA: { PRW075: true },
  noBit: { BiT: true },
  reconnect: {},
})) {
  const arm = trial(cut)
  r.arms[name] = arm
  console.log(
    name,
    arm.totalDrawNL.toFixed(5),
    arm.lateDrawNL.toFixed(5),
    arm.end.open.toFixed(5),
    arm.end.MN9.toFixed(5),
    arm.lastDrawMs,
  )
  save()
  globalThis.gc?.()
}
const q = r.arms,
  rows = Object.values(q)
r.checks = {
  identicalStart: rows.every((s) => JSON.stringify(s.start) === JSON.stringify(q.intact.start)),
  reconnect: q.intact.digest === q.reconnect.digest,
  integrity: rows.every((s) => s.miss === 0 && s.massError < 1e-6 && s.sourceError < 1e-6 && s.maxError < 1e-5),
  liquidLeft: rows.every((s) => s.stock.every((v, i) => 150 * v > s.stockLostNL[i])),
  actuator: q.intact.lateDrawNL > 0 && q.noMN9.lateDrawNL < 1e-7,
  noChemicalLatch: q.noTaste.lateDrawNL < 1e-7,
}
r.outcome = {
  needsTarsalTaste: q.noTarsi.lateDrawNL < 1e-7,
  needsLipTaste: q.noLips.lateDrawNL < 1e-7,
  stretchEffectNL: q.noPiezo.totalDrawNL - q.intact.totalDrawNL,
  durationEffectMs: (q.noPiezo.drawTicks - q.intact.drawTicks) * 10,
}
r.allPassed = Object.values(r.checks).every(Boolean)
r.complete = true
assert.ok(clean() && git('rev-parse', 'HEAD') === r.gitHead)
save()
console.log(r.checks, r.outcome)
if (!r.allPassed) process.exitCode = 1
