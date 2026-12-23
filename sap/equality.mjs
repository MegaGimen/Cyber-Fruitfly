import { PacketTable } from './packet.mjs'
import { graph } from '../unified/native_node.mjs'
import { withCompartments } from '../unified/arbors.mjs'
import { type, indices } from './domain.mjs'
import { excite } from '../palate/stimulus.mjs'
import { assignment } from '../palate/rates.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const g = withCompartments(graph)
const root = new URL('../results/unified/sap/', import.meta.url).pathname
const original = JSON.parse(readFileSync(root + 'expanded.json')).slice(0, 48)
const groups = Object.fromEntries(
  Object.keys(original[0].active).map((k) => [k, type(k).map((i) => indices[i])]),
)
const watch = new Uint8Array(g.n)
for (const x of Object.values(groups)) for (const i of x) watch[i] = 1
const seeds = [5003, 6217, 7853, 9029, 12037, 14419, 18517, 20639]
const design = [
  ...original.map((q) => q.spec),
  ...seeds.flatMap((seed) => ['up', 'both'].map((skin) => ({ seed, skin }))),
]
const dest = root + 'packets.json'
const check = process.argv.includes('--check')
const records = []
for (const [i, { seed, skin }] of design.entries()) {
  const source = assignment(seed, 'base').filter((t) => skin === 'both' || groups.LgAG2.includes(t.i))
  const options = {
    source,
    seed,
    groups,
    kind: 'regularOpto',
    duration: 3500,
    load: false,
    dep: false,
    save: watch,
  }
  const ref = excite(g, options)
  if (i < original.length) {
    assert.equal(ref.digest, original[i].digest)
    assert.equal(ref.total, original[i].n)
    assert.equal(ref.hash, original[i].spec.events)
  }
  const sparse = new PacketTable(g)
  const candidate = excite(sparse.g, { ...options, afterStep: sparse.observe })
  assert.equal(candidate.digest, ref.digest)
  assert.deepEqual(candidate, ref)
  const { edges, selected, contacts } = sparse
  assert.ok(selected <= ref.total && selected >= sparse.originals.size)
  const result = {
    seed,
    skin,
    edges,
    selected,
    identities: sparse.originals.size,
    contacts,
    events: ref.total,
    digest: ref.digest,
    mn: ref.stats.MN9.events,
    seen: ref.visits,
  }
  records.push(result)
  console.log(i, seed, skin, ref.total, selected, edges, result.mn)
}
if (check) assert.deepEqual(records, JSON.parse(readFileSync(dest)))
else {
  writeFileSync(dest + '.tmp', JSON.stringify(records) + '\n')
  renameSync(dest + '.tmp', dest)
}
