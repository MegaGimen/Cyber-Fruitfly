// MaleCNS BM_Taste inputs and the four MN7 cells have one set of
// identities in motor/oral and in the central circuit. The receptor
// currents are sampled once. Only the central membrane can drive these
// four outputs. The two MN8 positions retain their measured projections.
import motor from '../motor/oral.json' with { type: 'json' }
import { projectors } from '../motor/subgraph.mjs'
import bend from '../bristle/angle.json' with { type: 'json' }
const { groups, cells, edges } = motor
const { P } = projectors(motor)
const { exp, min, max, tanh } = Math
const sensors = groups.bristle.map((k) => cells[k][0])
const direct = edges['bristle>spread']
const gesture = (k) => (k === 'L' ? 0 : 1)
export function labellarState(prior = false) {
  return { pitch: [bend.rest, bend.rest], independent: !prior }
}
export function registerLabellar(g) {
  const rows = []
  const occupied = new Set()
  for (const [slot, idx] of groups.spread.entries()) {
    const [bodyId, type, side] = cells[idx]
    if (type === 'MN8') continue
    const i = g.byBodyId.get(bodyId)
    const node = g.nodes[i]
    if (
      !node ||
      node.idx !== idx ||
      node.type !== type ||
      type !== 'MN7' ||
      gesture(node.side) !== side - 1 ||
      occupied.has(i)
    )
      throw Error('Incorrect labellar motor projection ' + bodyId)
    const afferents = []
    for (let j = 0; j < direct.length; j += 3) {
      if (direct[j] !== slot) continue
      const k = direct[j + 1],
        w = direct[j + 2]
      if (g.byBodyId.has(sensors[k]) || cells[groups.bristle[k]][1] !== 'BM_Taste' || w <= 0)
        throw Error('Repeated bristle afferent')
      afferents.push([k, w * cells[groups.bristle[k]][3]])
    }
    occupied.add(i)
    rows.push({ slot, i, bodyId, side: side - 1, afferents })
  }
  if (occupied.size !== 4 || g.byType.get('MN7').length !== 4) throw Error('Incomplete MN7 panel')
  g.labellarRows = rows
  const pitch = g.byType
    .get('MN6')
    .slice()
    .sort((a, b) => gesture(g.nodes[a].side) - gesture(g.nodes[b].side))
  if (pitch.length !== 2 || g.nodes[pitch[0]].side !== 'L' || g.nodes[pitch[1]].side !== 'R')
    throw Error('Incorrect MN6 pair')
  g.lipPitch = pitch
}
// Disabled body IDs are removed from the sensory vector seen by every
// recipient, including direct cibarial motor projections.
const pharynx = groups.pharynx.map((i) => cells[i])
const pharynxTypes = Array.from(new Set(pharynx.map((x) => x[1])))
const meanSignal = (v) => v.reduce((s, x) => s + tanh(x), 0) / v.length
function blockAfferents(o, cut, ids) {
  if (!o?.bristle) return
  let bristle = false,
    inner = false
  if (ids || cut.BM_Taste)
    for (let j = 0; j < sensors.length; j++) {
      if (cut.BM_Taste || ids?.has(sensors[j])) {
        if (o.bristle[j]) bristle = true
        o.bristle[j] = 0
      }
    }
  if (o.pharynx && (ids || pharynxTypes.some((t) => cut[t])))
    for (let j = 0; j < pharynx.length; j++) {
      const f = pharynx[j]
      if (cut[f[1]] || ids?.has(f[0])) {
        if (o.pharynx[j]) inner = true
        o.pharynx[j] = 0
      }
    }
  if (!bristle && !inner) return
  if (bristle) P['bristle>spread'](o.bristle, o.spread.fill(0), 1 / 12)
  P['bristle>fill'](o.bristle, o.fill.fill(0), 1 / 54)
  P['pharynx>fill'](o.pharynx, o.fill, 1 / 55)
  o.dilation = meanSignal(o.fill)
  if (inner) {
    P['pharynx>empty'](o.pharynx, o.empty.fill(0), 1 / 35)
    P['pharynx>valve'](o.pharynx, o.valve.fill(0), 1 / 32)
    o.compression = meanSignal(o.empty)
    o.inlet = meanSignal(o.valve)
  }
}
export function bristleInput(c, o, cut, ids, gain) {
  const prior = !!cut.priorMouthMuscles
  c.lobes.independent = !prior
  if (!prior || !cut.priorMouthTouch) blockAfferents(o, cut, ids)
  for (const { i, afferents } of c.g.labellarRows) {
    let charge = 0
    if (o?.bristle && !prior && !cut.noBristleMN7) {
      for (const [k, w] of afferents) charge += o.bristle[k] * w
    }
    // Preserve the existing bristle current scale of 1/12. The shared
    // cell will multiply the sum by the oral gain, so undo it once here.
    c.oralReturns.touch[i] = charge / (12 * gain)
  }
}
export function useSharedLobes(c, o, m, cut) {
  const v = c.v
  m.hinge = tanh(1.8 * c.mn4)
  const left = c.g.lipPitch[0],
    right = c.g.lipPitch[1]
  c.lobes.pitch[0] = bend.rest + bend.change * v[left]
  c.lobes.pitch[1] = bend.rest + bend.change * v[right]
  m.lab[0] = m.lab[1] = 0
  for (const { i, side, slot } of c.g.labellarRows) {
    const value = v[i]
    if (o?.spread) o.spread[slot] = value
    m.lab[side] += value
  }
  // Existing mechanical angle scale from bristle/link.mjs. MN6 rotates
  // the labella about a different axis. It cannot open the seal.
  for (let k = 0; k < 2; k++) m.lab[k] = tanh(0.76 * m.lab[k])
  if (o?.spread) {
    let charge = 0
    for (const [slot, idx] of groups.spread.entries()) {
      if (cut.MN8 && cells[idx][1] === 'MN8') o.spread[slot] = 0
      charge += max(0, o.spread[slot])
    }
    o.gate = 1 - exp(-min(12, charge))
  }
}
