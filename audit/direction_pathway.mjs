// Paired antenna current clamp. The preparation is free to walk. Only in
// this assay the vision and PFL3 noise inputs are silenced to observe
// sensitivity around the same zero-current point. No pose is imposed
// after initialization. The digest contains only downstream body states.
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/scenes.mjs'
import map from '../thirst_circuit/direction.json' with { type: 'json' }
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const arg = process.argv.indexOf('--out')
const path = arg === -1 ? null : process.argv[arg + 1]
const { abs, max } = Math
const pids = map.cells.MBON32.map((n) => n[0])
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'thirst_circuit', 'learning', 'unified'),
  scope:
    '30 samples after a 0.060 vs 0.046 antennal contrast or its mirror. Same substrate and locomotor dynamics. Full early trajectory recorded, including off-odor washout.',
  columns:
    'ms x y yaw drive DNa02L DNa02R DNa02L_common DNa02R_common DNa01_turn DNa02_turn MBON32L MBON32R DM1_L DM1_R first_leg_stride second_leg_stride',
  arms: {},
  checks: {},
  complete: false,
}
function save() {
  if (path) {
    writeFileSync(path + '.part', JSON.stringify(report, null, 2) + '\n')
    renameSync(path + '.part', path)
  }
}
function run({ left = 0.06, right = 0.046, cut = {}, mode = '', acv = false }) {
  const cfg = prepare('openFed')
  Object.assign(cfg, { seed: 43202, food: [], boxes: [], events: [] })
  Object.assign(cfg.flies[0], { sex: 'M', x: 0, y: 0, yaw: 0, energy: 0.38, water: 0.83 })
  const w = new CandidateRoom(cfg, { cut: { flight: true, fluctuation: true, blind: true, ...cut } })
  const a = w.flies[0],
    b = a.brain,
    t = a.thirstCandidate,
    c = t.circuit,
    d = t.direction,
    l = b.legs
  const rows = [],
    h = createHash('sha256'),
    mh = createHash('sha256')
  let copies = 0,
    perturbations = 0,
    alias = 0
  const native = b.chemistry
  b.chemistry = function (s, h, mask, time) {
    const u = w.ms <= 300 ? left : 0,
      v = w.ms <= 300 ? right : 0
    s.left = u
    s.right = v
    s.dm5L = acv ? u : 0
    s.dm5R = acv ? v : 0
    s.odorL[0] = u
    s.odorR[0] = v
    return native.call(this, s, h, mask, time)
  }
  if (mode === 'poison' || mode === 'control') {
    const recruit = b.wings.recruit
    b.wings.recruit = (fb, fs, mask) => {
      if (mode === 'poison') {
        // Immediately after the old command was computed and before either
        // steering effector consumed it.
        fb.turnL = 1 + (w.steps % 3)
        fb.turnR = 0.1
        fb.steer = 0.95
      } else c.dna02Turn += c.dna02Turn > 0 ? -0.04 : 0.04
      perturbations++
      return recruit(fb, fs, mask)
    }
  }
  if (mode === 'prior') {
    const compass = b.compass.step
    const sample = b.memory.sample
    b.memory.sample = (...args) => {
      sample(...args)
      return 0.99
    }
    b.compass.step = (...args) => {
      const u = compass(...args)
      const m = b.environment
      m.turn = -0.999
      m.explore = 0.93
      m.sugarTurn = 1
      b.olf = -0.005
      b.visual = 0.88
      b.dm5Turn = 0.87
      perturbations++
      return u
    }
  }
  for (let i = 0; i < 60; i++) {
    w.step()
    const v = c.v,
      ref = c.vMean
    const mb = d.real.rate.MBON32
    for (const [key, j, k] of map.launch) if (t.launch.rate[k] !== d.real.rate[key][j]) copies++
    for (const [key, j, k] of map.touch) if (l.touchIN[k] !== d.real.rate[key][j]) copies++
    for (let k = 0; k < 2; k++) {
      if (b.v[6 + k] !== c.dna02[k] || b.v[4 + k] !== c.dna03[k]) alias++
    }
    rows.push([
      w.ms,
      a.x,
      a.y,
      a.yaw,
      b.steer,
      v[c.dna02L],
      v[c.dna02R],
      ref[c.dna02L],
      ref[c.dna02R],
      c.dna01Turn,
      c.dna02Turn,
      ...mb,
      b.senseL,
      b.senseR,
      l.stride[0],
      l.stride[1],
    ])
    assert.ok(rows.at(-1).every(Number.isFinite))
    h.update(JSON.stringify([a.x, a.y, a.z, a.yaw, a.proboscis, ...l.impulse]))
    mh.update(JSON.stringify([...l.stride, ...b.wings.bank]))
  }
  return {
    left,
    right,
    cut,
    mode,
    acv,
    copies,
    alias,
    perturbations,
    signal: rows[29][4],
    fast: rows[29][10],
    body: h.digest('hex'),
    muscles: mh.digest('hex'),
    error: w.maxError,
    rows,
  }
}
const trials = {
  clean: {},
  other: { left: 0.046, right: 0.06 },
  symmetric: { left: 0.053, right: 0.053 },
  noOdor: { cut: { smell: true } },
  noLH: { cut: { olfA: true, olfB: true } },
  noMBON32: { cut: { MBON32: true } },
  byId: { cut: { bodyIds: pids } },
  both: { cut: { olfA: true, olfB: true, MBON32: true } },
  noDirect: { cut: { directMBON: true } },
  withoutMB: { cut: { read: true } },
  noRun: { cut: { DNa02: true } },
  noWind: { cut: { PFL3: true } },
  withoutLAL: { cut: { lalOutput: true } },
  high: { left: 1, right: 0.1, acv: true },
  withoutDM5: { left: 1, right: 0.1, acv: true, cut: { DM5: true } },
  poison: { mode: 'poison' },
  prior: { mode: 'prior' },
  control: { mode: 'control' },
  restore: {},
}
for (const [name, params] of Object.entries(trials)) {
  const r = (report.arms[name] = run(params))
  console.log('[direction]', name, r.signal.toFixed(7), r.fast.toFixed(7), r.copies, r.alias, r.body.slice(0, 12))
  save()
  globalThis.gc?.()
}
const z = report.arms,
  x = z.clean
