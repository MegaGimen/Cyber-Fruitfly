// Run outside the animal. Each time bin is 200 ms. Last five are dry.
import { spiking, rates, summary, profiles, measured, labels, cells } from './per_preparation.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const [out, num = '6', sweep = 'both'] = process.argv.slice(2)
const N = Number(num)
assert.ok(out && !existsSync(out) && N > 0 && Number.isSafeInteger(N))
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim()
const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const sources = [
  'audit/per_preparation.mjs',
  'audit/per_compare.mjs',
  'results/audit/per_panel.json',
  'results/audit/per_surface.json',
]
const d = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git('status', '--porcelain', '--untracked-files=no', '--', ...sources),
  sources: Object.fromEntries(sources.map((k) => [k, hash(k)])),
  complete: false,
  measured,
  scope:
    'Isolated labellar input to the registered oral cells only. Mean values over left and right cells in 200 ms bins, including silent bins. Last 1 s is dry. Rates are unitless, spikes in Hz. No behavioural endpoints.',
  N,
  sweep,
  rate: {},
  spike: {},
}
const mean = (x) => x.slice(0, 10).reduce((s, v) => s + v, 0) / 10
function report(kind, key, r) {
  const y = {}
  for (const label in r) {
    const q = r[label]
    y[label] = [mean(q.ANXXX462a), mean(q.GNG108), mean(q.MN9), q.MN9[14]].map((x) => +x.toFixed(5))
  }
  console.log(kind, key, JSON.stringify(y))
}
if (sweep !== 'spike')
  for (const k of profiles) {
    const z = (d.rate[k] = {})
    for (const label of labels) {
      const r = rates(k, label)
      if (label === 'sham') assert.ok(r.every((v) => v.every((x) => x === 0)))
      z[label] = summary(r)
    }
    report('rate', k, z)
  }
if (sweep !== 'rate')
  for (const k of ['unit', ...profiles, 'ach']) {
    const z = (d.spike[k] = {})
    for (const label of labels) {
      const runs = []
      for (let i = 0; i < N; i++) {
        const r = spiking(k, label, i)
        if (label === 'sham') assert.ok(r.every((v) => v.every((x) => x === 0)))
        runs.push(r)
      }
      const r = runs[0].map((_, bin) => cells.map((_, j) => runs.reduce((s, x) => s + x[bin][j], 0) / N))
      z[label] = summary(r)
      z[label].MN9individual = runs.map((r) => mean(summary(r).MN9))
    }
    report('spike', k, z)
  }
d.complete = true
writeFileSync(out + '.part', JSON.stringify(d) + '\n')
renameSync(out + '.part', out)
