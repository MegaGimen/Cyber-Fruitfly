// Compact natural landing, rising-stage, and reflight audit on current main.
// Fixes prior no-op wingFeedback cut, stageHeightMm naming, and true acute reconnect.
// Strictly separates: liftoff -> post-flight support -> wing stop -> steady stop
// -> rebound liftoff (no prior wing stop) vs true reflight (after steady stop).
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'
import { diskLab } from '../radial/disk.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const sha = () => createHash('sha256')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const dirtyTrackedFiles = git('status', '--porcelain', '--untracked-files=no').split('\n').filter(Boolean)

const scenarios = [
  { name: 'rapid_38mm_control', view: 'rapid', height: 38, secs: 6, stageHeightMm: 0, cut: {} },
  {
    name: 'rapid_38mm_airFeedback',
    view: 'rapid',
    height: 38,
    secs: 6,
    stageHeightMm: 0,
    cut: { airFeedback: true },
    scopeNote: 'Broad wing-strain cut that zeroes wingCS and prevents takeoff; not a landing test.',
  },
  { name: 'rapid_38mm_wingCS_acute2s', view: 'rapid', height: 38, secs: 6, stageHeightMm: 0, cut: { wingCS: true }, acuteMs: 2000 },
  { name: 'rapid_38mm_noWingGABA_acute2s', view: 'rapid', height: 38, secs: 6, stageHeightMm: 0, cut: { noWingGABA: true }, acuteMs: 2000 },
  { name: 'rapid_38mm_stage19mm', view: 'rapid', height: 38, secs: 6, stageHeightMm: 19, cut: {} },
  { name: 'rapid_38mm_noMoon_stage19mm', view: 'rapid', height: 38, secs: 6, stageHeightMm: 19, cut: { moon: true } },
  { name: 'rapid_38mm_noDNp07_stage19mm', view: 'rapid', height: 38, secs: 6, stageHeightMm: 19, cut: { DNp07: true } },
  { name: 'rapid_38mm_noDNp10_stage19mm', view: 'rapid', height: 38, secs: 6, stageHeightMm: 19, cut: { DNp10: true } },
  { name: 'rapid_38mm_noIFM_acute2s', view: 'rapid', height: 38, secs: 6, stageHeightMm: 0, cut: { ifm: true }, acuteMs: 2000 },
  {
    name: 'rapid_38mm_noIFM_acute2s_reconnect3s',
    view: 'rapid',
    height: 38,
    secs: 6,
    stageHeightMm: 0,
    cut: { ifm: true },
    acuteMs: 2000,
    reconnectMs: 3000,
  },
  { name: 'stationary_38mm', view: 'stationary', height: 38, secs: 6, stageHeightMm: 0, cut: {} },
  { name: 'reverse_38mm', view: 'reverse', height: 38, secs: 6, stageHeightMm: 0, cut: {} },
]

