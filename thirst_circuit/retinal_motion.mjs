// A field is attached to a MaleCNS LC10a identity. The optics already
// provide per-facet luminance for both eyes; no object positions, labels
// or poses are needed. Spatial widths include the optical aperture once.
import data from './object_fields.json' with { type: 'json' }
import { anatomy } from '../radial/motion.mjs'
import { id, side, clip } from '../motor/connect.mjs'
import original from '../motor/projections.json' with { type: 'json' }
const { max, min, sqrt, exp, log, PI, acos, sin, cos, abs, expm1 } = Math
const rad = PI / 180
const sigma = sqrt(8 * log(2))
const { rays, left } = anatomy
export const fieldCount = data.fields.length
const weightScale = 1 / data.amplitude
export const decay = exp(-0.01 / data.timeConstant)
export const alphaLC = -expm1(-0.01 / 0.012)
export function fieldGeometry(j) {
  const [index, bodyId, hemisphere, az, el, FWH, FWHV] = data.fields[j]
  if (index !== id.lc[j] || original.cells[index][0] !== bodyId || side.lc[j] !== hemisphere - 1)
    throw Error('LC10a coordinates belong to a different cell')
  const a = az * rad,
    b = el * rad,
    ca = cos(a),
    sa = sin(a),
    cb = cos(b),
    sb = sin(b)
  const sx = FWH / sigma,
    sy = FWHV / sigma
  const points = []
  let centre = 0,
    inhib = 0
  for (let i = 0; i < left.length; i++) {
    if (left[i] !== +(hemisphere === 1)) continue
    const x = rays[3 * i],
      y = rays[3 * i + 1],
      z = rays[3 * i + 2]
    const u = x * ca + y * sa
    const theta = acos(clip(u * cb + z * sb, -1, 1))
    const expansion = theta < 1e-8 ? 1 / rad : theta / (sin(theta) * rad)
    const dx = (y * ca - x * sa) * expansion,
      dy = (z * cb - u * sb) * expansion
    const ix = dx / sx,
      iy = dy / sy
    const d = (ix / data.horizontalRatio) ** 2 + (iy / data.verticalRatio) ** 2
    if (d > 16) continue
    const surround = exp(-0.5 * d),
      central = exp(-0.5 * (ix * ix + iy * iy))
    points.push([i, central, surround, dx, dy])
    centre += central
    inhib += surround
  }
  if (!(centre > 0 && inhib > 0)) throw Error('Empty LC10a angular support')
  return points.map(([i, c, h, u, v]) => [i, (c / centre - (data.surroundGain * h) / inhib) * weightScale, u, v])
}
function compile() {
  const row = new Uint32Array(fieldCount + 1),
    ix = [],
    weight = []
  for (let i = 0; i < fieldCount; i++) {
    for (const [p, w] of fieldGeometry(i)) {
      ix.push(p)
      weight.push(w)
    }
    row[i + 1] = ix.length
  }
  return { row, ix: Uint16Array.from(ix), weight: Float64Array.from(weight) }
}
let projection
export function freshVisual() {
  return {
    background: new Float64Array(left.length),
    change: new Float64Array(left.length),
    current: new Float64Array(fieldCount),
    initialised: false,
    steps: 0,
  }
}
export function sampleMotion(state, pixels, cut = {}) {
  const { background, change, current } = state
  const { row, ix, weight } = (projection ??= compile())
  if (pixels.length !== background.length) throw Error('Expected a full binocular image')
  if (!state.initialised) {
    background.set(pixels)
    state.initialised = true
  }
  for (let i = 0; i < background.length; i++) {
    const x = pixels[i],
      d = x - background[i]
    change[i] = cut.blind || cut.LC10a || cut.motionNull ? 0 : abs(d)
    background[i] = x - d * decay
  }
  for (let i = 0; i < current.length; i++) {
    let s = 0
    for (let j = row[i]; j < row[i + 1]; j++) s += weight[j] * change[ix[j]]
    current[i] = clip(s)
  }
  state.steps++
  return current
}
