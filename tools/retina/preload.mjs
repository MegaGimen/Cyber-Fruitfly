// Optional offline SIMD backend for the original frozen simulation (Node 24).
// Fail closed on different source. Neither the browser nor default CLI uses it.
// Only replace the two independent reduction loops, preserving each row's
// accumulator order. Set CF_KERNEL_VERIFY=1 to check every scalar each step.
import { createRequire, registerHooks } from 'node:module'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

if (
  process.arch !== 'x64' ||
  process.platform !== 'linux' ||
  !readFileSync('/proc/cpuinfo', 'utf8').includes(' avx512f ')
)
  throw Error('AVX-512F not available. Omit --import to use normal JS.')
const sha = (data) => createHash('sha256').update(data).digest('hex')
const src = fileURLToPath(new URL('columns.cc', import.meta.url))
const cache = fileURLToPath(new URL('../../node_modules/.cache/cyber-fruitfly/', import.meta.url))
const flags = ['-std=c++17', '-O3', '-mavx512f', '-ffp-contract=off', '-fno-fast-math', '-fPIC', '-shared']
const keyHash = sha(Buffer.concat([readFileSync(src), Buffer.from(JSON.stringify(flags))]))
const bin = resolve(cache, 'retina-' + keyHash + '.node')
if (!existsSync(bin)) {
  mkdirSync(cache, { recursive: true })
  const tmp = bin + '.' + process.pid
  execFileSync('g++', [...flags, '-I', resolve(process.execPath, '../../include/node'), src, '-o', tmp])
  renameSync(tmp, bin)
}
const matrix = createRequire(import.meta.url)(bin)
console.error(
  'Opt-in visual projections',
  keyHash,
  process.env.CF_KERNEL_VERIFY === '1' ? 'cross-check' : 'AVX-512F',
)
const key = 'cyber.retina.1'
const test = process.env.CF_KERNEL_VERIFY === '1'
const denseTables = new WeakMap()
function dense(groups, v, C, D) {
  for (const g of groups) {
    let m = denseTables.get(g)
    if (!m) {
      m = matrix(g.count, g.n, g.data)
      denseTables.set(g, m)
    }
    m(
      C.subarray(g.start, g.start + g.n),
      D.subarray(g.start, g.start + g.n),
      v.subarray(g.first, g.first + g.count),
    )
  }
}
function sparse(n, m, terms, row, index, weights) {
  const apply = matrix(n, m, terms, row, index, weights)
  if (!test) return apply
  return (x, y) => {
    apply(x, y)
    for (let j = 0; j < n; j++) {
      let sum = 0
      for (let k = row[j]; k < row[j + 1]; k++) sum += x[index[k]] * weights[k]
      if (!Object.is(sum, y[j])) throw Error('projection differs at ' + j)
    }
  }
}
globalThis[Symbol.for(key)] = Object.freeze({ sparse, dense })
registerHooks({
  load(url, context, next) {
    const match = /\/radial\/(motion|terminal)\.mjs$/.exec(url)
    if (!match) return next(url, context)
    const loaded = next(url, context)
    const expected =
      match[1] === 'motion'
        ? '3094e9585f9bf7d3c675568465104089cb32376ac72399bc65875d79adbfcf27'
        : '204260bb9b818fbf3346f8fb64abd50bd40c0bed5175a0d8e58477f20d8ef01e'
    if (sha(loaded.source) !== expected) throw Error('Unexpected visual kernel source')
    let source = Buffer.from(loaded.source).toString()
    if (match[1] === 'motion') {
      const a = source.indexOf('  return (x, y) => {'),
        b = source.indexOf('\n}', a)
      source =
        source.slice(0, a) +
        '  return globalThis[Symbol.for("' +
        key +
        '")].sparse(n,sources,terms,row,index,weights)' +
        source.slice(b)
    } else {
      const a = source.indexOf('    for (const g of groups) {'),
        b = source.indexOf('    t5(motion.T', a)
      const verify = test
        ? source
            .slice(a, b)
            .replace('this.v[first + j] = b', 'if(!Object.is(this.v[first+j],b))throw Error("dense mismatch")')
        : ''
      source =
        source.slice(0, a) +
        '    globalThis[Symbol.for("' +
        key +
        '")].dense(groups,this.v,C,D)\n' +
        verify +
        source.slice(b)
    }
    return { ...loaded, source }
  },
})
