// Founder encounter and sensory controls. A high firing rate, abdominal curl
// or sound alone cannot establish simultaneous physical engagement.
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { monitor } from './social_current.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { writeFileSync, renameSync, readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
const arg = (k, v) => (args.includes(k) ? args[args.indexOf(k) + 1] : v)
const out = arg('--out'),
  mode = arg('--mode', 'founder')
assert.ok(out && ['founder', 'context', 'extended'].includes(mode))
const repo = resolve(arg('--source', fileURLToPath(new URL('../', import.meta.url))))
const load = (name) => import(pathToFileURL(resolve(repo, name)))
const legacySensory = args.includes('--legacy-network') || !existsSync(resolve(repo, 'thirst_circuit/peer_cord.mjs'))
if (legacySensory) await load('unified/native_node.mjs')
const { prepare } = await load('integrated/room_catalog.mjs')
const { CandidateRoom } = await load('thirst_circuit/candidate.mjs')
const net = JSON.parse(readFileSync(resolve(repo, 'thirst_circuit/court_inputs.json')))
const { mean, clip } = await load('motor/connect.mjs')
const git = (...cmd) => execFileSync('git', ['-C', repo, ...cmd], { encoding: 'utf8' }).trim()
if (args.includes('--source')) assert.ok(!existsSync(out), 'Use a fresh report path')
const names =
  'ms separation axis offset alignment height gap foreContact priorContact pC1 pc16a pc16b PIP AN motorCurrent vm spikes rate arm jaw abdomen forceL forceR lick curl clasp supportMale supportFemale emitted received vpoEN vpoDN opening locked transfer food water'.split(
    ' ',
  )
