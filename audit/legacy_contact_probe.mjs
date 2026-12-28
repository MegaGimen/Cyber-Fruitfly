// Follow the archived 524c0f7 checkpoint under its intact factory bindings
// until the first different DN update, or the requested pre-registered time.
// No sensory stimulus is injected. Count dropped visual currents separately
// from changes to the recipient cells after rectification.
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const [repo, folder, output, endHour] = process.argv.slice(2)
const root = resolve(repo)
const get = (f) => import(pathToFileURL(join(root, f)))
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const commit = git('rev-parse', 'HEAD')
assert.equal(commit, git('rev-parse', '524c0f7^{commit}'))
assert.equal(git('status', '--porcelain', '--untracked-files=no'), '')
const { CandidateRoom } = await get('thirst_circuit/candidate.mjs')
const { restoreCandidate } = await get('thirst_circuit/checkpoint.mjs')
const { scene } = await get('survival3/layout.mjs')
const { projectionInto, dn } = await get('radial/launch.mjs')
const state = JSON.parse(readFileSync(join(folder, 'state.json')))
const raw = readFileSync(join(folder, state.name))
const { w } = restoreCandidate(
  raw,
  () => {
    const w = new CandidateRoom(scene(1, 1, state.mode))
    for (const a of w.flies) a.brain.wings.ltct = a.brain.environment.flight
    return { w, meta: {} }
  },
  state.tag,
)
const a = w.flies[0],
  b = a.brain,
  c = a.thirstCandidate.circuit,
  e = b.environment,
  f = e.flight,
  p = f.maintenance
assert.ok(Object.hasOwn(f, 'afferents') && Object.hasOwn(p, 'add') && f.extraProjection)
const record = {
  commit,
  sha256: createHash('sha256').update(raw).digest('hex'),
  start: w.ms,
  mode: state.mode,
  calls: 0,
  rawHits: 0,
  firstHit: null,
  max: 0,
  changedAt: null,
  events: [],
  through: w.ms,
}
const before = Float64Array.from(f.drive),
  u = Float64Array.from(f.drive)
const add = p.add,
  receive = f.afferents
let hit = false
f.afferents = function (brain, s, cut) {
  assert.ok(!cut.voluntary && !cut.initiation && !cut.flight)
  const gate = brain.wings.arrest
  if (
    brain.food !== 0 ||
    e.janu !== 0 ||
    e.lal[0] !== c.lalOut[0] ||
    e.lal[1] !== c.lalOut[1] ||
    e.halt.some((v, i) => v !== c.v[c.gng458Idx[i]])
  ) {
    record.unverifiedInput = w.ms
    return receive.call(this, brain, s, cut)
  }
  before.set(f.drive)
  receive.call(this, brain, s, cut)
  record.calls++
  if (hit) {
    const bias = 0.18 + 0.4 * gate + 0.23 * brain.brake
    for (let i = 0; i < u.length; i++) {
      const alt = before[i] + 0.4 * (Math.max(0, Math.tanh(u[i] - bias)) - before[i])
      if (alt !== f.drive[i]) {
        record.changedAt = { ms: w.ms, slot: i, cell: dn[i], intact: f.drive[i], without: alt, bias }
        break
      }
    }
  }
}
p.add = function (current, unloaded) {
  u.set(current)
  add.call(this, current, unloaded)
  const peak = f.extraProjection.last
  hit = peak > 0
  if (!hit) return
  record.firstHit ??= w.ms
  record.rawHits++
  record.max = Math.max(record.max, peak)
  for (let i = 0; i < u.length; i++) u[i] += p.returned[i]
  const check = Float64Array.from(u)
  projectionInto(b.wings.expanding, check, 1 / 3700)
  assert.deepEqual(check, current)
}
const save = () => {
  record.events = w.firedScheduledEvents
  record.through = w.ms
  record.tail = [a.x, a.y, a.e, a.thermal.water, a.stats.foodNL, a.stats.waterNL, a.thorax.air.total]
  writeFileSync(output + '.tmp', JSON.stringify(record, null, 2) + '\n')
  renameSync(output + '.tmp', output)
  console.log(record.through, record.rawHits, record.max, record.changedAt ?? record.unverifiedInput)
}
while (w.ms < Number(endHour) * 3600000 && a.alive && !record.changedAt && !record.unverifiedInput) {
  w.step()
  if (record.calls === 1 || w.ms % 300000 === 0) save()
}
save()
