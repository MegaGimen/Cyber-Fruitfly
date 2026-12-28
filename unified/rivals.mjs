import { couplePN } from './va_input.mjs'
import va from './va_ids.json' with { type: 'json' }
import { Cuticle } from './cuticle.mjs'
import { Peripheral } from './tarsal_input.mjs'
import { channel, checkSensory } from './contact_atlas.mjs'
import { arbors, withCompartments } from './arbors.mjs'
import { Antennae, territory } from './antenna.mjs'
import sensory from './antenna_ids.json' with { type: 'json' }
import { signals } from './nerve_readout.mjs'
// No attack decoder. In addition to the VA1v sensory relay to local P1,
// mapped wing pools can actuate the wings. Tk and AIP remain passive readouts.
import { NerveCord } from '../observe/world/cns.mjs'
import base from './native_ids.json' with { type: 'json' }
import feet from './leg_ids.json' with { type: 'json' }
import identified from './social_ids.json' with { type: 'json' }
import body from '../fly-brain/public/data/bodymap.json' with { type: 'json' }
import { clip } from '../motor/connect.mjs'
const { min, max, exp, abs } = Math
const atlas = {
  indices: { ...base.indices, ...identified.indices, ...feet.indices },
  ids: { ...base.ids, ...identified.ids, ...feet.ids },
}
export const groups = atlas.indices
const pads = ['1L', '1R', '2L', '2R', '3L', '3R'].map((side) => groups['LgAG1_' + side])
groups.LgAG1 = pads.flat()
atlas.ids.LgAG1 = ['1L', '1R', '2L', '2R', '3L', '3R'].flatMap((side) => feet.ids['LgAG1_' + side])
const eye = body.eyes.flatMap((v) =>
  v.idx.map((id, i) => [id, min(179, max(0, Math.floor((v.az[i] + 180) / 2))), v.el[i]]),
)
export const readout = { ...groups, ...territory, ...arbors, ...channel, ...va.indices }
const expected = { ...atlas.ids, ...sensory.ids }
let graph
export function installGraph(g) {
  if (g.n !== 165122 || g.edges !== 25563197 || g.contacts !== 124025046)
    throw Error('MaleCNS 数据版本不一致')
  for (const [k, rows] of Object.entries({ ...groups, ...territory }))
    rows.forEach((i, j) => {
      if (g.ids[i] !== expected[k][j]) throw Error('MaleCNS 细胞序号不符')
    })
  for (const i of [
    ...groups.ORN_DA1,
    ...groups.ORN_DL3,
    ...groups.tactile,
    ...groups.LgAG1,
    ...eye.map((x) => x[0]),
  ])
    if (!g.sensory[i] || g.motor[i]) throw Error('感觉输入标注错误')
  for (const i of [...groups.left, ...groups.right]) if (!g.motor[i]) throw Error('翅肌神经元标注错误')
  for (const [k, , count] of signals)
    if (readout[k]?.length !== count) throw Error('读数细胞数与连接表不一致 ' + k)
  for (const [k, i] of va.indices.v2LN36.entries())
    if (g.ids[i] !== va.ids.v2LN36[k] || g.sign[i] !== -1) throw Error('TC-LN 标注不一致')
  checkSensory(g)
  graph = withCompartments(g)
}
export function initializeRival(a, initial) {
  a.coat = new Cuticle(a, initial)
  if (a.sex === 'M') couplePN(a)
  a.rival = {
    skin: new Peripheral(),
    nose: new Antennae(),
    core: null,
    left: 0,
    right: 0,
    counts: {},
    sum: {},
    steps: 0,
  }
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
  'LgAG1',
  'AN05B023a',
  'AN05B102a',
  ...Object.keys(identified.indices),
]
const tarsalGroups = [
  'ORN_VA1v',
  'VA1v_adPN',
  'F',
  'M',
  'FB',
  'MA',
  'AN09B017e',
  'AN09B017f',
  'AN09B017g',
  'mAL',
  'mAL_m1',
  'mAL_m8',
  'pC1_3c',
  'pC1_4a',
  'pC1_4b',
  'pC1cluster',
  'DNp06',
  'AVLP243',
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
  if (r.skin.drive) {
    for (const name of tarsalGroups) for (const i of readout[name]) n.silent[i] = 0
    for (const name of tarsalGroups) if (cut[name]) for (const i of readout[name]) n.silent[i] = 1
    r.skin.drive(n, s, a, cut, dt)
  }
  r.nose.drive(n, dt, cut)
  // Candidate 7-T input (Tastekin et al., Fig. 3 and 5). A receptor
  // current can be delivered only for a physically touched leg, never
  // directly to the ascending interneuron, P1 or a motor/decision pool.
  for (let j = 0; j < 6; j++) inject(n, pads[j], cut.LgAG1 || cut.no7T || cut.taste ? 0 : 25 * s.coating[j])
  // Body contact remains a separate mechanical channel.
  inject(n, groups.tactile, cut.bristle ? 0 : 16 * (a.mech.otherContact ?? 0))
  // The compact input preparation has only antennal, tarsal and
  // mechanosensory neurons. The camera already feeds the visual cells.
  // Only the original whole-network comparison also has photoreceptors.
  if (!n.localInputs) for (let j = 0; j < eye.length; j++) {
    const [id, col, el] = eye[j]
    const dark = s.radius[col] > 0 && abs(el - s.elevation[col]) < s.radius[col] + 1
    const luminosity = r.retinalLight
      ? r.retinalLight[j]
      : light * (el > 0 ? 1 : 0.39) * (dark ? 0.09 : 1) * (1 - 0.94 * s.expansion)
    if (!r.steps) r.photo[j] = luminosity
    const contrast = luminosity - r.photo[j]
    r.photo[j] += 0.092 * contrast
    const hz = clip(0.24 * luminosity + 0.9 * contrast) * 88
    const input = cut.blind || hz < 3 ? 0 : 7 / (1 - exp(-(1000 / hz - 2.1) / 20))
    if (!r.steps && input > 7)
      n.v[id] = input * (1 - exp((-((id * 0.61803398875) % 1) * (1000 / hz - 2.1)) / 20))
    n.inject(id, input)
  }
  if (r.sensoryStep) r.sensoryStep(n, s, cut, dt)
  else n.advance(Math.round(dt * 10000))
  r.steps++
  for (const name of measured) {
    let count = 0
    for (const i of groups[name]) count += n.spikes[i]
    r.counts[name] = count
    r.sum[name] = (r.sum[name] ?? 0) + count
  }
  for (const [key] of signals)
    if (territory[key] || arbors[key]) {
      let count = 0
      for (const i of readout[key]) if (i < (n.addressLimit ?? n.graph.n)) count += n.spikes[i]
      r.counts[key] = count
      if (n.localInputs || n.graph.arbors) r.sum[key] = (r.sum[key] ?? 0) + count
    }
  if (r.skin.drive)
    for (const key of tarsalGroups) {
      let count = 0
      for (const i of readout[key]) count += n.spikes[i]
      r.counts[key] = count
      r.sum[key] = (r.sum[key] ?? 0) + count
    }
  r.counts.v2LN36 = va.indices.v2LN36.reduce((s, i) => s + n.spikes[i], 0)
  // The local input graph has no motor cells. Its registered wing
  // motor units are already integrated by display and wing_song.
  if (n.localInputs) return
  // First-order muscle activation at the existing wing-unfold actuator.
  for (const side of ['left', 'right']) {
    const drive = clip(r.counts[side] / groups[side].length)
    r[side] += (drive - r[side]) * -Math.expm1(-dt / 0.022)
  }
}

// The optional combined preparation shares exactly this anatomical view.
// Mutable neural state, including terminal strength, is allocated per fly.
// This identity query is safe in the solo preparation, where no peer
// connectome is loaded.
export function usesPreparedGraph(value) {
  return graph != null && value === graph
}
export function preparedGraph() {
  if (!graph) throw Error('须先载入 MaleCNS 连接组')
  return graph
}
