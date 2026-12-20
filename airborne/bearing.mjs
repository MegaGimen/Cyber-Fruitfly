import { installDrive } from '../steering/transfer.mjs'
const { max, min, sin, cos, atan2 } = Math
const rays = [0.78, -0.78, 0, 0.34, -0.34, 1.31, -1.31]
const left = rays.map(sin),
  forward = rays.map(cos)
export function bearing(w, arm) {
  const a = w.flies[0],
    t = a.thorax,
    b = a.brain
  const route = t.feedback.bind(t)
  const full = arm !== 'static'
  if (full) {
    // The existing mixed controller computes an additive turn using the
    // wall contrast. Withdraw it during this sum only, with no walking input.
    installDrive(w, {}, { disconnect: true })
    b.channels.elapsedMS = w.ms
  }
  if (arm === 'noDN') w.cut.DNp03 = w.dark.DNp03 = true
  const log = []
  t.feedback = (fly, s, cut) => {
    route(fly, s, cut)
    let x = 0,
      y = 0
    for (let i = 0; i < rays.length; i++) {
      x += forward[i] * s.retina[i]
      y += left[i] * s.retina[i]
    }
    const angle = atan2(y, x)
    if (arm !== 'central' && s.near > 0 && s.expansion > 0 && !w.threat && s.expansion > s.upper * 0.35) {
      s.loomAngle = angle
      s.expandL = s.expansion * (1 + min(0, sin(angle)))
      s.expandR = s.expansion * (1 - max(0, sin(angle)))
    } else if (!w.threat) s.loomAngle = 0
  }
  return () => {
    if (full && b.channels.lightDrive !== 0) throw Error('walk current in flight-only assay')
    const s = a.stimulus
    log.push(
      [w.ms, s.loomAngle ?? 0, s.expandL, s.expandR, ...b.wings.swerve, ...b.wings.bank].map(
        (v) => +v.toFixed(7),
      ),
    )
    return log
  }
}
