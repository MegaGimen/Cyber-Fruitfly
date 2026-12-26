// Automated holdout anti-contamination & provenance verifier.
// Scans ALL historical results/audit/*.json files, dev cohorts, swapped seeds,
// and frozen survival archives so no unseen holdout cohort can accidentally reuse
// any previously seen seed or be hardcoded in source prior to code freeze.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_SEED, COHORT_SEEDS } from './matched.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
export const PHASE8_SWAPPED_SEEDS = [337807, 356197, 374591, 392989, 411383, 429791]

function addSeed(map, seed, source) {
  if (!Number.isInteger(seed)) return
  if (!map.has(seed)) map.set(seed, new Set())
  map.get(seed).add(source)
}

export function collectHistoricalSeeds({ excludeFiles = [] } = {}) {
  const excluded = new Set(excludeFiles.map((f) => basename(f)))
  const seen = new Map()

  addSeed(seen, DEFAULT_SEED, 'audit/matched.mjs:DEFAULT_SEED')
  for (const s of COHORT_SEEDS) addSeed(seen, s, 'audit/matched.mjs:COHORT_SEEDS')
  for (const s of PHASE8_SWAPPED_SEEDS) addSeed(seen, s, 'audit/holdout_integrity.mjs:PHASE8_SWAPPED_SEEDS')

  const auditDir = resolve(ROOT, 'results/audit')
  if (existsSync(auditDir)) {
    for (const file of readdirSync(auditDir).filter((f) => f.endsWith('.json')).sort()) {
      if (excluded.has(file)) continue
      const full = resolve(auditDir, file)
      let d
      try {
        d = JSON.parse(readFileSync(full, 'utf8'))
      } catch {
        continue
      }
      if (Array.isArray(d.seeds)) for (const s of d.seeds) addSeed(seen, s, `results/audit/${file}:seeds`)
      if (Array.isArray(d.devSeeds)) for (const s of d.devSeeds) addSeed(seen, s, `results/audit/${file}:devSeeds`)
      if (Array.isArray(d.holdoutPairs)) {
        for (const p of d.holdoutPairs) addSeed(seen, p?.seed, `results/audit/${file}:holdoutPairs`)
      }
      if (Array.isArray(d.mirrorRows)) {
        for (const r of d.mirrorRows) addSeed(seen, r?.seed, `results/audit/${file}:mirrorRows`)
      }
      if (Array.isArray(d.pairs)) {
        for (const p of d.pairs) addSeed(seen, p?.seed, `results/audit/${file}:pairs`)
      }
      if (Array.isArray(d.matched?.pairs)) {
        for (const p of d.matched.pairs) addSeed(seen, p?.seed, `results/audit/${file}:matched.pairs`)
      }
      if (Array.isArray(d.matched?.cohortPairs)) {
        for (const p of d.matched.cohortPairs) addSeed(seen, p?.seed, `results/audit/${file}:matched.cohortPairs`)
      }
      if (d.matched?.defaultPair?.seed !== undefined) {
        addSeed(seen, d.matched.defaultPair.seed, `results/audit/${file}:matched.defaultPair`)
      }
    }
  }

  for (const rel of ['results/survival3/frozen.json', 'results/survival2/frozen.json', 'results/cohort/frozen.json']) {
    const full = resolve(ROOT, rel)
    if (!existsSync(full)) continue
    try {
      const d = JSON.parse(readFileSync(full, 'utf8'))
      if (Array.isArray(d.cases)) {
        for (const c of d.cases) addSeed(seen, c?.cfg?.seed, `${rel}:cases`)
      }
    } catch {}
  }

  return seen
}

export function checkSeedsAgainstHistory(seeds, { excludeFiles = [] } = {}) {
  const history = collectHistoricalSeeds({ excludeFiles })
  const dupes = []
  const uniqueSet = new Set()
  for (const s of seeds) {
    if (uniqueSet.has(s)) dupes.push(s)
    uniqueSet.add(s)
  }
  const collisions = []
  for (const s of uniqueSet) {
    if (history.has(s)) {
      collisions.push({ seed: s, sources: [...history.get(s)].sort() })
    }
  }
  return {
    totalHistoricalSeeds: history.size,
    checkedCount: seeds.length,
    uniqueCount: uniqueSet.size,
    duplicates: dupes,
    collisions,
    clean: dupes.length === 0 && collisions.length === 0,
  }
}

export function runHoldoutIntegrity({ manifestPath = null, resultPath = null, quiet = false } = {}) {
  // 1. Source hygiene: audit/holdout.mjs must NOT hardcode an unseen holdout array (e.g. phase9: [...])
  const holdoutSrc = readFileSync(resolve(ROOT, 'audit/holdout.mjs'), 'utf8')
  const holdoutCode = holdoutSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const hardcodedUnseenMatch = holdoutCode.match(/\bphase(?:9|10|11|12)\s*:\s*\[\s*\d/)
  const noHardcodedUnseenInSource = hardcodedUnseenMatch === null

  // 2. Self-test: a known contaminated seed (519227 from phase6_holdout.json) MUST fail
  const selfTest = checkSeedsAgainstHistory([519227])
  const selfTestDetectsContamination = !selfTest.clean && selfTest.collisions.some((c) => c.seed === 519227)

  // 3. Optional manifest / result verification
  let manifestCheck = null
  let manifestClean = true
  let commitProvenanceOk = true
  if (manifestPath) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const exclude = [basename(manifestPath)]
    if (resultPath) exclude.push(basename(resultPath))
    const seedCheck = checkSeedsAgainstHistory(manifest.seeds ?? [], { excludeFiles: exclude })
    manifestCheck = {
      manifestPath,
      frozenCommit: manifest.frozenCommit ?? null,
      ...seedCheck,
    }
    manifestClean = Array.isArray(manifest.seeds) && manifest.seeds.length > 0 && seedCheck.clean
    if (resultPath) {
      const res = JSON.parse(readFileSync(resultPath, 'utf8'))
      commitProvenanceOk =
        Boolean(manifest.frozenCommit) &&
        res.gitHead === manifest.frozenCommit &&
        res.gitDirty === false
      manifestCheck.resultGitHead = res.gitHead ?? null
      manifestCheck.resultGitDirty = res.gitDirty ?? null
    }
  }

  const historyAll = collectHistoricalSeeds()
  const checks = {
    noHardcodedUnseenInSource,
    selfTestDetectsContamination,
    manifestClean,
    commitProvenanceOk,
  }
  const allPassed = Object.values(checks).every(Boolean)
  if (!quiet) {
    console.log(
      `[holdout_integrity] historicalSeeds=${historyAll.size} noHardcodedUnseen=${noHardcodedUnseenInSource} selfTest=${selfTestDetectsContamination}`,
    )
    if (manifestCheck) console.log('[holdout_integrity] manifest:', JSON.stringify(manifestCheck))
    console.log('[holdout_integrity] checks:', JSON.stringify(checks))
  }
  return {
    totalHistoricalSeeds: historyAll.size,
    selfTestDetectsContamination,
    noHardcodedUnseenInSource,
    manifestCheck,
    checks,
    allPassed,
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const mIdx = args.indexOf('--manifest')
  const rIdx = args.indexOf('--result')
  const out = runHoldoutIntegrity({
    manifestPath: mIdx >= 0 ? args[mIdx + 1] : null,
    resultPath: rIdx >= 0 ? args[rIdx + 1] : null,
  })
  if (!out.allPassed) process.exitCode = 1
}
