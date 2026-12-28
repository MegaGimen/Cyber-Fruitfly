// A short negative control can miss self-recruitment much later. Resume
// from immutable adult checkpoints, never infer behavior from their age.
// The two signed input components below are recomputed independently
// from the weights delivered with the specimen.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const repo = resolve(opt('--source', '.')),
  start = opt('--start'),
  end = opt('--end'),
  out = opt('--out')
assert.ok(
  start && end && out && !existsSync(out),
  'Use --start and --end checkpoint directories and a fresh --out',
)
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const clean = () => git('status', '--porcelain', '--untracked-files=no') === ''
const head = git('rev-parse', 'HEAD')
assert.ok(clean())
const load = (name) => import(pathToFileURL(resolve(repo, name)))
const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
const { restoreCandidate } = await load('thirst_circuit/checkpoint.mjs')
const { scene } = await load('survival3/layout.mjs')
const { projectors } = await load('motor/subgraph.mjs')
const network = JSON.parse(readFileSync(join(repo, 'reproduction/male.json')))
const { P } = projectors({
  ...network,
  cells: Object.fromEntries(Object.entries(network.cells).map(([i, e]) => [i, [e[0], e[1], 0, e[2]]])),
})
const sha = () => createHash('sha256')
const { max, abs, min } = Math
const brief = (x) => +x.toFixed(7)
function open(folder) {
  const h = JSON.parse(readFileSync(join(folder, 'state.json')))
  assert.equal(git('rev-parse', h.gitHead + '^{commit}'), head)
  const data = readFileSync(join(folder, h.name))
  assert.equal(h.mode, 'normal')
  const conf = scene(1, 1, h.mode)
  const { w } = restoreCandidate(data, () => ({ w: new CandidateRoom(conf), meta: {} }), h.tag)
  assert.equal(w.ms, h.ms)
  assert.equal(w.flies.length, 1)
  return {
    w,
    meta: { ms: h.ms, mode: h.mode, tag: h.tag, seed: h.seed, sha256: sha().update(data).digest('hex') },
  }
}
function readout(w) {
  const a = w.flies[0],
    e = a.reproductive.engagement,
    z = e.terminal,
    c = a.thirstCandidate.circuit
  const v = a.thermal.fluid
  return {
    ms: w.ms,
    alive: a.alive,
    id: a.id,
    pose: [a.x, a.y, a.z, a.yaw],
    stock: w.food.map((f) => f.amount),
    first: a.stats.firstDraw,
    last: a.stats.lastDraw,
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    liquid: [v.swallowed, v.absorbed, v.overflow],
    water: a.thermal.water,
    energy: a.e,
    crop: a.digest.crop,
    flights: a.thorax.air.total,
    spikes: [...z.total],
    fore: [...z.foreForce],
    curl: e.curl,
    MN9: c.mn9,
    asp: max(...c.aspDrive),
    synaptic: [...z.asp],
    contact: z.peerTouchTicks,
    drive: [...e.p1Current],
    state: sha()
      .update(new Uint8Array(c.v.buffer, c.v.byteOffset, c.v.byteLength))
      .digest('hex'),
  }
}
function signature(w) {
  return JSON.parse(JSON.stringify(readout(w)))
}
const startPoint = open(start),
  w = startPoint.w
