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
export const presets = [...living, ...previous]
const byId = new Map(presets.map(([id, , cfg]) => [id, cfg]))
if (byId.size !== presets.length || inputs.length !== labels.length) throw Error('生活场景重复或不完整')
export function prepare(id) {
  if (!byId.has(id)) throw Error('未登记的初态')
  return structuredClone(byId.get(id))
}
