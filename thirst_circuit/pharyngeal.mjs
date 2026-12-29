// One pharyngeal projection for a single v783 specimen. The four existing
// sweet cells and six water candidates have distinct receptor signals and
// share their recipient relays. Anatomy, not diet or trial, selects a path.
import graph from './pharyngeal.json' with { type: 'json' }
import pump from '../endocrine/feeding.json' with { type: 'json' }
import { Feeding } from '../endocrine/feeding.mjs'
import { Pharynx } from '../visceral/path.mjs'
const { tanh, max, min } = Math
const { groups: g, cells } = graph
const ids = cells.map((r) => r[0])
const targets = g.IN1.concat(g.CEM)
const organs = g.water.concat(g.sugar)
const kinds = organs.map((i) => cells[i][1])
const relayBase = g.relay[0],
  outBase = targets[0]
const nIN = g.IN1.length,
  ns = g.water.length
if (
  new Set(ids).size !== ids.length ||
  !organs.concat(g.relay, targets).every((x, j) => x === j) ||
  !g.sugar.every((k, i) => ids[k] === pump.female.pharynx[i]) ||
  !targets.every((k, i) => ids[k] === pump.female.in1.concat(pump.female.cem)[i]) ||
  !graph.inPump.every(([k, d, w]) => w === pump.contacts['pharynx>in1'][d - outBase][k - ns])
)
  throw Error('Inconsistent pharyngeal endpoints')
const fraction = (j, n) => {
  const size = cells[j][3]
  if (!(size >= n && n > 0)) throw Error('Invalid sensory contact fraction')
  return n / size
}
const row = (from, to, edges) => {
  const buckets = to.map(() => [])
  const ibase = from[0],
    obase = to[0]
  for (const [a, b, n] of edges) {
    if (!from.includes(a) || !to.includes(b)) throw Error('Mixed identity in pharyngeal paths')
    buckets[b - obase].push([a - ibase, fraction(b, n)])
  }
  const ptr = [0],
    src = [],
    w = []
  for (const dst of buckets) {
    for (const [i, c] of dst) {
      src.push(i)
      w.push(c)
    }
    ptr.push(src.length)
  }
  return { ptr: Uint16Array.from(ptr), src: Uint16Array.from(src), w: Float64Array.from(w) }
}
const pre = row(organs, organs, graph.sensory)
const middle = row(organs, g.relay, graph.afferent)
const out = row(g.relay, targets, graph.output)
const direct = graph.inPump.map(([i, j, n]) => [i, j - outBase, n])
const shared = Uint8Array.from(g.relay, (j) => +graph.checks.shared.includes(j))
const sign = Int8Array.from(g.relay, (j) => {
  const nt = cells[j][2]
  return nt === 'acetylcholine' ? 1 : nt === 'gaba' ? -1 : nt === 'glutamate' ? 2 : 0
})
const index = { n: organs.length, relays: g.relay.length, nIN, nout: targets.length, source: graph.sha256 }
function dot({ ptr, src, w }, j, x) {
  let v = 0
  for (let k = ptr[j]; k < ptr[j + 1]; k++) v += x[src[k]] * w[k]
  return v
}
function response(value, cut = {}) {
  if (!Number.isFinite(value) || value < 0 || value > 1 + 1e-6) throw Error('Invalid water stimulus')
  const wet = cut.taste || cut.phGwater ? 0 : min(1, value)
  const s = this.sweet,
    v = this.output
  // The same raw sweet sample is passed to Feeding.advance. Different
  // terminal histories or incoming contacts do not change that sample.
  const amount = max(s[0], s[1], s[2], s[3])
  if (wet === 0 && this.instant === 0 && amount === 0 && this.lastSweet === 0) return v
  this.instant = wet
  this.lastSweet = amount
  const r = this.relay,
    z = this.signedRelay,
    u = this.release,
    b = this.receptor
  v.fill(0)
  for (let k = 0; k < ns; k++) b[k] = this.sensory[k] = cut[kinds[k]] ? 0 : wet
  for (let k = ns; k < b.length; k++) b[k] = cut.phSugar || cut.taste || cut[kinds[k]] ? 0 : s[k - ns]
  // One simultaneous pass through axo-axonic contacts. No extra delayed
  // state or self-amplification. Release is a short-timescale hypothesis.
  for (let k = 0; k < b.length; k++) {
    const off = cut.taste || cut[kinds[k]] || (k < ns ? cut.phGwater : cut.phSugar)
    const add = cut.phNoCollaterals ? 0 : dot(pre, k, b)
    u[k] = off ? 0 : min(1, b[k] + add)
  }
  const glu = cut.phGluInhibit ? -1 : cut.phGluExcite ? 1 : this.glu
  for (let j = 0; j < r.length; j++) {
    const drive = cut.phRelay || (cut.phShared && shared[j]) ? 0 : dot(middle, j, u)
    r[j] = max(0, tanh(drive))
    z[j] = r[j] * (sign[j] === 2 ? glu : sign[j])
  }
  for (let k = 0; k < v.length; k++) v[k] = dot(out, k, z)
  // The original kernel already sends the primary sweet signal to IN1
  // with its original contact counts divided by 36. Add only a difference
  // in terminal release. No new copy of the 21 contacts is projected.
  for (const [i, j, n] of direct) v[j] += (((cut.phDirect ? 0 : u[i]) - s[i - ns]) * n) / 36
  if (cut.phIN1) {
    v.fill(0, 0, nIN)
    for (const [i, j, n] of direct) v[j] -= (s[i - ns] * n) / 36
  }
  if (cut.phCEM) v.fill(0, nIN)
  return v
}
function advance(s, extension, cut, relax) {
  // The read of the shared water/sugar projection in the original code
  // precedes the raw sweet fill. Stage that same physical sample so both
  // calls refer to the same 0.5 ms. No extra filtering or ensemble.
  this.pharynx.fill((s.bolus || 0) * (s.tasteBolus || 0))
  return Feeding.prototype.advance.call(this, s, extension, cut, relax)
}
export function attachPharyngeal(w, a) {
  const b = a.brain?.feeding,
    p = b?.aqueous
  if (!p || w.cut.priorPharynx) return
  if (
    !(p instanceof Pharynx) ||
    p.digest !== a.digest ||
    p.sensory.length !== ns ||
    p.output.length !== targets.length
  )
    throw Error('Wrong pharyngeal preparation')
  if (!p.signedRelay) {
    p.receptor = new Float64Array(organs.length)
    p.release = new Float64Array(organs.length)
    p.relay = new Float64Array(g.relay.length)
    p.signedRelay = new Float64Array(p.relay.length)
    p.lastSweet = 0
  }
  if (p.sweet && p.sweet !== b.pharynx) throw Error('PhG state was copied instead of shared')
  p.sweet = b.pharynx
  p.model = { ...index }
  p.signal = response
  b.advance = advance
}
export function unbindPharyngeal(a) {
  const b = a.brain?.feeding,
    p = b?.aqueous
  if (b?.advance === advance) delete b.advance
  if (p?.signal === response) delete p.signal
}
