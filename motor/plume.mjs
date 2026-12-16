// Eulerian environmental fields. Positions are used only for sensing, never
// sent to the neural or motor modules. No hidden waypoints or current bearing.
const { sin, cos, hypot, exp, PI, max, min } = Math
export function traceOdor(dx, dy, z, vx, vy, t) {
  const v = hypot(vx, vy)
  if (!v) return exp(-(dx * dx + dy * dy + z * z) / 510)
  const along = -(dx * vx + dy * vy) / v,
    cross = (dx * vy - dy * vx) / v
  // A Gaussian cross-section with advected concentration packets. Approximate
  // mixing in a uniform wind, no CFD or explicit surface turbulence.
  const spread = 3.3 + 0.16 * max(0, along)
  const envelope = exp(
    (-0.5 * (cross * cross + z * z)) / (spread * spread) - max(0, along) / 26 - min(0, along) ** 2 / 32,
  )
  const phase = t - along / v
  const packets = 0.76 + 0.16 * sin(phase * 5.1) + 0.08 * cos(phase * 11.3)
  return envelope * packets
}
export function panorama(s, heading, landmark, vx, vy) {
  // Two opponent panorama channels are the first Fourier component
  // of a stationary visual landmark as projected into the rotating eyes.
  const relative = landmark - heading
  s.stripe = [cos(relative), sin(relative)]
  const mag = hypot(vx, vy)
  if (mag > 0) {
    const deflection = (az) => max(0, -(vx * cos(az) + vy * sin(az))) / max(7, mag)
    s.driftL = deflection(heading + PI / 4)
    s.driftR = deflection(heading - PI / 4)
  }
}