const report = {
  gitHead: git('rev-parse', 'HEAD'),
  legacySensory,
  harness: createHash('sha256').update(readFileSync(new URL(import.meta.url)))
    .update(readFileSync(new URL('./social_current.mjs', import.meta.url))).digest('hex'),
  gitDirty: !!git('status', '--porcelain', '--', 'audit', 'unified', 'thirst_circuit', 'reproduction'),
  mode,
  scope:
    'Unforced bodies. Time in ms, lengths in mm. No encounter labels, motion, audio or current pulses supplied. Closure limits refer to the original mechanical model. Blocked inputs have no special trajectory.',
  columns: names,
  arms: {},
  complete: false,
}
function save() {
  writeFileSync(out + '.new', JSON.stringify(report, null, 2) + '\n')
  renameSync(out + '.new', out)
}
const p16 = ['pC1_16a', 'pC1_16b'].map((t) => net.groups.pc.flatMap((v, j) => (net.cells[v][1] === t ? [j] : [])))
const hash = () => createHash('sha256')
function run(key, { scene = 'orchard', ticks = 250, cut = {} }) {
  const cfg = prepare(scene)
  const w = new CandidateRoom(cfg, { cut, legacySensory }),
    m = w.flies.find((a) => a.sex === 'M'),
    f = w.flies.find((a) => a.sex === 'F')
  const { seal, comb } = w.links.find((link) => link.male === m && link.female === f) ?? {}
  const b = m.brain,
    e = m.reproductive.engagement,
    z = e.terminal,
    c = m.thirstCandidate.court,
    extra = c.convergence
  if (f) assert.ok(!f.reproductive.tract.stored && !f.reproductive.tract.spermReceived)
  const s = f?.brain.banc
  const res = {
    scene,
    ticks,
    cut,
    first: {},
    peak: {},
    atPeak: {},
    minimum: {},
    samples: [],
    activeCells: 0,
    interneuronsWithSpikes: 0,
    events: {},
    contactMS: 0,
    seatedMS: 0,
    gripReadyMS: 0,
    openMS: 0,
    bothReadyMS: 0,
    physicallyReadyMS: 0,
    lockedMS: 0,
    spikes: [0, 0],
    perSensor: {},
    maxConservedError: 0,
  }
  const receptor = hash(),
    firing = hash(),
    muscles = hash(),
    geometry = hash()
  const event = (k, t, values) => {
    res.events[k] ??= { ms: t, row: values }
  }
  const watch = c.front ? monitor(repo, w, m, f, res) : null
  let previous = 0
  for (let j = 0; j < ticks; j++) {
    watch?.before()
    w.step()
    watch?.after()
    const gap = f ? Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z) : 0
    const pulses = z.events[0] + z.events[1]
    const row = [
      w.ms,
      gap,
      seal?.close ?? 0,
      seal?.lateral ?? 0,
      seal?.align ?? 0,
      seal?.height ?? 0,
      seal?.separation ?? 0,
      comb?.grasp ?? 0,
      m.stimulus.touch,
      b.P1,
      ...p16.map((g) => mean(g.map((j) => c.pc[j]))),
      b.pip,
      mean(e.an),
      mean(z.asp),
      mean(z.spiking.vm),
      pulses,
      mean(z.firing),
      mean(z.weighted.arm),
      mean(z.weighted.jaw),
      mean(z.weighted.abd),
      ...z.foreForce,
      e.lick,
      e.curl,
      seal?.clasp ?? 0,
      m.physical.support,
      f?.physical.support ?? 0,
      m.muscle.song,
      f?.thirstCandidate.hearing.power ?? 0,
      s ? mean(s.vpoEN) : 0,
      s ? mean(s.vpo) : 0,
      f?.reproductive.valve.open ?? 0,
      seal?.engaged ?? 0,
      f?.reproductive.tract.spermReceived ?? 0,
      m.stats.foodNL,
      m.stats.waterNL,
    ]
    assert.ok(m.alive && (!f || f.alive) && row.every(Number.isFinite) && row.length === names.length)
    assert.equal(extra.steps, j + 1)
    res.maxConservedError = Math.max(res.maxConservedError, w.maxError)
    for (let i = 0; i < 2; i++) res.spikes[i] += z.events[i]
    const compact = row.map((x) => +x.toFixed(7))
    for (let i = 1; i < row.length; i++) {
      const k = names[i],
        x = row[i]
      if (x > 1e-6) res.first[k] ??= w.ms
      if (x > (res.peak[k] ?? -Infinity)) {
        res.peak[k] = x
        res.atPeak[k] = w.ms
      }
      res.minimum[k] = Math.min(x, res.minimum[k] ?? Infinity)
    }
    if (pulses) event('firstSpike', w.ms, compact)
    if (seal) {
      if (m.stimulus.touch > 0) res.contactMS += 10
      if (comb.grasp > 0) event('comb', w.ms, compact)
      const close =
        seal.separation < 0.56 - 0.24 * 0.15 &&
        seal.align > 0.58 + 0.27 * 0.45 &&
        seal.close > 0.85 + 0.63 * 0.6 &&
        clip((2.46 - gap) / 0.49) * clip(1 - Math.abs(seal.height) / 0.42) > 0.35 &&
        seal.shear < 0.25 &&
        m.physical.support &&
        f.physical.support
      if (close) res.seatedMS += 10
      const grip = seal.clasp > 0.56,
        open = f.reproductive.valve.open > 0.46
      if (grip) {
        res.gripReadyMS += 10
        event('grip', w.ms, compact)
      }
      if (open) {
        res.openMS += 10
        event('opening', w.ms, compact)
      }
      if (open && grip) res.bothReadyMS += 10
      if (open && grip && close) res.physicallyReadyMS += 10
      if (seal.engaged) {
        res.lockedMS += 10
        event('lock', w.ms, compact)
      }
    }
    if (j % 10 === 0 || j === ticks - 1 || (!previous && pulses)) res.samples.push(compact)
    previous = pulses
    receptor.update(JSON.stringify([m.stimulus.touch, c.va, c.tarsal]))
    firing.update(JSON.stringify([z.events, z.weighted, z.firing]))
    muscles.update(JSON.stringify([e.curl, z.foreForce, b.mouth.hinge, m.muscle.song]))
    geometry.update(
      JSON.stringify([
        m.x,
        m.y,
        m.z,
        m.yaw,
        f?.x,
        f?.y,
        f?.z,
        f?.yaw,
        seal?.clasp,
        seal?.separation,
        seal?.engaged,
      ]),
    )
  }
  watch?.finish()
  res.interneuronsWithSpikes = extra.spikes.total.reduce((s, m) => s + +(m > 0), 0)
  res.activeCells = extra.membrane.reduce((s, m) => s + +(m > 0), 0)
  res.digest = {
    receptor: receptor.digest('hex'),
    firing: firing.digest('hex'),
    muscles: muscles.digest('hex'),
    geometry: geometry.digest('hex'),
  }
  console.log(
    key,
    res.spikes.join('/'),
    res.peak.rate.toFixed(3),
    res.peak.curl.toFixed(3),
    res.peak.opening.toFixed(3),
    res.gripReadyMS,
    res.lockedMS,
    res.digest.muscles.slice(0, 10),
  )
  return res
}
const arms =
  mode === 'founder'
    ? {
        intact: {},
        quiet: { scene: 'openFed', ticks: 150 },
        noASP: { cut: { aSP22: true } },
        bodyIds: { cut: { bodyIds: net.groups.engage.map((i) => net.cells[i][0]) } },
        noRelay: { cut: { courtRelays: true } },
        noAN: { cut: { songAN: true } },
        noPC16: { cut: { pc16: true } },
        grade: { cut: { gradedASP: true, gradedIntermediates: true } },
        restore: {},
      }
    : mode === 'context'
      ? {
          orchard: {},
          plain: { scene: 'court' },
          male: { scene: 'rivals' },
          isolate: { scene: 'hungrySolo' },
          alone: { scene: 'openFed' },
          contact: { scene: 'contactA' },
          noVision: { cut: { blind: true } },
          noTaste: { cut: { ppk23: true } },
          noSmell: { cut: { smell: true } },
          noPC: { cut: { P1: true } },
        }
      : { long: { ticks: Number(arg('--ticks', '1500')), scene: arg('--scene', 'orchard'),
          cut: Object.fromEntries(arg('--cuts', '').split(',').filter(Boolean).map(k => [k, true])) } }