const results = []
for (const sc of scenarios) {
  const cfg = diskLab({
    rv: 20,
    still: sc.view === 'stationary',
    reverse: sc.view === 'reverse',
  })
  cfg.limits = { x: 52, y: 32, z: sc.height }
  const w = new CandidateRoom(cfg, { cut: sc.acuteMs ? {} : sc.cut })
  if (sc.stageHeightMm > 0) attachPlatform(w, sc.stageHeightMm)
  const a = w.flies[0]
  const m = a.mech, t = a.thorax, f = a.brain.wings, p = a.body, z = a.thirstCandidate.wingPower

  const traceHash = sha()
  const prefixHash = sha()
  let maxZ = 0, maxStroke = 0, maxWingCS = 0, maxMoon = 0, maxDNp07 = 0, maxDNp10 = 0
  let maxIn17 = 0, maxWingInh = 0, maxIFM = 0, maxIII1 = 0, maxIII3 = 0
  let postAcuteMaxIFM = 0, postAcuteMaxWingCS = 0, postReconnectMaxIFM = 0
  let liftoffMs = null, supportAfterFlightMs = null, supportDurationMs = 0, msWithReaction = 0
  let wingStopAfterSupportMs = null, steadyStopMs = null
  let reboundLiftoffWithoutWingStopMs = null, trueReflightAfterSteadyStopMs = null
  let takeoffCount = 0, prevAir = false, hadAir = false, hadSupportAfterAir = false
  let minStrokeAfterSupport = null, maxPadAfterAir = 0, footContactMs = 0

  const ticks = sc.secs * 100
  for (let i = 0; i < ticks; i++) {
    if (sc.acuteMs && w.ms === sc.acuteMs) Object.assign(w.cut, sc.cut)
    if (sc.reconnectMs && w.ms === sc.reconnectMs) for (const k of Object.keys(sc.cut)) delete w.cut[k]
    w.step()
    const cs = z.wingCS
    const frame = JSON.stringify([a.x, a.y, a.z, a.yaw, p.stroke, ...cs, ...p.calcium])
    traceHash.update(frame)
    if (w.ms <= (sc.acuteMs ?? 2000)) prefixHash.update(frame)

    const air = t.air.airborne
    const grounded = !!a.physical.support
    const pads = avg(a.stimulus.pads)
    if (m.foot > 0) footContactMs += 10
    if (a.z > maxZ) maxZ = a.z
    if (p.stroke > maxStroke) maxStroke = p.stroke
    const wingCSPeak = Math.max(...cs)
    if (wingCSPeak > maxWingCS) maxWingCS = wingCSPeak
    const moon = avg(f.moon), d7 = 0.5 * (f.land[0] + f.land[1]), d10 = 0.5 * (f.land[2] + f.land[3])
    const in17 = avg(z.wingInhibition.v), wingInh = avg(z.wingInhibition.inhibition), ifm = avg(f.ifm)
    const iii1 = avg(z.hinge.rate.iii1), iii3 = avg(z.hinge.rate.iii3)
    if (moon > maxMoon) maxMoon = moon
    if (d7 > maxDNp07) maxDNp07 = d7
    if (d10 > maxDNp10) maxDNp10 = d10
    if (in17 > maxIn17) maxIn17 = in17
    if (wingInh > maxWingInh) maxWingInh = wingInh
    if (ifm > maxIFM) maxIFM = ifm
    if (iii1 > maxIII1) maxIII1 = iii1
    if (iii3 > maxIII3) maxIII3 = iii3
    if (sc.acuteMs && w.ms > sc.acuteMs && (!sc.reconnectMs || w.ms <= sc.reconnectMs)) {
      if (ifm > postAcuteMaxIFM) postAcuteMaxIFM = ifm
      if (wingCSPeak > postAcuteMaxWingCS) postAcuteMaxWingCS = wingCSPeak
    }
    if (sc.reconnectMs && w.ms > sc.reconnectMs && ifm > postReconnectMaxIFM) postReconnectMaxIFM = ifm

    if (air && !prevAir) {
      takeoffCount++
      if (liftoffMs === null) liftoffMs = w.ms
      if (hadSupportAfterAir && wingStopAfterSupportMs === null && reboundLiftoffWithoutWingStopMs === null)
        reboundLiftoffWithoutWingStopMs = w.ms
      if (steadyStopMs !== null && trueReflightAfterSteadyStopMs === null)
        trueReflightAfterSteadyStopMs = w.ms
    }
    if (air) hadAir = true
    if (hadAir && !air && grounded) {
      if (supportAfterFlightMs === null) supportAfterFlightMs = w.ms
      hadSupportAfterAir = true
      supportDurationMs += 10
      if (a.mech.stage?.impulse > 0 || m.stance?.impulse > 0) msWithReaction += 10
      if (pads > maxPadAfterAir) maxPadAfterAir = pads
      if (minStrokeAfterSupport === null || p.stroke < minStrokeAfterSupport) minStrokeAfterSupport = p.stroke
      if (wingStopAfterSupportMs === null && p.stroke < 0.01) wingStopAfterSupportMs = w.ms
      if (wingStopAfterSupportMs !== null && steadyStopMs === null && p.stroke < 0.01 && a.speed < 1.0)
        steadyStopMs = w.ms
    }
    prevAir = air
  }

  results.push({
    scenario: sc.name,
    view: sc.view,
    heightMm: sc.height,
    stageHeightMm: sc.stageHeightMm,
    cut: sc.cut,
    acuteMs: sc.acuteMs ?? null,
    reconnectMs: sc.reconnectMs ?? null,
    scopeNote: sc.scopeNote ?? null,
    tookOff: liftoffMs !== null,
    takeoffCount,
    liftoffMs,
    maxZ: r(maxZ, 3),
    maxStroke: r(maxStroke, 4),
    endStroke: r(p.stroke, 4),
    endZ: r(a.z, 3),
    supportAfterFlightMs,
    supportDurationMs,
    msWithReaction,
    wingStopAfterSupportMs,
    steadyStopMs,
    reboundLiftoffWithoutWingStopMs,
    trueReflightAfterSteadyStopMs,
    minStrokeAfterSupport: r(minStrokeAfterSupport, 4),
    maxPadAfterAir: r(maxPadAfterAir, 4),
    footContactMs,
    peaks: {
      wingCS: r(maxWingCS, 4),
      moon: r(maxMoon, 4),
      DNp07: r(maxDNp07, 4),
      DNp10: r(maxDNp10, 4),
      in17: r(maxIn17, 4),
      wingInh: r(maxWingInh, 3),
      ifm: r(maxIFM, 4),
      iii1: r(maxIII1, 4),
      iii3: r(maxIII3, 4),
      postAcuteMaxIFM: sc.acuteMs ? r(postAcuteMaxIFM, 4) : null,
      postAcuteMaxWingCS: sc.acuteMs ? r(postAcuteMaxWingCS, 4) : null,
      postReconnectMaxIFM: sc.reconnectMs ? r(postReconnectMaxIFM, 4) : null,
    },
    preAcutePrefixSha256: prefixHash.digest('hex'),
    traceSha256: traceHash.digest('hex'),
  })
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles,
  harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  node: process.version,
  defaultIFM: 'motor/body.mjs (verified reference); Hill model opt-in via cut.hillIFMForce',
  note: 'Replaced no-op wingFeedback with verified airFeedback/wingCS/noWingGABA/true ifm reconnect, fixed stageHeightMm naming, included 38mm+19mm stage, and separated rebound liftoff from true reflight after steady stop.',
  results,
}
const dest = process.argv[2] ?? 'results/audit/phase15cb_landing_reflight.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify({ dest, gitHead: out.gitHead, count: results.length, summary: results.map(x => ({ name: x.scenario, tookOff: x.tookOff, liftoffMs: x.liftoffMs, supportMs: x.supportDurationMs, wingStopMs: x.wingStopAfterSupportMs, steadyStopMs: x.steadyStopMs, reboundMs: x.reboundLiftoffWithoutWingStopMs, trueReflightMs: x.trueReflightAfterSteadyStopMs, endZ: x.endZ })) }, null, 2))
