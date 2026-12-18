// CPU-only batch option. The browser does not include any native add-on.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const dir = resolve(here, '../node_modules/.cache/cyber-fruitfly')
const library = resolve(dir, 'edges-' + process.arch + '.node')
const load = createRequire(import.meta.url)
function filename(index) {
  assert.match(index.digest, /^[0-9a-f]{64}$/)
  return resolve(dir, index.digest + '.u32')
}

export async function mapGraphEdges(index) {
  const fd = await open(filename(index), 'r')
  try {
    const bytes = load(library).mapLinks(fd.fd, index.edges * 4)
    return new Uint32Array(bytes)
  } finally {
    await fd.close()
  }
}

async function prepare() {
  assert.equal(process.platform, 'linux', 'The optional mapped cache requires Linux')
  await mkdir(dir, { recursive: true })
  const lib = library + '.' + process.pid
  const { loadGraph, read } = await import('../observe/world/node.mjs')
  const index = JSON.parse(await read('cns/index.json'))
  const target = filename(index)
  const tmp = target + '.' + process.pid
  try {
    execFileSync(
      'cc',
      [
        '-O2',
        '-std=c11',
        '-Wall',
        '-Wextra',
        '-Werror',
        '-shared',
        '-fPIC',
        '-I',
        resolve(dirname(process.execPath), '../include/node'),
        resolve(here, 'map-graph.c'),
        '-o',
        lib,
      ],
      { stdio: 'inherit' },
    )
    await rename(lib, library)
    const g = await loadGraph(false)
    await writeFile(tmp, g.links, { flag: 'wx', mode: 0o444 })
    await rename(tmp, target)
    const check = await mapGraphEdges(index)
    assert.equal(createHash('sha256').update(check).digest('hex'), index.digest)
    console.log('Verified memory-mapped edge table:', check.length, 'edges,', check.byteLength, 'bytes')
  } finally {
    await rm(tmp, { force: true })
    await rm(lib, { force: true })
  }
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) await prepare()
