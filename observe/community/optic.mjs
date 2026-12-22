// Read-only reconstruction of a *sampled* panorama. The worker recorded the
// per-column intensity on the sampling frame; no pose interpolation here.
import map from '../../radial/view.json' with { type: 'json' }
const $ = (id) => document.getElementById(id)
const field = $('facets'),
  ctx = field.getContext('2d')
field.width = map.w
field.height = map.h
const buf = ctx.createImageData(map.w, map.h)
const lookup = new Uint16Array(Uint8Array.from(atob(map.cells), (c) => c.charCodeAt(0)).buffer)
const selected = [
  ['lc4', 'LC4', '扩张速度候选，单侧细胞最大活动'],
  ['lplc', 'LPLC2', '径向运动选择，单侧细胞最大活动'],
  ['input', 'GF 传入', '局部巨纤维的传入量，阈值化之前'],
  ['gf', 'GF 输出', '局部巨纤维活动'],
  ['dnp02', 'DNp02', '前方扩张偏好候选下行'],
  ['dnp11', 'DNp11', '后方扩张偏好候选下行'],
  ['ttm', 'TTMn', '控制中足跳肌的运动神经元活动'],
  ['tdt', '跳肌脉冲', '各侧的累积收缩脉冲数'],
  ['contact', '中足接地', '足垫与支撑面相切'],
]
const table = []
for (const [key, title, hint] of selected) {
  const node = document.createElement('div')
  node.className = 'optPair'
  node.title = hint
  const name = document.createElement('span')
  name.textContent = title
  const pair = [document.createElement('b'), document.createElement('b')]
  node.append(name, ...pair)
  $('opticData').append(node)
  table.push([key, pair])
}
function set(node, s) {
  if (node.textContent !== s) node.textContent = s
}
export function vision(a) {
  if (!a?.optic) return
  const o = a.optic,
    light = o.pixels
  const rgba = buf.data
  for (let i = 0; i < lookup.length; i++) {
    const v = light?.[lookup[i]],
      j = i * 4
    if (v == null) {
      rgba[j] = 202
      rgba[j + 1] = 212
      rgba[j + 2] = 213
    } else {
      const l = Math.min(1, v / 128)
      rgba[j] = 12 + l * 224
      rgba[j + 1] = 23 + l * 224
      rgba[j + 2] = 35 + l * 213
    }
    rgba[j + 3] = 255
  }
  ctx.putImageData(buf, 0, 0)
  for (const [key, values] of table)
    for (const [i, node] of values.entries()) {
      const x = o[key]?.[i]
      const text =
        x == null ? '—' : key === 'contact' ? (x ? '着地' : '悬空') : key === 'tdt' ? String(x) : x.toFixed(3)
      set(node, text)
      if (key !== 'contact' && key !== 'tdt')
        node.style.setProperty('--level', Math.max(0, Math.min(100, x * 100)) + '%')
    }
  set($('psp'), o.pulse.join(' / '))
  set($('load'), o.force.toFixed(2) + ' µN')
  set($('push'), o.impulse.toFixed(1) + ' mm/s')
}
