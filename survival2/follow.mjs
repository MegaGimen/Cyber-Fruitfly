import assert from 'node:assert/strict'
import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { manifest } from './trial.mjs'
import { Habitat } from '../habitat/world.mjs'
import { sample, environment, summary } from '../habitat/daily.mjs'
import { grade } from '../habitat/grades.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { probe } from '../dimming/contact.mjs'
const folder = new URL('../results/survival2/', import.meta.url)
const read = async (key) => JSON.parse(await readFile(new URL(key + '.json', folder)))
const ref = await read('3-01-normal'),
  short = await read('failure')
const prev = short.rows.find((r) => r.arm === 'antenna')
const frozen = await manifest()
assert.equal(frozen.revision, ref.revision)
const hash = createHash('sha256').update(ref.signature)
for (const k of ['FOLLOW.md', 'follow.mjs', '../dimming/contact.mjs'])
  hash.update(await readFile(new URL(k, import.meta.url)))
const version = hash.digest('hex')
const H = 3600000,
  end = 48 * H
const copy = (x) => JSON.parse(JSON.stringify(x))
function make() {
  return halfDirect(install(new Habitat(structuredClone(ref.cfg)), lock.parameters))
}
function add(w) {
  const t = w.flies[0].thorax
  class Contact extends t.constructor {
    feedback(fly, s, cut) {
      const world = this.brightness.env
      const l = s.bristleL,
        r = s.bristleR
      if (!cut.bristle) probe(world, fly, s, { noLeg: true })
      if (l !== s.bristleL || r !== s.bristleR) this.changed += world.ms - this.last
      this.last = world.ms
      super.feedback(fly, s, cut)
    }
  }
  Object.setPrototypeOf(t, Contact.prototype)
  t.changed = 0
  t.last = w.ms
  return w
}
async function atomic(p, x) {
  await writeFile(p + '.part', x)
  await rename(p + '.part', p)
}
async function run(from) {
  const path = new URL('follow-' + from + '.json', folder).pathname
  const tag = version + '-' + from,
    local = join(tmpdir(), 'cf21-follow-' + tag)
  try {
    const d = JSON.parse(await readFile(path))
    assert.equal(d.version, version)
    return
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  let ex
  try {
    ex = restoreTree(await readFile(local), () => ({ w: add(make()) }), tag)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  if (!ex) {
    let w
    if (from) {
      const dir = join(process.env.CYBER_V2_STORE ?? join(tmpdir(), 'cyber-v2'), ref.signature)
      try {
        w = restoreTree(
          await readFile(join(dir, from * H + '.v8.gz')),
          () => ({ w: make() }),
          ref.signature,
        ).w
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
        w = make()
        while (w.ms < from * H && w.flies[0].alive) w.stepUntil(environment(w, from * H))
      }
      assert.deepEqual(copy(sample(w)), short.init)
    } else w = make()
    ex = {
      w: add(w),
      trace: copy(ref.trace.filter((p) => p.second <= from * 3600)),
      cpu: 0,
      elapsed: 0,
      peak: 0,
      restores: [],
      checks: 0,
    }
  } else ex.restores.push(ex.w.ms)
  const { w } = ex,
    a = w.flies[0]
  assert.equal(a.thorax.brightness.env, w)
  while (a.alive && w.ms < end) {
    const cpu = process.cpuUsage(),
      at = performance.now(),
      stop = w.ms + H / 2
    while (a.alive && w.ms < stop) {
      w.stepUntil(environment(w, stop))
      if (w.ms % 300000 === 0) ex.trace.push(copy(sample(w)))
      if (from && w.ms <= from * H + 300000 && w.ms % 1000 === 0) {
        const v = [
          w.ms,
          a.x,
          a.y,
          a.z,
          a.e,
          a.thermal.water,
          a.stats.foodNL,
          a.stats.waterNL,
          a.stimulus.biT,
          a.brain.hunger,
          a.thorax.air.total,
        ]
        assert.deepEqual(
          v.map((x) => +x.toFixed(7) || 0),
          prev.track[(w.ms - from * H) / 1000],
        )
        ex.checks++
        if (w.ms === from * H + 300000) assert.deepEqual(copy(sample(w)), prev.finish)
      }
    }
    assert.ok(w.maxError < 1e-5)
    const cost = process.cpuUsage(cpu)
    ex.cpu += (cost.user + cost.system) / 1e6
    ex.elapsed += (performance.now() - at) / 1000
    ex.peak = Math.max(ex.peak, process.resourceUsage().maxRSS)
    if (w.ms < end && a.alive) await atomic(local, saveTree(ex, tag))
    console.log(from, w.ms / H, a.e, a.thermal.water, a.stats.foodNL, a.stats.waterNL, ex.peak)
  }
  if (ex.trace.at(-1).second !== w.t) ex.trace.push(copy(sample(w)))
  const final = summary(w)
  const { w: body, ...other } = ex
  await atomic(
    path,
    JSON.stringify({
      ...other,
      from,
      version,
      signature: ref.signature,
      changed: a.thorax.changed,
      final,
      grade: grade(final),
    }) + '\n',
  )
}
await run(41)
await run(0)
