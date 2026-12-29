// Passive somatosensory attribution. Probe the actual intact mouth and
// retain per-tick upstream and downstream observations, including failures.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const [repo, out, scene = 'pool', seconds = '5', mask = ''] = process.argv.slice(2)
const n = Number(seconds) * 100
assert.ok(!existsSync(out) && Number.isInteger(n) && n > 0)
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8' }).trim()
const load = (name) => import(pathToFileURL(resolve(repo, name + '.mjs')))
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/room_catalog')
const cut = {}
for (const k of mask.split(',').filter(Boolean)) {
  if (/^\d+$/.test(k)) (cut.bodyIds ??= []).push(+k)
  else if (k.startsWith('without-')) cut.touchWithout = k.slice('without-'.length)
  else cut[k] = true
}
const cfg = prepare(scene),
  w = new CandidateRoom(cfg, { cut }),
  a = w.flies[0],
  t = a.thirstCandidate.circuit,
  g = t.g,
  q = t.shafts
const hash = () => createHash('sha256'),
  sense = hash(),
  central = hash(),
  motion = hash()
const { abs, max } = Math
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !clean(),
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  complete: false,
  scene,
  cut,
  ticks: n,
  initial: cfg,
  scope:
    'Activity and new tactile charge are sampled directly, never inferred from movement. The mapping of shafts to afferents and the conversion of immersion to bending are uncertain. Current is not an EPSP. No actuator intervention.',
  activeSiteSteps: 0,
  excessSteps: 0,
  distinct: [],
  first: {},
  last: {},
  duration: {},
  peak: {},
  frames: [],
  error: 0,
  maxError: 0,
}
assert.ok(!d.gitDirty && q && t.mouthContact)
const ids = JSON.parse(readFileSync(resolve(repo, 'motor/oral.json')))
d.distinct = ids.groups.bristle.map((i) => [ids.cells[i][0], ids.cells[i][2] - 1, 0, 0, 0])
const channels =
  'LB3a LB3b LB3c PhG1a PhG1b PhG3 PhG4 GNG089 GNG015 GNG054 GNG192 GNG252 GNG241 GNG228 ANXXX462a GNG042 GNG175 GNG229 GNG132 GNG215 GNG588 DNge173 DNge174 GNG143 GNG108 GNG120 GNG094 GNG458 MN9 MN6 MN7 MN4a MN4b'
    .split(' ')
    .map((k) => [k, g.byType.get(k)])
const relevant = 'GNG089 GNG015 GNG054 GNG192 GNG252 GNG241 GNG042 GNG120'
  .split(' ')
  .map((k) => [k, g.byType.get(k)])
const amount = () => w.food.reduce((v, f) => v + f.amount * 150, 0)
const init = amount()
const observe = (key, condition) => {
  if (condition) {
    d.first[key] ??= w.ms
    d.last[key] = w.ms
    d.duration[key] = (d.duration[key] ?? 0) + 10
  }
}
let previous = 0,
  withdrawn = 0
for (let i = 0; i < n; i++) {
  w.step()
  const s = a.stimulus,
    o = a.oral,
    m = a.brain.mouth,
    r = a.stats,
    draw = init - amount(),
    total = r.foodNL + r.waterNL
  const v = {
    ms: w.ms,
    foot: max(...s.waterPads),
    wet: max(...s.lipTouch),
    site: q.active,
    high: q.high,
    depth: max(...q.depth),
    hairL: 0,
    hairR: 0,
    bristle: max(...o.bristle),
    pharynx: max(...o.pharynx),
    gross: total,
    food: r.foodNL,
    water: r.waterNL,
    draw,
    newDraw: draw - withdrawn,
    intake: total - previous,
    inMouth: a.digest.volume * 150,
    crop: a.digest.crop * 150,
    release: max(...t.gustation.waterRelease),
    chem: max(...t.gustation.sweet),
    throat: t.motif.water,
    sugarTaste: t.motif.sugar,
    MN9avg: t.mn9,
    hinge: m.hinge,
    labL: m.lab[0],
    labR: m.lab[1],
    gate: o.gate,
    pressure: a.brain.feeding.swallow,
    low: a.jaw.last?.low ?? null,
    actual: a.jaw.last?.valve?.low ?? null,
    body: a.thermal.water,
    x: a.x,
    y: a.y,
    z: a.z,
  }
  for (let j = 0; j < q.hz.length; j++) {
    const h = d.distinct[j]
    if (q.hz[j] > 0) {
      h[2]++
      if (h[1]) v.hairR++
      else v.hairL++
    }
    h[3] = max(h[3], q.depth[j])
    h[4] = max(h[4], q.hz[j])
  }
  for (const [k, ii] of channels) v[k] = max(...ii.map((j) => t.v[j]))
  for (const [k, ii] of relevant) v[k + 'Touch'] = ii.reduce((s, j) => s + t.mouthContact[j], 0)
  d.activeSiteSteps += q.active
  d.excessSteps += q.high
  d.error = max(d.error, abs(draw - total - v.inMouth))
  d.maxError = max(d.maxError, w.maxError)
  assert.equal(v.site, v.hairL + v.hairR)
  assert.ok(v.newDraw < 1e-8 || v.wet > 0)
  if (!cut.bundleBristles) assert.equal(q.at, w.ms)
  for (const [k, x] of Object.entries(v))
    if (x !== null) {
      assert.ok(Number.isFinite(x), k)
      d.peak[k] = max(d.peak[k] ?? -Infinity, x)
    }
  observe('physicalPad', v.foot > 0)
  observe('physicalLip', v.wet > 0)
  observe('physicalShaft', q.active > 0)
  observe('draw', v.newDraw > 1e-8)
  observe('intake', v.intake > 1e-8)
  observe('motor', t.mn9 > 0.05)
  d.columns ??= Object.keys(v)
  if (w.ms <= 2600 || i % 10 === 0 || i === n - 1)
    d.frames.push(Object.values(v).map((x) => (x === null ? null : +x.toPrecision(7))))
  previous = total
  withdrawn = draw
  sense.update(JSON.stringify([...o.bristle, ...o.pharynx, ...t.gustation.waterRelease]))
  central.update(t.v)
  motion.update(
    JSON.stringify([w.ms, a.x, a.y, a.z, a.yaw, a.proboscis, r.waterNL, r.foodNL, ...m.lab, m.open, draw]),
  )
  d.end = v
}
d.sense = sense.digest('hex')
d.neural = central.digest('hex')
d.motion = motion.digest('hex')
d.gitDirty = !clean()
d.integrity = !d.gitDirty && d.error < 1e-7 && d.maxError < 1e-7
d.complete = true
writeFileSync(out + '.part', JSON.stringify(d) + '\n')
renameSync(out + '.part', out)
console.log(
  scene,
  cut,
  'nL',
  d.end.gross,
  'contact',
  d.duration.physicalLip,
  d.duration.physicalShaft,
  'peak',
  d.peak.site,
  'high',
  d.excessSteps,
  d.activeSiteSteps,
  d.error,
)
assert.ok(d.integrity)
