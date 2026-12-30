// Phase 15CF landing physics & neural current budget study.
// Branches from exact ms=2710 pre-contact checkpoints on stage19mm and freeFloor,
// measuring IFM silencing time constants (calcium decay / Hopf threshold) and
// decomposing the intact flight (2600 ms) vs touchdown (2760 ms) synaptic budgets.
// No artificial wing brake is injected (`u.wingBrake` remains 0).
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { diskLab } from '../radial/disk.mjs'
import wp from '../thirst_circuit/wing_power.json' with { type: 'json' }
import li from '../thirst_circuit/landing_inputs.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'

const { P: wpP } = projectors(wp)
const { P: liP } = projectors(li)
const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const branchMs = 2710
const armDefs = [
  { name: 'intact', endMs: 5000, applyCut: () => {} },
  { name: 'ifm_off_270ms', endMs: 5000, applyCut: (w) => { w.cut.ifm = w.ms < branchMs + 270 } },
  { name: 'ifm_off_sustained', endMs: 5000, applyCut: (w) => { w.cut.ifm = true } },
  { name: 'wingCS_off_sustained', endMs: 5000, applyCut: (w) => { w.cut.wingCS = true } },
  { name: 'tdtWing_270ms', endMs: 5000, applyCut: (w) => { w.cut.tdtWing = w.ms < branchMs + 270 } },
  { name: 'tdtWing_sustained', endMs: 7000, applyCut: (w) => { w.cut.tdtWing = true } },
]

function captureBudget(a) {
  const f = a.brain.wings
  const q = a.thirstCandidate.wingPower
  const fl = a.brain.environment.flight
  const absentPc = new Float64Array(wp.groups.pc.length)
  const wpSrc = {
    relay: q.relay,
    FG: q.FG,
    BB: q.BB,
    wingCS: q.wingCS,
    contact: q.contact,
    start: q.start,
    pc: a.thirstCandidate.court?.pc ?? absentPc,
    ...f,
  }
  const liSrc = {
    local: q.feedback.cells,
    vpre: a.thirstCandidate.circuit.maintenance.vpre,
    contact: q.contact,
    wingCS: q.wingCS,
    relay: q.relay,
    start: fl.drive,
    inhibit: fl.inhibit,
    ...f,
  }
  const wpKeys = ['relay>ifm', 'relay>raise', 'moon>raise', 'land>ifm', 'land>raise', 'vertical>ifm', 'glide>ifm', 'start>ifm']
  const wpBudget = {}
  for (const k of wpKeys) {
    if (!wp.edges[k]) continue
    const post = k.split('>')[1]
    const out = new Float64Array(wp.groups[post].length)
    wpP[k](wpSrc[k.split('>')[0]], out)
    wpBudget[k] = { mean: r(avg(out), 3), min: r(Math.min(...out), 3), max: r(Math.max(...out), 3) }
  }
  const liKeys = ['vpre>raise', 'vpre>ifm', 'local>raise', 'local>ifm']
  const liBudget = {}
  for (const k of liKeys) {
    if (!li.edges[k]) continue
    const post = k.split('>')[1]
    const out = new Float64Array(li.groups[post].length)
    liP[k](liSrc[k.split('>')[0]], out)
    liBudget[k] = { mean: r(avg(out), 3), min: r(Math.min(...out), 3), max: r(Math.max(...out), 3) }
  }
  const rToIfm = new Float64Array(wp.groups.relay.length)
  const e = wp.edges['relay>ifm']
  for (let i = 0; i < e.length; i += 3) {
    const gid = wp.groups.relay[e[i + 1]]
    rToIfm[e[i + 1]] += e[i + 2] * wp.cells[gid][3]
  }
  const topRelayToIfm = []
  for (let j = 0; j < q.relay.length; j++) {
    if (q.relay[j] > 0.01 && Math.abs(rToIfm[j]) > 50) {
      const gid = wp.groups.relay[j]
      topRelayToIfm.push({
        bodyId: wp.cells[gid][0],
        type: wp.cells[gid][1],
        rate: r(q.relay[j], 3),
        weightSum: rToIfm[j],
        prod: r(q.relay[j] * rToIfm[j], 1),
      })
    }
  }
  topRelayToIfm.sort((x, y) => Math.abs(y.prod) - Math.abs(x.prod))
  const wi = q.wingInhibition
  return {
    ms: a.ms ?? null,
    z: r(a.z, 2),
    support: +!!a.physical.support,
    foot: r(a.stimulus.foot, 3),
    stroke: r(a.body.stroke, 3),
    wingBrake: r(a.brain.wings.arrest ?? 0, 4),
    ifmMean: r(avg(f.ifm), 4),
    qUIfmMean: r(avg(q.u.ifm), 3),
    fbUIfmMean: r(avg(q.feedback.u.ifm), 3),
    fbURaiseMean: r(avg(q.feedback.u.raise), 3),
    wpBudget,
    liBudget,
    in17b006: {
      v: Array.from(wi.v, (x) => r(x, 4)),
      fromPads: Array.from(wi.fromPads, (x) => r(x, 2)),
      fromJoints: Array.from(wi.fromJoints, (x) => r(x, 2)),
      fromWing: Array.from(wi.fromWing, (x) => r(x, 2)),
    },
    topRelayToIfm: topRelayToIfm.slice(0, 8),
  }
}

