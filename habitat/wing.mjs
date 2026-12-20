// Each entry integrates the original thoracic network under a sustained
// optic-flow and steering stimulus. The animal has no landing coordinates.
import { preparation } from '../motor/assays.mjs'
import { writeFile } from 'node:fs/promises'
const flow = [-6, -3, -1.5, -0.75, 0, 0.75, 1.5, 3, 6]
const turn = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]
const data = flow.map((v) =>
  turn.map((t) => {
    const a = preparation({}, { flow: v, turn: t, duration: 280, perturb: 70 })
    return [a.lift, a.amp, a.diff, a.hz, a.ifm, a.spikeHz]
  }),
)
await writeFile(
  new URL('wing.json', import.meta.url),
  JSON.stringify({ flow, turn, columns: ['lift', 'amplitude', 'difference', 'Hz', 'ifm', 'spikeHz'], data }) +
    '\n',
)
console.log(data.map((r) => r[4].slice(0, 4)))
