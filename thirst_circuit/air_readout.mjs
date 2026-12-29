// A read-only display of the latest 10 ms sample. The second disk is
// just an optical object. None of these values is used for decisions.
import { landingCells } from './landing_ensemble.mjs'
const byType = ['PS058', 'DNp07', 'DNp10', 'DNp47', 'DNg79', 'DNb05', 'IN12A001', 'IN12B018']
const positions = byType.map((name) => landingCells.flatMap((c, i) => (c.type === name ? [i] : [])))
const { max, cos, sin } = Math
export function registerKick(a, impulse) {
  const q = a.thirstCandidate.wingPower.takeoff
  q.kicks = (q.kicks ?? 0) + Number(impulse > 0)
  q.deltaV = impulse
  // The optical camera stores the pre-motion rigid pose.
  q.sampleX = a.x
  q.sampleY = a.y
  q.sampleYaw = a.yaw
}
export function airReadout(a) {
  const t = a.thirstCandidate,
    f = a.brain.wings,
    l = a.brain.legs
  const m = a.mech,
    q = t.wingPower.takeoff,
    r = t.wingPower.descent.rate
  const toes = [-Infinity, -Infinity]
  if (q.sampleYaw != null) {
    const c = cos(q.sampleYaw),
      s = sin(q.sampleYaw)
    for (const pad of a.optics.camera.rig?.pads ?? []) {
      if (pad.leg === 0 || pad.leg === 1)
        toes[pad.leg] = max(toes[pad.leg], (pad.center.x - q.sampleX) * c + (pad.center.y - q.sampleY) * s)
    }
  }
  const reach = Number.isFinite(toes[0] + toes[1]) ? (toes[0] + toes[1]) / 2 : null
  const total = t.lplc4.spikes.count.reduce((s, n) => s + n, 0)
  return [
    total,
    ...positions.map((indices) => indices.reduce((s, j) => max(s, r[j]), 0)),
    (l.extension[0] + l.extension[1]) / 2,
    reach,
    max(...f.gfc),
    ...m.tdt.activation,
    q.deltaV ?? 0,
    q.kicks ?? 0,
    a.thorax.air.total,
  ]
}
