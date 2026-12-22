// Full continuous room run. No fast-forward or intervention for a living
// adult. Each deposited egg is copied for an independent rearing trial.
import './native_node.mjs'
import { Community } from './world.mjs'
import { LensRoom } from '../radial/active.mjs'
import { setup } from './scenes.mjs'
import { rear } from './rear.mjs'
import { checkCuticle } from './cuticle.mjs'
import { referenceHz } from './va_input.mjs'
import { writeFileSync, renameSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const optic = process.argv.includes('--active')
const Room = optic ? LensRoom : Community
const file = new URL('../results/unified/' + (optic ? 'radial' : 'contact') + '/life.json', import.meta.url)
  .pathname
const short = process.argv.includes('--check')
const w = new Room(setup('orchard'))
const [m, f] = w.flies
const ov = f.reproductive.tract
const status = {
  seed: 4119,
  referenceHz,
  complete: false,
  events: w.links[0].seal.events,
  history: [],
  eggs: [],
  surfaceError: 0,
}
const prior = short ? JSON.parse(readFileSync(file)) : null
const queue = process.env.CYBER_LIFE_PROGRESS ?? file + '.partial'
function save(target) {
  writeFileSync(target + '.tmp', JSON.stringify(status) + '\n')
  renameSync(target + '.tmp', target)
}
const round = (x) => +x.toFixed(8)
function body(a) {
  const c = a.coat
  return {
    x: round(a.x),
    y: round(a.y),
    z: round(a.z),
    alive: a.alive,
    cause: a.vital.cause ?? null,
    energy: round(a.e),
    water: round(a.thermal.water),
    foodNL: round(a.stats.foodNL),
    waterNL: round(a.stats.waterNL),
    airborne: a.thorax.air.total,
    landings: a.thorax.landed,
    walking: round(a.speed),
    insulin: round(a.h.insulin),
    tyramine: round(a.h.tyramine),
    cvaBody: round(c.cvaSurface + c.outsideNg),
    cvaInternal: round(c.tractNg),
    cvaLost: round(c.effluxNg),
    seven: round(c.sevenNg),
    hd: round(c.hdNg),
    deposited: round(c.deposited),
    lost: round(c.lost),
    sent: round(c.sent),
  }
}
let tc = 0,
  song = 0,
  hits = 0,
  spouse = 0
function record() {
  const row = {
    ms: w.ms,
    flies: [body(m), body(f)],
    song,
    tc,
    hits,
    spouse,
    spikes: Object.fromEntries(
      [
        'ORN_VA1v',
        'VA1v_adPN',
        'ORN_DA1',
        'DA1_lPN',
        'F',
        'M',
        'AN05B023a',
        'AN05B102a',
        'mAL',
        'pC1cluster',
        'Tk',
        'AIP',
        'left',
        'right',
      ].map((k) => [k, m.rival.sum[k] ?? 0]),
    ),
    p1: round(m.brain.P1),
    seal: round(w.links[0].seal.pressure),
    fluid: round(ov.received),
    got: ov.spermReceived,
    free: ov.free,
    stored: ov.stored,
    lost: ov.lost,
    used: ov.used,
    laid: ov.eggs.length,
    error: w.maxError,
  }
  assert.ok(JSON.stringify(row).length < 4000 && Number.isFinite(row.p1))
  assert.equal(row.got, row.free + row.stored + row.lost + row.used)
  assert.equal(row.got, m.reproductive.store.ejected)
  assert.ok(Math.abs(ov.received - m.reproductive.store.released) < 1e-8)
  if (short) assert.deepEqual(row, prior.history[status.history.length])
  status.history.push(row)
}
record()
while (w.ms < (short ? 4500 : 4500000)) {
  w.step()
  assert.ok(w.maxError < 1e-5)
  status.surfaceError = Math.max(
    status.surfaceError,
    checkCuticle(f.coat),
    checkCuticle(m.coat),
    Math.abs(m.coat.sent - f.coat.deposited),
  )
  assert.ok(status.surfaceError < 1e-6)
  if (m.alive) {
    tc += m.rival.counts.v2LN36 ?? 0
    hits += m.stimulus.sites.length
    song += +(m.muscle.song > 0.2)
  }
  if (w.links[0].seal.engaged) spouse++
  for (let j = status.eggs.length; j < w.brood.length; j++) {
    const egg = structuredClone(w.brood[j])
    assert.equal(egg.mother, f.id)
    status.eggs.push({ at: w.t, egg })
  }
  if (w.ms % 10000 === 0 || (w.ms <= 4500 && w.ms % 250 === 0)) record()
  if (!short && (w.ms === 4500 || w.ms % 60000 === 0)) {
    save(queue)
    console.log(
      w.t,
      ov.spermReceived,
      ov.stored,
      ov.used,
      ov.eggs.length,
      spouse,
      song,
      tc,
      round(f.coat.sevenNg),
      round(f.coat.outsideNg),
      m.alive,
      f.alive,
      Math.round(process.memoryUsage().rss / 1048576),
    )
  }
}
if (short) {
  assert.ok(prior.complete && prior.history.at(-1).ms === 4500000)
  assert.ok(prior.surfaceError < 1e-6)
  const eggs = rear(
    prior.eggs.map(({ egg, at }) => ({ egg, at })),
    Room,
  )
  assert.deepEqual(eggs, prior.eggs)
  console.log('4.5-second replay and', eggs.length, 'independent rearings verified')
} else {
  status.eggs = rear(status.eggs, Room)
  status.complete = true
  save(file)
  console.log('done', status.history.length, status.eggs.length, status.surfaceError)
}