for (const [k, cfg] of Object.entries(arms)) {
  report.arms[k] = run(k, cfg)
  save()
  globalThis.gc?.()
}
const a = report.arms,
  rows = Object.values(a)
report.checks = { finite: rows.every((r) => r.maxConservedError < 1e-5) }
if (mode === 'founder') {
  const y = a.intact
  Object.assign(report.checks, {
    relay:
      y.interneuronsWithSpikes > 0 &&
      a.noRelay.interneuronsWithSpikes === 0 &&
      a.noRelay.digest.muscles !== y.digest.muscles,
    downstream: y.peak.spikes > 0 && y.peak.curl > 0 && a.noASP.peak.spikes === 0 && a.noASP.peak.curl === 0,
    identity:
      a.noASP.digest.firing === a.bodyIds.digest.firing && a.noASP.digest.muscles === a.bodyIds.digest.muscles,
    reconnect: Object.keys(y.digest).every((k) => y.digest[k] === a.restore.digest[k]),
    noSpontaneousGrip: a.quiet.peak.spikes === 0 && a.quiet.peak.curl === 0,
  })
}
report.phenotype = {
  grip: rows.some((t) => t.gripReadyMS > 0),
  opening: rows.some((t) => t.openMS > 0),
  coincident: rows.some((t) => t.bothReadyMS > 0),
  engaged: rows.some((t) => t.lockedMS > 0),
  transferred: rows.some((t) => t.peak.transfer > 0),
}
assert.equal(git('rev-parse', 'HEAD'), report.gitHead)
report.complete = true
report.allPassed = [...Object.values(report.checks), ...Object.values(report.phenotype)].every(Boolean)
save()
if (!report.allPassed) process.exitCode = 1