function runEnv(envName, stageHeightMm) {
  const make = () => {
    const cfg = diskLab({ rv: 20 })
    cfg.limits = { x: 52, y: 32, z: 38 }
    const w = new CandidateRoom(cfg)
    if (stageHeightMm > 0) attachPlatform(w, stageHeightMm)
    return { w }
  }
  const base = make()
  const budgets = {}
  for (let k = 0; k < branchMs / 10; k++) {
    base.w.step()
    if (envName === 'stage19mm' && base.w.ms === 2600) {
      budgets.flight_2600ms = { ...captureBudget(base.w.flies[0]), ms: 2600 }
    }
  }
  assert.equal(base.w.ms, branchMs)
  const snap = saveCandidate(base, `land-15cf-${envName}-2710`)
  const arms = []

  for (const def of armDefs) {
    const st = restoreCandidate(snap, make, `land-15cf-${envName}-2710`)
    const w = st.w
    const a = w.flies[0]
    const f = a.brain.wings
    let firstSupportMs = null
    let supportedMs = 0
    let firstQuietMs = null
    let minIfm = Infinity
    const ticks = (def.endMs - branchMs) / 10
    for (let k = 0; k < ticks; k++) {
      def.applyCut(w)
      w.step()
      if (envName === 'stage19mm' && def.name === 'intact' && w.ms === 2760) {
        budgets.touchdown_2760ms = { ...captureBudget(a), ms: 2760 }
      }
      if (a.physical.support) {
        firstSupportMs ??= w.ms
        supportedMs += 10
      }
      if (firstQuietMs === null && a.body.stroke < 0.01) firstQuietMs = w.ms
      const mIfm = avg(f.ifm)
      if (mIfm < minIfm) minIfm = mIfm
    }
    arms.push({
      arm: def.name,
      endMs: def.endMs,
      firstSupportMs,
      supportedMs,
      firstQuietMs,
      contactToQuietMs: firstSupportMs !== null && firstQuietMs !== null ? firstQuietMs - firstSupportMs : null,
      minIfm: r(minIfm, 4),
      endZ: r(a.z, 2),
      endStroke: r(a.body.stroke, 4),
      endCaMax: r(Math.max(...a.body.groups), 4),
    })
    globalThis.gc?.()
  }
  return { env: envName, stageHeightMm, arms, budgets: Object.keys(budgets).length ? budgets : null }
}

const stage19mm = runEnv('stage19mm', 19)
const freeFloor = runEnv('freeFloor', 0)

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  branchMs,
  note: 'u.wingBrake remains 0 (no artificial brake). Even instant total IFM silencing takes ~750 ms for wings to stop because tauCa=155 ms and Hopf oscillation persists until readiness < 0.134; 270 ms total IFM blackout still rebounds.',
  stage19mm,
  freeFloor,
}
const dest = process.argv[2] ?? 'results/audit/phase15cf_landing_budget.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({
  dest,
  gitHead: out.gitHead,
  stage19mm: stage19mm.arms,
  freeFloor: freeFloor.arms,
}, null, 2))
