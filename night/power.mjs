// Test the sign of the *measured* sensory and relay contacts after the
// native descending stage. No image position or desired force is used.
import { attachWind } from './wind.mjs'
import { PressureRoute } from './strain.mjs'
import { clip, types, gain } from '../motor/connect.mjs'
import { fileURLToPath } from 'node:url'
import { conduct } from './assay.mjs'
import observations from '../results/night/pressure.json' with { type: 'json' }
import matched from '../results/night/currents.json' with { type: 'json' }
const { max, min, exp, expm1, sqrt } = Math
const weight = 9.81 * 0.98462147
const response = observations.find((q) => q.name === 'loss' && q.arm === 'intact')
const characteristic = (0.5 - response.l) / response.n
const dng = types.drive.map((label) => label.startsWith('DNg02'))
export function powerStep(o, f, x, s, cut) {
  const trigger = s.dim * f.unloaded
  if (!(trigger > 0) || cut.flight || cut.additionalPower) return
  const L = (x.force - x.moment) / 2,
    R = (x.force + x.moment) / 2
  o.run(x.airflow.jo, L / weight, R / weight, cut)
  const pressure = clip(1 - 2.1 * f.pressure) * exp(-9 * f.arrest)
  const level = o.reference * trigger * pressure
  // Derivative of the established saturating response, at its current
  // operating point. The final gain is the same on the two sides.
  for (let i = 0; i < f.drive.length; i++) {
    const y = f.drive[i]
    if (!dng[i] || cut.DNg02 || cut.dn === i || cut.strainDrive) continue
    f.drive[i] = clip(y + 0.35 * (1 - y * y) * gain.drive[i] * level * o.drive[i])
  }
  for (let i = 0; i < f.boost.length; i++) {
    if (cut.DNp31 || cut.strainBoost) continue
    const y = f.boost[i]
    f.boost[i] = clip(y + 0.55 * (1 - y * y) * level * o.boost[i])
  }
}
export function attachPower(w, params = {}) {
  attachWind(w, { gain: 0.5, windGain: sqrt(matched.gains[2]), ...params })
  for (const a of w.flies) {
    const t = a.thorax,
      f = a.brain.wings
    const o = new PressureRoute()
    o.reference = params.scale ?? characteristic
    a.strainRoute = o
    const aff = f.afferents.bind(f),
      recruit = f.recruit.bind(f)
    o.delay = 0
    f.afferents = (s, l, c) => {
      const saved = s.dim
      o.delay += -expm1(-s.epochSeconds / 0.05) * (saved - o.delay)
      s.dim = o.delay
      aff(s, l, c)
      s.dim = saved
    }
    const feed = t.feedback.bind(t)
    t.feedback = (v, s, cut) => {
      s.epochSeconds = 0.001 * (w.ms - t.brightness.stamp)
      feed(v, s, cut)
    }
    f.recruit = (brain, s, c) => {
      recruit(brain, s, c)
      powerStep(o, f, t, s, c)
    }
  }
  return w
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cases = []
  for (const seed of [40000, 40173, 40346]) {
    for (const [mode, p] of Object.entries({
      base: { cut: { additionalPower: true } },
      unit: { params: { scale: 1 } },
      natural: {},
      half: { params: { scale: 0.5 * characteristic } },
      double: { params: { scale: 2 * characteristic } },
      driveOnly: { cut: { strainBoost: true } },
      boostOnly: { cut: { strainDrive: true } },
      cancelled: { cut: { powerRelay: true } },
      dusk: { edge: 4 },
    })) {
      cases.push({ seed, mode, light: 0, gust: 0, seconds: 75, ...p })
    }
  }
  if (process.argv.includes('--quick')) await conduct('wing-load-pilot', cases.slice(0, 9), attachPower)
  else await conduct('wing-load', cases, attachPower)
}
