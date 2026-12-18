// Paired tests after real contact in the freely moving simulation.
// Extend every previously inverted case to at least 12 seconds. No initial
// inversion and no force or stimulus beyond the existing environment.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { loadRuntime } from './node.mjs'
import { trial } from './study.mjs'

const root = new URL('../../results/world/', import.meta.url)
const dest = new URL('impacts.json', root)
const read = async (p) => JSON.parse(await readFile(p))
const archive = [
  ...(await read(new URL('baseline/twitch.json', root))),
  ...(await read(new URL('baseline/trials.json', root))),
]
const updated = [...(await read(new URL('twitch.json', root))), ...(await read(new URL('trials.json', root)))]
const id = (r) => (r.tdt ? 'tdt' : 'graded') + '-' + r.trial
const comparison = new Map(updated.map((r) => [id(r), r]))
assert.equal(archive.length, comparison.size)
const inverted = (r) => r.animals.some((a) => a.invertedTicks)
const cases = archive
  .filter((r) => inverted(r) || inverted(comparison.get(id(r))) || r.trial === 'scene-4')
  .map((r) => {
    const {
      animals,
      counts,
      poseDigest,
      environment,
      airDensity,
      viscosity,
      walls,
      remaining,
      substeps,
      stimulus,
      ...spec
    } = r
    return { spec, source: id(r), kind: r.trial === 'scene-4' ? 'control' : 'retest', prefix: poseDigest }
  })
