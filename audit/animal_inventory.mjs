// Read only named scalar observations from a trusted local checkpoint.
// Does not load the graphs, advance the clock or run any action decoder.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Deserializer } from 'node:v8'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { join, basename } from 'node:path'
const sha = (b) => createHash('sha256').update(b).digest('hex')
function inventory(path) {
  const info = JSON.parse(readFileSync(join(path, 'state.json')))
  assert.equal(info.format, 'cand-ckpt-v2')
  assert.equal(info.name, info.ms + '.v8.gz')
  const file = readFileSync(join(path, info.name)),
    raw = gunzipSync(file.subarray(64))
  assert.equal(sha(raw), file.subarray(0, 64).toString())
  const reader = new Deserializer(raw)
  reader.readHeader()
  const { payload, tag } = reader.readValue()
  assert.equal(info.tag, tag)
  function see(x) {
    if (x?.ref == null) return x
    const row = payload.items[x.ref]
    if (row.kind === 'arr') return row.items
    if (row.kind === 'ta') return row.view
    assert.equal(row.kind, 'obj')
    return Object.fromEntries(row.fields)
  }
  const world = see(see(payload.root).w),
    fly = see(see(world.flies)[0])
  assert.equal(world.ms, info.ms)
  const therm = see(fly.thermal),
    fluid = see(therm.fluid),
    digest = see(fly.digest),
    s = see(fly.stats)
  const motor = see(see(fly.mech).tdt)
  const result = {
    room: basename(path),
    head: info.gitHead,
    checkpoint: sha(file),
    ms: info.ms,
    foodNL: s.foodNL,
    waterNL: s.waterNL,
    water: therm.water,
    energy: fly.e,
    cropNL: digest.crop * 150,
    stored: digest.stored,
    swallowedWaterNL: fluid.swallowed,
    gutWaterNL: fluid.gut,
    absorbedNL: fluid.absorbed,
    overflowNL: fluid.overflow,
    evaporatedNL: fluid.evaporated,
    leftPulses: see(motor.spikes)[0],
    rightPulses: see(motor.spikes)[1],
    flights: s.flights,
  }
  const cavity = see(digest.cavity)
  const t = see(cavity?.tract)
  if (t) {
    const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, x + ' differs from ' + y)
    close(t.takenNL, t.enteredNL + t.directNL + digest.volume * 150)
    close(t.takenWaterNL, digest.waterNL + fluid.swallowed)
    close(t.enteredNL, t.cropNL + t.emptiedNL)
    close(t.cropWaterNL + t.passedWaterNL, fluid.swallowed)
    close(t.takenNMol, t.oralNMol + t.cropNMol + t.intestineNMol + t.absorbedNMol)
    close(t.passedWaterNL + t.cropWaterNL, fluid.gut + fluid.absorbed)
    close(t.cropNL, result.cropNL)
    assert.ok(t.cropWaterNL <= fluid.gut + 1e-7 && t.cropWaterNL <= t.cropNL + 1e-7)
    assert.ok(t.cropEnergy <= digest.stored + 1e-7 && t.maxError < 1e-5)
    Object.assign(result, {
      drawnNL: t.takenNL,
      retainedInMouthNL: digest.volume * 150,
      enteredCropNL: t.enteredNL,
      directToMidgutNL: t.directNL,
      leftCropNL: t.emptiedNL,
      heldWaterNL: t.cropWaterNL,
      intestinalWaterNL: fluid.gut - t.cropWaterNL,
      swallowedSucroseNMol: t.ingestedNMol,
      cropSucroseNMol: t.cropNMol,
      intestinalSucroseNMol: t.intestineNMol,
      absorbedSucroseNMol: t.absorbedNMol,
      peakStorageNL: t.peakNL,
      hydraulicLimits: cavity.limitedSteps,
      maxCompartmentError: t.maxError,
    })
  }
  for (const [k, x] of Object.entries(result)) {
    if (!['room', 'head', 'checkpoint'].includes(k)) assert.ok(Number.isFinite(x), k)
  }
  return result
}
const paths = process.argv.slice(2)
assert.ok(paths.length)
console.log(JSON.stringify(paths.map(inventory), null, 2))
