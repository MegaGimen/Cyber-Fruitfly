import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { Slip, connect } from './route.mjs'
import { Flight } from '../motor/flight.mjs'
import { Thorax } from '../motor/body.mjs'
import { vector, vec, clip } from '../motor/connect.mjs'
import { verticalImage, imageBuffer } from '../motor/retina.mjs'
const { sin, cos, abs } = Math
const treatments = ['intact', 'directOnly', 'noBrain', 'noCord', 'HS', 'H2', 'DNp15', 'original']
const stimuli = [-10, -5, -1, 0, 1, 5, 10, 'front', 'back']
function trial(mode, stim) {
  const f = new Flight(),
    p = new Thorax(),
    slip = new Slip()
  if (mode !== 'original') connect(f, slip)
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
  const s = { foot: 0, rotation: 0, panorama: imageBuffer(), expansion: 0 }
  const l = { load: vec(6).fill(1) },
    u = {},
    cut = { [mode]: true }
  let force = 0,
    turn = 0,
    stroke = 0,
    theta = 0
  verticalImage(0, s.panorama, 0)
  for (let k = 0; k < 200; k++) {
    const value = k >= 100 ? stim : 0
    if (typeof value === 'number') {
      theta += value * 0.01
      slip.image([cos(theta), sin(theta)], 0.01, cut)
    } else {
      const v = value === 'front' ? 5 : -5
      slip.step(v, v, 0.01, cut)
    }
    s.stroke = clip(p.stroke)
    s.wingL = p.left
    s.wingR = p.right
    f.afferents(s, l, cut)
    f.recruit(b, s, cut)
    f.thoracic(cut)
    f.write(u)
    for (let j = 0; j < 10; j++) {
      p.millisecond(f.power.spikes[j], u, 1, cut)
      if (k < 120) continue
      force += p.fr + p.fl
      turn += p.fr - p.fl
      stroke += p.right - p.left
    }
  }
  return { mode, stim, dn: [...slip.dn], turn: turn / 800, stroke: stroke / 800, force: force / 800 }
}
const trials = treatments.flatMap((k) => stimuli.map((s) => trial(k, s)))
const table = {}
for (const mode of treatments) {
  const z = trials.filter((r) => r.mode === mode)
  const get = (k) => z.find((r) => r.stim === k)
  const base = get(0).turn
  const result = (table[mode] = {})
  for (const k of [1, 5, 10]) result[k] = [get(-k).turn - base, get(k).turn - base]
  result.translation = [get('front').turn - base, get('back').turn - base]
  console.log(
    mode,
    ...Object.values(result)
      .flat()
      .map((x) => x.toFixed(4)),
  )
}
for (const a of trials) {
  assert.ok(Number.isFinite(a.turn) && a.force > 0)
  if (a.mode === 'DNp15' || a.stim === 0) {
    const ref = trials.find((r) => r.mode === 'original' && r.stim === a.stim)
    for (const k of ['turn', 'stroke', 'force']) assert.equal(a[k], ref[k])
  }
}
const file = new URL('../results/life/optomotor-bench.json', import.meta.url)
const raw = JSON.stringify({ trials, table }, null, 2) + '\n'
if (process.argv.includes('--check')) assert.equal(await readFile(file, 'utf8'), raw)
else await writeFile(file, raw)
