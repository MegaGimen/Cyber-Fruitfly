// Independent unilateral and bilateral stimulation. Check the side of
// recruitment before interpreting any obstacle path as an evasive turn.
import { Approach } from './circuit.mjs'
import { VisualLegs } from './physiology.mjs'
import { mean } from '../motor/connect.mjs'
import net from './contacts.json' with { type: 'json' }
import { record } from './archive.mjs'
const groups = Object.fromEntries(
  ['approach', 'backward', 'bridge'].map((k) => [k, net.groups[k].map((i) => net.cells[i])]),
)
const r = (x) => +x.toFixed(6)
const controls = ['zero', 'both', 'left', 'right']
const arm = ['LC16', 'MDN', 'silence', 'relay', 'cutAdapt', 'noSupport', 'noCL319']
const side = (select, q) =>
  +(select === 'both' || (select === 'left' && q[2] === 1) || (select === 'right' && q[2] === 2))
export function stimulus(label, select) {
  const cells = new Approach({ edges: true, rapid: true, tripod: true, scale: 1, highpass: 0.75 })
  const legs = new VisualLegs()
  legs.image = cells
  const cut = { MDN: label === 'silence', visualRelay: label === 'relay', sustained: label === 'cutAdapt' }
  const foot = +(label !== 'noSupport')
  const trace = [],
    lag = new Float64Array(4)
  let left = 0,
    right = 0,
    revL = 0,
    revR = 0,
    bias = 0,
    n = 0
  for (let k = 0; k < 350; k++) {
    const time = k * 0.01,
      active = +(k >= 50 && k < 250)
    for (const [i, q] of groups.approach.entries())
      cells.approach[i] = label === 'MDN' ? 0 : side(select, q) * active
    cells.project(0.01, cut)
    if (label === 'noCL319') {
      // Subtract only the measured CL319 contribution, then evaluate the
      // original relay-to-MDN projection on the same time step.
      for (const [i, q] of groups.bridge.entries()) if (q[1] === 'CL319') cells.bridge[i] = 0
      // Use a parallel projection using only the remaining contacts.
      const v = cells.mdn.fill(0),
        e = net.edges['bridge>backward']
      for (let j = 0; j < e.length; j += 3)
        v[e[j]] += (cells.bridge[e[j + 1]] * e[j + 2] * groups.bridge[e[j + 1]][3]) / 8
      for (let j = 0; j < v.length; j++) {
        lag[j] += 0.57 * (Math.max(0, Math.tanh(v[j])) - lag[j])
        cells.backward[j] = lag[j]
      }
    }
    if (label === 'MDN') {
      for (const [i, q] of groups.backward.entries()) cells.backward[i] = side(select, q) * active
    }
    cells.observation = mean(cells.backward)
    legs.touchDrive({ foot, bristleL: 0, bristleR: 0 }, cut)
    legs.steerDrive(0, 0, cut)
    const l = (legs.mdn[0] + legs.mdn[1]) * 0.5,
      h = (legs.mdn[2] + legs.mdn[3]) * 0.5
    const signed = Array.from(legs.rev, (x, i) => legs.stride[i] * (1 - 2.15 * x))
    const L = (signed[0] + signed[2] + signed[4]) / 3,
      R = (signed[1] + signed[3] + signed[5]) / 3
    if (k >= 50 && k < 120) {
      left += l
      right += h
      revL += L
      revR += R
      bias += R - L
      n++
    }
    if (k % 5 === 0) trace.push([time, l, h, L, R, mean(legs.rev), ...legs.tangent].map(r))
  }
  return {
    label,
    select,
    mdnLeft: r(left / n),
    mdnRight: r(right / n),
    left: r(revL / n),
    right: r(revR / n),
    yawProxy: r(bias / n),
    trace,
  }
}
const rows = []
for (const label of arm)
  for (const select of controls) {
    const q = stimulus(label, select)
    rows.push(q)
    const { trace, ...data } = q
    if (select !== 'zero') console.log(...Object.values(data))
  }
await record(
  new URL('../results/life/lateral.json', import.meta.url),
  JSON.stringify({
    window: [0.5, 1.2],
    columns: 't mdnL mdnR signedL signedR retreat a02L a02R g13L g13R'.split(' '),
    rows,
  }) + '\n',
)
