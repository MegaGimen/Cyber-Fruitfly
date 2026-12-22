// Normalized developmental inputs. Time courses and conductances are
// effective hypotheses constrained by experiments, see essay.md 9.114.
import { hour } from './time.mjs'
import { mean } from '../motor/connect.mjs'
const { exp, min, max } = Math
const ramp = (x) => {
  const t = min(1, max(0, x))
  return t * t * (3 - 2 * t)
}
// Peripheral production profiles, no motor state or sensory inputs.
export function endocrineAge(male, seconds) {
  const h = seconds / hour
  if (male) return { jh: max(0, (500 ** (1 - h / 48) - 1) / 499) }
  return { e20: ramp(h / 48) }
}
// A reduced slow transcriptional response. Initial cohorts inherit the
// integrated history of an unperturbed virgin. No age enters fast circuits.
function slow(m, dt) {
  const q = m.intervention
  if (m.jh != null) {
    const hormone = q.jh ?? m.jh
    m.creb += (hormone - m.creb) * -Math.expm1(-dt / (8 * hour))
  } else {
    // Developmental Dh44 drive and loss of releasable LK are proxies.
    m.creb += ((q.noDh44 ? 0 : 1) - m.creb) * -Math.expm1(-dt / (16 * hour))
    m.pyx += (m.creb - m.pyx) * -Math.expm1(-dt / (12 * hour))
    m.release *= exp((-dt * (q.noEcR ? 0 : (q.e20 ?? m.e20))) / (24 * hour))
  }
}
export function initialize(a, intervention = {}) {
  const male = a.sex === 'M',
    m = (a.maturation = { intervention, lk: 0, inhibition: 0, creb: male ? 1 : 0, pyx: 0, release: 1 })
  const step = 300
  for (let t = 0; t < a.age; t += step) {
    Object.assign(m, endocrineAge(male, t))
    slow(m, min(step, a.age - t))
  }
  Object.assign(m, endocrineAge(male, a.age))
}
export function physiology(a, dt) {
  const m = a.maturation
  Object.assign(m, endocrineAge(a.sex === 'M', a.age))
  slow(m, dt)
}
// Local shunting integrated before the usual synaptic drive. A bounded
// deadband represents unresolved tonic background, not an age cutoff.
export function modulate(a, dt) {
  const b = a.brain,
    m = a.maturation,
    q = m.intervention
  if (a.sex === 'M') {
    const jh = q.jh ?? m.jh
    const receptor = jh / (0.25 + jh)
    const loop = max(ramp(m.creb - 0.01), ramp(receptor))
    b.pCd *= exp((-dt * loop) / 0.04)
    b.dopamine *= exp((-dt * receptor) / 0.025)
    const da = q.da ?? b.dopamine
    if (q.da != null) b.dopamine = da
    m.inhibition = loop * (1 - da)
    b.P1 *= exp((-dt * m.inhibition) / 0.005)
  } else {
    m.lk = q.lk ?? (q.noEcR ? 0 : (q.e20 ?? m.e20) * m.release)
    const pyx = ramp((m.pyx - 0.3) / 0.42)
    m.inhibition = 1 - pyx * (1 - ramp((q.noLKR ? 0 : m.lk) - 0.06))
    const decay = exp((-dt * m.inhibition) / 0.015)
    for (const pool of [b.pc, b.banc.pC1]) for (let j = 0; j < pool.length; j++) pool[j] *= decay
    // pC1 tone facilitates vpoDN responses to song (Wang 2021).
    const shunt = ramp(m.inhibition * 4) * ramp(1 - mean(b.banc.pC1) / 0.28)
    for (let j = 0; j < b.banc.vpo.length; j++) b.banc.vpo[j] *= exp((-dt * shunt) / 0.045)
  }
}
