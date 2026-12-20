import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import {
  signature,
  plan,
  measure,
  daySeeds,
  reserved,
  monitorLabels,
  edgeLabels,
  designs,
} from '../night/validation.mjs'
import first from '../night/freeze.json' with { type: 'json' }
import { install } from './field.mjs'
const path = new URL('registration.json', import.meta.url)
const hash = (x) => createHash('sha256').update(x).digest()
const name = 'cyber-fly-ground-effect-v1'
const seeds = Array.from({ length: 6 }, (_, j) => hash(name + '/' + (j + 1)).readUInt32BE())
assert.equal(new Set([...seeds, ...reserved, ...daySeeds, 40000, 40173, 40346]).size, 21)
const methods = { ...designs, noGround: { cut: { noGroundFlow: true } } }
const parameters = { field: {}, neural: first.params }
export async function seal() {
  const source = await signature()
  assert.deepEqual(source, first.hashes)
  const files = ['field.mjs', 'geometry.json', 'validate.mjs', 'VALIDATION.md']
  for (const k of files)
    source['../wake/' + k] = hash(await readFile(new URL(k, import.meta.url))).toString('hex')
  return { hashes: source, tag: 'floor1', seeds, daySeeds, name, parameters, methods }
}
export function prepare(group) {
  if (!methods[group]) throw RangeError('unknown condition ' + group)
  const plans = plan(group === 'noGround' ? 'dark' : group, parameters, seeds)
  if (group === 'noGround') return plans.map((q) => ({ ...q, cut: { noGroundFlow: true } }))
  return plans
}
async function trial(group, lock, cont) {
  const dir = new URL('../results/night/' + lock.tag + '/', import.meta.url)
  await mkdir(dir, { recursive: true })
  const dest = new URL(group + '.json', dir)
  const header = {
    group,
    cases: prepare(group),
    monitorLabels,
    edgeLabels,
    hashes: lock.hashes,
    tag: lock.tag,
  }
  const rows = []
  try {
    const { rows: saved, ...old } = JSON.parse(await readFile(dest))
    assert.deepEqual(old, header)
    if (!cont) throw Error('Use --resume. Completed observations are never overwritten.')
    rows.push(...saved)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  for (const q of header.cases.slice(rows.length)) {
    let field
    const t = measure(q, (w, params) => {
      install(w, params)
      field = w.flies[0].mech.floorField
    })
    assert.ok(t.error < 1e-5)
    rows.push({ ...t, force: { ...field } })
    await writeFile(dest.pathname + '.part', JSON.stringify({ ...header, rows }) + '\n')
    await rename(dest.pathname + '.part', dest)
    console.log(
      group,
      rows.length,
      q.seed,
      q.gust,
      t.started,
      t.repeat,
      t.landed,
      t.leg,
      t.resolved,
      t.clear,
      t.top,
      t.contact,
      +t.maxImpact.toFixed(3),
      +t.cpu.toFixed(3),
    )
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2),
    expected = await seal()
  if (args.includes('--register')) {
    await writeFile(path, JSON.stringify(expected, null, 2) + '\n', { flag: 'wx' })
  } else {
    const lock = JSON.parse(await readFile(path))
    assert.deepEqual(lock, expected)
    for (const v of args) if (!v.startsWith('--')) await trial(v, lock, args.includes('--resume'))
  }
  console.log(name, seeds)
}
