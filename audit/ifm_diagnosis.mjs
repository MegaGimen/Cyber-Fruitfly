// Reproducible 1-ms open-loop & closed-loop diagnosis of Wang, Zhao & Swank (2011)
// Hill tension conversion (opt-in cut.hillIFMForce) vs reference motor/body.mjs.
// Uses exact four-group geometric-mean readiness with brake factor, and records
// exact first closed-loop pulse divergence index.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { Thorax } from '../motor/body.mjs'
import { family } from '../motor/flight.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { installFiber, forceReference, tensionAt } from '../thirst_circuit/ifm_force.mjs'
import { diskLab } from '../radial/disk.mjs'

const round = (v, d = 4) => +Number(v).toFixed(d)
const work = () => ({ body: new Thorax(), thirstCandidate: { wingPower: {} } })
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

function exactPriorReadiness(groups, brake = 0) {
  const [dL, vL, dR, vR] = groups
  return (1 - Math.exp(-3.1 * Math.sqrt(((dL + dR) * (vL + vR)) / 4))) * Math.exp(-6 * brake)
}

const variants = [
  ['prior', {}],
  ['defaultHill', { hillIFMForce: true }],
  ['highFreeCalcium_5.4', { hillIFMForce: true, highFreeCalcium: true }],
  ['lowFreeCalcium_5.7', { hillIFMForce: true, lowFreeCalcium: true }],
  ['longStretch_2.5pct', { hillIFMForce: true, longStretch: true }],
  ['meanCalcium', { hillIFMForce: true, meanCalcium: true }],
  ['oldTensionDifference', { hillIFMForce: true, oldTensionDifference: true }],
]

const totalSteps = 150 // 1500 ms
const trace = []
const masks = { prior: [], defaultHill: [] }
const closedLoop = []
const trajectories = { prior: [], defaultHill: [] }

for (const [name, cut] of variants) {
  const w = new CandidateRoom(diskLab({ rv: 20 }), { cut })
  const a = w.flies[0]
  let maxZ = 0,
    maxStroke = 0,
    maxLift = 0,
    maxActiveFibers = 0,
    tLiftoffMs = null
  const orig = a.body.millisecond
  let msCount = 0
  if (name === 'prior' || name === 'defaultHill') {
    a.body.millisecond = function (mask, u, rho, c, tf) {
      orig.call(this, mask, u, rho, c, tf)
      msCount++
      const brake = u.wingBrake || 0
      if (name === 'prior') trace.push({ mask, u: { ...u }, rho, tf })
      masks[name].push([w.ms, mask])
      if (w.ms >= 180 && w.ms <= 500 && msCount % 20 === 0) {
        const active = Array.from(this.calcium).filter((v) => v > 0).length
        const caMean = this.calcium.reduce((s, v) => s + v, 0) / 24
        const readiness =
          name === 'defaultHill'
            ? a.thirstCandidate.wingPower.fiber.readiness * Math.exp(-6 * brake)
            : exactPriorReadiness(this.groups, brake)
        const cs = a.thirstCandidate.wingPower.wingCS
        trajectories[name].push({
          ms: w.ms,
          z: round(a.z, 3),
          stroke: round(this.stroke, 4),
          liftMicroN: round(this.fl + this.fr, 2),
          activeFibers: active,
          caMean: round(caMean, 4),
          readiness: round(readiness, 4),
          brake: round(brake, 4),
          wingCS: round(cs.reduce((s, v) => s + v, 0) / cs.length, 4),
        })
      }
    }
  }
  for (let k = 0; k < totalSteps; k++) {
    w.step()
    const active = Array.from(a.body.calcium).filter((v) => v > 0).length
    if (a.z > maxZ) maxZ = a.z
    if (a.body.stroke > maxStroke) maxStroke = a.body.stroke
    const lift = a.body.fl + a.body.fr
    if (lift > maxLift) maxLift = lift
    if (active > maxActiveFibers) maxActiveFibers = active
    if (tLiftoffMs === null && a.z > 0.3) tLiftoffMs = w.ms
  }
  closedLoop.push({
    variant: name,
    maxZ: round(maxZ, 3),
    maxStroke: round(maxStroke, 4),
    maxLiftMicroN: round(maxLift, 2),
    maxActiveFibers,
    tLiftoffMs,
    tookOff: maxZ > 0.5,
  })
}

const divIdx = masks.prior.findIndex(
  ([t, m], i) => !masks.defaultHill[i] || masks.defaultHill[i][0] !== t || masks.defaultHill[i][1] !== m,
)
const firstMaskDivergence =
  divIdx >= 0
    ? {
        idx: divIdx,
        ms: masks.prior[divIdx][0],
        priorMask: masks.prior[divIdx][1],
        hillMask: masks.defaultHill[divIdx]?.[1] ?? null,
      }
    : null

