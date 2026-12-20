// A time-varying external obstacle. The only information available to a
// fly comes from optics, plume concentration and mechanical contact.
export function screen(form, side) {
  const width = form === 'moving' ? 3.4 : form === 'wide' ? 6 : 3.6
  const cy = -side * (form === 'wide' ? 1.5 : form === 'moving' ? 0 : 0.9)
  const height = form === 'low' ? 0.85 : form === 'mid' ? 4.8 : 39.9
  const b = { left: -5, right: -3, bottom: cy - width, top: cy + width, height }
  if (form === 'moving') b.motion = { cy, half: width, frequency: 0.52, amplitude: side * 4.6, phase: 0 }
  return b
}
export function prepareScreen(w, form, side, arm) {
  Object.assign(w.food[0], { x: 6, y: side * 3.2, r: 4.9 })
  w.variant = arm === 'occluded' ? 'touch' : 'visual'
  if (arm === 'deafferent') w.cut.bristle = true
  w.boxes = arm === 'absent' ? [] : [screen(form, side)]
  w.stats = w.boxes.map(() => ({ front: 0, collisions: 0, over: 0, around: 0, minClearance: null }))
}
