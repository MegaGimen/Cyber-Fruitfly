// Each frame owns one immutable display buffer per live preparation. The ring
// drops old keys automatically and replay never reads a later neural state.
import { Observation } from './record.mjs'
export const maxDots = 1024
export function snapshot(n) {
  const raster = n.raster()
  if (raster.length <= maxDots) return raster
  // Uniform spacing over the order of first emission. Never sort by identity,
  // transmitter, stimulus or activity level to select a more visible response.
  const picked = new Uint32Array(maxDots)
  for (let j = 0; j < maxDots; j++) picked[j] = raster[Math.floor(((j + 0.5) * raster.length) / maxDots)]
  return picked
}
export class Spatial extends Observation {
  constructor(...options) {
    super(...options)
    this.maps = new WeakMap()
    this.captureSpatial()
  }
  captureSpatial() {
    this.maps.set(
      this.frame,
      this.w.flies.map((a, i) => (this.frame.flies[i].alive ? snapshot(a.central.port.cns) : null)),
    )
  }
  next() {
    const at = this.end
    super.next()
    if (this.end !== at) this.captureSpatial()
  }
  read() {
    return { ...super.read(), spatial: this.maps.get(this.frame) }
  }
}
