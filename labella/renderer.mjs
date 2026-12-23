// A renderer/sensor comparison using the shipped Three.js object hierarchy.
// Only the decorative floor shadow needs a dummy canvas. Geometry is real.
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import * as T from '../node_modules/three/build/three.module.js'
import { anatomy } from '../observe/body.mjs'
import { build, placeMouth, ends } from './placement.mjs'
import { sensorLevel, contacts } from './wet.mjs'
import { Observation } from './record.mjs'
import { mechanical } from './room.mjs'
const pitched = process.argv.includes('--pitch')
const bend = pitched ? JSON.parse(readFileSync(new URL('../bristle/angle.json', import.meta.url))) : null
const path = new URL(
  '../results/unified/' + (pitched ? 'bristle' : 'labella') + '/geometry.json',
  import.meta.url,
)
const ui = readFileSync(
  new URL(
    '../docs/' +
      (process.argv.includes('--labella')
        ? 'labella'
        : process.argv.includes('--preview')
          ? 'optic-preview'
          : 'index') +
      '.html',
    import.meta.url,
  ),
  'utf8',
)
assert.ok(ui.includes('id="mouthView"'))
const a = JSON.parse(ui.split('<script>window.assets=')[1].split('</script>', 1)[0])
const decode = (s) => {
  const d = gunzipSync(Buffer.from(s, 'base64'))
  return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)
}
globalThis.document = {
  createElement: () => ({
    getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
  }),
}
const fly = anatomy(a.body, decode(a.mesh), decode(a.lod))
const scene = new T.Scene()
const rig = build(),
  tmp = new T.Vector3()
let samples = 0,
  vertices = 0,
  worst = 0,
  maxTravel = 0,
  covered = 0
const order = ['M', 'F']
const tissue = ends.map((v) => v.name + '_lower')
function check(unit, parts, p, low) {
  unit.pose(p, 0, low ? 20 : 320, low)
  scene.updateMatrixWorld(true)
  const r = placeMouth(p, rig)
  for (const [j, obj] of parts.entries()) {
    const g = obj.geometry
    const pos = g.attributes.position
    assert.equal(pos.count, 122)
    assert.equal(g.index.count, ends[j].triangles.length * 3)
    for (let i = 0; i < 122; i++) {
      const q = r.sides[j].points[i]
      tmp.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld)
      const err = Math.hypot(q.x - tmp.x, q.y - tmp.y, q.z - tmp.z)
      assert.ok(err < 1e-7, [q.toArray(), tmp.toArray(), err])
      worst = Math.max(worst, err)
      maxTravel = Math.max(maxTravel, Math.hypot(tmp.x - p.x, tmp.y - p.y))
      vertices++
    }
  }
  samples++
}
let rng = 421071
const random = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) + 0.5) / 2 ** 32
for (const sex of order) {
  const c = new T.Group()
  scene.add(c)
  const unit = fly(c, sex),
    parts = tissue.map((n) => c.getObjectByName(n))
  assert.ok(parts.every((x) => x && x.geometry))
  for (let i = 0; i < 32; i++) {
    const f = random(),
      load = random()
    const q = {
      sex,
      alive: true,
      leg: new Float32Array(32),
      x: random() * 84 - 42,
      y: random() * 56 - 28,
      z: random() * 20,
      turn: random() * 20 - 10,
      pitch: random() * 0.1,
      yaw: random() * 2 * Math.PI,
      hinge: f,
      pump: random(),
      gulp: random(),
      bolus: random(),
      labL: random(),
      labR: random(),
      song: 0,
      beat: random(),
      wingL: random(),
      wingR: random(),
      wingRatio: 0.32 + 0.68 * random(),
      settle: load * mechanical(f, 0),
      nod: load * mechanical(f, 1),
      groom: 0,
    }
    if (pitched) q.lipPitch = [i / 31, ((19 * i) % 32) / 31].map((t) => bend.rest + t * bend.change)
    for (const low of [false, true]) check(unit, parts, q, low)
  }
  if (sex === 'M') {
    const v = new Observation('pool')
    for (let j = 0; j < 36; j++) {
      const stock = v.frame.food.map((x) => ({ ...x, amount: x.stock }))
      v.next()
      const frame = v.frame.flies[0]
      const sample = frame.feedback.jaw
      assert.ok(sample)
      check(unit, parts, sample.pose, false)
      assert.equal(sample.low, rig.low)
      assert.deepEqual(contacts(rig, stock), sample.hit)
      if (sample.amount > 0) {
        assert.ok(sample.low <= sensorLevel && sample.hit.includes(sample.source))
        assert.ok(sample.valve)
        const used = sample.valve
        check(unit, parts, used.pose, false)
        assert.deepEqual(contacts(rig, stock), used.hit)
        assert.ok(
          used.hit.some(
            (v, i) => v === sample.source && sample.hit[i] === v && (i ? used.pose.labR : used.pose.labL) > 0,
          ),
        )
        covered++
      }
    }
  }
  unit.hide()
}
assert.ok(maxTravel < 3 && covered > 0)
const data = JSON.stringify({ samples, vertices, worst, maxTravel, covered, level: sensorLevel }) + '\n'
console.log(data)
if (process.argv.includes('--check')) assert.equal(data, readFileSync(path, 'utf8'))
else writeFileSync(path, data)
