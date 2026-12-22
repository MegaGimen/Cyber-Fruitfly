// Stream the same contrast vectors as the Python detector for per-cell checks.
import { Motion, anatomy, integrate } from './motion.mjs'
import { readSync, writeSync } from 'node:fs'
const q = new Motion()
const x = new Float64Array(anatomy.left.length)
const raw = Buffer.from(x.buffer)
const variants = new Map()
for (const method of ['net', 'rectified', 'square', 'pairs', 'product']) {
  for (const gain of [1, 2, 3.85, 5.45]) {
    const key = { method, gain }
    variants.set(key, new Float64Array(anatomy.map.length))
  }
}
const states = [q.p, q.q, q.r, q.drive, q.T, q.LPi, q.ex, q.inh, ...variants.values()]
const out = new Float64Array(states.reduce((n, a) => n + a.length, 0))
const bytes = Buffer.from(out.buffer)
for (;;) {
  let n = 0
  while (n < raw.length) {
    const amount = readSync(0, raw, n, raw.length - n)
    if (!amount) {
      if (n) throw Error('partial input')
      process.exit(0)
    }
    n += amount
  }
  q.step(x)
  for (const [{ method, gain }, dst] of variants) integrate(dst, q.ex, q.inh, gain, method)
  let j = 0
  for (const a of states) {
    out.set(a, j)
    j += a.length
  }
  n = 0
  while (n < bytes.length) n += writeSync(1, bytes, n, bytes.length - n)
}
