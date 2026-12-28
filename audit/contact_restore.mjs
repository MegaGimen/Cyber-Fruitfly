// Process A writes a state while a male and female are in close contact.
// Process B must restore it in a truly fresh room, including the lazy
// upstream spiking preparation and the current physiological variables.
import { PeerCord, inputGraph } from '../thirst_circuit/peer_cord.mjs'
import { preparedGraph } from '../unified/rivals.mjs'
import { NerveCord } from '../observe/world/cns.mjs'
import { setup } from '../unified/scenes.mjs'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { courtReadout } from '../thirst_circuit/social.mjs'
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const [mode, folder] = process.argv.slice(2)
const legacySensory = process.argv.includes('--legacy-network')
if (legacySensory) await import('../unified/native_node.mjs')
assert.ok(['save', 'resume'].includes(mode) && folder)
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const head = git('rev-parse', 'HEAD')
const state = join(folder, 'pair.v8.gz'),
  result = join(folder, 'contact_restore.json')
const tag = (legacySensory ? 'mature-pair-' : 'peripheral-pair-') + head
const factory = () => ({ w: new CandidateRoom(setup('orchard'), {legacySensory}) })
const sha = (data) => createHash('sha256').update(data).digest('hex')
const measure = ({ w }) => {
  const [a, f] = w.flies,
    m = a.reproductive.engagement,
    z = m.terminal
  const core = a.rival.core
  const n = legacySensory ? core : core.bank
  assert.ok(n instanceof NerveCord)
  if (legacySensory) assert.equal(n.graph, preparedGraph())
  else {
    assert.ok(core instanceof PeerCord)
    assert.equal(n.graph, inputGraph)
    assert.throws(() => preparedGraph(), /MaleCNS/)
  }
  const h = createHash('sha256')
  let contact = 0
  for (let j = 0; j < 75; j++) {
    w.step()
    if (a.stimulus.touch > 0) contact++
    h.update(
      JSON.stringify([
        w.ms,
        ...w.flies.flatMap((v) => [
          v.x,
          v.y,
          v.z,
          v.yaw,
          v.body.stroke,
          v.e,
          v.thermal.water,
          v.brain.steer,
          ...v.brain.legs.impulse,
        ]),
        w.links[0].seal.engaged,
        m.current,
        m.curl,
        m.lick,
        courtReadout(a),
        z.events,
        z.weighted,
        z.foreForce,
        z.lipHits,
        f.reproductive.valve.open,
        n.clock,
        n.size,
        n.fired,
        n.distinct,
      ]),
    )
    h.update(Buffer.from(n.emitted.buffer, 0, n.nEmitted * 4))
    if (!legacySensory) h.update(Buffer.from(core.raster().buffer))
  }
  for (const [k, v] of Object.entries(n)) {
    if (ArrayBuffer.isView(v)) h.update(k).update(Buffer.from(v.buffer, v.byteOffset, v.byteLength))
  }
  return { end: w.ms, contact, neuralSteps: n.clock, distinct: n.distinct, trace: h.digest('hex') }
}
if (mode === 'save') {
  mkdirSync(folder, { recursive: true })
  const s = factory()
  for (let i = 0; i < 65; i++) s.w.step()
  const array = saveCandidate(s, tag)
  writeFileSync(state, array, { flag: 'wx' })
  const ref = measure(s)
  writeFileSync(join(folder, 'expected.json'), JSON.stringify({ bytes: array.length, hash: sha(array), ref }), {
    flag: 'wx',
  })
  console.log('saved', array.length, ref)
} else {
  const record = JSON.parse(readFileSync(join(folder, 'expected.json'))),
    array = readFileSync(state)
  assert.equal(sha(array), record.hash)
  const resumed = measure(restoreCandidate(array, factory, tag))
  const report = {
    gitHead: head,
    legacySensory,
    gitDirty: !!git('status', '--porcelain', '--', 'thirst_circuit', 'unified', 'audit', 'reproduction'),
    ...record,
    resumed,
    allPassed: resumed.trace === record.ref.trace && resumed.contact > 0 && resumed.distinct > 0,
  }
  writeFileSync(result, JSON.stringify(report, null, 2) + '\n')
  console.log(report)
  assert.deepEqual(resumed, record.ref)
  assert.ok(report.allPassed)
}
