import { Arousal } from './arousal.mjs'
import { SleepCircuit, daytime } from './sleep.mjs'
import { vitalState, stress, sensitivity, die } from './vital.mjs'
const { max, min } = Math
export function bindLife(w, a, cfg) {
  a.vital = vitalState(cfg.heatQuantile ?? sensitivity(w.seed, a.id))
  const clock = cfg.clock ?? {}
  a.zeitgeber = (clock.zeitgeber ?? 0) * 3600
  a.sleep = new SleepCircuit(clock)
  if (cfg.arousal) a.arousal = new Arousal((w.seed ^ Math.imul(0x9e3779b9, a.id)) >>> 0, a.sex)
  if (clock.preDays) {
    if (!Number.isInteger(clock.preDays) || clock.preDays < 0 || clock.preDays > 30)
      throw RangeError('昼夜预适应范围错误')
    a.sleep.phase = 0
    a.sleep.oldLight = 1
    // Only the clock and homeostat are pre-exposed; no fabricated motion.
    for (let t = 0; t < clock.preDays * 86400 + a.zeitgeber; t += 10)
      a.sleep.step(10, { light: daytime(t) }, w.cut)
  }
}
export function guard(w, a, dt) {
  if (!a.alive) return
  const h = a.thermal
  const cause = stress(a.vital, a.sex, h.thorax, h.water, a.e, dt, w.t)
  if (cause) die(w, a, cause)
}
export function rhythm(w, a, s, dt) {
  const p = a.physical
  const light = w.light ?? daytime(w.t + a.zeitgeber, w.lightOffset ?? 0)
  const arousal = max(s.expansion ?? 0, s.sound ?? 0, p.anterior?.[0] ?? 0, p.anterior?.[1] ?? 0)
  const motion = s.stroke ?? 0
  const moving = (p.travel ?? 0) > 0.3 || motion > 0.12 || a.intake > 0
  // Starvation-dependent suppression is mediated by a functional LK gain.
  // AKH is already computed from the body, so no food is selected here.
  const hunger = min(1, max(0, (a.h.akh - 0.65) / 0.35))
  const wake = a.sleep.step(
    dt,
    {
      light,
      hunger,
      thirst: s.thirst,
      alarm: arousal,
      monoamine: a.arousal?.step(dt, light, w.cut) ?? 0,
      motion,
      vibration: max(s.vibration ?? 0, w.vibration ?? 0, Number(w.t < (w.shakeUntil ?? 0))),
      contact: max(s.sweet ?? 0, (s.waterFoot ?? 0) * s.thirst),
      disabled: a.vital.coma,
      moving,
    },
    w.cut,
  )
  s.wake = wake
  s.capacity = a.vital.capacity
}
