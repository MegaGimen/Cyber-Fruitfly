import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { frozenHistory, validateResultAgainstManifest, checkSeedsAgainstHistory } from './holdout_integrity.mjs'

const read = (file) => JSON.parse(readFileSync(new URL('../results/audit/' + file, import.meta.url)))
const manifest = read('phase14_unseen_manifest.json')
const res = read('phase14_holdout.json')
const freeze = frozenHistory(manifest)
const validate = (sample) => validateResultAgainstManifest(manifest, sample, freeze.history, freeze)

test('same-batch stratification does not retroactively contaminate the frozen experiment', () => {
  assert.deepEqual(read('phase14_patch_leaving.json').seeds, manifest.seeds)
  assert.equal(freeze.history.size, manifest.historicalSeedCountChecked)
  assert.deepEqual(validate(res), { ok: true, errors: [] })
})
test('older collisions and mutations of either side, summary or model hash fail', () => {
  const seeds = read('phase9_holdout.json').seeds
  const collision = checkSeedsAgainstHistory(seeds, { history: freeze.history })
  assert.equal(collision.clean, false)
  assert.ok(collision.collisions.some((x) => x.sources.some((s) => s.includes('phase6_holdout.json'))))
  for (const change of [
    (x) => x.holdoutPairs[0].old.seed++,
    (x) => x.holdoutPairs[1].new.seed++,
    (x) => x.holdoutPairs.reverse(),
    (x) => x.seeds.pop(),
    (x) => x.seeds.push(x.seeds[1]),
    (x) => delete x.holdoutSummary,
    (x) => x.holdoutSummary.bothDrank++,
    (x) => (x.holdoutPairs[0].new.waterNL = null),
    (x) => (x.circuitSha256 = 'a'.repeat(64)),
    (x) => (x.candidateSha256 = 'a'.repeat(64)),
    (x) => (x.timestamp = '2020-01-01T00:00:00Z'),
  ]) {
    const altered = structuredClone(res)
    change(altered)
    assert.equal(validate(altered).ok, false, String(change))
  }
})
