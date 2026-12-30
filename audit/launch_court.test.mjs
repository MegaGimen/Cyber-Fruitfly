import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { prepare } from '../integrated/room_catalog.mjs'
import { saveCandidate, restoreCandidate } from '../thirst_circuit/checkpoint.mjs'
import { launchCourtStats, addCourtToLaunch, addLaunchToCourt } from '../thirst_circuit/launch_court.mjs'
import { setup } from '../unified/scenes.mjs'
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

test('launch_court bridge causally changes orchard courtship activity and replays deterministically', () => {
  const intact = runOrchard({})
  const off = runOrchard({ noLaunchCourt: true })
  const noC2L = runOrchard({ noCourtToLaunch: true })
  const noL2C = runOrchard({ noLaunchToCourt: true })
  const noL2Pip = runOrchard({ noLaunchToPip: true })
  const noL2Eng = runOrchard({ noLaunchToEngage: true })
  const noL2Pc = runOrchard({ noLaunchToPc: true })
  const replay = runOrchard({})

  assert.equal(intact.digest, replay.digest, 'deterministic replay must be bit-exact')
  assert.notEqual(intact.digest, off.digest, 'noLaunchCourt must alter live dynamics')
  assert.notEqual(intact.digest, noC2L.digest, 'noCourtToLaunch must alter live dynamics')
  assert.notEqual(intact.digest, noL2C.digest, 'noLaunchToCourt must alter live dynamics')
  assert.notEqual(intact.digest, noL2Pip.digest, 'noLaunchToPip must alter live dynamics')
  assert.notEqual(intact.digest, noL2Eng.digest, 'noLaunchToEngage must alter live dynamics')
  assert.notEqual(intact.digest, noL2Pc.digest, 'noLaunchToPc must alter live dynamics')
})

test('launch_court true live mid-run cut (500-800 ms) and reconnect restores both projection directions', () => {
  function runTrace(isPulse) {
    const w = new CandidateRoom(setup('orchard'), { cut: {} })
    const m = w.flies.find((a) => a.sex === 'M')
    const q = m.thirstCandidate
    const c2l = new Float64Array(q.launch.rate.length)
    const l2c = {
      pc: new Float64Array(social.groups.pc.length),
      pip: new Float64Array(social.groups.pip.length),
      pmp: new Float64Array(social.groups.pmp.length),
      engage: new Float64Array(social.groups.engage.length),
    }
    const epochs = {
      before: { c2l: 0, pc: 0, pip: 0, pmp: 0, engage: 0 },
      during: { c2l: 0, pc: 0, pip: 0, pmp: 0, engage: 0 },
      after: { c2l: 0, pc: 0, pip: 0, pmp: 0, engage: 0 },
    }
    const absSum = (arr) => {
      let s = 0
      for (let i = 0; i < arr.length; i++) s += Math.abs(arr[i])
      return s
    }
    const h = createHash('sha256')
    for (let k = 0; k < 150; k++) {
      if (isPulse && k === 50) w.cut.noLaunchCourt = true
      if (isPulse && k === 80) delete w.cut.noLaunchCourt
      w.step()
      const ep = epochs[k < 50 ? 'before' : k < 80 ? 'during' : 'after']
      addCourtToLaunch(m, c2l.fill(0), w.cut)
      ep.c2l += absSum(c2l)
      for (const tk of ['pc', 'pip', 'pmp', 'engage']) {
        addLaunchToCourt(m, tk, l2c[tk].fill(0), w.cut)
        ep[tk] += absSum(l2c[tk])
      }
      h.update(JSON.stringify([m.x, m.y, m.yaw, m.muscle.song, q.court.pc]))
    }
    return { epochs, digest: h.digest('hex') }
  }
  const intact = runTrace(false)
  const pulse = runTrace(true)
  assert.ok(pulse.epochs.before.c2l > 0)
  assert.ok(pulse.epochs.before.pc > 0)
  assert.ok(pulse.epochs.before.engage > 0)
  assert.equal(pulse.epochs.during.c2l, 0)
  assert.equal(pulse.epochs.during.pc, 0)
  assert.equal(pulse.epochs.during.pip, 0)
  assert.equal(pulse.epochs.during.pmp, 0)
  assert.equal(pulse.epochs.during.engage, 0)
  assert.ok(pulse.epochs.after.c2l > 0, 'court->launch must recover after live reconnect')
  assert.ok(pulse.epochs.after.pc > 0, 'launch->pc must recover after live reconnect')
  assert.ok(pulse.epochs.after.engage > 0, 'launch->engage must recover after live reconnect')
  assert.notEqual(pulse.digest, intact.digest, 'trajectory must not snap back to unperturbed intact run')
})

test('launch_court unit scale: engage uses raw signed contacts while pc/pip/pmp divide by fullIn', () => {
  const unpack = (spec, Typed) => {
    const bytes = Buffer.from(spec.data, 'base64')
    assert.equal(bytes.byteLength, spec.bytes)
    return new Typed(bytes.buffer, bytes.byteOffset, bytes.byteLength / Typed.BYTES_PER_ELEMENT)
  }
  const w = new CandidateRoom(setup('orchard'), { cut: {} })
  for (let k = 0; k < 60; k++) w.step()
  const m = w.flies.find((a) => a.sex === 'M')
  const rates = m.thirstCandidate.launch.rate
  const N = table.activeLaunchCount
  const slots = table.launchSlots
  const signs = table.launchSigns

  for (const tk of ['pc', 'pip', 'engage']) {
    const actual = new Float64Array(social.groups[tk].length)
    addLaunchToCourt(m, tk, actual, {})
    const spec = table.launchToCourt[tk]
    const offsets = unpack(spec.offsets, Uint32Array)
    const columns = unpack(spec.columns, Uint16Array)
    const weights = unpack(spec.weights, Uint16Array)
    const denom = table.targetFullIn[tk]
    const expected = new Float64Array(social.groups[tk].length)
    let absSum = 0
    for (let k = 0; k < N; k++) {
      const r = rates[slots[k]]
      if (!r) continue
      const scaled = r * signs[k]
      for (let j = offsets[k]; j < offsets[k + 1]; j++) {
        const col = columns[j]
        const delta = tk === 'engage' ? scaled * weights[j] : (scaled * weights[j]) / denom[col]
        expected[col] += delta
        absSum += Math.abs(delta)
      }
    }
    assert.ok(absSum > 0, `expected nonzero ${tk} input on orchard tick 60`)
    for (let i = 0; i < expected.length; i++) {
      assert.ok(Math.abs(actual[i] - expected[i]) < 1e-12, `unit mismatch for ${tk}[${i}]`)
    }
  }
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
