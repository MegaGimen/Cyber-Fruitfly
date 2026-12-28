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
// Same open arena and individual. Only the dose and location of the
// external particulate pulse differ; no action is included in the preset.
const debris = (load) => ({ ...original('openFed'), events: [{ at: 0.5, type: 'dust', load }] })
export const presets = [
  ...base,
  ['screenPair', '墙后果实 · 雌雄同场', pair],
  ['screenMirror', '墙后果实 · 镜像', mirror],
  ['dustHead', '落尘 · 头部', debris([0.85, 0, 0])],
  ['dustBack', '落尘 · 背部', debris([0, 0.65, 0.65])],
  ['dustMixed', '落尘 · 头部与右背', debris([0.85, 0, 0.65])],
]
export function prepare(id) {
  const row = presets.find((q) => q[0] === id)
  if (!row) throw Error('未登记的初态')
  return structuredClone(row[2])
}
