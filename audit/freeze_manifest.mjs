// Run once after the simulation code has been committed. The file is created
// exclusively, and becomes part of the history for subsequent commits.
import { execFileSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { frozenHistory } from './holdout_integrity.mjs'
import assert from 'node:assert/strict'

const [name, path] = process.argv.slice(2)
assert.ok(name && path, 'Usage: node audit/freeze_manifest.mjs <name> <new-path>')
const git = (...argv) => execFileSync('git', argv, { encoding: 'utf8' }).trim()
assert.equal(
  git(
    'status',
    '--porcelain',
    '--untracked-files=no',
    '--',
    'audit',
    'unified',
    'thirst_circuit',
    'motor',
    'endocrine',
    'habitat',
    'reproduction',
    'physiology',
    'tools/build_thirst_circuit_graph.py',
  ),
  '',
)
const manifest = { name, frozenCommit: git('rev-parse', '--short', 'HEAD'), generatedAt: new Date().toISOString() }
const { history, historyDigest } = frozenHistory(manifest)
const seeds = new Set()
while (seeds.size < 10) {
  const seed = randomInt(1000000, 0x7fffffff)
  if (!history.has(seed)) seeds.add(seed)
}
const shift = randomInt(2500, 5501) / 1000
const mM = randomInt(125, 276)
Object.assign(manifest, {
  generationMethod:
    'uniform integer draws, rejecting duplicates and all historical samples at the frozen revision',
  historicalSeedCountChecked: history.size,
  historyDigest,
  seeds: [...seeds],
  mirrorSeeds: [...seeds].slice(0, 2),
  layoutShifts: [-shift, shift],
  sucroseConcentrations: [0, 50, 100, mM, 300, 700, 1000],
})
writeFileSync(path, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' })
console.log('Sealed', manifest.name, manifest.frozenCommit, manifest.historyDigest)