const finish = open(end)
assert.ok(
  finish.meta.ms > startPoint.meta.ms &&
    finish.meta.tag === startPoint.meta.tag &&
    finish.meta.seed === startPoint.meta.seed,
)
const expected = signature(finish.w)
delete finish.w
const cutNames = opt('--cuts', '').split(',').filter(Boolean)
if (cutNames.length) for (const key of cutNames) w.cut[key] = true
const r = {
  gitHead: head,
  gitDirty: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  start: startPoint.meta,
  end: finish.meta,
  cutNames,
  complete: false,
  scope:
    'One solitary male with no added stimuli. The post-synaptic input at each aSP22 equals the sum of courtship afferents, sensory projections, ascending song feedback and recurrent release. Interventions, if any, begin only at the starting checkpoint.',
  initial: signature(w),
  expected,
  first: {},
  maxima: {},
  samples: [],
  firstRecruitment: null,
  firstDrawDuring: null,
  episodes: 0,
  activeTicks: 0,
  spikeTicks: 0,
  releasedDuringNL: [0, 0],
  drawWithRelease: [0, 0],
  contactMismatch: 0,
  maxInputError: 0,
  maxSourceError: 0,
}
const a = w.flies[0],
  b = a.brain,
  t = a.thirstCandidate,
  c = t.circuit,
  g = c.g,
  e = a.reproductive.engagement,
  z = e.terminal,
  u = a.reproductive.song
const ids = (k) => g.byType.get(k)
const labs = [...ids('MN6'), ...ids('MN7')]
const peak = (arr, indices) => indices.reduce((s, i) => max(s, arr[i]), 0)
const labDrive = () => peak(c.aspDrive, labs)
const previous = new Float64Array(2),
  an = new Float64Array(2),
  loop = new Float64Array(2)
