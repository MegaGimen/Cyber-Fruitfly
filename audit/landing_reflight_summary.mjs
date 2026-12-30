// Compact natural landing, moving-substrate, and reflight audit on current main.
// Separates foot contact, physical support, wingbeat, 3rd-axillary activity,
// steady stop, and re-liftoff across looming / stationary / reverse / lesion controls.
import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { attachPlatform } from '../thirst_circuit/platform.mjs'
import { diskLab } from '../radial/disk.mjs'

const r = (v, d = 4) => (v === null || v === undefined ? null : +Number(v).toFixed(d))
const avg = (x) => (x?.length ? x.reduce((s, v) => s + v, 0) / x.length : 0)
const gitHead = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()

const scenarios = [
  { name: 'rapid_19mm_riser0', view: 'rapid', height: 19, secs: 8, rise: 0, cut: {} },
  { name: 'stationary_19mm', view: 'stationary', height: 19, secs: 8, rise: 0, cut: {} },
  { name: 'reverse_19mm', view: 'reverse', height: 19, secs: 8, rise: 0, cut: {} },
  { name: 'rapid_19mm_riser3', view: 'rapid', height: 19, secs: 8, rise: 3, cut: {} },
  { name: 'rapid_38mm_noMoon', view: 'rapid', height: 38, secs: 6, rise: 0, cut: { moon: true } },
  { name: 'rapid_38mm_noDNp07', view: 'rapid', height: 38, secs: 6, rise: 0, cut: { DNp07: true } },
  { name: 'rapid_38mm_noDNp10', view: 'rapid', height: 38, secs: 6, rise: 0, cut: { DNp10: true } },
  { name: 'rapid_38mm_noWingFB', view: 'rapid', height: 38, secs: 6, rise: 0, cut: { wingFeedback: true } },
  { name: 'rapid_38mm_noIFM_acute2s', view: 'rapid', height: 38, secs: 6, rise: 0, cut: { ifm: true }, acuteMs: 2000 },
  { name: 'rapid_38mm_noIFM_reconnect', view: 'rapid', height: 38, secs: 6, rise: 0, cut: {} },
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
  if (sc.rise > 0) attachPlatform(w, sc.rise)
  const a = w.flies[0]
  const m = a.mech, t = a.thorax, f = a.brain.wings, p = a.body, z = a.thirstCandidate.wingPower

  let maxZ = 0, maxStroke = 0, maxMoon = 0, maxDNp07 = 0, maxDNp10 = 0
  let maxIII1 = 0, maxIII3 = 0
  let liftoffMs = null, supportAfterFlightMs = null, supportDurationMs = 0
  let wingStopAfterSupportMs = null, reLiftoffMs = null, steadyStopMs = null
  let takeoffCount = 0, prevAir = false, hadAir = false, hadSupportAfterAir = false
  let minStrokeAfterSupport = null, maxPadAfterAir = 0, maxFootContactMs = 0

  const ticks = sc.secs * 100
  for (let i = 0; i < ticks; i++) {
    if (sc.acuteMs && w.ms === sc.acuteMs) Object.assign(w.cut, sc.cut)
    w.step()
    const air = t.air.airborne
    const grounded = !!a.physical.support
    const pads = avg(a.stimulus.pads)
    if (m.foot > 0) maxFootContactMs += 10
    if (a.z > maxZ) maxZ = a.z
    if (p.stroke > maxStroke) maxStroke = p.stroke
    const moon = avg(f.moon), d7 = 0.5 * (f.land[0] + f.land[1]), d10 = 0.5 * (f.land[2] + f.land[3])
    if (moon > maxMoon) maxMoon = moon
    if (d7 > maxDNp07) maxDNp07 = d7
    if (d10 > maxDNp10) maxDNp10 = d10
    const iii1 = 0.5 * (z.hinge.rate.iii1[0] + z.hinge.rate.iii1[1])
    const iii3 = 0.5 * (z.hinge.rate.iii3[0] + z.hinge.rate.iii3[1])
    if (iii1 > maxIII1) maxIII1 = iii1
    if (iii3 > maxIII3) maxIII3 = iii3

    if (air && !prevAir) {
      takeoffCount++
      if (liftoffMs === null) liftoffMs = w.ms
      if (hadSupportAfterAir && reLiftoffMs === null) reLiftoffMs = w.ms
    }
    if (air) hadAir = true
    if (hadAir && !air && grounded) {
      if (supportAfterFlightMs === null) supportAfterFlightMs = w.ms
      hadSupportAfterAir = true
      supportDurationMs += 10
      if (pads > maxPadAfterAir) maxPadAfterAir = pads
      if (minStrokeAfterSupport === null || p.stroke < minStrokeAfterSupport) minStrokeAfterSupport = p.stroke
      if (wingStopAfterSupportMs === null && p.stroke < 0.01) wingStopAfterSupportMs = w.ms
      if (steadyStopMs === null && p.stroke < 0.01 && a.speed < 1.0) steadyStopMs = w.ms
    }
    prevAir = air
  }

  results.push({
    scenario: sc.name,
    view: sc.view,
    heightMm: sc.height,
    riseMmPerS: sc.rise,
    cut: sc.cut,
    acuteMs: sc.acuteMs ?? null,
    tookOff: liftoffMs !== null,
    takeoffCount,
    liftoffMs,
    maxZ: r(maxZ, 3),
    maxStroke: r(maxStroke, 4),
    endStroke: r(p.stroke, 4),
    endZ: r(a.z, 3),
    supportAfterFlightMs,
    supportDurationMs,
    wingStopAfterSupportMs,
    steadyStopMs,
    reLiftoffMs,
    minStrokeAfterSupport: r(minStrokeAfterSupport, 4),
    maxPadAfterAir: r(maxPadAfterAir, 4),
    footContactMs: maxFootContactMs,
    maxMoon: r(maxMoon, 4),
    maxDNp07: r(maxDNp07, 4),
    maxDNp10: r(maxDNp10, 4),
    maxIII1: r(maxIII1, 4),
    maxIII3: r(maxIII3, 4),
    confirmedAirTicks: t.air.total,
  })
}

const out = {
  generatedAt: new Date().toISOString(),
  gitHead,
  defaultIFM: 'motor/body.mjs (verified reference); Hill model opt-in via cut.hillIFMForce',
  note: 'Separates foot contact, physical support, wingbeat stroke, 3rd-axillary (iii1/iii3) activity, steady stop, and re-liftoff.',
  results,
}
const dest = process.argv[2] ?? 'results/audit/phase15ca_landing_reflight.json'
writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(JSON.stringify(out, null, 2))
