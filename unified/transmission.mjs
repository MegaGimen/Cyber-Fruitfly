// Offline paired assay. Capture the intact room's sensory currents once.
// Replay those exact inputs to fresh graph states. No output goes to the room.
import { capture } from './input_recording.mjs'
import { graph } from './native_node.mjs'
import { groups } from './rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const dest = new URL('../results/unified/native/transmission.json', import.meta.url)
const windows = 30
const { frames, initial, sum } = capture(undefined, 30, { legacy: true })
const targets = [
  'DA1_lPN',
  'DL3_lPN',
  'Tk',
  'AIP',
  'AVLP491',
  'AVLP710m',
  'DNpe050',
  'DNp60',
  'left',
  'right',
]
function assay(input, load, depression, cut = []) {
  const n = new NerveCord(graph, 0.275, load ? 2000 : Infinity, depression ? 0.15 : 0)
  for (const k of cut) for (const i of groups[k]) n.silent[i] = 1
  const lost = new Set(
    input === 'noOdor' ? [...groups.ORN_DA1, ...groups.ORN_DL3] : input === 'noTouch' ? groups.tactile : [],
  )
  if (input !== 'AIP') n.v.set(initial)
  if (input === 'AIP') for (const i of groups.AIP) n.inject(i, 25)
  const counts = Object.fromEntries(targets.map((k) => [k, 0]))
  let all = 0,
    motor = 0
  const trace = []
  for (const frame of frames) {
    if (input !== 'AIP') for (const [i, v] of frame) if (!lost.has(i)) n.inject(i, v)
    n.advance()
    all += n.fired
    motor += n.efferent
    const step = targets.map((k) => groups[k].reduce((sum, i) => sum + n.spikes[i], 0))
    targets.forEach((k, i) => (counts[k] += step[i]))
    trace.push([n.fired, n.efferent, ...step])
  }
  const wing = counts.left + counts.right
  assert.ok(motor >= wing)
  console.log(
    input,
    +load,
    +depression,
    cut.join('+'),
    all,
    motor,
    counts.Tk,
    counts.AIP,
    counts.DNpe050,
    counts.DNp60,
    wing,
  )
  return { input, load, depression, cut, all, motor, wing, counts, trace }
}
const rows = []
for (const input of ['AIP', 'room'])
  for (const load of [true, false])
    for (const depression of [true, false]) {
      const base = assay(input, load, depression)
      rows.push(base)
      if (input === 'room' && load && depression)
        for (const k of targets) assert.equal(base.counts[k], sum[k])
      if (input === 'AIP' || base.wing) {
        const blocked = assay(input, load, depression, ['DNpe050', 'DNp60'])
        assert.equal(blocked.counts.DNpe050 + blocked.counts.DNp60, 0)
        rows.push(blocked)
      }
    }
for (const input of ['noOdor', 'noTouch']) rows.push(assay(input, false, true))
const old = JSON.parse(await readFile(new URL('rivals.json', dest)))
for (const [index, load] of [
  [3, true],
  [5, false],
]) {
  const b = rows.find((r) => r.input === 'AIP' && r.load === load && r.depression === load && !r.cut.length)
  for (const k of targets) assert.equal(b.counts[k], old.controls[index].counts[k])
}
const result = { seed: 4119, ms: windows * 10, traceColumns: ['all', 'motor', ...targets], rows }
if (process.argv.includes('--check')) assert.deepEqual(result, JSON.parse(await readFile(dest)))
else await writeFile(dest, JSON.stringify(result, null, 2) + '\n')
