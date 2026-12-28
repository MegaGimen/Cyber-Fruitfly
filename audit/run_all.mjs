// Automated in-repo independent acceptance suite runner.
// Usage:
//   node --expose-gc --max-old-space-size=512 audit/run_all.mjs [--out path] [--strict | --record] [--quick]
import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { runSharedNeuronsAudit } from './shared_neurons.mjs'
import { runLesions } from './lesions.mjs'
import { runBypass } from './bypass.mjs'
import { runZeroSugar } from './zero_sugar.mjs'
import { runRegression } from './regression.mjs'
import { runMatched } from './matched.mjs'
import { runHoldoutIntegrity } from './holdout_integrity.mjs'
import { runMaintenance } from './maintenance.mjs'
import { runLocoFlightSleep } from './loco_flight_sleep.mjs'

const args = process.argv.slice(2)
const record = args.includes('--record')
const quick = args.includes('--quick')
const outIdx = args.indexOf('--out')
const outPath = outIdx >= 0 ? args[outIdx + 1] : null

let gitHead = 'unknown'
let gitDirty = null
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
  const st = execSync('git status --porcelain thirst_circuit/ observe/community/ audit/ package.json', {
    encoding: 'utf8',
  }).trim()
  gitDirty = st.length > 0
} catch {}
const candidateSha256 = createHash('sha256')
  .update(readFileSync(new URL('../thirst_circuit/candidate.mjs', import.meta.url)))
  .digest('hex')
const circuitSha256 = createHash('sha256')
  .update(readFileSync(new URL('../thirst_circuit/circuit.json', import.meta.url)))
  .digest('hex')

const sections = {}
const runSection = (name, fn) => {
  console.log(`\n=== audit/${name} ===`)
  sections[name] = fn()
  globalThis.gc?.()
}

runSection('shared_neurons', () => runSharedNeuronsAudit())
runSection('lesions', () => runLesions())
runSection('bypass', () => runBypass())
runSection('zero_sugar', () => runZeroSugar())
runSection('regression', () => runRegression())
runSection('holdout_integrity', () => runHoldoutIntegrity())
runSection('loco_flight_sleep', () => runLocoFlightSleep())
runSection('grooming', () => runMaintenance())
if (!quick) {
  runSection('matched', () => runMatched())
}

const passedChecks = []
const failedChecks = []
for (const [name, sec] of Object.entries(sections)) {
  for (const [key, val] of Object.entries(sec.checks ?? {})) {
    const label = `${name}.${key}`
    if (val) passedChecks.push(label)
    else failedChecks.push(label)
  }
}

const summary = {
  allPassed: failedChecks.length === 0,
  passedCount: passedChecks.length,
  failedCount: failedChecks.length,
  passedChecks,
  failedChecks,
}

const report = {
  gitHead,
  gitDirty,
  candidateSha256,
  circuitSha256,
  timestamp: new Date().toISOString(),
  quick,
  summary,
  ...sections,
}

console.log('\n=== AUDIT SCORECARD ===')
console.log(
  `gitHead=${gitHead} dirty=${gitDirty} quick=${quick} passed=${summary.passedCount} failed=${summary.failedCount} allPassed=${summary.allPassed}`,
)
if (failedChecks.length) console.log('FAILED CHECKS:', failedChecks.join(', '))

if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}

if (!record && !summary.allPassed) {
  process.exit(1)
}
