// Room catalog for CandidateObservation. Retain the original 54 presets
// verbatim so archived comparisons can keep using their own release set.
import { presets as previous } from './scenes.mjs'
import inputs from './living.json' with { type: 'json' }
const labels = [
  ['life', '自主生活 · 食物和纯水'],
  ['lifeNoFood', '自主生活 · 只有纯水'],
  ['lifeNoWater', '自主生活 · 只有食物'],
  ['lifeSweet', '自主生活 · 无热量甜液'],
  ['lifeShared', '自主生活 · 两只同场'],
]
export const living = labels.map(([id, title], i) => [id, title, inputs[i]])
// The flight comparison changes only the external disk's velocity.
const fast = structuredClone(previous.find(([id]) => id === 'loom')[2])
fast.disks[0].v *= 2
export const initialCatalog = [...living, ['loomFast', '快速逼近 · 正前上方', fast], ...previous]
// Identical free initial animal. Each pair of objects is specified in
// millimetres, mm/s and relative light. No triggering on animal state.
function approach(light, stopEarly) {
  const cfg = structuredClone(fast)
  const r = 128,
    v = -3200,
    x = r / Math.tan(Math.PI / 24) - v
  cfg.disks.push({ x, y: 0, z: 0, v, r, light, stop: stopEarly ? x + v * 0.9 : r })
  return cfg
}
export const approaches = [
  ['landLight', '飞行中 · 亮盘靠近', approach(2, false)],
  ['landShade', '飞行中 · 暗盘靠近', approach(0, false)],
  ['landStop', '飞行中 · 亮盘远停', approach(2, true)],
]
export const presets = [...initialCatalog, ...approaches]
const byId = new Map(presets.map(([id, , cfg]) => [id, cfg]))
if (byId.size !== presets.length || inputs.length !== labels.length) throw Error('生活场景重复或不完整')
export function prepare(id) {
  if (!byId.has(id)) throw Error('未登记的初态')
  return structuredClone(byId.get(id))
}