const equal = (a, b) => a.body === b.body && a.muscles === b.muscles
const different = (a, b) => a.body !== b.body && a.muscles !== b.muscles
const response = abs(x.fast - z.other.fast) * 0.5
report.checks = {
  ipsilateral: x.signal > 0 && z.other.signal < 0 && x.fast > 0 && z.other.fast < 0,
  reference: abs(z.symmetric.fast) < 0.05 * response,
  noOdor: z.noOdor.fast === 0 && z.noOdor.signal === 0,
  bothPathways: abs(z.both.fast) < 0.05 * response && different(x, z.noLH) && different(x, z.noMBON32),
  byId: equal(z.noMBON32, z.byId),
  pressure: Object.values(z).every((q) => q.error < 1e-5),
  addresses: Object.values(z).every((q) => q.copies === 0 && q.alias === 0),
  direct: different(x, z.noDirect),
  relay: different(x, z.withoutLAL),
  mushroom: different(x, z.withoutMB),
  high: different(z.high, z.withoutDM5),
  descending: z.noRun.fast === 0 && different(x, z.noRun),
  noScalar: equal(x, z.poison) && z.poison.perturbations === 60,
  upstream: equal(x, z.prior) && z.prior.perturbations === 60,
  control: different(x, z.control) && z.control.perturbations === 60,
  restore: equal(x, z.restore),
}
report.complete = true
report.allPassed = Object.values(report.checks).every(Boolean)
save()
console.log(report.checks)
if (!report.allPassed) process.exitCode = 1