const sensors = Object.keys(network.edges).filter((k) => k.endsWith('>an'))
const hash = sha()
const bins = Array.from({ length: 2 }, () => ({ positive: 0, negative: 0, an: 0, feedback: 0, sensory: 0 }))
function snapshot() {
  const state = signature(w)
  const sums = Object.fromEntries(
    sensors.map((k) => {
      const rate = new Float64Array(e.an.length)
      P[k](u[k.split('>')[0]], rate)
      return [k, Array.from(rate, brief)]
    }),
  )
  const rows = network.edges['an>engage'],
    up = []
  for (let h = 0; h < rows.length; h += 3) {
    const [j, i, n] = [rows[h], rows[h + 1], rows[h + 2]]
    const cell = network.cells[network.groups.an[i]]
    up.push([cell[0], cell[1], j, n, e.an[i], n * cell[2] * e.an[i]])
  }
  return {
    state,
    sums,
    ascending: up.sort((l, r) => abs(r[5]) - abs(l[5])),
    streams: [...e.p1Current, ...z.synaptic, ...an, ...loop],
    rate: [...z.firing],
    PIP: [...u.pip],
    PMP: [...u.pmp],
  }
}
function save() {
  writeFileSync(out + '.part', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.part', out)
}
let steps = 0,
  prevActive = false
const startDraw = [...a.stats.intakeBySource]
let highRecord = 0
while (w.ms < r.end.ms && a.alive) {
  previous.set(e.engage)
  const used = labDrive()
  const before = [...a.stats.intakeBySource],
    f0 = a.stats.foodNL,
    w0 = a.stats.waterNL
  w.step()
  steps++
  P['an>engage'](e.an, an.fill(0))
  P['engage>engage'](previous, loop.fill(0))
  for (let i = 0; i < 2; i++) {
    const averaged = e.p1Current[i] + (z.eventCurrent?.[i]??0)
    const excitation = averaged + z.synaptic[i] + an[i] + loop[i]
    r.maxInputError = max(r.maxInputError, abs(excitation - z.asp[i]))
    bins[i].positive += max(0, averaged)
    bins[i].negative += min(0, averaged)
    bins[i].an += an[i]
    bins[i].feedback += loop[i]
    bins[i].sensory += z.synaptic[i]
  }
  const drive = labDrive(),
    spikes = z.events[0] + z.events[1]
  const data = {
    food: a.stats.foodNL,
    water: a.stats.waterNL,
    bodyWater: a.thermal.water,
    energy: a.e,
    osmotic: a.stimulus.thirst,
    crop: a.digest.crop,
    overflow: a.thermal.fluid.overflow,
    MN9: c.mn9,
    labellar: peak(c.v, labs),
    waterTaste: max(...c.gustation.water),
    legTaste: max(...c.gustation.tarsal),
    P1: b.P1,
    pip: max(...u.pip),
    pmp: max(...u.pmp),
    dpr: max(...u.dpr),
    vpr: max(...u.vpr),
    tn: max(...u.tn),
    sound: a.muscle.song,
    curl: e.curl,
    events: spikes,
    total: z.total[0] + z.total[1],
    priorLab: used,
    courtLab: drive,
    partner: z.peerTouchTicks,
    open: b.mouth.open,
    pcIn: max(...e.p1Current),
    external: max(...z.synaptic),
    an: max(...an),
    loop: max(...loop),
    current: max(...z.asp),
    speed: a.speed,
  }
  const active = drive > 1e-5
  if (active) {
    r.activeTicks++
    if (!prevActive) r.episodes++
  }
  prevActive = active
  if (spikes) {
    r.spikeTicks++
    r.firstRecruitment ??= snapshot()
  }
  for (let i = 0; i < w.food.length; i++) {
    const item = w.food[i],
      fresh = a.stats.intakeBySource[i] - before[i]
    if (fresh > 0) {
      if (a.jaw.last?.index !== i || !a.jaw.last?.valve) r.contactMismatch++
      if (used > 1e-5) {
        r.drawWithRelease[+item.pure] += fresh
        r.firstDrawDuring ??= snapshot()
      }
    }
  }
  if (used > 1e-5) {
    r.releasedDuringNL[0] += a.stats.foodNL - f0
    r.releasedDuringNL[1] += a.stats.waterNL - w0
  }
  const row = [w.ms, ...Object.values(data)]
  assert.ok(row.every(Number.isFinite))
  if (!r.columns) r.columns = ['ms', ...Object.keys(data)]
  hash.update(JSON.stringify(row))
  let special = false
  for (const [k, v] of Object.entries(data)) {
    r.maxima[k] = max(v, r.maxima[k] ?? -Infinity)
    if (v > 1e-5 && !r.first[k]) {
      r.first[k] = w.ms
      special = true
    }
  }
  if (drive > highRecord) {
    highRecord = drive
    r.peakRecruitment = snapshot()
  }
  if (steps % 50 === 0 || special || w.ms === r.end.ms) r.samples.push(row.map(brief))
  if (steps % 1000 === 0) {
    save()
    console.log(
      'at',
      w.ms,
      brief(a.stats.foodNL),
      brief(a.stats.waterNL),
      r.activeTicks,
      data.total,
      r.first.events,
      r.maxInputError,
    )
  }
}
r.observed = signature(w)
r.trialTicks = steps
r.digest = hash.digest('hex')
for (let i = 0; i < w.food.length; i++)
  r.maxSourceError = max(
    r.maxSourceError,
    abs((r.initial.stock[i] - w.food[i].amount) * 150 - (a.stats.intakeBySource[i] - startDraw[i])),
  )
r.meanStreams = bins.map((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x / steps])))
r.sameAsContinuous = JSON.stringify(r.expected) === JSON.stringify(r.observed)
r.checks = {
  wholeWindow: w.ms === r.end.ms,
  noAddedPeers: w.flies.length === 1 && z.peerTouchTicks === 0,
  inputs: r.maxInputError < 1e-9,
  bookkeeping: r.maxSourceError < 1e-5 && r.contactMismatch === 0,
}
if (!cutNames.length) r.checks.restore = r.sameAsContinuous
r.integrity = Object.values(r.checks).every(Boolean)
r.specificity = {
  zeroSpikes: r.spikeTicks === 0,
  noOralTransfer: r.activeTicks === 0,
  uncontaminatedDraw: r.drawWithRelease[0] === 0 && r.drawWithRelease[1] === 0,
}
r.allPassed = r.integrity && Object.values(r.specificity).every(Boolean)
assert.ok(clean() && git('rev-parse', 'HEAD') === r.gitHead)
r.complete = true
save()
console.log('result', r.checks, r.specificity, r.first.events, r.drawWithRelease)
if (!r.allPassed) process.exitCode = 1
