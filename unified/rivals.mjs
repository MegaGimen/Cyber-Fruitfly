// No behavioral decoder. The only output to the body is the activity of
// the mapped wing motor pools. Readouts are passive, including Tk and AIP.
import { NerveCord } from '../observe/world/cns.mjs'
import atlas from './native_ids.json' with { type: 'json' }
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { clip } from '../motor/connect.mjs'
const { min, max, exp, abs } = Math
export const groups = atlas.indices
const eye = body.eyes.flatMap((v) =>
  v.idx.map((id, i) => [id, min(179, max(0, Math.floor((v.az[i] + 180) / 2))), v.el[i]]),
)
let graph
export function installGraph(g) {
  if (g.n !== 165122 || g.edges !== 25563197 || g.contacts !== 124025046)
    throw Error('MaleCNS 数据版本不一致')
  for (const [k, rows] of Object.entries(groups))
    rows.forEach((i, j) => {
      if (g.ids[i] !== atlas.ids[k][j]) throw Error('MaleCNS 细胞序号不符')
    })
  for (const i of [...groups.ORN_DA1, ...groups.ORN_DL3, ...groups.tactile, ...eye.map((x) => x[0])])
    if (!g.sensory[i] || g.motor[i]) throw Error('感觉输入标注错误')
  for (const i of [...groups.left, ...groups.right]) if (!g.motor[i]) throw Error('翅肌神经元标注错误')
  graph = g
}
export function initializeRival(a, initial) {
  const source = Number(a.sex === 'M')
  a.coat = { cva: initial.cva ?? source, tricosene: initial.tricosene ?? source }
  a.rival = { core: null, left: 0, right: 0, counts: {}, sum: {}, steps: 0 }
}
export function sampleRival(s, coat, d, forward) {
  s.cva += coat.cva * exp(-d / 4)
  s.tricosene = max(s.tricosene, coat.tricosene * clip((3 - d) / 1.28) * clip(1.5 * forward))
}
const measured = [
  'ORN_DA1',
  'ORN_DL3',
  'DA1_lPN',
  'DL3_lPN',
  'LC10a',
  'Tk',
  'AIP',
  'AVLP491',
  'AVLP710m',
  'DNpe050',
  'DNp60',
  'left',
  'right',
  'tactile',
]
function inject(n, ids, drive) {
  for (const i of ids) n.inject(i, drive)
}
export function rivalry(a, s, dt, cut, light, peers) {
  if (a.sex !== 'M') return
  const r = a.rival
  if (!r.core) {
    if (!peers) return
    if (!graph) throw Error('须先载入 MaleCNS 连接组')
    r.core = new NerveCord(graph, 0.275, 2000, 0.15)
    r.photo = new Float32Array(eye.length)
  }
  const n = r.core
  for (const name of measured) for (const i of groups[name]) n.silent[i] = Number(!!cut[name])
  // Effective receptor currents, not measured concentrations or conductances.
  const c = cut.cVA || cut.smell ? 0 : s.cva
  inject(n, groups.ORN_DA1, cut.Or67d ? 0 : (25 * c) / (0.24 + c))
  inject(n, groups.ORN_DL3, cut.Or65a ? 0 : (25 * c) / (0.2 + c))
  // Mechanical contact is not a substitute for a Gr32a identity.
  inject(n, groups.tactile, cut.bristle ? 0 : 16 * (a.mech.otherContact ?? 0))
  // Same photoreceptor transduction as observe/world/whole.mjs.
  for (let j = 0; j < eye.length; j++) {
    const [id, col, el] = eye[j]
    const dark = s.radius[col] > 0 && abs(el - s.elevation[col]) < s.radius[col] + 1
    const luminosity = light * (el > 0 ? 1 : 0.39) * (dark ? 0.09 : 1) * (1 - 0.94 * s.expansion)
    if (!r.steps) r.photo[j] = luminosity
    const contrast = luminosity - r.photo[j]
    r.photo[j] += 0.092 * contrast
    const hz = clip(0.24 * luminosity + 0.9 * contrast) * 88
    const input = cut.blind || hz < 3 ? 0 : 7 / (1 - exp(-(1000 / hz - 2.1) / 20))
    if (!r.steps && input > 7)
      n.v[id] = input * (1 - exp((-((id * 0.61803398875) % 1) * (1000 / hz - 2.1)) / 20))
    n.inject(id, input)
  }
  n.advance(Math.round(dt * 10000))
  r.steps++
  for (const name of measured) {
    let count = 0
    for (const i of groups[name]) count += n.spikes[i]
    r.counts[name] = count
    r.sum[name] = (r.sum[name] ?? 0) + count
  }
  // First-order muscle activation at the existing wing-unfold actuator.
  for (const side of ['left', 'right']) {
    const drive = clip(r.counts[side] / groups[side].length)
    r[side] += (drive - r[side]) * -Math.expm1(-dt / 0.022)
  }
}
