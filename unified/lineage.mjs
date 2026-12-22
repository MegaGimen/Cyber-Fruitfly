import './native_node.mjs'
// Closed-loop parents. Follow a copy of each laid egg separately, as in
// transferring the substrate to a nursery. Never advance living adults by a jump.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { rear } from './rear.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, renameSync } from 'node:fs'
const dest = new URL('../results/unified/lineage.json', import.meta.url).pathname
const w = new Community(setup('orchard'))
const [m, f] = w.flies
const r = f.reproductive.tract
assert.ok(!r.spermReceived && !r.used && !w.brood.length)
const report = { seed: 4119, history: [], attempts: w.links[0].seal.events, eggs: [], complete: false }
function save() {
  writeFileSync(dest + '.part', JSON.stringify(report, null, 2) + '\n')
  renameSync(dest + '.part', dest)
}
function snap() {
  const row = {
    t: w.t,
    adults: w.flies.map((a) => [
      a.alive,
      a.e,
      a.thermal.water,
      a.stats.foodNL,
      a.stats.waterNL,
      a.thorax.air.total,
    ]),
    transfer: r.spermReceived,
    stored: r.stored,
    used: r.used,
    laid: r.eggs.length,
    error: w.maxError,
  }
  report.history.push(row)
  assert.ok(row.error < 1e-5 && r.spermReceived === m.reproductive.store.ejected)
  if (w.ms % 60000 === 0) {
    console.log(w.t, report.attempts.length, w.links[0].seal.longest, row.transfer, row.used, row.laid)
    save()
  }
}
snap()
while (w.ms < 4500000) {
  w.step()
  if (w.ms % 10000 === 0) snap()
  for (let j = report.eggs.length; j < w.brood.length; j++)
    report.eggs.push({ at: w.t, egg: structuredClone(w.brood[j]) })
}
report.eggs = rear(report.eggs)
report.complete = true
save()
