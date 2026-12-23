// Prescribed gustatory exposure, separate from the moving preparation.
import { JointAfferents, sites } from './receptor.mjs'
import { type } from '../sap/domain.mjs'
import { membrane } from '../unified/nerve_readout.mjs'
import hz from './hz.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
const path = new URL('../results/unified/dew/fixed.json', import.meta.url).pathname
const pilot = process.argv.includes('--pilot'),
  check = process.argv.includes('--check')
const phases = [0.0625, 0.3125, 0.5625, 0.8125]
const exposures = { dry: [0, 0], left: [1, 0], right: [0, 1], both: [1, 1], one: [1, 0] }
const firstLeft = sites.find(([j, h]) => !h)[0]
const activity = ['GNG232', 'GNG143', 'GNG108', 'GNG588', 'GNG241', 'MN9', 'MN4a', 'MN4b', 'MN7']
const fixed = new Float64Array(10)
const stats = () => ({ n: 0, early: 0, inside: 0, post: 0, first: null, peak: -1000 })
function measure(spec) {
  const { paper, condition, phase, mode, site } = spec
  const waterHz = hz[paper][condition === 'reconnect' || condition === 'disconnect' ? 'wild' : condition]
  const start = paper === 'Chen' ? 500 : 0,
    end = paper === 'Chen' ? 2000 : 1000
  const cycles = exposures[site]
  const drive = new JointAfferents({
    mode,
    waterHz,
    phase,
    waterSites: site === 'one' ? [firstLeft] : undefined,
    cuts: condition === 'disconnect' ? [['LB3a']] : [],
  })
  const log = Object.fromEntries(['LB3a', ...activity].map((k) => [k, stats()]))
  const groups = Object.entries(log).map(([k, v]) => [type(k), v])
  let requested = 0,
    sent = 0,
    whole = 0
  const hash = createHash('sha256')
  const primary = sites.map(() => 0)
  for (let t = -100; t < end + 300; t += 10) {
    const inWindow = t >= start && t < end
    const wet = t >= 0 && t < end ? cycles : [0, 0]
    drive.sample(fixed, [0, 0], 0.5, {}, wet)
    assert.ok(drive.rank.subarray(0, drive.base).every((v) => v === 0))
    whole += drive.total
    hash.update(drive.spikes)
    if (t < 0 || !waterHz || site === 'dry') assert.equal(drive.total, 0)
    for (let j = 0; j < sites.length; j++) {
      const [i, h] = sites[j],
        target = !wet[h] || (site === 'one' && i !== firstLeft) ? 0 : waterHz
      assert.equal(drive.rank[drive.base + j], target)
      if (inWindow) {
        requested += 0.01 * target
        if (target) sent += 0.01
        primary[j] += drive.spikes[i]
      }
    }
    for (const [cells, q] of groups) {
      for (const i of cells) {
        const n = drive.spikes[i]
        q.n += n
        if (n) q.first ??= t + 10
        if (inWindow) q.inside += n
        if (t < 100) q.early += n
        if (t >= end) q.post += n
        q.peak = Math.max(q.peak, membrane(drive.brain, i) + 52)
      }
    }
  }
  if (condition === 'disconnect') assert.equal(whole, log.LB3a.n)
  if (!waterHz || site === 'dry') assert.equal(whole, 0)
  for (const q of Object.values(log)) q.peak = +q.peak.toFixed(6) + 0
  const round = (x) => +x.toFixed(6)
  return {
    spec,
    waterHz,
    start,
    end,
    primary,
    requested: round(requested),
    receptorSeconds: round(sent),
    measured: sent ? round(log.LB3a.inside / sent) : 0,
    log,
    whole,
    digest: hash.digest('hex'),
  }
}
const records = []
const saved = check ? JSON.parse(readFileSync(path)) : []
for (const paper of Object.keys(hz))
  for (const mode of ['current', 'events'])
    for (const phase of mode === 'current' ? [0] : pilot ? [phases[0]] : phases)
      for (const site of pilot ? ['both'] : Object.keys(exposures)) {
        let control
        for (const condition of ['wild', 'rescue', 'null', 'raw', 'disconnect', 'reconnect']) {
          const spec = { paper, mode, phase, site, condition }
          const q = measure(spec)
          if (condition === 'wild') control = q
          if (condition === 'reconnect') assert.deepEqual({ ...q, spec: control.spec }, control)
          if (check) assert.deepEqual(q, saved[records.length])
          records.push(q)
          console.log(
            records.length,
            paper,
            mode,
            phase,
            site,
            condition,
            q.measured,
            q.log.LB3a.n,
            q.whole,
            q.log.MN9.n,
            q.log.MN9.peak,
            q.log.MN4a.n,
            q.log.MN7.n,
          )
        }
      }
if (!pilot) {
  assert.equal(records.length, 300)
  if (check) assert.equal(saved.length, records.length)
  else {
    writeFileSync(path + '.tmp', JSON.stringify(records) + '\n')
    renameSync(path + '.tmp', path)
  }
}
