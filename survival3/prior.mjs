// Independent old-code calculation: nothing from this comparison is read by
// a registered biological trial. Use the exact second-cohort commit and its
// original seals rather than recomputing them from the new implementation.
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { preparation } from './install.mjs'
import { environment, sample, summary } from '../habitat/daily.mjs'
const root = new URL('../', import.meta.url).pathname
const path = join(root, 'results/survival3/prior.json')
const { commit, created, ...v2 } = JSON.parse(readFileSync(join(root, 'results/survival2/frozen.json')))
assert.equal(commit, '7f45f1df5557622e8a9c2e4ac9c4da68c13439dd')
const base = mkdtempSync(join(tmpdir(), 'check-previous-fly-'))
const tree = [
  'habitat',
  'ecology',
  'motor',
  'endocrine',
  'learning',
  'observe/world',
  'physiology',
  'night',
  'wake',
  'dimming',
  'survival2',
  'observe/barriers.mjs',
  'observe/catalog.mjs',
  'results/world/literature.json',
  'results/world/flight-pools.json',
  'results/world/contrast-reference.json',
  'results/cohort/frozen.json',
  'results/night/currents.json',
  'results/night/pressure.json',
]
const rows = []
try {
  const bytes = execFileSync('git', ['archive', '--format=tar', commit, ...tree], {
    cwd: root,
    maxBuffer: 50000000,
  })
  execFileSync('tar', ['-x', '-C', base], { input: bytes })
  const get = (k) => import(pathToFileURL(join(base, k)).href)
  const { manifest } = await get('survival2/trial.mjs')
  assert.deepEqual(await manifest(), v2)
  const { Habitat } = await get('habitat/world.mjs')
  const { install } = await get('wake/field.mjs')
  const { halfDirect } = await get('dimming/half.mjs')
  const prior = await get('habitat/daily.mjs')
  const config = JSON.parse(readFileSync(join(base, 'wake/registration.json')))
  for (const q of v2.cases.filter(
    (q) => q.id.endsWith('01-normal') || q.id.endsWith('11-shared') || q.id === '1-02-normal',
  )) {
    const a = preparation(q.cfg, { noPharynx: true, noSacculus: true })
    const b = halfDirect(install(new Habitat(structuredClone(q.cfg)), config.parameters))
    const until = 60000,
      h = createHash('sha256')
    while (a.ms < until) {
      a.stepUntil(environment(a, until))
      b.stepUntil(prior.environment(b, until))
      const obs = sample(a)
      assert.deepEqual(obs, prior.sample(b), q.id + '/' + a.ms)
      h.update(JSON.stringify(obs))
    }
    const now = summary(a),
      old = prior.summary(b)
    // Each checkout has its own Monitor constructor. Check its name
    // explicitly, and compare every own state value in the same realm.
    assert.deepEqual(
      now.flies.map((v) => v.monitor.constructor.name),
      old.flies.map((v) => v.monitor.constructor.name),
    )
    assert.deepEqual(structuredClone(now), structuredClone(old))
    assert.equal(JSON.stringify(now), JSON.stringify(old))
    rows.push({ id: q.id, ms: a.ms, steps: a.steps, digest: h.digest('hex') })
    console.log(q.id, a.ms, a.steps)
  }
  assert.equal(rows.length, 7)
  const result = { commit, revision: v2.revision, rows }
  if (process.argv.includes('--check')) assert.deepEqual(result, JSON.parse(readFileSync(path)))
  else writeFileSync(path, JSON.stringify(result, null, 2) + '\n')
} finally {
  rmSync(base, { recursive: true, force: true })
}
