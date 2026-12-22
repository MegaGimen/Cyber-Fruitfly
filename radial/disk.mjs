// An opaque disk sliding along its axis outside the arena. All quantities
// are world millimetres, seconds and relative radiance. It stops on contact
// with the inner stop. A free eye can move and rotate within the apparatus.
export function diskAt(d, t) {
  const z = Math.hypot(d.x, d.y, d.z)
  const depth = Math.max(d.stop, z + d.v * t)
  return { nx: d.x / z, ny: d.y / z, nz: d.z / z, depth, r: d.r, light: d.light }
}
export function checkDisk(d, lim) {
  const names = ['x', 'y', 'z', 'r', 'v', 'stop', 'light']
  if (
    names.length !== Object.keys(d).length ||
    names.some((k) => !Number.isFinite(d[k])) ||
    d.light < 0 ||
    d.light > 2 ||
    d.r <= 0 ||
    d.stop <= Math.hypot(lim.x, lim.y, lim.z) ||
    Math.hypot(d.x, d.y, d.z) < d.stop - 1e-8
  )
    throw Error('圆盘轨道与箱体重叠或参数无效')
}
// Position in millimetres in the lab frame. The disk is an external object,
// not a threat schedule. A static object and a receding one use the same law.
export function diskLab({
  rv = 40,
  az = 0,
  el = 45,
  reverse = false,
  still = false,
  shield = false,
  seed = 4119,
  light = 0,
  energy = 0.89,
  dx = 0,
  dy = 0,
  yaw = 0,
} = {}) {
  const r = 128,
    a = (az * Math.PI) / 180,
    e = (el * Math.PI) / 180
  const rho = reverse ? r : r / Math.tan(Math.PI / 24)
  const v = still ? 0 : ((reverse ? 1 : -1) * 1000 * r) / rv
  return {
    flies: [{ sex: 'M', x: dx, y: dy, yaw, energy, water: 0.94 }],
    food: [],
    substrates: [{ x: 0, y: 0, r: 65, compliance: 1, sucrose: 0 }],
    seed,
    boxes: shield ? [{ left: 4, right: 5, bottom: -28, top: 28, height: 37 }] : [],
    disks: [
      {
        x: rho * Math.cos(a) * Math.cos(e),
        y: rho * Math.sin(a) * Math.cos(e),
        z: rho * Math.sin(e),
        r,
        v,
        stop: r,
        light,
      },
    ],
  }
}
