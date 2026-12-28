// Head and mouth joint angles for both the mesh decoder and the sensor.
export function decode(p) {
  return (
    p.oralAngles ?? {
      head: -0.47 * p.pump,
      head_abduct: 0.018 * p.turn,
      rostrum: -1.19 * p.pump,
      haustellum_abduct: p.abduct ?? 0,
      haustellum: -1.48 * p.hinge - 0.11 * p.bolus + 0.085 * p.gulp,
      labrum_left: 0.82 * p.labL,
      labrum_right: 0.82 * p.labR,
    }
  )
}
export function rootPose(p) {
  const air = Math.min(1, Math.max(p.wingL, p.wingR)) * (p.suspended ?? 1)
  return {
    roll: p.alive === false ? Math.PI : -p.turn * 0.023 * air,
    pitch: -(0.48 + p.pitch) * air + (p.nod ?? 0),
    z: 1.31 + p.z + (p.settle ?? 0),
  }
}
