// Reference laboratory cohort only. Draws use a dedicated stream, never the motor RNG.
import deaths from './longevity.json' with { type: 'json' }
export const day = 86400,
  hour = 3600
export function clockFor(sex, age, draw) {
  const remaining = deaths[sex].filter(([d]) => d * day > age)
  const total = remaining.reduce((v, [, n]) => v + n, 0)
  if (!total) throw RangeError('age beyond observed cohort')
  let k = draw() * total
  for (const [d, n] of remaining) if ((k -= n) < 0) return d * day
  throw Error('invalid quantile')
}
// Flatt 2020, Fig 2, Yadav et al. BMC 2014, Genetics iyag288.
// Log-normal, matched to published first two moments, not raw larval traces.
function duration(stage, draw, elapsed = 0) {
  if (stage === 0 || stage === 4) {
    const [lo, hi] = stage === 0 ? [18, 24] : [96, 108]
    const a = Math.max(lo, elapsed / hour)
    if (a >= hi) throw RangeError('stage age outside reference interval')
    return hour * (a + (hi - a) * draw())
  }
  const [mu, sd] = [
    [31.11 + 0.92, Math.hypot(3.93, 0.2)],
    [26.49 + 1.04, Math.hypot(3.2, 0.15)],
    [55.97, 6.51],
  ][stage - 1]
  const variance = Math.log1p((sd / mu) ** 2)
  for (let i = 0; i < 1000; i++) {
    const z = Math.sqrt(-2 * Math.log(1 - draw())) * Math.cos(2 * Math.PI * draw())
    const time = hour * mu * Math.exp(Math.sqrt(variance) * z - variance / 2)
    if (time > elapsed) return time
  }
  throw RangeError('larval age outside calibrated range')
}
export const stages = ['卵', '一龄', '二龄', '三龄', '蛹', '已羽化', '未受精', '未孵化', '未羽化']
export function offspring(
  { x, y, mother = null, fertilized = true, stage = 0, elapsed = 0, span = null },
  draw,
) {
  if (!Number.isInteger(stage) || stage < 0 || stage > 4 || !(elapsed >= 0)) throw Error('invalid brood')
  // A transferred egg keeps the duration already drawn at oviposition.
  if (
    span != null &&
    !(stage === 0 && fertilized && span >= 18 * hour && span <= 24 * hour && span > elapsed)
  )
    throw Error('invalid transferred egg')
  return {
    x,
    y,
    mother,
    stage: fertilized ? stage : 6,
    elapsed,
    span: fertilized ? (span ?? duration(stage, draw, elapsed)) : 0,
    // A transferred egg's entire chronological age is known. Later-stage
    // snapshots have no observed durations for the preceding stages.
    age: stage === 0 ? elapsed : 0,
    history: [],
  }
}
export function advanceStage(q, seconds, draw) {
  if (q.stage >= 5) return
  while (seconds >= q.span - q.elapsed) {
    const dt = q.span - q.elapsed
    seconds -= dt
    q.age += dt
    q.elapsed = 0
    if (q.stage === 0 && draw() >= 0.9) q.stage = 7
    else if (q.stage === 4 && draw() >= 0.75 / 0.9) q.stage = 8
    else q.stage++
    q.history.push({ age: q.age, stage: q.stage })
    if (q.stage >= 5) {
      q.span = 0
      return
    }
    q.span = duration(q.stage, draw)
  }
  q.age += seconds
  q.elapsed += seconds
}
export function develop(w, dt) {
  for (const q of w.brood) {
    if (q.stage >= 5) continue
    advanceStage(q, dt, w.draw)
    if (q.stage === 5) {
      const a = w.emerge({
        x: q.x,
        y: q.y,
        sex: w.draw() < 0.5 ? 'F' : 'M',
        yaw: 2 * Math.PI * w.draw(),
        age: 0,
        // Under the shared 12:12 light cycle the developmental clock is
        // assumed entrained. Eclosion starts adult age, not a new dawn.
        clock: { zeitgeber: (w.t % day) / hour },
        energy: 0.64,
        water: 0.86,
      })
      w.offspring++
      q.child = a.id
    }
  }
}
