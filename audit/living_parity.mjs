import { existsSync } from 'node:fs'
// Run in two separate processes. The first loads an explicitly selected
// checkout with the survival CLI's layout. The second executes only the
// packed Worker supplied in the HTML, with its own catalog and replay ring.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const [mode] = args
const arg = (key, other = null) => (args.includes(key) ? args[args.indexOf(key) + 1] : other)
const direct = mode === 'raw',
  output = arg('--out')
assert.ok(
  (direct || mode === 'packed') && output,
  'raw --root DIR --out FILE, then packed --html FILE --ref FILE --out FILE',
)
const sceneId = arg('--scene', 'life')
const droplet = ['dropHalf', 'dropFruit', 'dropSmall', 'dropSip', 'dropTaste', 'dropWater', 'dropDry'].includes(
  sceneId,
)
assert.ok(droplet || ['life', 'loomFast', 'loom', 'loomStill'].includes(sceneId))
const over = arg('--steps', '12000')
const count = Number(over)
assert.ok(Number.isInteger(count) && count > 0)
const sha = (x) => createHash('sha256').update(x).digest('hex')
// A droplet placed on the sagittal plane has y = -offset = -0. Plain
// JSON.stringify loses its sign. Preserve it in both independent runs,
// including in the digest of frames which are not written out separately.
const signed = (_, value) => (Object.is(value, -0) ? JSON.rawJSON('-0') : value)
assert.ok(Object.is(JSON.parse(JSON.stringify(-0, signed)), -0))
const root = resolve(arg('--root', '.'))
const withWater = args.includes('--require-water-state') || existsSync(resolve(root,'thirst_circuit/water_readout.mjs'))
const git = (...cmd) => execFileSync('git', ['-C', root, ...cmd], { encoding: 'utf8' }).trim()
const report = {
  mode,
  harnessSha: sha(readFileSync(new URL(import.meta.url))),
  sceneId,
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git(
    'status',
    '--porcelain',
    '--',
    'thirst_circuit',
    'integrated',
    'observe/community',
    'unified',
    'audit',
  ),
  steps: count,
  done: 0,
  complete: false,
  scope:
    (droplet
      ? 'Free droplet trial.'
      : sceneId === 'life'
        ? 'Matched normal release 1/1.'
        : 'Free-body disk comparison.') +
    ' Continuous 10 ms records include pose, hormone variables, actual transfers, absorption, left and right MN9 and walking rates. No episode is skipped.',
  series: [],
  seekChecks: 0,
  firstMeal: null,
  firstDrink: null,
  firstHydration: null,
  firstFlight: null,
  firstRecovery: null,
}
const save = () => {
  writeFileSync(output + '.part', JSON.stringify(report, signed, 2) + '\n')
  renameSync(output + '.part', output)
}
let advance, replay, read
let ref = null
if (direct) {
  const load = (file) => import(pathToFileURL(resolve(root, file)).href)
  if (!existsSync(resolve(root, 'thirst_circuit/peer_cord.mjs'))) await load('unified/native_node.mjs')
  const { scene } = await load('survival3/layout.mjs')
  const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
  const { diskLab } = await load('radial/disk.mjs')
  const cfg = droplet
    ? (await load('meniscus/scenes.mjs')).prepare(sceneId)
    : sceneId === 'life'
      ? scene(1, 1, 'normal')
      : diskLab({ rv: sceneId === 'loomFast' ? 20 : 40, still: sceneId === 'loomStill' })
  const w = new CandidateRoom(cfg)
  const a = w.flies[0],
    b = a.brain,
    c = a.thirstCandidate.circuit
  const sorted = (name) =>
    [...c.g.byType.get(name)].sort((i, j) => c.g.nodes[i].side.localeCompare(c.g.nodes[j].side))
  const receptors=['L','R'].map(side=>c.g.byType.get('LB3a').filter(i=>c.g.nodes[i].side===side))
  const population=ids=>ids.reduce((sum,k)=>sum+c.v[k],0)/ids.length
  const base = sorted('MN9')
  const shaft = ['MN2Da', 'MN2Db', 'MN2V'].map(sorted)
  const mn2 = (j) => shaft.reduce((v, k) => v + c.v[k[j]], 0) / 3
  read = () => ({
    ms: w.ms,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    leg: Array.from(b.legs.phase, Math.fround),
    energy: a.e,
    water: a.thermal.water,
    insulin: a.h.insulin,
    akh: a.h.akh,
    tyramine: a.h.tyramine,
    flights: a.thorax.air.total,
    muscle: [
      Math.max(...b.wings.gf),
      Math.max(...b.wings.long),
      a.thorax.pulses ?? 0,
      a.body.frequency ?? 0,
      a.thorax.force,
    ],
    support: a.mech.foot,
    suspended: Math.min(1, Math.max(0, 1 - a.mech.foot)),
    foodNL: a.stats.foodNL,
    waterNL: a.stats.waterNL,
    dishNL: w.food.map((f) => f.amount * 150),
    mouth: a.proboscis,
    cells: [
      b.legs.state[0],
      b.legs.state[1],
      c.gng458,
      c.bluebell,
      c.gustation.tarsal[0],
      c.gustation.tarsal[1],
      ...c.gustation.water,
      c.v[base[0]],
      c.v[base[1]],
      mn2(0),
      mn2(1),
      (c.gustation.deflection * 0.0873 * 180) / Math.PI,
      b.mouth.open,
      a.thermal.fluid.gut,
      a.thermal.fluid.absorbed,
      a.thermal.fluid.evaporated,
    ],
    ...(withWater ? {waterCells:[
      ...c.gustation.waterTerminals,c.gustation.internalShift,c.gustation.ppkGain,
      ...c.gustation.waterRelease,...receptors.map(population),
      a.digest.crop*150,a.thermal.fluid.pure,a.thermal.fluid.swallowed-a.thermal.fluid.pure,a.thermal.fluid.overflow
    ]}:{}),
  })
  advance = () => w.step()
} else {
  ref = JSON.parse(readFileSync(arg('--ref')))
  assert.ok(ref.complete && ref.steps === count && !ref.gitDirty && ref.gitHead === report.gitHead)
  assert.equal(ref.harnessSha, report.harnessSha, 'Rebuild the raw reference with the identical harness')
  report.referenceCommit = ref.gitHead
  const html = readFileSync(arg('--html'), 'utf8')
  const bundle = JSON.parse(html.split('<script>window.assets=')[1].split('</script>')[0])
  const program = gunzipSync(Buffer.from(bundle.worker, 'base64')).toString()
  report.htmlSha = sha(html)
  report.workerSha = sha(program)
  assert.ok(bundle.integrated && !bundle.central)
  globalThis.self = globalThis
  globalThis.setInterval = () => {}
  let view = null
  globalThis.postMessage = (message) => {
    view = message
  }
  runInThisContext(program)
  const send = (m) => {
    view = null
    self.onmessage({ data: { ...m, epoch: 1 } })
    assert.ok(view && !view.error, view?.error)
  }
  assert.equal(ref.sceneId, sceneId)
  send({ reset: sceneId })
  advance = () => send({ step: 1 })
  read = () => {
    const f = view.frame,
      a = f.flies[0],
      p = a.pose
    return {
      ms: f.ms,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      leg: Array.from(p.leg.slice(0, 6)),
      energy: a.body[0],
      water: a.body[1],
      insulin: a.body[2],
      akh: a.body[3],
      tyramine: a.body[4],
      flights: a.air,
      muscle: [16, 17, 21, 22, 23].map((i) => a.flightCells[i]),
      support: a.flightCells[8],
      suspended: p.suspended,
      foodNL: a.food,
      waterNL: a.water,
      dishNL: f.food.map((q) => q.stock),
      mouth: p.hinge,
      cells: a.oralCells,
      ...(withWater?{waterCells:a.waterCells}:{}),
    }
  }
  replay = (previous, now) => {
    const n = view.cursor
    send({ step: -1 })
    assert.equal(view.cursor, n - 1)
    assert.deepEqual(read(), previous)
    send({ step: 1 })
    assert.equal(view.cursor, n)
    assert.deepEqual(read(), now)
    report.seekChecks++
  }
}
const h = createHash('sha256')
const previousPanel = createHash('sha256')
const seen = () => h.copy().digest('hex')
let previous = read()
report.initial = previous
if (ref) assert.deepEqual(previous, ref.initial)
for (let i = 1; i <= count; i++) {
  advance()
  const q = read()
  assert.equal(q.ms, 10 * i)
  assert.equal(q.cells.length, 17)
  if(withWater){
    assert.equal(q.waterCells.length,14)
    assert.ok(q.waterCells.every(Number.isFinite))
  }
  assert.ok(
    [
      ...q.cells,
      ...q.muscle,
      q.support,
      q.suspended,
      ...q.leg,
      q.x,
      q.y,
      q.z,
      q.yaw,
      q.energy,
      q.water,
      q.insulin,
      q.akh,
      q.tyramine,
      q.foodNL,
      q.waterNL,
    ].every(Number.isFinite),
  )
  h.update(JSON.stringify(q, signed) + '\n')
  if(withWater){
    const {waterCells, ...prior}=q
    previousPanel.update(JSON.stringify(prior, signed)+'\n')
  }
  const meal = q.foodNL > 0 && report.firstMeal === null
  const drink = q.waterNL > 0 && report.firstDrink === null
  if (drink) report.firstDrink = q.ms
  if (q.cells[15] > 0 && q.water > report.initial.water) report.firstHydration ??= q.ms
  if (meal) report.firstMeal = q.ms
  if (q.flights > 0) report.firstFlight ??= q.ms
  if (q.foodNL > 0 && q.energy > report.initial.energy && q.water > report.initial.water && q.cells[15] > 0)
    report.firstRecovery ??= q.ms
  if (
    replay &&
    (meal ||
      drink ||
      q.ms === report.firstHydration ||
      q.ms === report.firstFlight ||
      i === 1 ||
      i % 1000 === 0 ||
      (sceneId !== 'life' && i % 25 === 0))
  )
    replay(previous, q)
  if (i % 100 === 0 || meal || drink || q.ms === report.firstHydration || i === count) {
    const digest = seen()
    const row = { ...q, digest }
    const compare = ref?.series[report.series.length]
    report.series.push(row)
    report.done = i
    if (i % 1000 === 0 || meal || drink || i === count) {
      save()
      console.log(mode, i, q.foodNL, q.waterNL, q.energy, q.water, q.cells[15], q.flights)
    }
    if (ref) {
      if (compare?.digest !== digest) save()
      assert.deepEqual(row, compare, 'Different trace or state at 10 ms step ' + i)
    }
  }
  previous = q
}
report.digest = seen()
if(withWater){
  report.priorFieldsDigest=previousPanel.digest('hex')
  if(ref)assert.equal(report.priorFieldsDigest,ref.priorFieldsDigest)
}
report.complete = true
report.same = ref
  ? report.digest === ref.digest &&
    report.firstMeal === ref.firstMeal &&
    report.firstDrink === ref.firstDrink &&
    report.firstHydration === ref.firstHydration &&
    report.firstFlight === ref.firstFlight &&
    report.series.length === ref.series.length &&
    report.firstRecovery === ref.firstRecovery
  : null
report.recovered = report.firstRecovery !== null
save()
if (ref) assert.equal(report.same, true)
