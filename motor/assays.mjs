// Controlled stimulation of a single model preparation, never imported by the
// observation room. The point of the clamp is to compare equal afferents.
import { Flight } from './flight.mjs'
import { Thorax } from './body.mjs'
import { Legs } from './legs.mjs'
import { verticalImage, imageBuffer } from './retina.mjs'
import { vector, vec, mean, clip } from './connect.mjs'
const { abs, min, max, hypot, cos, sin, PI } = Math
const sd = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)))
export function preparation(cut = {}, options = {}) {
  const {
    flow = 0,
    turn = 0,
    stimulus = 0,
    sideBias = 0,
    rotation = 0,
    duration = 300,
    perturb = 100,
  } = options
  const f = new Flight(),
    body = new Thorax()
  const s = { stroke: 0, rotation: 0, foot: 0, wingL: 0, wingR: 0, panorama: imageBuffer(), expansion: 0 }
  const b = {
    lc: vector('lc'),
    v: vector('aotu'),
    retina: 0.055,
    brake: 0,
    contact: 0,
    goal: 1,
    food: 0,
    pn: 0,
    alarm: 0,
    turnL: 0,
    turnR: 0,
    landing: 0,
    songMotor: 0,
  }
  const legs = { load: vec(6).fill(1) }
  const u = {},
    rates = vec(24),
    legsOn = options.feet ?? 0
  let up = 0,
    elapsed = 0
  let t4 = 0,
    t5 = 0,
    altitude = 0,
    amp = 0,
    delta = 0,
    drive = 0,
    lift = 0,
    freq = 0,
    gf = 0,
    escape = 0,
    touch = 0,
    land = 0
  let power = 0,
    peak = 0,
    leg = 0
  const means = []
  for (let k = 0; k < duration; k++) {
    const active = k >= perturb
    s.foot = active ? legsOn : 0
    s.rotation = active ? rotation : 0
    s.stroke = clip(body.stroke)
    s.wingL = body.left
    s.wingR = body.right
    if (active) {
      up += 0.01 * flow
      b.turnL = max(0, turn)
      b.turnR = max(0, -turn)
      s.expansion = stimulus
      s.expandL = stimulus * (1 + min(sideBias, 0))
      s.expandR = stimulus * (1 - max(sideBias, 0))
    }
    // Infinite moving test grating at fixed distance for constant angular speed.
    verticalImage(0, s.panorama, up)
    f.afferents(s, legs, cut)
    f.recruit(b, s, cut)
    f.thoracic(cut)
    f.write(u)
    for (let t = 0; t < 10; t++) {
      const mask = f.power.spikes[t]
      body.millisecond(mask, u, cut.noAir ? 0 : 1, cut)
      if (!active) continue
      for (let j = 0; j < 24; j++) rates[j] += (mask >> j) & 1
      lift += body.fl + body.fr
      freq += body.frequency
      amp += 0.5 * (body.left + body.right)
      delta += body.right - body.left
      elapsed++
    }
    if (active) {
      const m = f.vision.motion
      for (let i = 0; i < m.length; i += 4) {
        t4 += m[i + 1] / 32
        t5 += m[i + 3] / 32
      }
      altitude += mean(f.vertical)
      drive += mean(f.drive)
      gf += mean(f.gf)
      touch += mean(f.moon)
      land += mean(f.land)
      power += mean(f.ifm)
      peak = max(peak, mean(f.jump))
      escape = max(escape, f.startle)
      leg += mean(f.raise)
      means.push(mean(body.groups))
    }
  }
  const n = duration - perturb
  for (let i = 0; i < 24; i++) rates[i] /= elapsed * 0.001
  return {
    t4: t4 / n,
    t5: t5 / n,
    amp: amp / elapsed,
    diff: delta / elapsed,
    lift: lift / elapsed,
    hz: freq / elapsed,
    alt: altitude / n,
    drive: drive / n,
    ifm: power / n,
    spikeHz: mean(rates),
    minimum: min(...rates),
    maximum: max(...rates),
    calciumCV: sd(means) / (mean(means) || 1),
    gf: gf / n,
    peak,
    escape,
    touch: touch / n,
    land: land / n,
    raise: leg / n,
  }
}
export function treadmill(cut = {}, advance = 0.57, bias = 0) {
  const a = new Legs()
  const v = vec(6),
    prev = vec(6),
    amp = vec(6),
    hz = vec(6),
    stance = vec(6)
  const tripod = [1, -1, -1, 1, 1, -1] // scoring only
  let lock = 0
  for (let i = 0; i < 350; i++) {
    a.update(advance, max(0, bias), max(0, -bias), 1, cut)
    if (i < 150) {
      prev.set(a.phase)
      continue
    }
    let sx = 0,
      sy = 0
    for (let j = 0; j < 6; j++) {
      const u = a.recruit[j]
      v[j] += a.impulse[j] / 200
      amp[j] += u / 200
      stance[j] += a.load[j] / 200
      if (u > 0.1 && a.phase[j] - prev[j] < -PI) hz[j] += 0.5
      prev[j] = a.phase[j]
      sx += cos(a.phase[j]) * tripod[j] * min(1, 2 * u)
      sy += sin(a.phase[j]) * tripod[j] * min(1, 2 * u)
    }
    lock += hypot(sx, sy) / 1200
  }
  return {
    hz: Array.from(hz),
    stance: Array.from(stance),
    recruit: Array.from(amp),
    lock,
    left: (v[0] + v[2] + v[4]) / 3,
    right: (v[1] + v[3] + v[5]) / 3,
  }
}
