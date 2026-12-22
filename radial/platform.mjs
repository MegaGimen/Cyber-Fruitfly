// A sphere on a fixed horizontal rail outside the chamber. The rig only
// specifies its initial pose, velocity, brightness and two end stops.
export function periphery({
  direction = 1,
  v = 125,
  y = 2.5,
  x = 48.0,
  yaw = 0,
  shield = false,
  across = false,
  seed,
} = {}) {
  const flies = [
    {
      sex: 'M',
      x: across ? 0 : x,
      y: across ? -27 : 0,
      yaw: across ? -Math.PI / 2 + yaw : yaw,
      energy: 0.89,
      water: 0.94,
    },
  ]
  const rail = across
    ? { minX: -42, maxX: 42, x: direction * -36, y: -38, vx: v * direction }
    : { minX: 57.2, maxX: 103, x: 96, y: y * direction, vx: -v }
  return {
    flies,
    food: [],
    substrates: [{ x: 0, y: 0, r: 65, compliance: 1, sucrose: 0 }],
    ...(seed === undefined ? {} : { seed }),
    boxes: shield ? [{ left: 50.05, right: 50.65, bottom: -18, top: 18, height: 26 }] : [],
    rails: [{ ...rail, z: 5.05, r: 5, light: 0.09 }],
  }
}
