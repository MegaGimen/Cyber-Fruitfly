// Isolate the last axon, contraction and ground reaction from visual input.
import { Stance } from './stance.mjs'
import { JumpMuscle } from '../motor/jump.mjs'
import { Terminal } from './ventral.mjs'
import { id, side } from '../motor/connect.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const dest = new URL('../results/unified/radial/terminal.json', import.meta.url)
const round = (x) => Number(x.toFixed(9)) + 0
const data = []
for (const independent of [false, true]) {
  for (const support of [0, 1, 2, 3])
    for (const drive of [0, 1, 2, 3])
      for (const level of [0.5, 1]) {
        const m = new JumpMuscle(),
          s = new Stance(),
          terminal = new Terminal()
        const pads = [support & 1, support >> 1],
          command = Array.from(side.jump, (i) => ((drive >> i) & 1) * level)
        m.pads = pads.slice()
        m.support = pads[0] * pads[1]
        m.unloadedContraction = independent
        s.contact = pads.slice()
        s.toes[0].set(0, 1.7, 0)
        s.toes[1].set(0, -1.7, 0)
        s.com.set(0, 0, 1.15)
        const a = { x: 0, y: 0, z: 0, yaw: 0, mech: { clearance: 0 } }
        const peak = [0, 0],
          at = [null, null]
        for (let t = 1; t <= 40; t++) {
          m.contract(terminal.twitch(t === 1 ? command : [0, 0]))
          for (let i = 0; i < 2; i++)
            if (m.activation[i] > peak[i]) {
              peak[i] = m.activation[i]
              at[i] = t
            }
        }
        const count = s.transmitted(a, m.spikes, 0, 0)
        const expected = level === 1 && (independent || support === 3) ? drive : 0
        assert.equal(m.spikes[0] + 2 * m.spikes[1], expected)
        assert.equal(count, (expected & support & 1) + ((expected & support & 2) >> 1))
        for (let k = 0; k < 2; k++) if (m.spikes[k]) assert.equal(at[k], 8)
        if (count) assert.ok(Math.abs(Math.hypot(...s.force.toArray()) - 1) < 1e-9)
        data.push({
          independent,
          pads,
          command,
          spikes: m.spikes,
          at,
          peak: peak.map(round),
          transmitted: count,
          direction: count ? s.force.toArray().map(round) : null,
        })
      }
}
const out = { source: id.jump, target: Array.from(side.jump), data }
if (process.argv.includes('--check')) assert.deepEqual(out, JSON.parse(readFileSync(dest)))
else writeFileSync(dest, JSON.stringify(out) + '\n')
console.log(data.length, 'release conditions verified')
