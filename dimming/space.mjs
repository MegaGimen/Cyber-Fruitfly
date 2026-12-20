import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { sample, environment } from '../habitat/daily.mjs'
import { Habitat } from '../habitat/world.mjs'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import origin from '../night/freeze.json' with { type: 'json' }
const hash = (x) => createHash('sha256').update(x).digest('hex')
const copy = (x) => JSON.parse(JSON.stringify(x))
const code = hash(await readFile(new URL('../night/extended.mjs', import.meta.url)))
const version = hash(
  (
    await Promise.all(['SPACE.md', 'space.mjs'].map((k) => readFile(new URL(k, import.meta.url), 'utf8')))
  ).join(''),
)
assert.deepEqual(await seal(), lock)
const arms = { original: [0, 0], high: [0, 100], wide: [100, 0], large: [100, 100] }
const file = new URL('../results/night/space.json', import.meta.url)
const dir = process.env.CYBER_FLIGHT_STATES
const rows = []
if (process.argv.includes('--resume')) {
  try {
    const d = JSON.parse(await readFile(file))
    assert.equal(version, d.version)
    assert.deepEqual(d.arms, arms)
    rows.push(...d.rows)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
function trial(w, dx, dz) {
  const cpu = process.cpuUsage(),
    clock = performance.now()
  const a = w.flies[0],
    t = a.thorax
  const start = w.ms,
    end = start + 300000
  const init = copy(sample(w))
  const carry = Number(!!t.activeFlight)
  w.limits = { x: w.limits.x + dx, y: w.limits.y + dx, z: w.limits.z + dz }
  const events = []
  let flight = null
  const begin = () => {
    const e = {
      event: t.activeFlight ?? t.events.at(-1),
      start: w.ms,
      clear: 0,
      sampled: 0,
      top: 0,
      side: 0,
      secondsAir: 0,
    }
    events.push(e)
    return e
  }
  if (carry) flight = begin()
  let span = 0,
    from = null
  while (w.ms < end && a.alive) {
    const count = t.air.total
    const dt = w.stepUntil(environment(w, end))
    if (t.air.total !== count) {
      assert.equal(flight, null)
      flight = begin()
      span = 0
      from = null
    }
    if (!flight) continue
    const roof = w.limits.z - a.z,
      side = Math.min(w.limits.x - Math.abs(a.x), w.limits.y - Math.abs(a.y))
    const clear =
      t.air.airborne && !a.physical.support && !a.mech.strike && Math.min(side, roof, a.mech.clearance) > 4
    span = clear ? span + dt : 0
    flight.clear = Math.max(flight.clear, span)
    if (!a.physical.support) {
      flight.top += roof <= 4 ? dt : 0
      flight.side += side <= 4 ? dt : 0
      flight.secondsAir += dt / 1000
    }
    if (w.ms % 100 === 0) {
      if (clear) {
        from ??= w.ms
        flight.sampled = Math.max(flight.sampled, w.ms - from)
      } else from = null
    }
    if (flight.event.touch !== null) {
      assert.ok(a.physical.support)
      flight = null
    }
  }
  const used = process.cpuUsage(cpu)
  assert.ok(w.maxError < 1e-5)
  return {
    init,
    finish: copy(sample(w)),
    limits: w.limits,
    carry,
    events,
    error: w.maxError,
    cpu: (used.user + used.system) / 1e6,
    elapsed: (performance.now() - clock) * 0.001,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
let n = 0
for (const spec of origin.crossing) {
  const tag = hash(JSON.stringify([lock.tag, lock.hashes, lock.parameters, code, spec]))
  const make = () => install(new Habitat(structuredClone(spec.cfg)), lock.parameters)
  let base
  for (const hour of [16, 39]) {
    const start = hour * 3600000
    let buf
    for (const [arm, [dx, dz]] of Object.entries(arms)) {
      const header = { id: spec.id, hour, arm, tag }
      if (n++ < rows.length) {
        for (const k in header) assert.equal(header[k], rows[n - 1][k])
        continue
      }
      if (!buf) {
        if (dir) {
          const raw = await readFile(join(dir, spec.id + '.' + start + '.v8.gz'))
          base = restoreTree(raw, () => ({ w: make(), book: {} }), tag).w
        } else {
          base ??= make()
          while (base.ms < start && base.flies[0].alive) base.stepUntil(environment(base, start))
        }
        assert.equal(base.ms, start)
        buf = saveTree(base, tag)
      }
      const row = trial(restoreTree(buf, make, tag), dx, dz)
      rows.push({ ...header, ...row })
      await writeFile(file.pathname + '.part', JSON.stringify({ version, arms, rows }) + '\n')
      await rename(file.pathname + '.part', file)
      console.log(
        n,
        spec.id,
        hour,
        arm,
        row.events.length - row.carry,
        row.events.filter((e) => e.clear >= 5000 && e.sampled >= 5000).length,
        row.finish.flies[0].consumed - row.init.flies[0].consumed,
        row.peakKiB,
      )
    }
  }
}
