// All entries are releases of one room. Names and grouping are UI only.
import { presets as initial, setup } from '../unified/scenes.mjs'
import { diskLab } from './disk.mjs'
import { periphery } from './platform.mjs'
const solo = ['orchard', 'hungry', 'thirst'].map((id, i) => {
  const q = setup(id)
  q.flies = q.flies.slice(0, 1)
  return [id + 'Solo', ['独处 · 同一果园', '独处 · 饥饿', '独处 · 口渴'][i], q]
})
const lab = [
  ['ball', '外轨球 · 靠近', periphery()],
  ['ballStill', '外轨球 · 静止', periphery({ v: 0 })],
  ['ballShield', '外轨球 · 隔板', periphery({ shield: true })],
  ['ballCross', '外轨球 · 横移', periphery({ across: true })],
  ['loom', '暗盘 · 正前上方', diskLab()],
  ['loomLeft', '暗盘 · 左前上方', diskLab({ az: 45, rv: 14 })],
  ['loomRight', '暗盘 · 右前上方', diskLab({ az: -45, rv: 14 })],
  ['loomStill', '暗盘 · 静止', diskLab({ still: true })],
  ['loomBack', '暗盘 · 远离', diskLab({ reverse: true })],
]
export const presets = [...initial, ...solo, ...lab]
export function release(id) {
  const item = presets.find((q) => q[0] === id)
  if (!item) throw Error('未知初态')
  return structuredClone(item[2])
}
