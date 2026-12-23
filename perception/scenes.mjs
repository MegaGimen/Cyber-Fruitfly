// Rearing uses the nursery's physical world. The snapshot holds one
// unfixed developmental trajectory; it contains no result or child sex.
import { presets as previous, release as before } from '../radial/scenes.mjs'
import snapshot from './egg.json' with { type: 'json' }
const nursery = before('nursery')
const current = { ...nursery, ...snapshot }
// Only age differs from the open chamber. The common body code samples
// the wing curve from the same independent stream as any other individual.
const young = before('open')
young.flies[0].age = 22 * 60
export const presets = [
  ...previous,
  ['orchardEgg', '复眼果园 · 受精卵分养', current],
  ['unfold', '开阔地 · 羽化后 22 分钟', young],
]
export function release(name) {
  const item = presets.find((q) => q[0] === name)
  if (!item) throw Error('未知初态')
  return structuredClone(item[2])
}
