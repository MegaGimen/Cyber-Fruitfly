// Automated holdout anti-contamination & provenance verifier.
// Scans ALL historical results/audit/*.json files, dev cohorts, swapped seeds,
// and frozen survival archives so no unseen holdout cohort can accidentally reuse
// any previously seen seed or be hardcoded in source prior to code freeze.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DEFAULT_SEED, COHORT_SEEDS } from './matched.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
export const PHASE8_SWAPPED_SEEDS = [337807, 356197, 374591, 392989, 411383, 429791]

function addSeed(map, seed, source) {
  if (!Number.isInteger(seed)) return
  if (!map.has(seed)) map.set(seed, new Set())
  map.get(seed).add(source)
}

const git = (...argv) =>
  execFileSync('git', ['-C', ROOT, ...argv], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
const sha = (data) => createHash('sha256').update(data).digest('hex')

// Freeze the comparison universe BEFORE drawing test samples. This does not
// exempt siblings by basename: every artifact in the frozen tree is included.
export function frozenHistory(manifest) {
  const rev = manifest.frozenCommit
  if (!/^[0-9a-f]{7,40}$/.test(rev)) throw Error('invalid freeze commit')
  const commit = git('rev-parse', '--verify', rev + '^{commit}').trim()
  git('merge-base', '--is-ancestor', commit, 'HEAD')
  const generated = Date.parse(manifest.generatedAt)
  if (!Number.isFinite(generated) || generated < Number(git('show', '-s', '--format=%ct', commit)) * 1000)
    throw Error('manifest was not generated after freeze')
  const history = collectHistoricalSeeds({ commit })
  return {
    commit,
    history,
    candidateSha256: sha(git('show', commit + ':thirst_circuit/candidate.mjs')),
    circuitSha256: sha(git('show', commit + ':thirst_circuit/circuit.json')),
    historyDigest: sha(JSON.stringify([...history.keys()].sort((a, b) => a - b))),
  }
}

export function collectHistoricalSeeds({ commit } = {}) {
  const files = commit
    ? git(
        'ls-tree',
        '-r',
        '--name-only',
        commit,
        '--',
        'results/audit',
        'results/survival3/frozen.json',
        'results/survival2/frozen.json',
        'results/cohort/frozen.json',
      )
        .trim()
        .split('\n')
    : readdirSync(resolve(ROOT, 'results/audit')).map((name) => 'results/audit/' + name)
  const get = (rel) =>
    JSON.parse(commit ? git('show', commit + ':' + rel) : readFileSync(resolve(ROOT, rel), 'utf8'))
  const seen = new Map()

  // Archived verification must not import later changes to the development seed list.
  const matched = commit ? git('show', commit + ':audit/matched.mjs') : ''
  const devSeed = commit ? Number(matched.match(/export const DEFAULT_SEED\s*=\s*(\d+)/)?.[1]) : DEFAULT_SEED
  const devCohort = commit
    ? JSON.parse(matched.match(/export const COHORT_SEEDS\s*=\s*(\[[^\]]+\])/)?.[1])
    : COHORT_SEEDS
  if (!Number.isSafeInteger(devSeed)) throw Error('Invalid development seed list')
  addSeed(seen, devSeed, 'audit/matched.mjs:DEFAULT_SEED')
  for (const s of devCohort) addSeed(seen, s, 'audit/matched.mjs:COHORT_SEEDS')
  for (const s of PHASE8_SWAPPED_SEEDS) addSeed(seen, s, 'audit/holdout_integrity.mjs:PHASE8_SWAPPED_SEEDS')

  for (const rel of files.sort()) {
    if (!rel.startsWith('results/audit/') || !rel.endsWith('.json')) continue
    const file = rel.slice('results/audit/'.length)
    const d = get(rel)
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

  for (const rel of [
    'results/survival3/frozen.json',
    'results/survival2/frozen.json',
    'results/cohort/frozen.json',
  ]) {
    if (commit ? !files.includes(rel) : !existsSync(resolve(ROOT, rel))) continue
    const d = get(rel)
    if (Array.isArray(d.cases)) {
      for (const c of d.cases) addSeed(seen, c?.cfg?.seed, rel + ':cases')
    }
  }
  return seen
}

export function checkSeedsAgainstHistory(seeds, { history = collectHistoricalSeeds() } = {}) {
  const dupes = []
  const uniqueSet = new Set()
  for (const s of seeds) {
    if (!Number.isSafeInteger(s) || s < 0 || s > 0xffffffff) throw Error('invalid seed')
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

export function validateResultAgainstManifest(manifest, res, history, freeze = null) {
  const errors = []
  const mSeeds = manifest?.seeds
  if (!Array.isArray(mSeeds) || mSeeds.length === 0) {
    return { ok: false, errors: ['manifest missing non-empty seeds array'] }
  }
  const rSeeds = res?.seeds
  if (!Array.isArray(rSeeds) || rSeeds.length !== mSeeds.length) {
    errors.push(`result.seeds length mismatch: got=${rSeeds?.length} expected=${mSeeds.length}`)
  } else {
    for (let i = 0; i < mSeeds.length; i++) {
      if (rSeeds[i] !== mSeeds[i])
        errors.push(`result.seeds[${i}] mismatch: got=${rSeeds[i]} expected=${mSeeds[i]}`)
      if (history.has(rSeeds[i])) errors.push(`result.seeds[${i}]=${rSeeds[i]} collides with history`)
    }
  }
  if (new Set(rSeeds ?? []).size !== (rSeeds ?? []).length) errors.push('result.seeds contains duplicates')

  const pairs = res?.holdoutPairs
  if (!Array.isArray(pairs) || pairs.length !== mSeeds.length) {
    errors.push(`result.holdoutPairs length mismatch: got=${pairs?.length} expected=${mSeeds.length}`)
  } else {
    const seenPair = new Set()
    for (let i = 0; i < mSeeds.length; i++) {
      const p = pairs[i]
      const exp = mSeeds[i]
      if (!p || p.seed !== exp || p.old?.seed !== exp || p.new?.seed !== exp) {
        errors.push(
          `holdoutPairs[${i}] seed mismatch: pair=${p?.seed} old=${p?.old?.seed} new=${p?.new?.seed} expected=${exp}`,
        )
      }
      if (seenPair.has(p?.seed)) errors.push(`holdoutPairs duplicate seed: ${p?.seed}`)
      seenPair.add(p?.seed)
      if (p?.seed != null && history.has(p.seed)) errors.push(`holdoutPairs[${i}]=${p.seed} collides with history`)
    }
    for (const p of pairs)
      for (const arm of ['old', 'new']) {
        const amount = p?.[arm]?.waterNL
        if (!Number.isFinite(amount) || amount < 0) errors.push('invalid waterNL')
      }
    if (!res?.holdoutSummary) errors.push('missing holdout summary')
    // Recompute summary independently from raw pairs
    if (res?.holdoutSummary) {
      const mean = (arr) => arr.reduce((s, x) => s + x, 0) / (arr.length || 1)
      const calc = {
        n: pairs.length,
        oldDrankCount: pairs.filter((p) => p.old?.waterNL > 0).length,
        newDrankCount: pairs.filter((p) => p.new?.waterNL > 0).length,
        improved: pairs.filter((p) => !(p.old?.waterNL > 0) && p.new?.waterNL > 0).length,
        degraded: pairs.filter((p) => p.old?.waterNL > 0 && !(p.new?.waterNL > 0)).length,
        bothDrank: pairs.filter((p) => p.old?.waterNL > 0 && p.new?.waterNL > 0).length,
        bothDry: pairs.filter((p) => !(p.old?.waterNL > 0) && !(p.new?.waterNL > 0)).length,
        oldMeanWaterNL: +mean(pairs.map((p) => p.old?.waterNL ?? 0)).toFixed(3),
        newMeanWaterNL: +mean(pairs.map((p) => p.new?.waterNL ?? 0)).toFixed(3),
      }
      for (const [k, v] of Object.entries(calc)) {
        if (res.holdoutSummary[k] !== v) {
          errors.push(`holdoutSummary.${k} mismatch: recorded=${res.holdoutSummary[k]} recomputed=${v}`)
        }
      }
    }
  }

  if (!manifest.frozenCommit || res?.gitHead !== manifest.frozenCommit || res?.gitDirty !== false) {
    errors.push(
      `provenance mismatch: manifest.frozenCommit=${manifest.frozenCommit} result.gitHead=${res?.gitHead} result.gitDirty=${res?.gitDirty}`,
    )
  }
  if (!res?.candidateSha256 || !res?.circuitSha256) {
    errors.push('result missing candidateSha256 or circuitSha256')
  }
  if (freeze) {
    for (const key of ['circuitSha256', 'candidateSha256'])
      if (res?.[key] !== freeze[key]) errors.push('frozen source mismatch: ' + key)
    if (
      Date.parse(res.timestamp) < Date.parse(manifest.generatedAt) ||
      !Number.isFinite(Date.parse(res.timestamp))
    )
      errors.push('invalid result timestamp')
  }
  return { ok: errors.length === 0, errors }
}

export function runHoldoutIntegrity({ manifestPath = null, resultPath = null, quiet = false } = {}) {
  // 1. Source hygiene: audit/holdout.mjs must NOT hardcode an unseen holdout array (e.g. phase9: [...])
  const holdoutSrc = readFileSync(resolve(ROOT, 'audit/holdout.mjs'), 'utf8')
  const holdoutCode = holdoutSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const hardcodedUnseenMatch = holdoutCode.match(/\bphase(?:9|10|11|12)\s*:\s*\[\s*\d/)
  const noHardcodedUnseenInSource = hardcodedUnseenMatch === null

  // 2. Self-tests: contaminated seed + tampered result / missing row / duplicate / bad summary MUST fail
  const historyAll = collectHistoricalSeeds()
  const selfTest = checkSeedsAgainstHistory([519227])
  const fakeManifest = { frozenCommit: 'abc1234', seeds: [9999901, 9999907] }
  const fakeGoodRes = {
    gitHead: 'abc1234',
    gitDirty: false,
    candidateSha256: 'aa',
    circuitSha256: 'bb',
    seeds: [9999901, 9999907],
    holdoutPairs: [
      { seed: 9999901, old: { seed: 9999901, waterNL: 10 }, new: { seed: 9999901, waterNL: 20 } },
      { seed: 9999907, old: { seed: 9999907, waterNL: 0 }, new: { seed: 9999907, waterNL: 0 } },
    ],
    holdoutSummary: {
      n: 2,
      oldDrankCount: 1,
      newDrankCount: 1,
      improved: 0,
      degraded: 0,
      bothDrank: 1,
      bothDry: 1,
      oldMeanWaterNL: 5,
      newMeanWaterNL: 10,
    },
  }
  const tamperSeed = structuredClone(fakeGoodRes)
  tamperSeed.seeds[0] = 519227
  tamperSeed.holdoutPairs[0].seed = 519227
  const tamperMissing = structuredClone(fakeGoodRes)
  tamperMissing.holdoutPairs.pop()
  const tamperDup = structuredClone(fakeGoodRes)
  tamperDup.holdoutPairs[1].seed = 9999901
  const tamperSummary = structuredClone(fakeGoodRes)
  tamperSummary.holdoutSummary.newDrankCount = 2

  const selfTestDetectsContamination =
    !selfTest.clean &&
    selfTest.collisions.some((c) => c.seed === 519227) &&
    validateResultAgainstManifest(fakeManifest, fakeGoodRes, historyAll).ok &&
    !validateResultAgainstManifest(fakeManifest, tamperSeed, historyAll).ok &&
    !validateResultAgainstManifest(fakeManifest, tamperMissing, historyAll).ok &&
    !validateResultAgainstManifest(fakeManifest, tamperDup, historyAll).ok &&
    !validateResultAgainstManifest(fakeManifest, tamperSummary, historyAll).ok

  // 3. Optional manifest / result verification
  let manifestCheck = null
  let manifestClean = true
  let resultIntegrityOk = true
  let commitProvenanceOk = true
  if (manifestPath) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const freeze = frozenHistory(manifest)
    const historyEx = freeze.history
    const seedCheck = checkSeedsAgainstHistory(manifest.seeds ?? [], { history: historyEx })
    manifestCheck = {
      manifestPath,
      frozenCommit: manifest.frozenCommit ?? null,
      frozenTree: freeze.commit,
      historyDigest: freeze.historyDigest,
      ...seedCheck,
    }
    manifestClean =
      Array.isArray(manifest.seeds) &&
      manifest.seeds.length > 0 &&
      seedCheck.clean &&
      manifest.historicalSeedCountChecked === historyEx.size &&
      (!manifest.historyDigest || manifest.historyDigest === freeze.historyDigest)
    if (resultPath) {
      const res = JSON.parse(readFileSync(resultPath, 'utf8'))
      const resCheck = validateResultAgainstManifest(manifest, res, historyEx, freeze)
      resultIntegrityOk = resCheck.ok
      manifestCheck.resultErrors = resCheck.errors
      commitProvenanceOk =
        Boolean(manifest.frozenCommit) && res.gitHead === manifest.frozenCommit && res.gitDirty === false
      manifestCheck.resultGitHead = res.gitHead ?? null
      manifestCheck.resultGitDirty = res.gitDirty ?? null
    }
  }

  const checks = {
    noHardcodedUnseenInSource,
    selfTestDetectsContamination,
    manifestClean,
    resultIntegrityOk,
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
