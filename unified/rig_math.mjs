// Only rigid transforms, with no renderer or random generator in the worker.
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.set(x, y, z)
  }
  set(x, y, z) {
    this.x = x
    this.y = y
    this.z = z
    return this
  }
  copy(v) {
    return this.set(v.x, v.y, v.z)
  }
  clone() {
    return new Vector3(this.x, this.y, this.z)
  }
  toArray() {
    return [this.x, this.y, this.z]
  }
  distanceToSquared(v) {
    return (this.x - v.x) ** 2 + (this.y - v.y) ** 2 + (this.z - v.z) ** 2
  }
  addScaledVector(v, k) {
    return this.set(this.x + v.x * k, this.y + v.y * k, this.z + v.z * k)
  }
  add(v) {
    return this.addScaledVector(v, 1)
  }
  sub(v) {
    return this.addScaledVector(v, -1)
  }
  applyQuaternion({ x, y, z, w }) {
    const a = 2 * (y * this.z - z * this.y),
      b = 2 * (z * this.x - x * this.z),
      c = 2 * (x * this.y - y * this.x)
    return this.set(
      this.x + w * a + y * c - z * b,
      this.y + w * b + z * a - x * c,
      this.z + w * c + x * b - y * a,
    )
  }
}
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.set(x, y, z, w)
  }
  set(x, y, z, w) {
    this.x = x
    this.y = y
    this.z = z
    this.w = w
    return this
  }
  toArray() {
    return [this.x, this.y, this.z, this.w]
  }
  copy(q) {
    return this.set(q.x, q.y, q.z, q.w)
  }
  conjugate() {
    return this.set(-this.x, -this.y, -this.z, this.w)
  }
  setFromAxisAngle(axis, angle) {
    const f = Math.sin(angle / 2)
    return this.set(f * axis.x, f * axis.y, f * axis.z, Math.cos(angle / 2))
  }
  fromZYX(roll, pitch, yaw) {
    const x = Math.sin(roll / 2),
      y = Math.sin(pitch / 2),
      z = Math.sin(yaw / 2)
    const a = Math.cos(roll / 2),
      b = Math.cos(pitch / 2),
      c = Math.cos(yaw / 2)
    return this.set(
      x * b * c - a * y * z,
      a * y * c + x * b * z,
      a * b * z - x * y * c,
      a * b * c + x * y * z,
    )
  }
  multiplyQuaternions(a, b) {
    return this.set(
      a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
      a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
      a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
      a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    )
  }
  multiply(b) {
    return this.multiplyQuaternions(this, b)
  }
}
