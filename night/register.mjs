// Derive the registered parameters from the recorded development sweeps.
// Never look up an independent test outcome to select the wind weights.
import { signature, reserved, designs } from './validation.mjs'
import { scene } from '../habitat/layout.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const data = async (name) =>
  JSON.parse(await readFile(new URL('../results/night/' + name + '.json', import.meta.url)))
const summary = (await data('sensory-summary')).opponent
const hard = await data('adverse-summary')
const arms = await data('adverse')
const ranks = []
for (const q of arms.cases) {
  const a = summary[q.mode],
    b = hard[q.mode]
  const eligible = a.landed >= 5 && b.landed >= 5 && a.repeat > 0 && b.started > 1
  const minimum = eligible ? Math.min(a.resolved / a.landed, b.resolved / b.landed) : 0
  ranks.push({
    mode: q.mode,
    minimum,
    clear: a.maxClear >= 5,
    maxSpeed: Math.max(a.peakSpeed, b.maxSpeed ?? 0),
    params: q.params,
  })
}
const good = ranks.filter((r) => r.minimum >= 0.8 && r.clear)
good.sort((x, y) => y.minimum - x.minimum || x.maxSpeed - y.maxSpeed)
const q = good[0]
assert.ok(q)
assert.equal(q.mode, 'convex')
const lock = {
  tag: 'round1',
  mode: q.mode,
  params: q.params,
  hashes: await signature(),
  seeds: reserved,
  designs,
  development: ranks,
  crossing: [1, 2, 3].map((i) => ({ id: i + '-12-normal', cfg: scene(i, 12, 'normal') })),
}
const path = new URL('freeze.json', import.meta.url)
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(await readFile(path)), lock)
else await writeFile(path, JSON.stringify(lock, null, 2) + '\n', { flag: 'wx' })
console.log(
  q.mode,
  q.params,
  q.minimum,
  q.maxSpeed,
  lock.crossing.map((x) => x.cfg.seed),
)
