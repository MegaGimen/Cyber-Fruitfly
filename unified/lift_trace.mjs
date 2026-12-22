// Read the candidate interneurons, jump effectors and physical force in
// the same unmodified open room as living_assay. Units are ms, mm, µN.
import { Community } from './world.mjs'
import { setup } from './scenes.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const file = new URL('../results/unified/contact/lift.json', import.meta.url)
const weight = 0.98462147 * 9.81
const round = (x) => +x.toFixed(8)
const check = process.argv.includes('--check')
function run(seed, fed) {
  const cfg = setup('open')
  if (fed) cfg.flies[0].energy = setup('orchard').flies[0].energy
  const w = new Community({ ...cfg, seed })
  const m = w.flies[0],
    t = m.thorax,
    b = m.brain,
    x = b.environment.flight
  const peaks = {},
    points = [],
    first = {},
    occupied = {},
    longest = {},
    current = {}
  let peak = null,
    peakGround = null
  function row() {
    return {
      ms: w.ms,
      energy: round(m.e),
      hunger: round(b.hunger),
      akhr: round(b.akhr),
      salience: round(b.environment.salience),
      evidence: round(x.evidence),
      oa: round(x.oa),
      candidateDN: round(x.driveMean),
      raise: round(x.wingSignal),
      jumpDrive: round(x.legSignal),
      tonic: round(b.wings.tonic),
      pulses: t.pulses,
      stroke: round(m.body.stroke),
      z: round(m.z),
      vz: round(m.vz),
      contact: m.physical.support,
      force: round(m.mech.wingForce),
      tdt: m.mech.tdt.spikes[0] + m.mech.tdt.spikes[1],
    }
  }
  let prior
  while (w.ms < 60000) {
    let support = m.physical.support
    w.step()
    assert.ok(w.maxError < 1e-5)
    const q = row()
    for (const [k, v] of Object.entries(q)) {
      assert.ok(Number.isFinite(v), k)
      peaks[k] = Math.max(peaks[k] ?? -Infinity, v)
    }
    if (!peak || peak.force < q.force) peak = q
    if (support && (!peakGround || peakGround.force < q.force)) peakGround = q
    for (const [k, on] of Object.entries({
      power: q.pulses > 0,
      tdt: q.tdt > (prior?.tdt ?? 0),
      aboveWeight: q.force > weight,
      unloaded: !q.contact,
      stroke: q.stroke > 0.25,
      wingRaise: q.raise > 0.1,
      initiation: q.candidateDN > 0.17,
    })) {
      if (on) first[k] ??= w.ms
      occupied[k] = (occupied[k] ?? 0) + 10 * +on
      current[k] = on ? (current[k] ?? 0) + 10 : 0
      longest[k] = Math.max(longest[k] ?? 0, current[k])
    }
    if (w.ms % 1000 === 0 || (!prior?.tdt && q.tdt) || first.aboveWeight === w.ms || first.power === w.ms)
      points.push(q)
    prior = q
  }
  return {
    id: fed ? 'openFed' : 'open',
    seed,
    flights: t.air.total,
    landings: t.landed,
    repeat: t.repeat,
    weight,
    peaks,
    first,
    peak,
    peakGround,
    occupied,
    longest,
    points,
  }
}
const result = check ? JSON.parse(readFileSync(file)) : []
for (const seed of [4119, 105821, 271723, 891211])
  for (const fed of [false, true]) {
    const index = [4119, 105821, 271723, 891211].indexOf(seed) * 2 + +fed
    if (!check) result.push(run(seed, fed))
    else if (seed === 4119) assert.deepEqual(run(seed, fed), result[index])
    const r = result[index]
    assert.ok(r.seed === seed && r.id === (fed ? 'openFed' : 'open'))
    console.log(
      seed,
      r.id,
      r.flights,
      r.landings,
      r.repeat,
      r.peaks.tdt,
      r.first.power,
      r.peaks.force,
      r.longest.aboveWeight,
      r.longest.power,
      r.peaks.z,
    )
  }
if (!check) writeFileSync(file, JSON.stringify(result) + '\n')
