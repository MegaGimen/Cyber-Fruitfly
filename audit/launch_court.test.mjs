import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { launchCourtStats } from '../thirst_circuit/launch_court.mjs'
import table from '../thirst_circuit/launch_court.json' with { type: 'json' }
import rec from '../thirst_circuit/recruitment.json' with { type: 'json' }
import social from '../thirst_circuit/social.json' with { type: 'json' }
import court from '../thirst_circuit/court_inputs.json' with { type: 'json' }
import plp from '../thirst_circuit/plp_pair.json' with { type: 'json' }
import disp from '../thirst_circuit/display.json' with { type: 'json' }
import direction from '../thirst_circuit/direction.json' with { type: 'json' }

const shaFile = (rel) =>
  createHash('sha256').update(readFileSync(new URL('../thirst_circuit/' + rel, import.meta.url))).digest('hex')

test('launch_court.json sources match live files and exclude all shared/owned slots and non-fast NTs', () => {
  for (const [name, expected] of Object.entries(table.sources)) {
    assert.equal(shaFile(name), expected, 'source hash changed: ' + name)
  }
  const owned = new Set([
    ...rec.owners.map((r) => r[0]),
    ...rec.maps.oct,
    ...rec.maps.drive,
    ...disp.sharedLaunch.map((r) => r[2]),
    ...direction.launch.map((r) => r[2]),
    plp.owner[0],
  ])
  const slotSet = new Set(table.launchSlots)
  assert.equal(slotSet.size, table.activeLaunchCount)
  for (let k = 0; k < table.activeLaunchCount; k++) {
    const slot = table.launchSlots[k]
    assert.ok(!owned.has(slot), 'owned slot included: ' + slot)
    assert.equal(rec.local[slot], table.launchGlobalIds[k])
    assert.equal(rec.ids[slot][0], table.launchBodyIds[k])
    assert.ok([1, 2, 3].includes(table.launchNt[k]), 'non-fast NT included')
    assert.notEqual(table.launchSigns[k], 0, 'zero sign included')
    assert.ok(table.launchFullIn[k] >= 1)
  }
  assert.ok(launchCourtStats.launchToCourtPairs > 0)
  assert.ok(launchCourtStats.courtToLaunchPairs > 0)
})

function runOrchard(cut = {}, ticks = 120) {
  const w = new CandidateRoom(prepare('orchard'), { cut })
  const m = w.flies.find((a) => a.sex === 'M')
  const f = w.flies.find((a) => a.sex === 'F')
  const z = m.thirstCandidate.court
  const e = m.reproductive.engagement
  const s = m.reproductive.song
  const h = createHash('sha256')
  let peakPip = 0,
    peakPc = 0,
    peakAsp = 0,
    peakEmit = 0,
    aspSpikes = 0
  for (let k = 0; k < ticks; k++) {
    w.step()
    peakPip = Math.max(peakPip, s.pip[0], s.pip[1])
    peakPc = Math.max(peakPc, m.brain.P1)
    peakAsp = Math.max(peakAsp, e.engage[0], e.engage[1])
    peakEmit = Math.max(peakEmit, m.muscle.song)
    aspSpikes += e.terminal.events[0] + e.terminal.events[1]
    h.update(JSON.stringify([m.x, m.y, m.yaw, m.brain.P1, s.pip, e.engage, m.muscle.song, f.brain.banc.vpo]))
  }
  return { digest: h.digest('hex'), peakPip, peakPc, peakAsp, peakEmit, aspSpikes }
}

test('launch_court bridge causally changes orchard courtship activity and reconnects bit-exactly', () => {
  const intact = runOrchard({})
  const off = runOrchard({ noLaunchCourt: true })
  const noC2L = runOrchard({ noCourtToLaunch: true })
  const noL2C = runOrchard({ noLaunchToCourt: true })
  const noL2Pip = runOrchard({ noLaunchToPip: true })
  const noL2Eng = runOrchard({ noLaunchToEngage: true })
  const noL2Pc = runOrchard({ noLaunchToPc: true })
  const restore = runOrchard({})

  assert.equal(intact.digest, restore.digest, 'reconnect must be bit-exact')
  assert.notEqual(intact.digest, off.digest, 'noLaunchCourt must alter live dynamics')
  assert.notEqual(intact.digest, noC2L.digest, 'noCourtToLaunch must alter live dynamics')
  assert.notEqual(intact.digest, noL2C.digest, 'noLaunchToCourt must alter live dynamics')
  assert.notEqual(intact.digest, noL2Pip.digest, 'noLaunchToPip must alter live dynamics')
  assert.notEqual(intact.digest, noL2Eng.digest, 'noLaunchToEngage must alter live dynamics')
  assert.notEqual(intact.digest, noL2Pc.digest, 'noLaunchToPc must alter live dynamics')
})

test('Solo male openFed remains quiet with zero spontaneous aSP22 spikes or curl', () => {
  const w = new CandidateRoom(prepare('openFed'))
  const m = w.flies[0]
  const e = m.reproductive.engagement
  let spikes = 0,
    maxCurl = 0
  for (let k = 0; k < 150; k++) {
    w.step()
    spikes += e.terminal.events[0] + e.terminal.events[1]
    maxCurl = Math.max(maxCurl, e.curl)
  }
  assert.equal(spikes, 0)
  assert.equal(maxCurl, 0)
})

test('launch_court preserves checkpoint save/restore parity on orchard', () => {
  const make = () => ({ w: new CandidateRoom(prepare('orchard')) })
  const a = make()
  for (let k = 0; k < 50; k++) a.w.step()
  const snap = saveCandidate(a, 'launch-court-ckpt')
  const b = restoreCandidate(snap, make, 'launch-court-ckpt')
  for (let k = 0; k < 30; k++) {
    a.w.step()
    b.w.step()
    const ma = a.w.flies.find((x) => x.sex === 'M')
    const mb = b.w.flies.find((x) => x.sex === 'M')
    assert.deepEqual(ma.thirstCandidate.launch.rate, mb.thirstCandidate.launch.rate)
    assert.deepEqual(ma.reproductive.song.pip, mb.reproductive.song.pip)
    assert.deepEqual(ma.reproductive.engagement.engage, mb.reproductive.engagement.engage)
  }
})
