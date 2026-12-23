import { width } from './cap.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
import { release, presets as old } from '../perception/scenes.mjs'
export function configuration(
  kind = 'sugar',
  volume = 1,
  distance = 3,
  seed = 4119,
  profile = 'similar',
  offset = 0,
  yaw = 0,
) {
  let front = release(kind === 'water' ? 'pool' : 'fruit').flies[0]
  const item = {
    x: 0,
    y: 0,
    units: (volume * 1000) / mealNL,
    molarity: 0.5,
    water: kind === 'water',
    aroma: kind === 'water' ? 0 : 1,
    channel: 0,
    r: width(volume),
    profile,
  }
  return { seed, flies: [{ ...front, x: -distance, y: -offset, yaw }], food: [item] }
}

// Physical releases only. All are stepped by the same DropRoom.
export const additional = [
  ['dropHalf', '糖滴 · 0.5 µL', configuration('sugar', 0.5, 3)],
  ['dropSip', '水滴 · 0.6 µL', configuration('water', 0.6, 3)],
  ['dropTaste', '水滴 · 0.5 µL', configuration('water', 0.5, 3)],
  ['dropFruit', '糖滴 · 1 µL', configuration('sugar', 1, 3)],
  ['dropWater', '水滴 · 1 µL', configuration('water', 1, 3)],
  ['dropFar', '糖滴 · 远处', configuration('sugar', 1, 12, 4119, 'similar', 1)],
  ['dropSmall', '糖滴 · 0.2 µL', configuration('sugar', 0.2, 3)],
  ['dropDry', '水滴 · 0.2 µL', configuration('water', 0.2, 3)],
]
export const presets = [...additional, ...old]
export function prepare(name) {
  const e = presets.find((t) => t[0] === name)
  if (!e) throw Error('未登记的初态')
  return structuredClone(e[2])
}
