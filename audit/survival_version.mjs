import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
// Include new dependency modules even when candidate.mjs itself is unchanged.
// Exclude reports, prose and the browser bundle. Archive older tags in the
// matching source checkouts, never mix two biological models in one trial.
const git = (...args) =>
  execFileSync('git', args, {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  })
export function affectsTrial(file) {
  if (file.startsWith('results/'))
    return /^results\/(cohort|survival[23])\/(registration|frozen)\.json$/.test(file)
  if (file.startsWith('docs/')) return file.startsWith('docs/cns/')
  if (file.startsWith('tools/')) return /^tools\/(cord|retina)\//.test(file)
  if (file.startsWith('audit/')) return /^audit\/survival_(pilot|version|trace)\.mjs$/.test(file)
  return /\.(?:[mc]?js|json|cc|cpp|c|h|wasm|bin|npy|node)$/.test(file)
}
export function specimenVersion() {
  const files = git('ls-tree', '-r', 'HEAD')
    .trim()
    .split('\n')
    .filter((row) => affectsTrial(row.split('\t')[1]))
  const dirty = git('diff', '--name-only', 'HEAD', '--').split('\n').filter(affectsTrial)
  return { runtimeSha256: createHash('sha256').update(files.join('\n')).digest('hex'), dirty }
}
