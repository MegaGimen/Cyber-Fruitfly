import { readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { sample, environment } from '../habitat/daily.mjs'
import { Habitat } from '../habitat/world.mjs'
import { install } from '../wake/field.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { halfDirect } from '../dimming/half.mjs'
import { manifest } from './trial.mjs'
import { restoreTree, saveTree } from '../observe/world/checkpoint.mjs'
const folder = new URL('../results/survival2/', import.meta.url)
const frozen = await manifest()
const h = createHash('sha256').update(frozen.revision)
for (const k of ['water.mjs', 'WATER.md']) h.update(await readFile(new URL(k, import.meta.url)))
const version = h.digest('hex')
const H = 3600000
const empty = () => ({
  foot: 0,
  lip: 0,
  awake: 0,
  cold: 0,
  contact: 0,
  peak: 0,
  hinge: 0,
  pump: 0,
  biT: 0,
  thirst: 0,
  gate: 0,
  drank: 0,
  withdraw: 0,
  longest: 0,
  duration: 0,
  first: null,
})
const atomic = async (path, b) => {
  await writeFile(path + '.part', b)
  await rename(path + '.part', path)
}
for (const slot of [2, 1, 4, 6]) {
  const key = '1-0' + slot + '-normal'
  const ref = JSON.parse(await readFile(new URL(key + '.json', folder)))
  assert.equal(ref.revision, frozen.revision)
  const name = new URL('water-' + slot + '.json', folder).pathname
  const tag = version + key
  const local = join(tmpdir(), 'cf22-water-' + tag)
  try {
    const d = JSON.parse(await readFile(name))
    assert.equal(d.tag, tag)
    continue
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const make = () => ({
    w: halfDirect(install(new Habitat(structuredClone(ref.cfg)), lock.parameters)),
    stats: [empty(), empty()],
    cpu: 0,
    peak: 0,
    checked: 0,
    marks: [],
  })
  let x
  try {
    x = restoreTree(await readFile(local), make, tag)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    x = make()
  }
  const { w } = x,
    a = w.flies[0]
  const target = w.food[2]
  assert.ok(target.pure)
  while (w.ms < 28 * H) {
    const cpu = process.cpuUsage()
    const until = w.ms + H
    while (w.ms < until) {
      const r = x.stats[+(w.ms >= 9 * H)]
      const before = a.stats.waterNL,
        stock = target.amount
      const dt = w.stepUntil(environment(w, until))
      const s = a.stimulus
      if (s.waterFoot > 0) r.foot += dt
      const drank = a.stats.waterNL - before,
        withdraw = (stock - target.amount) * 150
      r.drank += drank
      r.withdraw += withdraw
      if (withdraw > 0) assert.ok(s.waterLips.some((v) => v > 0))
      if (s.waterLips.some((v) => v > 0)) {
        r.first ??= w.ms
        r.lip += dt
        r.duration += dt
        r.longest = Math.max(r.longest, r.duration)
        r.awake += a.sleep.wake > 0.8 ? dt : 0
        r.cold += a.sleep.wake < 0.05 ? dt : 0
        r.contact += withdraw > 0 ? dt : 0
        r.peak = Math.max(r.peak, a.brain.mn)
        r.hinge = Math.max(r.hinge, a.proboscis)
        r.pump = Math.max(r.pump, a.brain.mouth.pump)
        r.biT += s.biT * dt
        r.thirst += s.thirst * dt
        const val = s.biT * s.thirst
        r.gate += ((val * val) / (val * val + 0.24 ** 2)) * dt
      } else r.duration = 0
      if (w.ms % 300000 === 0) {
        assert.deepEqual(JSON.parse(JSON.stringify(sample(w))), ref.trace[w.ms / 300000])
        x.checked++
        if (Math.hypot(a.x - target.x, a.y - target.y) <= target.r)
          x.marks.push([
            w.t,
            a.z,
            s.waterFoot,
            ...s.waterLips,
            s.biT,
            s.thirst,
            a.sleep.wake,
            a.brain.mn,
            a.brain.mouth.pump,
          ])
      }
    }
    const delta = process.cpuUsage(cpu)
    x.cpu += (delta.user + delta.system) * 1e-6
    x.peak = Math.max(x.peak, process.resourceUsage().maxRSS)
    await atomic(local, saveTree(x, tag))
    console.log(slot, until / H, x.checked, x.stats[1].lip, x.stats[1].drank, x.peak)
  }
  assert.equal(x.checked, 336)
  const { w: world, ...record } = x
  await atomic(name, JSON.stringify({ tag, ...record }) + '\n')
}
