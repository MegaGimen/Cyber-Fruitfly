// Input to the 22 existing candidate LTct descending neurons. No events,
// movement parameters, retinal coordinates or outcome labels enter this path.
import projection from './launch.json' with { type: 'json' }
import init from '../motor/initiation.json' with { type: 'json' }
import { id, types } from '../motor/connect.mjs'
const { pre, post, ptr, cell, count } = projection
if (
  !pre.every((v, i) => v === id.loom[i]) ||
  pre.length !== id.loom.length ||
  post.length !== 22 ||
  !post.every((v, i) => v === init.groups.drive[i] && !id.long.includes(v))
)
  throw Error('LTct input order changed')
if (ptr.at(-1) !== 971 || cell.length !== count.length || count.reduce((a, b) => a + b, 0) !== 9944)
  throw Error('LTct connectivity changed')
export const dn = post.map((i) => init.cells[i][1])
const lplc = cell.map((k) => types.loom[k] === 'LPLC2')
export function projectionInto(retinal, recipient, conductance, remove = {}) {
  let peak = 0
  for (let i = 0; i < post.length; i++) {
    let u = 0
    for (let k = ptr[i]; k < ptr[i + 1]; k++) {
      if (remove.input && lplc[k]) continue
      if (remove.link && lplc[k] && dn[i] === 'DNp103') continue
      u += count[k] * retinal[cell[k]]
    }
    const amount = u * conductance
    recipient[i] += amount
    peak = Math.max(peak, amount)
  }
  return peak
}
export function attachLaunch(a, opts = {}) {
  const f = a.brain.environment.flight
  if (f.extraProjection) throw Error('duplicate visual input')
  const record = { peak: 0, steps: 0, last: 0 }
  const maint = f.maintenance,
    prior = maint.add.bind(maint)
  maint.add = (u, unloaded) => {
    prior(u, unloaded)
    const p = projectionInto(a.brain.wings.expanding, u, 1 / (opts.scale ?? 3700), opts)
    record.steps++
    record.peak = Math.max(p, record.peak)
    record.last = p
  }
  f.extraProjection = record
  return record
}
