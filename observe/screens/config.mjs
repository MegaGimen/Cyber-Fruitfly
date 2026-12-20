const { PI } = Math
export const settings = { edges: true, rapid: true, tripod: true, scale: 1, highpass: 0.75 }
export const trials = [
  [95387, 0.52, 0],
  [61153, 0.43, 1.5],
  [24953, 0.62, -1.2],
  [136147, 0.48, 0],
  [89179, 0.58, 0],
]
export const treatments = {
  intact: '视觉和触觉',
  occluded: '遮挡墙面视觉',
  deafferent: '关闭刚毛输入',
  prior: '原有回路',
  LC16: '关闭 LC16',
  LPLC1: '关闭 LPLC1',
}
export const shapes = { moving: '横移墙', high: '固定高墙', wide: '固定宽墙', low: '低墙', empty: '无内墙' }
export const duration = 640,
  substeps = 20,
  horizon = duration * substeps
export function condition({ seed = 95387, form = 'moving', side = 1, phase = 0, arm = 'intact' } = {}) {
  const ref = trials.find((t) => t[0] === seed)
  if (
    !ref ||
    !Object.hasOwn(shapes, form) ||
    !Object.hasOwn(treatments, arm) ||
    ![1, -1].includes(side) ||
    ![0, 1, 2, 3].includes(phase)
  )
    throw Error('未知条件')
  const freq = form === 'moving' ? ref[1] : 0
  return { seed, arm, form, side, phase, frequency: freq, initial: freq ? ref[2] + (phase * PI) / 2 : 0 }
}
