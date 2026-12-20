// Re-execute the end of a day in a fresh Node/V8 process. Compare the
// actual stream of state variables (every step) and the full terminal tree.
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { Habitat } from './world.mjs'
import { freeze, resume, revision } from './checkpoint.mjs'
import { advance, culture, summary, environment, H } from './daily.mjs'
function replay(w, until) {
  const hash = createHash('sha256')
  const before = w.steps
  let moving = 0,
    movingSeconds = 0,
    memoryChanges = 0
  const q = new Float64Array(36)
  const buf = Buffer.from(q.buffer)
  while (w.ms < until && w.flies.some((a) => a.alive)) {
    const step = w.stepUntil(environment(w, until))
    for (const a of w.flies) {
      const b = a.brain,
        h = a.h,
        m = a.mech,
        d = a.digest,
        f = a.thermal.fluid
      q.set([
        w.ms,
        w.seed,
        a.x,
        a.y,
        a.z,
        a.yaw,
        a.speed,
        a.turn,
        a.body.stroke,
        m.tdt.voltage[0],
        a.proboscis,
        a.intake,
        b.pn,
        b.mn,
        b.turnL,
        b.turnR,
        b.wings.tonic,
        b.environment.flight.evidence,
        b.compass.epg[0],
        b.compass.goal[0],
        a.odorHistory.baseline,
        h.akh,
        h.insulin,
        h.tyramine,
        a.sleep.phase,
        a.sleep.wake,
        a.thermal.thorax,
        a.e,
        a.thermal.water,
        d.volume,
        d.crop,
        f.gut,
        f.swallowed,
        a.vital.capacity,
        a.memory?.value ?? 0,
        a.memory?.changed ?? 0,
      ])
      if (!q.every(Number.isFinite))
        throw Error('nonfinite stream @ ' + w.ms + ' field ' + q.findIndex((x) => !Number.isFinite(x)))
      if (a.speed > 0.5) {
        moving++
        movingSeconds += step * 0.001
      }
      memoryChanges = Math.max(memoryChanges, a.memory?.changed ?? 0)
      hash.update(buf)
    }
  }
  return {
    steps: w.steps - before,
    elapsedMs: w.ms,
    digest: hash.digest('hex'),
    moving,
    movingSeconds,
    memoryChanges,
  }
}
const read = async (p) => JSON.parse(await readFile(p))
const script = fileURLToPath(import.meta.url),
  start = performance.now()
const usage = () => ({
  seconds: (performance.now() - start) * 0.001,
  peakKiB: process.resourceUsage().maxRSS,
})
if (process.argv[2] === '--child') {
  const cfg = await read(process.argv[3]),
    buf = await readFile(process.argv[4])
  const w = resume(buf, cfg)
  const stream = replay(w, +process.argv[5])
  await writeFile(process.argv[6], freeze(w))
  console.log(JSON.stringify({ replay: stream, usage: usage() }))
} else {
  const quick = process.argv.includes('--quick')
  const full = process.argv.includes('--active') || quick
  const cfg = culture(full ? 82431 : 34139)
  if (full) {
    cfg.memory = cfg.history = cfg.spatial = true
    cfg.events.push({ at: 24 * H, type: 'vibration', duration: 4 })
    cfg.events.sort((a, b) => a.at - b.at)
  }
  if (quick) {
    cfg.food[0].x = -10
    cfg.food[0].y = 0
    cfg.flies[0].energy = 0.32
    cfg.flies[0].water = 0.94
  }
  const w = new Habitat(cfg),
    trace = []
  const steps = quick ? 1 : 24
  for (let i = 1; i <= steps; i++) {
    advance(w, quick ? 0.83 : Math.min(i, 23.5) * H, (x) => trace.push(x))
    if (!quick) console.log(i, w.t, w.flies[0].e, w.flies[0].stats.waterNL, w.maxError)
  }
  const cutMs = w.ms
  const buf = freeze(w)
  const invalid = Buffer.from(buf)
  invalid[0] ^= 1
  assert.throws(() => resume(invalid, cfg), /损坏/)
  assert.throws(() => resume(buf, { ...cfg, seed: 103 }), /不匹配/)
  const dir = await mkdtemp(join(tmpdir(), 'cyber-day-'))
  try {
    const p = join(dir, 'cfg.json'),
      file = join(dir, 'saved.gz')
    await writeFile(p, JSON.stringify(cfg))
    await writeFile(file, buf)
    const until = quick ? 3500 : 24.25 * H * 1000
    const check = replay(w, until)
    const own = usage()
    const terminal = join(dir, 'final.gz')
    const twin = JSON.parse(
      execFileSync(process.execPath, [script, '--child', p, file, String(until), terminal], {
        encoding: 'utf8',
      }),
    )
    console.log(check, twin)
    assert.deepEqual(check, twin.replay)
    // V8 can encode the same number with different wire tags. Compare
    // prototypes, buffers, typed arrays and IEEE values after decoding.
    const restored = resume(await readFile(terminal), cfg)
    assert.deepEqual(w, restored)
    twin.fullStateMatched = true
    if (full && !quick) assert.ok(check.moving > 0)
    assert.ok(check.steps > 50 && w.ms === until)
    if (!quick)
      await writeFile(
        new URL('../results/habitat/' + (full ? 'restart-active' : 'restart') + '.json', import.meta.url),
        JSON.stringify({
          cfg,
          revision,
          node: process.version,
          cutMs,
          bytes: buf.length,
          continuous: { replay: check, usage: own },
          resumed: twin,
          state: summary(w),
          trace,
        }) + '\n',
      )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
