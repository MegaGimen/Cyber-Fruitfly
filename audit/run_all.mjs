// Automated in-repo independent acceptance suite runner.
// Usage:
//   node --expose-gc --max-old-space-size=512 audit/run_all.mjs [--out path] [--strict | --record] [--quick]
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { runLesions } from './lesions.mjs'
import { runBypass } from './bypass.mjs'
import { runZeroSugar } from './zero_sugar.mjs'
import { runRegression } from './regression.mjs'
import { runMatched } from './matched.mjs'

const args = process.argv.slice(2)
const record = args.includes('--record')
const quick = args.includes('--quick')
const outIdx = args.indexOf('--out')
const outPath = outIdx >= 0 ? args[outIdx + 1] : null

let gitHead = 'unknown'
try {
  gitHead = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
} catch {}

const sections = {}
const runSection = (name, fn) => {
  console.log(`\n=== audit/${name} ===`)
  sections[name] = fn()
  globalThis.gc?.()
}

runSection('lesions', () => runLesions())
runSection('bypass', () => runBypass())
runSection('zero_sugar', () => runZeroSugar())
runSection('regression', () => runRegression())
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
  timestamp: new Date().toISOString(),
  quick,
  summary,
  ...sections,
}

console.log('\n=== AUDIT SCORECARD ===')
console.log(`gitHead=${gitHead} quick=${quick} passed=${summary.passedCount} failed=${summary.failedCount} allPassed=${summary.allPassed}`)
if (failedChecks.length) console.log('FAILED CHECKS:', failedChecks.join(', '))

if (outPath) {
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n')
  console.log('WROTE:', outPath)
}

if (!record && !summary.allPassed) {
  process.exit(1)
}
