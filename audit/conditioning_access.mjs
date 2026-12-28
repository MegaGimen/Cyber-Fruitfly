// Reference apparatus only. Restriction of thoracic height is motivated
// by the restrained odor–sucrose assay (Chabaud et al., 2006). The timing
// remains the project's existing protocol. No egg, reward, or action is set.
import { runConditioningArm } from './conditioning_arm.mjs'
import { writeFileSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const opt = (name, otherwise = null) =>
  process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : otherwise
const root = opt('--root', new URL('../', import.meta.url).pathname)
const { CandidateRoom } = await import(pathToFileURL(resolve(root, 'thirst_circuit/candidate.mjs')).href)
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim()
const out = opt('--out')
const report = {
  gitHead: git(root, 'rev-parse', 'HEAD'),
  driverHead: git('.', 'rev-parse', 'HEAD'),
  gitDirty: !!git(root, 'status', '--porcelain', '--', 'thirst_circuit', 'unified', 'learning'),
  seed: Number(opt('--seed', 71643)),
  note: 'Same sensory pairing schedule. Compare unrestricted height against constrained vertical travel. Contacts, pumping, swallowing and plasticity all remain live in both. Keep arm-specific failures.',
  paired: {},
  complete: false,
}
function save() {
  if (!out) return
  writeFileSync(out + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.part', out)
}
function assess(v) {
  const { paired0: a, paired1: b, unpairedMatched: c, unpairedNoReward: d, frozenArm: f } = v
  const checks = {
    actualIntake: a.foodNL > 0 && b.foodNL > 0 && c.foodNL > 0 && c.rewardDelivered > 0,
    freeOfSugarWithoutOffer: d.foodNL === 0 && d.writes === 0,
    specificity: a.delta0minus1 > 0 && b.delta0minus1 < 0 && Math.abs(c.delta0minus1) < Math.abs(a.delta0minus1),
    synapticControl: f.changed === 0 && a.changed > 0 && b.changed > 0 && f.foodNL > 0,
    matchedExposure: [a, b, c, f].every(
      (x) => x.exposures.filter((q) => q.solutionPresent).reduce((n, q) => n + q.duration, 0) === 3000,
    ),
    contactOnly: Object.values(v).every((row) =>
      row.exposures.every((r) => r.drawn === 0 || (r.solutionPresent && r.lips > 0)),
    ),
  }
  return {
    checks,
    allPassed: Object.values(checks).every(Boolean),
    bothTurnTowardReward: a.meanTurnTowardFirst > 0 && b.meanTurnTowardFirst > 0,
  }
}
for (const [name, fixture] of [
  ['free', false],
  ['heightGuide', true],
]) {
  const arms = {}
  report.paired[name] = { arms }
  for (const [label, method, i] of [
    ['paired0', 'paired', 0],
    ['paired1', 'paired', 1],
    ['unpairedMatched', 'unpaired_matched', 0],
    ['unpairedNoReward', 'unpaired_no_reward', 0],
    ['frozenArm', 'frozen', 0],
  ]) {
    const r = (arms[label] = runConditioningArm(method, i, report.seed, fixture, CandidateRoom))
    console.log(
      '[conditioning]',
      name,
      label,
      r.foodNL,
      r.rewardDelivered,
      r.writes,
      r.delta0minus1,
      r.meanTurnTowardFirst,
    )
    save()
  }
  Object.assign(report.paired[name], assess(arms))
}
report.allPassed = Object.values(report.paired).every((v) => v.allPassed && v.bothTurnTowardReward)
report.complete = true
save()
console.log('[learning]', report.allPassed)
if (!report.allPassed) process.exitCode = 1
