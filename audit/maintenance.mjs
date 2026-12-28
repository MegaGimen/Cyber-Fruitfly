// Causal checks for grooming and stance, with continuous 3-D stepping.
// No member of the simulated world reads this file or a trial label.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import extra from '../thirst_circuit/maintenance.json' with { type: 'json' }
import { prepare } from '../integrated/scenes.mjs'

function trial(key, cut = {}, mode = 'intact', steps = 350) {
  const factory = () => ({ w: new CandidateRoom(prepare(key), { cut }) })
  let { w } = factory()
  let near = 0,
    after = 0,
    front = 0,
    hind = 0,
    overlap = 0,
    at = null,
    friction = 0,
    loaded = 0
  const peak = { front: 0, hind: 0, brk: 0, adn: 0, sweep: 0, mid: 0, posterior: 0 }
  const hash = createHash('sha256')
  if (mode === 'legacy') {
    const b = w.flies[0].brain
    const fn = b.update.bind(b)
    b.update = (s, ...rest) => {
      s.groomReflex = w.steps % 2 ? 1e3 : -1e3
      return fn(s, ...rest)
    }
  }
  for (let t = 0; t < steps; t++) {
    if (mode === 'restart' && t === 102) {
      const snap = saveCandidate({ w }, 'dust-v1')
      w = restoreCandidate(snap, factory, 'dust-v1').w
    }
    const a = w.flies[0]
    const { x, y } = a
    w.step()
    const n = a.clean,
      c = a.thirstCandidate.circuit,
      m = c.maintenance
    const dis = Math.hypot(a.x - x, a.y - y)
    if (w.ms >= 500 && w.ms < 2500) near += dis
    if (w.ms > 8000) after += dis
    peak.front = Math.max(peak.front, n.care.level)
    peak.hind = Math.max(peak.hind, ...n.back.level)
    peak.adn = Math.max(peak.adn, ...m.adn)
    peak.sweep = Math.max(peak.sweep, ...m.sweep)
    peak.brk = Math.max(peak.brk, ...m.brk)
    peak.mid = Math.max(peak.mid, m.segments[1])
    peak.posterior = Math.max(peak.posterior, m.segments[2])
    if (n.care.level > 0.1) front++
    if (Math.max(...n.back.level) > 0.1) hind++
    if (n.care.level > 0.1 && Math.max(...n.back.level) > 0.1) overlap++
    if (at === null && n.reach > 0.001) at = w.ms
    if (m.support > 0 && a.mech.foot > 0) loaded++
    friction += n.contact[0]
    for (let k = 0; k < 3; k++) {
      const present = k === 0 ? n.head : n.back.load[k - 1]
      assert.ok(Math.abs(n.deposited[k] - present - n.contact[k]) < 1e-8, 'particle balance')
    }
    hash.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.thermal.water,
        a.e,
        n.head,
        n.back.load,
        n.contact,
        n.care.level,
        n.back.level,
        a.brain.advance,
        c.dng100,
        m.segments,
        n.motion,
        a.drive.gait,
      ]),
    )
  }
  assert.ok(w.maxError < 1e-5 && w.flies[0].alive)
  const n = w.flies[0].clean
  const out = {
    key,
    mode,
    ms: w.ms,
    onsetMs: at,
    front,
    hind,
    overlap,
    loaded,
    travelDuringMm: near,
    travelAfter8sMm: after,
    peak,
    cleared: [...n.contact],
    remaining: [n.head, ...n.back.load],
    meanHeadRemovalSoFar: friction / steps,
    hash: hash.digest('hex'),
  }
  globalThis.gc?.()
  return out
}
export function runMaintenance({ quiet = false } = {}) {
  const brakeCells = extra.groups.brk.map((i) => extra.cells[i][0])
  const motorIds = extra.groups.adn.concat(extra.groups.sweep).map((i) => extra.cells[i][0])
  const cases = {
    mixed: ['dustMixed'],
    clean: ['openFed'],
    head: ['dustHead'],
    back: ['dustBack'],
    brk: ['dustMixed', { BRK: true }],
    brkIds: ['dustMixed', { bodyIds: brakeCells }],
    relay: ['dustMixed', { brkRelay: true }],
    frontSubset: ['dustMixed', { bodyIds: motorIds }],
    thorax: ['dustMixed', { MGT: true }],
    legs: ['dustMixed', { legMN: true }],
    noFriction: ['dustMixed', { noWipe: true }],
    poison: ['dustMixed', {}, 'legacy'],
    restart: ['dustMixed', {}, 'restart'],
    reconnect: ['dustMixed'],
    recovery: ['dustHead', {}, 'intact', 1100],
  }
  const results = {}
  for (const [name, params] of Object.entries(cases)) {
    const r = (results[name] = trial(...params))
    if (!quiet)
      console.log(
        '[groom]',
        name,
        r.travelDuringMm.toFixed(3),
        r.cleared.map((v) => v.toFixed(4)),
        r.hash.slice(0, 10),
      )
  }
  const {
    mixed,
    clean,
    head,
    back,
    brk,
    brkIds,
    relay,
    frontSubset,
    thorax,
    legs,
    noFriction,
    poison,
    restart,
    reconnect,
    recovery,
  } = results
  const checks = {
    physicalRemoval:
      mixed.onsetMs >= 500 && mixed.cleared[0] > 0 && mixed.cleared[2] > 0 && mixed.cleared[1] === 0,
    emptyNoCleaning: clean.front === 0 && clean.hind === 0,
    headSpecific: head.cleared[0] > 0 && head.peak.front > head.peak.hind,
    backSpecific: back.cleared[1] > 0 && back.cleared[2] > 0 && back.peak.hind > back.peak.front,
    brkHoldsBodyNotSweeps:
      brk.peak.brk === 0 && mixed.peak.brk > 0 && brk.travelDuringMm > mixed.travelDuringMm && brk.cleared[0] > 0,
    bodyIdSameAsBrkCut: brk.hash === brkIds.hash,
    ascendingInhibition: relay.travelDuringMm > mixed.travelDuringMm,
    anteriorDriveMatters: frontSubset.cleared[0] < mixed.cleared[0],
    hindRecruitment: thorax.cleared[2] === 0 && thorax.cleared[0] > 0,
    motorRequired: legs.cleared.every((x) => x === 0),
    rubbingRequired: noFriction.cleared.every((x) => x === 0) && noFriction.front > 0,
    legacySignalUnused: poison.hash === mixed.hash,
    restartIdentical: restart.hash === mixed.hash,
    reconnectIdentical: reconnect.hash === mixed.hash,
    movementResumes: recovery.travelAfter8sMm > recovery.travelDuringMm,
  }
  return { checks, results, allPassed: Object.values(checks).every(Boolean) }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()
  const gitHead = git('rev-parse', '--short', 'HEAD')
  const gitDirty = Boolean(
    git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'unified', 'integrated', 'motor'),
  )
  const res = runMaintenance()
  const out = process.argv.indexOf('--out')
  if (out >= 0) {
    const path = process.argv[out + 1]
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(
      path,
      JSON.stringify(
        {
          gitHead,
          gitDirty,
          sourceSha256: createHash('sha256').update(readFileSync('thirst_circuit/maintenance.json')).digest('hex'),
          ...res,
        },
        null,
        2,
      ) + '\n',
    )
  }
  console.log(JSON.stringify(res.checks))
  if (!res.allPassed) process.exitCode = 1
}
