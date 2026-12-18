// Cross-check the full-precision time series with the independently run
// trial and the browser's compressed replay. A future body model revision
// must refresh all three together.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { finePoses } from '../subframes.mjs'
const get = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8')
const start = 'window.stored='
let matched, sharedMeal, removedMeal
for (const [page, key, series, tdt, filename] of [
  ['flight', 'scene-4', 'graded', false, 'free-flight.bin'],
  ['flight', 'scene-4', 'tdt', true, 'tdt-flight.bin'],
  ['meal', 'one-sip', 'sip', true, 'one-sip.bin'],
  ['meal', 'small-drop', 'drop', true, 'small-drop.bin'],
  ['meal', 'withdraw', 'withdraw', true, 'withdraw.bin'],
  ['meal', 'return', 'return', true, 'return.bin'],
  ['late', 'continuous', 'continuous', true, 'continuous.bin'],
]) {
  const html = await get('docs/' + page + '.html')
  const index = html.indexOf(start)
  assert.ok(index >= 0)
  const dataSets = JSON.parse(html.slice(index + start.length, html.indexOf('</script>', index))).series
  const text = await get('results/world/' + key + (tdt ? '-tdt' : '') + '.csv')
  const withdraw = series === 'withdraw' || series === 'return'
  const late = page === 'late'
  const folder =
    withdraw || late ? process.env.FOOD_TRIAL_DIR : tdt ? process.env.TDT_TRIAL_DIR : process.env.TRIAL_DIR
  const [heading, ...samples] = text.trim().split('\n')
  const columns = heading.split(','),
    off = columns.indexOf('q0')
  const Q = columns.length - off
  const records = JSON.parse(
    folder
      ? await readFile(folder + '/' + key + '.json', 'utf8')
      : await get(
          withdraw || late
            ? 'results/world/food-access.json'
            : tdt
              ? 'results/world/twitch.json'
              : 'results/world/trials.json',
        ),
  )
  const test = Array.isArray(records) ? records.find((r) => (r.trial ?? r.name) === key) : records
  assert.equal(test.seed, 495)
  assert.equal(samples.length, test.steps)
  assert.equal(Q, 109)
  assert.equal(Boolean(test.tdt), tdt)
  const data = dataSets[series]
  assert.equal(data.file, filename)
  assert.equal(data.ticks, samples.length)
  assert.equal(data.portion, test.portion ?? null)
  const payload = gunzipSync(Buffer.from(data.poses, 'base64'))
  const expected = new Float32Array(payload.buffer, payload.byteOffset, payload.byteLength / 4)
  assert.equal(data.width, columns.length)
  assert.equal(expected.length, data.width * samples.length)
  const fineFile = await readFile(new URL('../../docs/recordings/' + data.file, import.meta.url))
  assert.equal(createHash('sha256').update(fineFile).digest('hex'), data.digest)
  assert.equal(data.subframes, 20)
  assert.deepEqual(data.bouts, test.animals[0].flights)
  const highSpeed = finePoses(gunzipSync(fineFile), Q, samples.length * data.subframes)
  if (page === 'meal' || late) {
    const a = test.animals[0]
    const prefixHash = (ticks) =>
      createHash('sha256')
        .update(highSpeed.subarray(0, ticks * Q * data.subframes))
        .digest('hex')
    assert.deepEqual(test.stimulus, [])
    assert.equal(a.invertedTicks, 0)
    if (late) {
      const k = sharedMeal.samples.length
      assert.equal(samples.length, 7500)
      assert.deepEqual(columns, sharedMeal.columns)
      for (let i = 0; i < k; i++) assert.equal(samples[i], sharedMeal.samples[i])
      assert.equal(prefixHash(k), sharedMeal.prefixHash(k))
      assert.ok(a.foodDepleted > k && a.lastIngestion >= a.foodDepleted)
      assert.ok(a.flights.some((f) => f.start > a.lastIngestion))
      assert.equal(a.intake, test.portion)
      console.log('Extended replay agrees with short experiment for all', k * data.subframes, 'subframes')
    } else if (series === 'sip') {
      assert.ok(a.foodDepleted < a.firstIngestion)
      assert.ok(a.flights.filter((f) => f.start > a.lastIngestion).length >= 2)
      const k = a.foodDepleted
      matched = { k, before: prefixHash(k), after: prefixHash(k + 1) }
    } else if (withdraw) {
      const [k, restore] = test.move
      assert.deepEqual(data.move, test.move)
      if (restore) {
        assert.equal(series, 'return')
        assert.ok(a.foodDepleted > restore && a.lastIngestion >= a.foodDepleted)
        assert.equal(test.held, 0)
        assert.equal(a.intake, test.portion)
        assert.equal(prefixHash(restore), removedMeal.prefixHash(restore))
        assert.notEqual(prefixHash(samples.length), removedMeal.prefixHash(samples.length))
        for (let j = 0; j < restore - 1; j++) assert.equal(samples[j], removedMeal.samples[j])
        console.log('Matching through reintroduction at', restore * data.subframes, 'subframes')
      } else {
        assert.equal(series, 'withdraw')
        removedMeal = { prefixHash, samples }
        assert.equal(a.foodDepleted, null)
        assert.ok(k > a.lastIngestion && a.flights.some((f) => f.start > k))
        assert.equal(a.intake, sharedMeal.intake)
      }
      assert.ok(Math.abs(test.held - Number(samples.at(-1).split(',')[columns.indexOf('setAside')])) < 5.1e-7)
      assert.equal(prefixHash(k), sharedMeal.prefixHash(k))
      assert.notEqual(prefixHash(k + 10), sharedMeal.prefixHash(k + 10))
      for (let i = 0; i < k; i++) {
        const b = samples[i].split(',')
        const original = sharedMeal.samples[i].split(',')
        for (const [col, field] of sharedMeal.columns.entries()) {
          if (i + 1 === k && field === 'remaining') continue
          assert.equal(b[columns.indexOf(field)], original[col], field + ' at ' + (i + 1))
        }
      }
      console.log(
        'Equal intake before withdrawal and identical poses through',
        k * data.subframes,
        'subframes',
      )
    } else {
      sharedMeal = { intake: a.intake, prefixHash, samples, columns }
      assert.equal(a.foodDepleted, null)
      assert.ok(a.intake > 0 && !a.flights.some((f) => f.start > a.lastIngestion))
      assert.equal(prefixHash(matched.k), matched.before)
      assert.notEqual(prefixHash(matched.k + 1), matched.after)
      console.log(
        'Paired runs have identical 109-coordinate histories through',
        matched.k * data.subframes,
        'subframes',
      )
    }
  }
  const digest = createHash('sha256')
  let spikes = 0,
    outputs = 0,
    count = 0,
    air = 0
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i].split(',').map(Number)
    assert.ok(s.every(Number.isFinite))
    assert.equal(s[0], i + 1)
    const row = Float32Array.from(s)
    assert.deepEqual(row, expected.subarray(i * data.width, (i + 1) * data.width))
    const last = (i + 1) * data.subframes * Q
    assert.deepEqual(row.subarray(off), highSpeed.subarray(last - Q, last))
    digest.update(row.subarray(off))
    spikes += s[columns.indexOf('spikes')]
    outputs += s[columns.indexOf('motorSpikes')]
    if (page === 'meal' || late) {
      const at = (name) => s[columns.indexOf(name)]
      const outside = withdraw ? at('setAside') : 0
      if (withdraw) {
        const away = i + 1 >= test.move[0] && (!test.move[1] || i + 1 < test.move[1])
        assert.equal(outside > 0, away)
        if (away) assert.equal(at('remaining'), 0)
      }
      assert.ok(
        Math.abs(outside + at('remaining') + at('oralVolume') + at('foodIntake') - test.portion) < 0.000003,
      )
      if (at('aperture') > 0.05) assert.ok(i + 1 >= test.animals[0].firstLipContact)
      if (i === samples.length - 1) {
        assert.equal(at('swallows'), test.animals[0].gulps)
        assert.equal(at('foodIntake'), test.animals[0].intake)
      }
    }
    const bouts = s[columns.indexOf('confirmedBouts')]
    if (bouts > count) {
      assert.equal(++count, bouts)
      assert.equal(test.animals[0].flights[count - 1].confirmed, i + 1)
    }
    air += s[columns.indexOf('airborne')]
  }
  assert.equal(digest.digest('hex'), test.poseDigest)
  assert.equal(spikes, test.animals[0].cns.spikes)
  assert.equal(outputs, test.animals[0].cns.motor)
  assert.equal(count, test.animals[0].takeoffs)
  assert.ok(air <= test.animals[0].airTicks)
  console.log(
    highSpeed.length / Q,
    'half-ms poses,',
    samples.length,
    'aligned neural frames,',
    count,
    'takeoffs,',
    spikes,
    'spikes',
  )
}

