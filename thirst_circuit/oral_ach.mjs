// Test of short-term plasticity confined to reciprocally connected central
// cholinergic pairs. This is an explicit transfer hypothesis: Nagel et al.
// (2015), equations 3-4, measured in antennal lobe rather than the SEZ.
// A graded presynaptic signal is converted with the existing 160 Hz scale.
// There are no position, hunger, muscle readouts, labels or timers here.
import anatomy from './oral_ach.json' with { type: 'json' }
import engagement from './engagement.json' with { type: 'json' }
const hz = engagement.reference.referenceHz
const { abs, exp } = Math
export const fastChannel = Object.freeze({ r: 0.23, refill: 1.006, tau: 0.0093, k: 20 })
export const slowChannel = Object.freeze({ r: 0.0073, refill: 33.247, tau: 0.080, k: 1.8 })
// Sensitivity arm only. Substitute availability estimated from nerve
// stimulation; retain the slow rate model's conductance kernel.
export const evokedChannel = Object.freeze({ ...slowChannel, r: 0.09, refill: 0.629 })
const fastArea = fastChannel.k * fastChannel.tau
const slowArea = slowChannel.k * slowChannel.tau
const sites = Int32Array.from(anatomy.sites, ([i]) => i)
export function recurrentPartners(g) {
  const peers = Array(g.n).fill(null)
  for (const [i, id] of anatomy.sites) {
    const x = g.nodes[i]
    if (x.bodyId !== id || x.sign !== 1 || !x.mods.includes('oral') || peers[i])
      throw Error('Incorrect central ACh register')
    peers[i] = []
  }
  function verify(a, b, n) {
    const edges = g.incoming[b].concat(g.returnRows[b] ?? []).filter(([i]) => a === i)
    if (!peers[a] || !peers[b] || a === b || peers[b].includes(a) || edges.length !== 1 || edges[0][1] !== n)
      throw Error('Unknown reciprocal contact ' + a + ' to ' + b)
    peers[b].push(a)
  }
  for (const [a, b, n, m] of anatomy.pairs) {
    verify(a, b, n)
    verify(b, a, m)
  }
  return peers
}
export function newCholinergicState(n) {
  const channel = () => ({
    available: new Float64Array(sites.length).fill(1),
    conductance: new Float64Array(sites.length),
  })
  return { fast: channel(), slow: channel(), release: new Float64Array(n), view: new Float64Array(n) }
}

// Exact solution under a piecewise constant firing rate. Conductance stored
// divided by k*tau*referenceHz. Both channels preserve unit sustained gain
// with availability clamped to one. Use the coincident-pole limit as needed.
export function transfer(z, j, v, dt, param, kernel, clamp) {
  const a = clamp ? 1 : z.available[j]
  if (!v && a === 1 && !z.conductance[j]) return 0
  const consume = clamp ? 0 : v * hz * param.r
  const lambda = 1 / param.refill + consume
  const recovered = 1 / (1 + param.refill * consume)
  const relax = exp(-dt * lambda)
  const residual = 1 - param.tau * lambda
  const joint = abs(residual) < 1e-8 ? kernel * (dt / param.tau) : (relax - kernel) / residual
  z.available[j] = recovered + (a - recovered) * relax
  const u = recovered * (1 - kernel) + (a - recovered) * joint
  return (z.conductance[j] = kernel * z.conductance[j] + v * u)
}
export function advanceTerminals(z, v, dt, cut) {
  if (cut.instantCentral) return null
  const slow = cut.evokedACh ? evokedChannel : slowChannel
  const clamp = Boolean(cut.noAChDepletion)
  const kf = exp(-dt / fastChannel.tau), ks = exp(-dt / slow.tau)
  z.view.set(v)
  for (let j = 0; j < sites.length; j++) {
    const i = sites[j], rate = v[i]
    const f = transfer(z.fast, j, rate, dt, fastChannel, kf, clamp)
    const s = transfer(z.slow, j, rate, dt, slow, ks, clamp)
    z.release[i] = (fastArea * f + slowArea * s) / (fastArea + slowArea)
  }
  return z
}
// Only the selected synaptic terminals use the extra kinetics. The neuron's
// membrane and its other outputs remain available to the common integrator.
export function terminalView(z, list, v) {
  if (!z || !list) return v
  for (let j = 0; j < list.length; j++) z.view[list[j]] = z.release[list[j]]
  return z.view
}
export function restoreView(z, list, v) {
  if (!z || !list) return
  for (let j = 0; j < list.length; j++) z.view[list[j]] = v[list[j]]
}
