import { presets as base, prepare as original } from '../meniscus/scenes.mjs'
const screen = original('screen')
const pair = {
  ...screen,
  flies: [...screen.flies, { ...original('orchard').flies[1], x: 12, y: -4, yaw: Math.PI }],
}
const mirror = {
  ...screen,
  flies: screen.flies.map((a) => ({ ...a, y: -a.y, yaw: -a.yaw })),
  food: screen.food.map((f) => ({ ...f, y: -f.y })),
  boxes: screen.boxes.map((b) => ({ ...b, bottom: -b.top, top: -b.bottom })),
}
export const presets = [
  ...base,
  ['screenPair', '墙后果实 · 雌雄同场', pair],
  ['screenMirror', '墙后果实 · 镜像', mirror],
]
export function prepare(id) {
  const row = presets.find((q) => q[0] === id)
  if (!row) throw Error('未登记的初态')
  return structuredClone(row[2])
}