// The browser can diverge from Node after very small differences in
// contact integration. Check the stored browser runs against one another.
const probe = JSON.parse(await get('results/world/browser-checks.json'))
const {
  blankWorker: worker,
  interfaceExports: [reset, ingest, depart],
} = probe
const chromium = (await get('results/world/chromium-tdt.csv'))
  .trim()
  .split('\n')
  .slice(1)
  .map((r) => r.split(','))
assert.equal(chromium.length, worker.ticks + 1)
for (const [i, row] of chromium.entries()) {
  assert.equal(+row[0], i)
  assert.ok(row.slice(0, -1).every((x) => Number.isFinite(Number(x))))
  assert.match(row.at(-1), /^[a-f0-9]{64}$/)
  assert.ok(+row[7] <= +row[6])
}
assert.equal(
  chromium.reduce((s, row) => s + Number(row[6]), 0),
  worker.spikes,
)
assert.equal(chromium.filter((row) => Number(row[4]) < 0).length, worker.invertedTicks)
assert.equal(+chromium.at(-1)[5], worker.starts.length)
assert.ok(worker.starts.length >= 2)
assert.equal(chromium[reset.tick].at(-1), reset.poseSHA256)
assert.equal(+chromium[reset.tick][6], reset.cns.fired)
assert.equal(+chromium[reset.tick][7], reset.cns.motor)
assert.deepEqual(reset.takeoffTicks, worker.starts.slice(0, reset.takeoffTicks.length))
assert.equal(ingest.initialPortion, depart.initialPortion)
assert.equal(ingest.sips, 1)
assert.equal(depart.sips, ingest.sips)
assert.equal(ingest.foodIntake, ingest.initialPortion)
assert.deepEqual(ingest.remaining, [0])
assert.ok(
  depart.takeoffTicks.length > ingest.takeoffTicks.length && depart.takeoffTicks.at(-1) > ingest.lastSwallow,
)
console.log('Independent Chromium playback and post-ingestion export checks passed')
