// Independent initial poses. Do not touch a root coordinate after setup.
// Keep passive wing geometry even in the noRightingWing controls.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { loadRuntime, createPhysical } from './node.mjs'

const file = new URL('../../results/world/grasp.json', import.meta.url)
const cases = []
for (const [group, seed, angles] of [
  ['calibration', 381, [120, 180, 230, 143, 203]],
  ['probe', 2989, [103, 114, 126, 137, 153, 160, 171, 178, 186, 192, 207, 219, 237, 251, 263]],
  ['full', 120137, [105, 125, 147, 163, 176, 182, 197, 214, 228, 240, 257, 267]],
]) {
  for (const angle of angles)
    for (const grip of [false, true, 'feedback'])
      cases.push({ group, seed, angle, grip, cut: 'noRightingWing' })
}
for (const cut of ['intact', 'legMN'])
  for (const angle of [120, 180, 230])
    for (const grip of [false, true, 'feedback'])
      cases.push({ group: 'control', seed: 381, angle, grip, cut })
function measure(spec, engine) {
  const { seed, angle, cut, grip } = spec
  const w = createPhysical(engine, 4, seed, { tdt: true, startRoll: angle, cut, grip })
  const a = w.flies[0],
    p = a.physical
  assert.ok(Math.abs(p.up - Math.cos((Math.PI * angle) / 180)) < 1e-6)
  let first = null,
    support = 0,
    loadTicks = 0,
    claws = 0,
    wingBeats = false,
    wingPressure = 0
  let highest = 0,
    peak = -1,
    hold = 0
  try {
    for (let j = 1; j <= 145; j++) {
      w.step()
      loadTicks += +(Math.max(...p.dorsal) > 0)
      claws += +(p.pads[0] + p.pads[1] + p.pads[4] + p.pads[5] > 0)
      if (a.grip) hold = Math.max(hold, ...a.grip.hold)
      wingBeats ||= a.body.stroke > 0.14
      wingPressure = Math.max(wingPressure, a.recovery.wings)
      highest = Math.max(highest, p.thZ)
      peak = Math.max(peak, p.up)
      support = p.up > 0.78 && p.support ? support + 1 : 0
      if (support >= 8) {
        first = j - 7
        break
      }
    }
    return {
      ...spec,
      first,
      maxUp: +peak.toFixed(5),
      endUp: +p.up.toFixed(5),
      peakMm: +highest.toFixed(5),
      foreHindClawTicks: claws,
      dorsalTicks: loadTicks,
      activeWingResponse: +wingPressure.toFixed(6),
      wingBeats,
      wingContacts: p.wingHits,
      maxGrip: +hold.toFixed(6),
    }
  } finally {
    w.rig.dispose()
  }
}
function check(rows) {
  assert.equal(rows.length, cases.length)
  for (const [idx, trial] of rows.entries()) {
    for (const [k, x] of Object.entries(cases[idx])) assert.equal(trial[k], x)
    assert.ok(trial.first === null || (trial.first > 0 && trial.endUp > 0.78))
    if (!trial.grip || trial.cut === 'legMN') assert.equal(trial.maxGrip, 0)
    if (trial.cut === 'noRightingWing') assert.equal(trial.activeWingResponse, 0)
  }
  for (const group of ['calibration', 'probe', 'full', 'control'])
    for (const grip of [false, true, 'feedback']) {
      const sample = rows.filter((r) => r.grip === grip && r.group === group)
      console.log(
        group,
        grip === 'feedback' ? 'feedback' : grip ? 'firm' : 'standard',
        sample.filter((r) => r.first).length,
        'of',
        sample.length,
        'no active wing response or beating',
        sample.filter((r) => r.first && !r.wingBeats && !r.activeWingResponse).length,
      )
    }
}
const dir = process.env.TRIAL_DIR
const name = (s) =>
  resolve(
    dir,
    'grip-' +
      s.group +
      '-' +
      s.cut +
      '-' +
      s.angle +
      '-' +
      (s.grip === 'feedback' ? 'feedback' : Number(s.grip)) +
      '.json',
  )
if (process.argv.includes('--check')) check(JSON.parse(await readFile(file)))
else {
  const rows = []
  const engine = await loadRuntime(true)
  for (const spec of cases) {
    if (dir) {
      try {
        const cached = JSON.parse(await readFile(name(spec)))
        rows.push(cached)
        continue
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    const r = measure(spec, spec.group === 'full' ? engine : { ...engine, graph: null })
    console.log(spec.group, spec.angle, spec.grip, r.first, r.wingBeats, r.maxGrip)
    if (dir) await writeFile(name(spec), JSON.stringify(r, null, 2) + '\n')
    rows.push(r)
  }
  check(rows)
  await writeFile(file, JSON.stringify(rows, null, 2) + '\n')
}
