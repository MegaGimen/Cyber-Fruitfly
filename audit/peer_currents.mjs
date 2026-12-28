// Read-only shadow: deliver the same actual sensory samples and masks to
// the compact subcircuit. It cannot influence the reference trial.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PeerCord, inputOrigin, inputIndex, inputStats, inputGraph } from '../thirst_circuit/peer_cord.mjs'
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const repo = resolve(arg('--source', '.')),
  out = arg('--out'),
  ticks = +arg('--ticks', '400'),
  scene = arg('--scene', 'orchard')
assert.ok(out && !existsSync(out) && Number.isInteger(ticks) && ticks > 0)
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
const load = (k) => import(pathToFileURL(resolve(repo, k)))
const read = (k) => JSON.parse(readFileSync(resolve(repo, k + '.json')))
const sha = () => createHash('sha256')
const r = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--untracked-files=no'),
  scene,
  ticks,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .update(readFileSync(new URL('../thirst_circuit/peer_cord.mjs', import.meta.url)))
    .digest('hex'),
  table: sha()
    .update(readFileSync(new URL('../thirst_circuit/peer_inputs.json', import.meta.url)))
    .digest('hex'),
  anatomy: inputStats,
  scope:
    'Compare the same antenna, tarsal chemosensory and bristle current vectors during a freely moving encounter. Reference controls all actions. No visual current is passed to this small sensory preparation. Full optics remain in the original body.',
  signals: {},
  checks: {},
  frames: [],
}
assert.ok(!r.gitDirty)
function save() {
  writeFileSync(out + '.new', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.new', out)
}
await load('unified/native_node.mjs')
const { preparedGraph } = await load('unified/rivals.mjs')
const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
const { prepare } = await load('integrated/room_catalog.mjs')
const base = preparedGraph()
let retained = 0,
  count = 0
for (let j = 0; j < inputGraph.n; j++) {
  const i = inputOrigin(j)
  for (const k of ['ids', 'sign', 'motor', 'sensory', 'fanIn'])
    assert.equal(inputGraph[k][j], base[k][i], k + ' ' + i)
  const row = base.arbors?.[i] ?? base.links.subarray(base.ptr[i], base.ptr[i + 1])
  let cursor = inputGraph.ptr[j]
  for (const v of row) {
    const q = inputIndex(v & 262143)
    if (q < 0) continue
    const expected = ((v & ~262143) | q) >>> 0
    assert.equal(inputGraph.links[cursor++], expected, 'outgoing ' + i)
    retained += v >>> 18
    count++
  }
  assert.equal(cursor, inputGraph.ptr[j + 1])
}
r.checks.retained = retained === inputStats.contacts && count === inputStats.edges
const social = read('thirst_circuit/social').groups
const display = read('thirst_circuit/display').groups
const native = read('unified/native_ids').indices,
  antenna = read('unified/foreleg_ids').indices
const groups = {
  va: social.va,
  da: social.da,
  tarsal: social.tarsal,
  tactile: display.tactile,
  IR52: read("unified/ir52_ids").indices.flat(),
  seven: display.seven,
  ornVA: antenna.ORN_VA1v,
  ornDA: native.ORN_DA1,
}
for (const [key, ids] of Object.entries(groups)) {
  assert.ok(ids.length && ids.every((i) => inputIndex(i) >= 0), key)
  r.signals[key] = {
    cells: ids.length,
    reference: 0,
    local: 0,
    differing: 0,
    absError: 0,
    firstDifference: null,
    maximumError: 0,
  }
}
const w = new CandidateRoom(prepare(scene), {legacySensory: true})
const a = w.flies.find((x) => x.sex === 'M'),
  q = new PeerCord()
const original = a.rival.sensoryStep
const sig = sha()
let frame = 0,
  systemTime = 0,
  localTime = 0,
  inputs = 0,
  events = 0,
  visited = 0,
  projections = 0
const now = () => process.cpuUsage().user
a.rival.sensoryStep = (c, s, cut, dt) => {
  let then = now()
  for (let j = 0; j < inputGraph.n; j++) {
    const i = inputOrigin(j)
    if (c.current[i] !== q.bank.current[j]) {
      q.inject(i, c.current[i])
      inputs++
    }
  }
  localTime += now() - then
  then = now()
  original(c, s, cut, dt)
  systemTime += now() - then
  then = now()
  // No experimental cell cuts in these trials. Persistent masks still
  // come from the same upstream preparation.
  for (let j = 0; j < inputGraph.n; j++) {
    const i = inputOrigin(j)
    q.silent[i] = c.silent[i]
  }
  q.advance(Math.round(dt * 10000))
  localTime += now() - then
  assert.equal(c.clock, q.clock)
  events += q.fired
  visited += q.visited
  projections += c.visited
  const sample = {}
  for (const [k, ids] of Object.entries(groups)) {
    const p = r.signals[k]
    let x = 0,
      y = 0,
      e = 0
    for (const i of ids) {
      const u = c.spikes[i],
        v = q.spikes[i]
      x += u
      y += v
      e += Math.abs(u - v)
      if (u !== v) {
        p.differing++
        p.maximumError = Math.max(p.maximumError, Math.abs(u - v))
        p.firstDifference ??= { tick: frame + 1, i, id: base.ids[i], ref: u, local: v }
      }
    }
    p.reference += x
    p.local += y
    p.absError += e
    sample[k] = [x, y, e]
  }
  sig.update(JSON.stringify(sample))
  frame++
  if (frame % 10 === 0) r.frames.push({ frame, sample })
}
for (let i = 0; i < ticks; i++) {
  w.step()
  if ((i + 1) % 100 === 0) {
    console.log('step', w.ms, inputs, events, systemTime, localTime)
    save()
  }
}
r.checks.passive = frame === ticks && w.flies.every((q) => q.alive) && w.maxError < 1e-5
r.checks.positive = inputs > 0 && events > 0 && r.signals.ornVA.reference > 0 && r.signals.va.reference > 0
r.checks.exact = Object.values(r.signals).every((s) => s.absError === 0)
r.measurements = {
  frame,
  changes: inputs,
  localSpikes: events,
  visited,
  referenceVisited: projections,
  referenceUS: systemTime,
  localUS: localTime,
}
r.digest = sig.digest('hex')
r.complete = true
r.allPassed = Object.values(r.checks).every(Boolean)
assert.equal(r.gitHead, git('rev-parse', 'HEAD'))
save()
console.log(r.checks, r.measurements)
if (!r.allPassed) process.exitCode = 1
