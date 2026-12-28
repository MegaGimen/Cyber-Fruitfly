// Opt-in CPU kernel for an unmodified frozen NerveCord. No browser code,
// stimulus, gain, time step or decision changes. Drop --import for pure JS.
import { createRequire } from 'node:module'
import { readFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const source = fileURLToPath(new URL('advance.cc', import.meta.url))
const path = resolve('observe/world/cns.mjs')
if (sha(readFileSync(path)) !== '7fe904ab249f1522e4d19828944a08bff7d99d95a23101a9a5b27d6e70a908c5')
  throw Error('Unexpected spike solver source. Run without the cord preload.')
const { NerveCord } = await import(pathToFileURL(path))
const cache = fileURLToPath(new URL('../../node_modules/.cache/cyber-fruitfly/', import.meta.url))
const flags = ['-std=c++17', '-O3', '-ffp-contract=off', '-fno-fast-math', '-fPIC', '-shared']
export const digest = sha(Buffer.concat([readFileSync(source), Buffer.from(JSON.stringify(flags))]))
const target = resolve(cache, 'cord-' + digest + '.node')
if (!existsSync(target)) {
  mkdirSync(cache, { recursive: true })
  const temp = target + '.' + process.pid
  execFileSync('g++', [...flags, '-I', resolve(process.execPath, '../../include/node'), source, '-o', temp])
  renameSync(temp, target)
}
const binding = createRequire(import.meta.url)(target)
const span = 150001
const lut = new Float64Array(3 * span)
for (let i = 0; i < span; i++) {
  lut[i] = i < 512 ? Math.exp((-0.1 * i) / 20) : Math.exp(-0.005 * i)
  lut[i + span] = i < 512 ? Math.exp((-0.1 * i) / 5) : Math.exp(-0.02 * i)
  lut[i + span * 2] = Math.exp(-i / 1400)
}
const variables = [
  'v',
  'g',
  'current',
  'refractory',
  'last',
  'active',
  'flags',
  'spikes',
  'queue',
  'pending',
  'silent',
  'efficacy',
  'used',
  'emission',
  'seen',
  'emitted',
]
const values = [
  'size',
  'head',
  'tail',
  'nEmitted',
  'distinct',
  'clock',
  'gain',
  'depression',
  'fired',
  'afferents',
  'efferent',
  'visited',
]
const graphs = new WeakMap(),
  meta = new WeakMap()
function prepare(g) {
  const region = new Uint32Array(g.n * 2).fill(0xffffffff),
    indices = Object.keys(g.arbors ?? {}).map(Number)
  let total = 0
  for (const j of indices) {
    if (!(g.arbors[j] instanceof Uint32Array) || !(j >= 0 && j < g.n)) throw Error('Invalid remapped projection')
    region[2 * j] = total
    total += g.arbors[j].length
    region[2 * j + 1] = total
  }
  const extra = new Uint32Array(Math.max(1, total))
  for (const j of indices) extra.set(g.arbors[j], region[2 * j])
  return { region, extra, arbors: g.arbors }
}
export const reference = NerveCord.prototype.advance
export let accelerated = 0
NerveCord.prototype.advance = function (steps = 100) {
  const g = this.graph
  if (
    g.terminalPolarity ||
    g.row ||
    steps > 10000 ||
    !Number.isSafeInteger(steps) ||
    steps < 0 ||
    this.depression < 0 ||
    this.depression > 1 ||
    Object.hasOwn(this, 'settle') ||
    Object.hasOwn(this, 'activate')
  )
    return reference.call(this, steps)
  let table = graphs.get(g)
  if (!table || table.arbors !== g.arbors) {
    table = prepare(g)
    graphs.set(g, table)
  }
  let status = meta.get(this)
  if (!status) {
    status = new Float64Array(19)
    meta.set(this, status)
  }
  status[0] = g.n
  status[1] = g.ptr.length
  status[2] = g.links.length
  status[3] = table.extra.length
  status[4] = steps
  for (let j = 0; j < 8; j++) status[j + 5] = this[values[j]]
  binding.advance(
    status,
    ...variables.map((k) => this[k]),
    g.sign,
    g.motor,
    g.sensory,
    g.ptr,
    g.links,
    table.region,
    table.extra,
    lut,
  )
  for (let j = 0; j < values.length; j++) this[values[j]] = status[5 + j]
  accelerated++
  return this.fired
}
console.error('Opt-in JS-ordered event kernel', digest)
