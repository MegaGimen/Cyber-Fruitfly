// Dark and bright conditions on the calibrated eye are exercised separately
// in retinal_motion. Here an opaque object crosses the laboratory sky outside
// the chamber, never interacting mechanically with the moving animal.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const get = (k, v) => (args.includes(k) ? args[args.indexOf(k) + 1] : v)
const root = resolve(get('--source', '.')),
  target = get('--out')
assert.ok(target)
const git = (...cmd) => execFileSync('git', ['-C', root, ...cmd], { encoding: 'utf8' }).trim()
const load = (k) => import(pathToFileURL(resolve(root, k)).href)
const { prepare } = await load('integrated/room_catalog.mjs')
const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
const { side } = await load('motor/connect.mjs')
const { cos, sin, max, atan2, tan, PI } = Math
const rad = PI / 180
function disc(sign, t) {
  const theta = rad * sign * (35 + 15 * sin(t * 2 * PI)),
    el = rad * 12
  return {
    depth: 500,
    nx: cos(theta) * cos(el),
    ny: sin(theta) * cos(el),
    nz: sin(el),
    r: 500 * tan(8 * rad),
    light: 0.05,
  }
}
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  gitDirty: !!git(
    'status',
    '--porcelain',
    '--',
    'thirst_circuit',
    'unified',
    'integrated',
    'motor',
    'radial',
    'observe/world',
  ),
  scope:
    'Opaque disk 16 deg across, 12 deg up, sinusoidal azimuth about +/-35 deg in world coordinates, 15 deg excursion, 1 Hz, 500 mm from origin. Single adult in free motion for 1 s. No neural pulse and no partner.',
  columns: 'ms lcLeft lcRight AOTU019L AOTU019R AOTU025L AOTU025R DNa02L DNa02R yaw x y z',
  arms: {},
  complete: false,
}
const hash = () => createHash('sha256')
function expose(key, { sign = 1, cut = {}, moving = true, count = 1, poison = false }) {
  const cfg = prepare('openFed')
  Object.assign(cfg.flies[0], { x: 0, y: 0, yaw: 0 })
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    b = a.brain
  w.discs = (t) => (count === 0 ? [] : count === 2 ? [disc(1, t), disc(-1, t)] : [disc(sign, moving ? t : 0)])
  let overwritten = 0
  if (poison) {
    const f = b.pursuit,
      old = f.update.bind(f)
    f.update = (brain, s, c) => {
      const pixels = s.pixels
      s.pixels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      overwritten++
      try {
        return old(brain, s, c)
      } finally {
        s.pixels = pixels
      }
    }
  }
  const brain = hash(),
    body = hash(),
    light = hash()
  const rows = [],
    area = [0, 0],
    peak = [0, 0]
  let turn = 0
  for (let k = 0; k < 100; k++) {
    const previous = a.yaw
    w.step()
    const dx = a.yaw - previous
    turn += atan2(sin(dx), cos(dx))
    const optical = [0, 0]
    for (let j = 0; j < b.lc.length; j++) optical[side.lc[j]] += b.lc[j]
    for (let i = 0; i < 2; i++) {
      area[i] += optical[i] * 0.01
      peak[i] = max(peak[i], optical[i])
    }
    const row = [w.ms, ...optical, ...b.v.slice(0, 4), ...a.thirstCandidate.circuit.dna02, turn, a.x, a.y, a.z]
    assert.ok(a.alive && row.every(Number.isFinite))
    brain.update(Buffer.from(b.lc.buffer, b.lc.byteOffset, b.lc.byteLength))
    body.update(JSON.stringify([a.x, a.y, a.z, turn, b.legs.impulse]))
    const u = a.optics.camera.pixels
    light.update(Buffer.from(u.buffer, u.byteOffset, u.byteLength))
    if (k < 24 || k % 5 === 4) rows.push(row.map((v) => +v.toFixed(9)))
  }
  const v = {
    key,
    sign,
    cut,
    moving,
    count,
    overwritten,
    area,
    peak,
    turn,
    final: [a.x, a.y, a.z],
    frames: rows,
    body: body.digest('hex'),
    brain: brain.digest('hex'),
    light: light.digest('hex'),
  }
  console.log(key, ...area.map((r) => r.toFixed(4)), turn.toFixed(6), v.body.slice(0, 10))
  return v
}
const variants = {
  left: {},
  right: { sign: -1 },
  both: { count: 2 },
  static: { moving: false },
  blank: { count: 0 },
  blind: { cut: { blind: true } },
  noLC: { cut: { LC10a: true } },
  no19: { cut: { AOTU019: true } },
  no25: { cut: { AOTU025: true } },
  noDN: { cut: { DNa02: true } },
  legacy: { poison: true },
  restore: {},
}
function save() {
  writeFileSync(target + '.tmp', JSON.stringify(report, null, 2) + '\n')
  renameSync(target + '.tmp', target)
}
for (const [k, cfg] of Object.entries(variants)) {
  report.arms[k] = expose(k, cfg)
  save()
  globalThis.gc?.()
}
const A = report.arms
report.checks = {
  eyes: A.left.area[0] > A.left.area[1] && A.right.area[1] > A.right.area[0],
  dark: A.blind.peak.every((x) => x === 0) && A.noLC.peak.every((x) => x === 0),
  moving: A.left.area[0] > A.static.area[0] && A.left.area[0] > A.blank.area[0],
  motor: A.noLC.body !== A.left.body && A.noDN.body !== A.left.body,
  independent: A.legacy.overwritten === 100 && A.legacy.body === A.left.body && A.legacy.brain === A.left.brain,
  restore: ['body', 'brain', 'light'].every((k) => A.restore[k] === A.left[k]),
}
report.phenotype = {
  opposite: A.left.turn > A.blank.turn && A.right.turn < A.blank.turn,
  absolute: A.left.turn > 0 && A.right.turn < 0,
}
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
report.complete = true
save()
if (!report.allPassed) process.exitCode = 1
