// A graded presynaptic rate is equivalent, on average, to a train of
// releases with interval 1/rate. Integrate its postsynaptic exponential
// current (5 ms) and a 20 ms leaky membrane, retaining the 1.8 ms input
// delay and 2.2 ms refractory period. Units mV, ms and Hz. Reference
// interval is 10 ms. No activity pattern is inserted as a behaviour.
const { exp, max, min } = Math
const leak = Float64Array.from({ length: 101 }, (_, i) => exp(-i / 200))
const syn = Float64Array.from({ length: 101 }, (_, i) => exp(-i / 50))
const delayed = 18
const refractory = 22
const threshold = 7
export const releaseScale = 0.275 * 0.005
export function makeBank(n) {
  const array = () => new Float64Array(n)
  return {
    vm: array(),
    current: array(),
    previous: array(),
    refractory: new Uint8Array(n),
    count: new Uint8Array(n),
    total: new Float64Array(n),
    time: new Uint8Array(5 * n),
  }
}
// Analytical update where the voltage cannot cross threshold. For the
// short refractory interval the post-synaptic current still decays.
function advance(z, i, drive, from, n, exact) {
  let v = z.vm[i],
    g = z.current[i],
    dead = z.refractory[i],
    count = z.count[i]
  if (!exact && max(v, g, drive) <= threshold) {
    const skip = min(n, dead)
    if (skip) {
      dead -= skip
      n -= skip
      g = drive + (g - drive) * syn[skip]
      v = 0
    }
    if (n) {
      v = drive + (v - drive) * leak[n] + ((g - drive) * (leak[n] - syn[n])) / 3
      g = drive + (g - drive) * syn[n]
    }
  } else {
    for (let k = 0; k < n; k++) {
      v = dead ? 0 : drive + (v - drive) * leak[1] + ((g - drive) * (leak[1] - syn[1])) / 3
      g = drive + (g - drive) * syn[1]
      if (dead) {
        dead--
        continue
      }
      if (v > threshold) {
        v = 0
        dead = refractory
        if (count >= 5) throw Error('Spike interval overflow')
        z.time[5 * i + count] = from + k + 1
        count++
      }
    }
  }
  z.vm[i] = v
  z.current[i] = g
  z.refractory[i] = dead
  z.count[i] = count
}
export function integrateRelease(z, i, contacts, referenceHz, off = false, exact = false) {
  z.count[i] = 0
  if (off) {
    z.vm[i] = z.current[i] = z.previous[i] = z.refractory[i] = 0
    return 0
  }
  const target = contacts * referenceHz * releaseScale
  advance(z, i, z.previous[i], 0, delayed, exact)
  advance(z, i, target, delayed, 100 - delayed, exact)
  z.previous[i] = target
  z.total[i] += z.count[i]
  return z.count[i]
}
export function filterReleases(z, i, activity, tau, referenceHz) {
  let rate = activity * exp(-0.01 / tau)
  for (let j = 0; j < z.count[i]; j++)
    rate += exp((-(100 - z.time[5 * i + j]) * 0.0001) / tau) / (tau * referenceHz)
  return rate
}

// Exact impulse input superimposed on the existing graded current.
// Index t is the END of the t'th 0.1-ms interval. Delayed events at 100
// change the synaptic current immediately but affect voltage next frame.
// In contrast to a filtered-rate input, one spike contributes 0.275 mV
// per signed contact once, without a second 35-ms smoothing constant.
export function integrateTimed(z, i, contacts, referenceHz, arrivals, off = false, exact = false) {
  if (off || !arrivals) return integrateRelease(z, i, contacts, referenceHz, off, exact)
  const target = contacts * referenceHz * releaseScale
  z.count[i] = 0
  let from = 0
  for (let t = 1; t <= 100; t++) {
    const w = arrivals[t]
    if (!w && t !== delayed && t !== 100) continue
    advance(z, i, from < delayed ? z.previous[i] : target, from, t - from, exact)
    z.current[i] += w * 0.275
    from = t
  }
  z.previous[i] = target
  z.total[i] += z.count[i]
  return z.count[i]
}
export const axonalDelaySteps = delayed
