// Mechanically clamped alignment with pressure feedback. Unlike the
// command-only assay, the modeled seal may relax and cease conducting.
// There are no free position degrees of freedom in this preparation.
import { AbdominalCord } from './abdominal.mjs'
import { LocalCord } from './detachment.mjs'
import { Seal } from './coupling.mjs'
import { SeminalStore, Ovaries } from './organs.mjs'
import { mix } from '../endocrine/brain.mjs'
import { clip } from '../motor/connect.mjs'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const { max, abs } = Math
const dt = 0.01
function fixture(x, arm) {
  const original = arm === 'linear' || arm === 'onlySaturation'
  const c = original ? new AbdominalCord() : new LocalCord()
  const cuts = { [arm]: true }
  const store = new SeminalStore(),
    tract = new Ovaries(),
    seal = new Seal()
  const body = () => ({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    alive: true,
    body: { vx: 0, vy: 0, rot: 0 },
    physical: { support: true },
  })
  const a = { ...body(), command: {}, life: 0, reproductive: { store } }
  const f = { ...body(), x, reproductive: { tract, valve: { open: 0 } } }
  // Initial condition of already clamped genitalia, without song or
  // activation of any upstream courtship cells.
  seal.engaged = seal.clasp = seal.pressure = seal.seal = 1
  let lastClamp = 1,
    command = null,
    released = null,
    opening = 0,
    reported = 0,
    after = 0
  const trace = [],
    duration = original ? 4500 : 1800
  for (let k = 1; k <= duration / dt; k++) {
    a.life = k * dt
    const signal = seal.pressure,
      n = tract.spermReceived
    c.step(arm === 'onlySaturation' ? clip(1.8 * signal) : signal, 0, cuts, dt)
    if ((c.request ?? c.release) > 0.3) command ??= a.life
    // Same pressure-to-grip conversion as Engagement.update with all
    // new-courtship currents clamped to zero.
    lastClamp = mix(lastClamp, cuts.genitalPiezo ? 0 : clip(signal * 1.8), 0.022, dt)
    a.command.grip = lastClamp * (1 - c.release)
    a.command.transfer = c.ssft
    a.command.release = c.release
    a.body.vx = f.body.vx = 0
    seal.closeAt(a, f, 0, cuts, dt)
    if (!seal.engaged) released ??= a.life
    if (!seal.seal) after += tract.spermReceived - n
    if (k % 1000 === 0 || released === a.life)
      trace.push(
        [
          a.life,
          seal.seal,
          c.population,
          c.ssft,
          c.request ?? null,
          c.release,
          seal.clasp,
          c.localGaba ?? null,
          c.localMotor ?? null,
          seal.separation,
          store.ejected,
        ].map((x) => (x == null ? null : +x.toFixed(5))),
      )
    if (!released) {
      opening = max(opening, c.release)
      reported = max(reported, c.request ?? c.release)
    }
    if (released && a.life - released > 5) break
  }
  assert.equal(after, 0)
  assert.equal(store.sperm + tract.spermReceived, store.initialSperm)
  assert.ok(abs(store.fluid + tract.received - store.initialFluid) < 1e-8)
  tract.check()
  return {
    x,
    arm,
    command,
    released,
    opening,
    reported,
    after,
    seconds: a.life,
    sperm: store.ejected,
    seal: seal.seal,
    trace,
  }
}
const rows = [],
  path = new URL('../results/reproduction/fixture.json', import.meta.url)
for (const x of [1.78, 1.84, 1.98]) {
  const list = ['linear', 'intact']
  if (x === 1.84) list.push('onlySaturation', 'linearPressure', 'Gad1', 'tonicGlu', 'CDN', 'vCrz', 'restore')
  for (const arm of list) {
    const r = fixture(x, arm)
    rows.push(r)
    console.log(x, arm, r.command, r.released, r.sperm, +r.seal.toFixed(3), r.after)
  }
}
const data = { columns: 'time seal Crz ssft request release clasp GABA motor gap count'.split(' '), dt, rows }
const s = JSON.stringify(data) + '\n'
if (process.argv.includes('--check')) assert.ok(s === (await readFile(path, 'utf8')))
else await writeFile(path, s)
