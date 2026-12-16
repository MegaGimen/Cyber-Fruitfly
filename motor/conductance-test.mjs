// Reproduce the weak/strong gap-junction manipulation in a five-cell
// preparation. This comparison never initializes or calibrates an arena fly.
import assert from 'node:assert/strict'
import { DLM, weakGap } from './dlm.mjs'
import { mean } from './connect.mjs'
import fs from 'node:fs'

// Hürkey et al., Methods, equations 5-7. Interpolate phase between spikes,
// sort phases each ms, and score all circular spacings, including wraparound.
export function splay(trains) {
  const start = Math.max(...trains.map((row) => row[0])),
    end = Math.min(...trains.map((row) => row.at(-1)))
  const n = trains.length,
    ptr = trains.map(() => 0)
  assert(end - start > 1000)
  let total = 0
  for (let t = start; t < end; t++) {
    const p = trains
      .map((spikes, i) => {
        while (spikes[ptr[i] + 1] <= t) ptr[i]++
        const j = ptr[i]
        return (t - spikes[j]) / (spikes[j + 1] - spikes[j])
      })
      .sort((a, b) => a - b)
    let score = 0
    for (let i = 0; i < n; i++) {
      const next = i === n - 1 ? p[0] + 1 : p[i + 1]
      score += (next - p[i] - 1 / n) ** 2
    }
    total += 1 - (n / (n - 1)) * score
  }
  return total / (end - start)
}
function prepare() {
  const a = new DLM(),
    cycle = [],
    spikes = []
  a.current.fill(0.10875)
  for (let t = 0; t < 1400; t++) {
    if (a.ms(0) & 1) spikes.push(t)
    cycle.push(a.state.slice())
  }
  return cycle.slice(spikes.at(-2), spikes.at(-1))
}
const orbit = prepare()
function run(seed, label, conductance, steps) {
  const a = new DLM(),
    spikes = Array.from({ length: 10 }, () => [])
  let z = seed
  for (let i = 0; i < 10; i++) {
    z = (Math.imul(z, 1664525) + 1013904223) >>> 0
    const state = orbit[z % orbit.length]
    for (let k = 0; k < 30; k += 10) a.state[i + k] = state[k]
  }
  a.current.fill(0.10875)
  for (let t = 0; t < 6500; t++) {
    const event = a.ms(conductance, steps)
    if (t >= 1500) for (let i = 0; i < 10; i++) if ((event >> i) & 1) spikes[i].push(t)
  }
  return {
    seed,
    label,
    gapPS: conductance * 1e6,
    stepUS: 1000 / steps,
    hz: mean(spikes.map((x) => x.length / 5)),
    splay: mean([splay(spikes.slice(0, 5)), splay(spikes.slice(5))]),
  }
}
const cases = []
for (const seed of [117, 647, 2681, 9981])
  for (const [label, gap] of [
    ['cut', 0],
    ['weak', weakGap],
    ['strong', 0.003],
  ]) {
    const reference = run(seed, label, gap, 10),
      finer = run(seed, label, gap, 20)
    cases.push(reference, finer)
    assert(Math.abs(reference.hz - finer.hz) < 0.25)
    assert(Math.abs(reference.splay - finer.splay) < 0.025)
  }
const scores = {}
for (const label of ['cut', 'weak', 'strong']) {
  const rows = cases.filter((r) => r.label === label && r.stepUS === 100)
  scores[label] = { hz: mean(rows.map((r) => r.hz)), splay: mean(rows.map((r) => r.splay)) }
}
assert(scores.weak.splay > 0.95 && scores.weak.splay > scores.cut.splay)
assert(scores.strong.splay < 0.1)
assert(scores.weak.hz >= 3 && scores.weak.hz <= 12)
console.log('DLM current clamp', scores)
if (process.argv.includes('--save'))
  fs.writeFileSync(
    new URL('../results/motor/gaps.json', import.meta.url),
    JSON.stringify({ cases, scores }, null, 2) + '\n',
  )