for (const seed of [17351, 208987]) {
  assert.ok(!archive.some((x) => x.seed === seed))
  for (const env of [{ temperature: 21 }, { windX: 300 }]) {
    const spec = { scene: 15, seed, tdt: true, steps: 1200, env }
    const source = (env.temperature ? 'cold-' : 'wind-') + seed
    cases.push({ spec, source, kind: 'probe' })
  }
}
const pairs = cases.flatMap((c) => [false, true, 'feedback'].map((grip) => ({ ...c, grip })))
function logState() {
  return {
    firstPressure: null,
    firstInversion: null,
    lastInversion: null,
    firstFirm: null,
    invertedAtBoundary: 0,
    invertedOnSupport: 0,
    invertedFree: 0,
    mediateTicks: 0,
    unpressuredUpsideDown: 0,
    stable: null,
    stableSupport: null,
    positive: 0,
    upright: 0,
    maxGrip: 0,
    before: createHash('sha256'),
  }
}
function inspect(a, k, s) {
  const p = a.physical
  if (!s.firstPressure) s.before.update(Float32Array.from(p.pose))
  const dorsal = Math.max(...p.dorsal)
  if (dorsal > 0) s.firstPressure ??= k
  if (a.recovery.tone > 0) s.mediateTicks++
  if (a.grip) {
    const value = Math.max(...a.grip.hold)
    if (value > 0) s.firstFirm ??= k
    s.maxGrip = Math.max(s.maxGrip, value)
  }
  if (p.up < 0) {
    s.firstInversion ??= k
    s.lastInversion = k
    s.stable = s.stableSupport = null
    if (p.support) s.invertedOnSupport++
    else if (p.rim) s.invertedAtBoundary++
    else s.invertedFree++
    if (!dorsal) s.unpressuredUpsideDown++
  }
  s.positive = p.up > 0.78 ? s.positive + 1 : 0
  s.upright = p.up > 0.78 && p.support ? s.upright + 1 : 0
  if (s.lastInversion && s.positive >= 8) s.stable ??= k - 7
  if (s.lastInversion && s.upright >= 8) s.stableSupport ??= k - 7
}
function measure(runtime, c) {
  const { spec, grip, source, kind } = c
  const body = Object.assign({}, spec, { steps: Math.max(1200, spec.steps), grip })
  const state = [],
    d = createHash('sha256')
  let prefix
  const result = trial(runtime, body, (w, k) => {
    for (const [i, a] of w.flies.entries()) {
      if (k <= spec.steps) d.update(Float32Array.from(a.physical.pose))
      state[i] ??= logState()
      inspect(a, k, state[i])
    }
    if (k === spec.steps) prefix = d.digest('hex')
  })
  return {
    source,
    kind,
    grip,
    prefixSteps: spec.steps,
    prefix,
    steps: body.steps,
    seed: spec.seed,
    scene: spec.scene,
    tdt: !!spec.tdt,
    cut: spec.cut || 'intact',
    env: result.environment,
    poseDigest: result.poseDigest,
    animals: state.map(({ positive, upright, before, ...s }, i) => {
      const a = result.animals[i]
      return {
        ...s,
        maxGrip: +s.maxGrip.toFixed(6),
        preContactDigest: before.digest('hex'),
        takeoffs: a.flights.map((f) => f.start),
        inverted: a.invertedTicks,
        maxConsecutive: a.longestInversion,
        endUp: a.endUprightCos,
      }
    }),
  }
}
function check(rows) {
  assert.equal(rows.length, pairs.length)
  for (const [j, r] of rows.entries()) {
    const c = pairs[j]
    assert.equal(r.source, c.source)
    assert.equal(r.kind, c.kind)
    assert.equal(r.grip, c.grip)
    assert.equal(r.seed, c.spec.seed)
    assert.equal(r.scene, c.spec.scene)
    assert.equal(r.cut, c.spec.cut || 'intact')
    assert.equal(r.steps, Math.max(1200, c.spec.steps))
    assert.equal(r.prefixSteps, c.spec.steps)
    if (c.prefix && !c.grip) assert.equal(r.prefix, c.prefix, 'initial run should match ' + r.source)
    if (c.prefix && c.grip === 'feedback') {
      const release = comparison.get(r.source)
      assert.equal(release.grip, 'feedback')
      assert.equal(r.prefix, release.poseDigest, 'feedback run should match ' + r.source)
    }
    for (const [k, a] of r.animals.entries()) {
      assert.equal(a.inverted, a.invertedFree + a.invertedAtBoundary + a.invertedOnSupport)
      if (!a.inverted) assert.ok(!a.stable && !a.stableSupport && !a.firstInversion && !a.lastInversion)
      if (a.stableSupport)
        assert.ok(a.stable && a.stable <= a.stableSupport && a.stableSupport > a.lastInversion)
      if (a.firstFirm) assert.ok(c.grip && a.firstPressure && a.firstFirm >= a.firstPressure)
      if (!c.grip) assert.equal(a.maxGrip, 0)
      if (c.grip && k === 0 && r.animals.length === 1) {
        const before = rows[j - (c.grip === 'feedback' ? 2 : 1)].animals[k]
        assert.equal(a.firstPressure, before.firstPressure)
        assert.equal(a.preContactDigest, before.preContactDigest)
      }
    }
  }
  console.log(
    'Matched impacts:',
    rows.length,
    'runs',
    cases.length,
    'conditions, including all main-study inverted cases',
  )
}
const cache = process.env.TRIAL_DIR
if (process.argv.includes('--check')) check(await read(dest))
else if (process.argv.includes('--list')) console.log(cases.map((c) => c.source).join(' '))
else {
  const rows = []
  let runtime
  if (cache) await mkdir(cache, { recursive: true })
  for (const c of pairs) {
    const path =
      cache &&
      resolve(
        cache,
        c.source + (c.grip === 'feedback' ? '_feedback' : c.grip ? '_firm' : '_regular') + '.json',
      )
    let row
    if (path && process.argv.includes('--resume')) {
      try {
        row = await read(path)
      } catch (e) {
        if (e.code !== 'ENOENT') throw e
      }
    }
    if (!row && process.argv.includes('--collect')) throw Error('Missing impact ' + c.source + ' ' + c.grip)
    if (!row) {
      runtime ??= await loadRuntime(true)
      row = measure(runtime, c)
      if (path) await writeFile(path, JSON.stringify(row, null, 2) + '\n')
    }
    rows.push(row)
    const a = row.animals[0]
    console.log(row.source, row.grip, a.inverted, 'inverted, settled at', a.stableSupport, 'end', a.endUp)
  }
  check(rows)
  await writeFile(dest, JSON.stringify(rows, null, 2) + '\n')
}
