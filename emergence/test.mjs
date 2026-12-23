import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { EmergenceRoom } from './room.mjs'
import { WingExpansion, reference, lead, lengthRatio } from './size.mjs'
import { SensesRoom } from '../perception/room.mjs'
import { release } from '../perception/scenes.mjs'
import { place } from '../unified/leg_surface.mjs'
import { skinPose } from '../unified/skin_pose.mjs'
import { wingFrame } from '../unified/ir52_touch.mjs'
import { collision } from '../habitat/wing-contact.mjs'
const check = process.argv.includes('--check'),
  brief = process.argv.includes('--brief')
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, [x, y])
const arms = ['adult', 'adultRef', 'small', 'adultShape', 'fullArea', 'growing', 'adultAtWE', 'heldAtWE']
const round = (x) => +x.toFixed(9) + 0
const hash = () => createHash('sha256')
const distance = (q, r) => Math.sqrt(q.distanceToSquared(r))
const fan = reference.curves.map((points, shape) => {
  const anchors = ['start', 'half', 'end'].map((k) => lead(points, k))
  assert.ok(anchors[0] > anchors[1] && anchors[1] > anchors[2])
  const bins = []
  for (const [i, v] of reference.minutes.entries())
    for (const align of ['start', 'half', 'end']) {
      const w = new WingExpansion(0, 1, { record: i, shape, alignment: align })
      assert.equal(w.we, v * 60)
      assert.ok(w.r > 0 && w.r < 0.38)
      let last = w.r
      for (let j = 0; j <= w.end + 1; j += 1) {
        w.update(j)
        assert.ok(w.r >= last - 1e-12 && w.r <= 1)
        last = w.r
      }
      assert.equal(last, 1)
      const onWe = lengthRatio(points, w.end - w.we)
      if (align === 'half') close(onWe, (points[0][1] + 1) / 2)
      if (align === 'end') assert.equal(onWe, 1)
      if (align === 'start') close(onWe, points[0][1])
      bins.push([v, align, round(onWe), round(w.end)])
    }
  return { shape, anchors, bins }
})
function geometry() {
  const w = new EmergenceRoom(release('open'))
  const a = w.flies[0]
  const pose = skinPose(a),
    rig = place(pose, 0)
  const mature = wingFrame(pose, rig)
  let changes = 0,
    apparatus
  let stations = 0,
    surfaces = 0
  for (const [i, curve] of reference.curves.entries()) {
    const u = new WingExpansion(55, 1, { shape: i, record: 0 })
    for (const [t, r] of curve) {
      const age = u.end + t
      u.update(age)
      close(r, u.r)
      apparatus = wingFrame({ ...pose, ratio: r }, rig, apparatus)
      for (let j = 0; j < 2; j++) {
        const m = mature.wings[j],
          k = apparatus.wings[j]
        assert.deepEqual(m.x, k.x)
        assert.deepEqual(m.q, k.q)
        for (const [idx, sites] of m.points.entries())
          for (const [l, pt] of sites.entries()) {
            const d = distance(pt, m.x)
            close(distance(k.points[idx][l], m.x), d * r)
            stations++
          }
        for (const [l, obj] of m.surfaces.entries()) {
          const y = k.surfaces[l]
          close(distance(y.center, m.x), distance(obj.center, m.x) * r)
          close(y.reach, obj.reach * r)
          for (let a = 0; a < 3; a++) close(y.size[a], obj.size[a] * r)
          surfaces++
        }
      }
      // A swept wing at the same height beside the exact same wall. A
      // smaller reach must never turn an unobstructed stroke into a contact.
      for (const d of [0.1, 0.5, 1, 1.5, 2, 2.5, 3, 4]) {
        const trial = () => ({
          age,
          x: w.limits.x - d,
          y: 0,
          z: 0,
          yaw: Math.PI / 2,
          body: { stroke: 1, frequency: 200 },
          thorax: { roofSeconds: 0, wallSeconds: 0, loss: 0 },
        })
        const full = trial(),
          small = trial()
        collision(w, full, 0.01, {})
        u.sweep(collision, w, small, 0.01, {})
        assert.ok(small.thorax.obstruction <= full.thorax.obstruction + 1e-12)
        assert.equal(small.body.stroke, 1)
        changes += +(small.thorax.obstruction < full.thorax.obstruction)
      }
    }
  }
  assert.ok(changes > 0)
  return { stations, surfaces, changes }
}
function simulate(seed, mode, energy) {
  const base = release('open')
  base.seed = seed
  const u = new WingExpansion(seed, 1)
  const v = base.flies[0]
  v.energy = energy
  v.water = energy === 0.64 ? 0.86 : 0.94
  const half = lead(reference.curves[u.shape], 'half')
  v.age =
    mode === 'adult' || mode === 'adultRef'
      ? 4 * 86400
      : mode === 'growing'
        ? u.end - half
        : mode.endsWith('AtWE')
          ? u.end
          : 0
  const prior = ['adultRef', 'adultShape', 'heldAtWE'].includes(mode)
  const w = prior ? new SensesRoom(base) : new EmergenceRoom(base)
  const a = w.flies[0]
  if (mode === 'fullArea') a.deployment = new WingExpansion(seed, a.id, { fixedArea: true })
  const r = a.deployment?.r ?? 1
  const track = hash()
  const field = a.mech.floorField
  const computeFlow = field.step
  let freeWing = 0,
    firstLoad = null,
    peakVertical = 0,
    peakFree = 0
  field.step = function (current, ...args) {
    freeWing = current.thorax.force
    return computeFlow.call(this, current, ...args)
  }
  const trace = []
  let peak = 0,
    peakBefore = 0,
    peakZ = 0,
    first = null,
    contactFirst = null,
    exceeded = 0
  let pulses = 0,
    mean = 0
  let lost = 0
  for (let i = 0; i < 200; i++) {
    w.step()
    const t = a.thorax,
      scale = a.deployment
    const force = t.force,
      unscaled = scale?.fullForce ?? freeWing
    const actual = a.mech.wingForce
    peakVertical = Math.max(peakVertical, actual)
    peakFree = Math.max(peakFree, freeWing)
    if (freeWing > 0 && firstLoad == null) {
      firstLoad = {
        ms: w.ms,
        raw: unscaled,
        applied: freeWing,
        stroke: a.body.stroke,
        impulses: Array.from(a.brain.wings.power.spikes),
        pulses: t.pulses,
      }
    }
    if (scale) {
      close(freeWing, scale.isolated)
      const fld = a.mech.floorField
      close(scale.isolated, unscaled * scale.force)
      close(force, fld.wingForce)
      // A decaying wake persists after the oscillator stops. Only an
      // active wing receives a ground-effect load, even with residual force.
      const active = scale.isolated > 0 && a.body.frequency > 0 && !a.mech.tdt.cut.noGroundFlow
      if (!active) close(fld.bodyForce, 0)
      close(force, scale.isolated * (1 + (active ? fld.wake * fld.wing : 0)))
      close(t.moment, scale.fullMoment * scale.torque)
      close(actual, force * Math.cos(0.057 - a.body.pitch) + fld.bodyForce)
    }
    assert.ok(w.maxError < 1e-5 && a.alive)
    pulses += t.pulses
    mean += force / 200
    lost += unscaled - freeWing
    if (t.air.total) first ??= t.air.first * 10
    if (!a.physical.support) contactFirst ??= w.ms
    if (actual > 0.98462147 * 9.81) exceeded += 10
    peakZ = Math.max(peakZ, a.z)
    peak = Math.max(peak, force)
    peakBefore = Math.max(peakBefore, unscaled)
    const signals = [
      w.ms,
      a.x,
      a.y,
      a.z,
      a.yaw,
      a.body.stroke,
      a.body.left,
      a.body.right,
      t.pulses,
      t.force,
      t.moment,
      t.extension,
      a.e,
      a.thermal.water,
      t.air.total,
      a.brain.hunger,
      a.thorax.obstruction,
    ]
    track.update(JSON.stringify(signals))
    if (i === 0 || w.ms % 200 === 0) trace.push(signals)
  }
  return {
    mode,
    seed,
    age: v.age,
    energy,
    shape: u.shape,
    we: u.we,
    initial: r,
    final: a.deployment?.r ?? 1,
    firstLoad,
    peakBefore,
    peakFree,
    peakVertical,
    peak,
    mean,
    pulses,
    exceeded,
    peakZ,
    contactFirst,
    first,
    flights: a.thorax.air.total,
    meanLoss: lost / 200,
    digest: track.digest('hex'),
    trace,
  }
}
const r = geometry()
console.log('geometry', r)
const rows = []
for (const seed of brief ? [4119] : [4119, 105821, 271723, 891211])
  for (const energy of brief ? [0.49] : [0.49, 0.64]) {
    const samples = arms.map((tag) => simulate(seed, tag, energy))
    const [adult, old, folded, full, high, growing, we, held] = samples
    assert.equal(adult.digest, old.digest)
    assert.equal(we.digest, held.digest)
    if (folded.firstLoad || full.firstLoad || high.firstLoad) {
      for (const key of ['ms', 'raw', 'stroke', 'impulses', 'pulses']) {
        assert.deepEqual(folded.firstLoad[key], full.firstLoad[key])
        assert.deepEqual(folded.firstLoad[key], high.firstLoad[key])
      }
      close(folded.firstLoad.applied, full.firstLoad.applied * folded.initial ** 4)
      close(high.firstLoad.applied, full.firstLoad.applied * high.initial ** 2)
    }
    assert.equal(folded.trace[0][8], full.trace[0][8])
    assert.equal(folded.trace[0][8], high.trace[0][8])
    assert.ok(growing.initial < growing.final && growing.initial > folded.initial)
    assert.ok(high.peak <= high.peakBefore + 1e-9)
    for (const x of samples) {
      console.log(
        x.seed,
        x.mode,
        energy,
        x.pulses,
        x.flights,
        round(x.peakBefore),
        round(x.peak),
        round(x.peakZ),
      )
      rows.push(x)
    }
  }
const out = new URL('../results/unified/emergence/loads.json', import.meta.url)
if (!brief) {
  const data = JSON.stringify({ fan, geometry: r, rows }) + '\n'
  if (check) assert.equal(readFileSync(out, 'utf8'), data)
  else writeFileSync(out, data)
}
