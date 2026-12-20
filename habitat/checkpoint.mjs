// Checkpoints are local, trusted and specific to one code revision.
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { Habitat } from './world.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
const base = new URL('../', import.meta.url)
const key = createHash('sha256')
for (const dir of ['habitat', 'ecology', 'motor', 'endocrine', 'learning', 'observe/world', 'physiology']) {
  for (const f of readdirSync(new URL(dir, base)).sort()) {
    if (/\.(?:mjs|json)$/.test(f))
      key.update(dir + '/' + f).update(readFileSync(new URL(dir + '/' + f, base)))
  }
}
for (const f of ['literature', 'flight-pools', 'contrast-reference'])
  key.update(readFileSync(new URL('results/world/' + f + '.json', base)))
for (const f of ['observe/barriers.mjs', 'observe/catalog.mjs']) key.update(readFileSync(new URL(f, base)))
export const revision = key.digest('hex')
const signature = (cfg) => JSON.stringify(['adult-1', revision, cfg])
export const freeze = (w) => saveTree(w, signature(w.cfg))
export const resume = (b, cfg) => restoreTree(b, () => new Habitat(cfg), signature(cfg))