// Compute mean firing rate per cell across the captured prior trace
const spikes = new Uint32Array(24)
for (const f of trace) for (let i = 0; i < 24; i++) if ((f.mask >> i) & 1) spikes[i]++
const durationSec = trace.length / 1000
const ratesHz = Array.from(spikes, (c) => c / durationSec)
const minSpikeHz = round(Math.min(...ratesHz), 2)
const maxSpikeHz = round(Math.max(...ratesHz), 2)
const meanSpikeHz = round(ratesHz.reduce((s, v) => s + v, 0) / 24, 2)

// Open-loop 1-ms replay of exact prior spike train + 900 ms silent tail
const silentTailMs = 900
const openLoop = []
for (const [name, cut] of variants) {
  const prep = work()
  installFiber(prep)
  const fib = prep.thirstCandidate.wingPower.fiber
  let maxReadiness = 0,
    maxStroke = 0,
    maxLift = 0,
    tStroke05Ms = null,
    tDecay001Ms = null
  for (let i = 0; i < trace.length; i++) {
    const f = trace[i]
    prep.body.millisecond(f.mask, f.u, f.rho, cut, f.tf)
    const brake = f.u.wingBrake || 0
    const r = name === 'prior' ? exactPriorReadiness(prep.body.groups, brake) : fib.readiness * Math.exp(-6 * brake)
    if (r > maxReadiness) maxReadiness = r
    if (prep.body.stroke > maxStroke) maxStroke = prep.body.stroke
    const lift = prep.body.fl + prep.body.fr
    if (lift > maxLift) maxLift = lift
    if (tStroke05Ms === null && prep.body.stroke >= 0.5) tStroke05Ms = i + 1
  }
  const lastU = trace.at(-1)?.u ?? {}
  const lastRho = trace.at(-1)?.rho ?? 1
  const lastTf = trace.at(-1)?.tf ?? 1
  for (let i = 0; i < silentTailMs; i++) {
    prep.body.millisecond(0, lastU, lastRho, cut, lastTf)
    if (tDecay001Ms === null && prep.body.stroke < 0.01) tDecay001Ms = i + 1
  }
  openLoop.push({
    variant: name,
    maxReadiness: round(maxReadiness, 4),
    maxStroke: round(maxStroke, 4),
    maxLiftMicroN: round(maxLift, 2),
    tStroke05Ms,
    tDecay001Ms,
    endStrokeAfterSilence: round(prep.body.stroke, 5),
  })
}

// Isolated pool checks (DLM-only and DVM-only at 10 Hz for 1000 ms)
const isolatedPools = {}
for (const parity of [0, 1]) {
  const mask = family.reduce((s, k, i) => s + ((k % 2 === parity ? 1 : 0) << i), 0)
  const prep = work()
  installFiber(prep)
  let maxR = 0,
    maxS = 0
  for (let ms = 0; ms < 1000; ms++) {
    prep.body.millisecond(ms % 100 === 0 ? mask : 0, {}, 1, { hillIFMForce: true })
    if (prep.thirstCandidate.wingPower.fiber.readiness > maxR)
      maxR = prep.thirstCandidate.wingPower.fiber.readiness
    if (prep.body.stroke > maxS) maxS = prep.body.stroke
  }
  isolatedPools[parity === 0 ? 'DLM_only' : 'DVM_only'] = {
    maxReadiness: round(maxR, 6),
    maxStroke: round(maxS, 6),
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  scenario: 'diskLab({ rv: 20 })',
  reference: forceReference,
  defaultMode: 'priorIFMForce (motor/body.mjs); Hill model is opt-in via cut.hillIFMForce',
  readinessFormula: 'exact 4-group geometric mean with wingBrake factor (matches motor/body.mjs)',
  hopfThreshold: round(0.18 / 1.34, 4),
  firstMaskDivergence,
  priorTrace: {
    activeThoraxMs: trace.length,
    meanSpikeHz,
    minSpikeHz,
    maxSpikeHz,
  },
  closedLoop,
  openLoop,
  trajectories,
  isolatedPools,
  pCa50Check: {
    static: round(tensionAt(10 ** (6 - 6.1), 'static'), 6),
    stretchOne: round(tensionAt(10 ** (6 - 6.02), 'stretchOne'), 6),
    stretchLarge: round(tensionAt(10 ** (6 - 5.88), 'stretchLarge'), 6),
  },
}

const dest = process.argv[2] ?? 'results/audit/phase15cb_ifm_diagnosis.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, gitHead: out.gitHead, firstMaskDivergence, closedLoop, openLoop }, null, 2))
