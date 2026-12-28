// Measure sensory recruitment, not a scheduled interaction. The same 10 ms
// controller and physical contact model run with every intact and lesion pair.
import '../unified/native_node.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { CandidateRoom } from '../thirst_circuit/candidate.mjs'
import { setup } from '../unified/scenes.mjs'
import { updateCourt, courtReadout } from '../thirst_circuit/social.mjs'
import db from '../thirst_circuit/social.json' with { type: 'json' }

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const avg = (x) => x.reduce((s, v) => s + v, 0) / x.length
const max = Math.max
const allPC = db.groups.pc.map((i) => db.cells[i][0])
const pairStep = (key, cut = {}, capture = null, condition = 'intact') => {
  const cfg = setup(key)
  if (condition === 'peer') cfg.flies[1].sex = 'M'
  if (condition === 'immature') cfg.flies[0].age = 3600
  if (condition === 'alone') cfg.flies.length = 1
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    f = w.flies[1],
    b = a.brain,
    r = a.reproductive,
    s = r.song,
    z = a.thirstCandidate.court
  const seal = w.links[0]?.seal
  const h = createHash('sha256')
  const peak = {}
  let lastX = a.x,
    lastY = a.y,
    d = 0,
    firstLock = null,
    firstSong = null,
    activeSamples = 0
  const asymmetry = []
  let both = 0
  const snapshot = () => ({
    p1: b.P1,
    pip: avg(s.pip),
    pmp: avg(s.pmp),
    p1Max: max(...z.pc),
    efferent: max(...s.hg, ...z.wing.hg2),
    b3: max(...z.wing.b3),
    i1: max(...z.wing.i1),
    ps1: max(...z.wing.ps1),
    dc1: avg(z.dc1),
    lc1: avg(z.lc1),
    mal: avg(z.mal),
    vibrationPressure: s.pressure,
    wing: max(s.left, s.right),
    sound: f?.stimulus?.sound ?? 0,
    touch: a.stimulus.touch,
    asp22: r.engagement.current,
    unit: r.engagement.unit,
    grip: a.command.grip,
    pressure: a.socialPressure,
    valve: f?.reproductive?.valve?.open ?? 0,
    voice: a.nextSong,
  })
  // Angular occupancy, pressure and motor feedback are outputs of the body.
  for (let tick = 0; tick < 600; tick++) {
    w.step()
    const row = snapshot()
    for (const [k, v] of Object.entries(row)) {
      assert.ok(Number.isFinite(v), k)
      peak[k] = max(peak[k] ?? 0, v)
    }
    if (capture && tick < 40) {
      const spikes = {}
      for (const ch of ['da', 'tarsal'])
        for (const ix of db.groups[ch]) if (a.rival.core?.spikes[ix]) spikes[ix] = a.rival.core.spikes[ix]
      capture.push({
        lc: [...b.lc],
        va: [...a.scentRelay.rates],
        spikes,
        retina: b.retina,
        tyrR: b.tyrR,
        dopamine: b.dopamine,
        alarm: b.alarm,
        pressure: b.pressure,
        inhibition: a.maturation.inhibition,
        contact: b.contact,
        touch: a.stimulus.touch,
        satiety: a.h.satiety,
      })
    }
    if (row.voice > 0.05) firstSong ??= w.ms
    if (row.wing > 0.1) {
      activeSamples++
      both += +(Math.min(s.left, s.right) > 0.1)
      asymmetry.push(Math.abs(s.left - s.right) / (s.left + s.right))
    }
    if (seal?.engaged) firstLock ??= w.ms
    assert.ok(courtReadout(a).every(Number.isFinite))
    h.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.yaw,
        s.left,
        s.right,
        a.nextSong,
        a.command.grip,
        f?.x,
        f?.y,
        seal?.engaged,
      ]),
    )
    lastX -= a.x
    lastY -= a.y
    d += Math.hypot(lastX, lastY)
    lastX = a.x
    lastY = a.y
  }
  return {
    key,
    condition,
    peak,
    firstLock,
    firstSong,
    activeSamples,
    both,
    meanWingAsymmetry: asymmetry.length ? avg(asymmetry) : null,
    distanceMm: d,
    maxError: w.maxError,
    hash: h.digest('hex'),
  }
}

// For the local circuit only, supply a recorded sensory window, then withdraw
// its inputs. The test reads no predefined target response or motor trajectory.
function releaseTrial(frames, cut = {}) {
  const cfg = setup('orchard')
  cfg.flies = cfg.flies.slice(0, 1)
  const w = new CandidateRoom(cfg, { cut }),
    a = w.flies[0],
    b = a.brain,
    r = a.reproductive
  const h = createHash('sha256')
  const peaks = { pc: 0, pip: 0, motor: 0, an: 0 }
  const q = frames.at(-1)
  const spikes = new Uint16Array(165122)
  a.rival.core = { spikes }
  const trajectory = []
  for (let tick = 0; tick < 3000; tick++) {
    const fr = frames[tick]
    if (fr) {
      a.scentRelay.rates.set(fr.va)
      b.lc.set(fr.lc)
      for (const [k, v] of Object.entries(fr.spikes)) spikes[k] = v
    } else if (tick === frames.length) {
      a.scentRelay.rates.fill(0)
      b.lc.fill(0)
    }
    const slow = fr ?? q
    b.retina = fr?.retina ?? 0
    b.dopamine = slow.dopamine
    b.tyrR = slow.tyrR
    b.pressure = fr?.pressure ?? 0
    b.contact = fr?.contact ?? 0
    b.alarm = fr?.alarm ?? 0
    a.h.satiety = slow.satiety
    a.maturation.inhibition = slow.inhibition
    updateCourt(a, cut)
    b.wings.buf.steerMN.fill(0)
    b.wings.steerMN.fill(0)
    b.wings.write({})
    r.song.update(b, cut)
    r.engagement.update(b, r.song, { touch: fr?.touch ?? 0, pressure: b.pressure }, cut, 0.01)
    const values = { pc: b.P1, pip: b.pip, motor: avg(r.song.hg), an: avg(r.engagement.an) }
    for (const key of Object.keys(peaks)) peaks[key] = max(peaks[key], values[key])
    h.update(JSON.stringify(values))
    if ([39, 99, 299, 599, 1199, 1999, 2999].includes(tick)) trajectory.push({ ms: (tick + 1) * 10, ...values })
    if (fr) for (const k of Object.keys(fr.spikes)) spikes[k] = 0
  }
  return { peaks, trajectory, hash: h.digest('hex') }
}

export function runSocialPathway({ short = false } = {}) {
  const capture = []
  const intact = pairStep('orchard', {}, capture)
  console.log('[pair] intact', JSON.stringify(intact))
  globalThis.gc?.()
  const offsets = {}
  for (const [name, cut] of Object.entries({
    intact: {},
    feedback: { songAN: true },
    pc14: { pC1_14a: true },
    pc16: { pc16: true },
    reconnect: {},
  })) {
    const res = releaseTrial(capture, cut)
    offsets[name] = res
    console.log('[offset]', name, JSON.stringify([res.peaks, res.trajectory.at(-1)]))
    globalThis.gc?.()
  }
  const arms = { intact }
  const sensory = []
  if (!short)
    for (const name of ['peer', 'immature', 'alone']) {
      arms[name] = pairStep('orchard', {}, name === 'peer' ? sensory : null, name)
      console.log('[pair]', name, JSON.stringify(arms[name]))
      globalThis.gc?.()
    }
  if (!short) {
    const mixed = capture.map((r, i) => ({
      ...r,
      spikes: {
        ...r.spikes,
        ...Object.fromEntries(Object.entries(sensory[i].spikes).filter(([k]) => db.groups.da.includes(Number(k)))),
      },
    }))
    for (const [name, cut] of Object.entries({
      cva: {},
      noOr67d: { Or67d: true },
      lc1: { LC1: true },
      dc1: { DC1: true },
      flat: { flatPN: true, equalArea: true },
      extrapolate: { extrapolateDC1: true },
      rawSign: { predictedTasteSign: true },
    })) {
      offsets[name] = releaseTrial(mixed, cut)
      console.log('[offset]', name, JSON.stringify(offsets[name].peaks))
      globalThis.gc?.()
    }
  }
  if (!short)
    for (const [name, cut] of Object.entries({
      p1Off: { P1: true },
      byId: { bodyIds: allPC },
      noDescending: { pIP10: true, pMP2: true },
      dnAndVisual: { pIP10: true, pMP2: true, noVisualWing: true },
      dnAndBank: { pIP10: true, pMP2: true, noBankWing: true },
      dnAndPosture: { pIP10: true, pMP2: true, noWingPosture: true },
      noCurl: { aSP22: true },
      wing: { hg: true },
      noInhibition: { songGABA: true },
      reconnect: {},
    })) {
      arms[name] = pairStep('orchard', cut)
      console.log('[pair]', name, JSON.stringify(arms[name]))
      globalThis.gc?.()
    }
  const after = offsets.intact.trajectory.at(-1)
  const checks = {
    upstreamEngaged: intact.peak.p1Max > 0.1 && intact.peak.pip > 0 && intact.peak.efferent > 0,
    mechanicalVibration: intact.firstSong !== null && intact.peak.sound > 0,
    noSelfLatch: after.motor < offsets.intact.peaks.motor * 0.1 && after.pc < offsets.intact.peaks.pc * 0.1,
    feedbackPersistsBriefly: offsets.intact.trajectory[1].motor > offsets.feedback.trajectory[1].motor,
    releaseReconnectExact: offsets.intact.hash === offsets.reconnect.hash,
    conservation: Object.values(arms).every((row) => row.maxError < 1e-5),
  }
  // A small tonic wing current can have other anatomical sources. Keep the
  // stricter exploratory motor-silence check next to the acoustic endpoint.
  if (!short)
    Object.assign(checks, {
      pcByIdAndClass:
        arms.p1Off.peak.p1Max === 0 && arms.byId.peak.p1Max === 0 && arms.p1Off.hash === arms.byId.hash,
      pcCutReducesDisplay: arms.p1Off.peak.wing < intact.peak.wing,
      songNeedsDNet: arms.noDescending.peak.efferent === 0 && arms.noDescending.peak.wing === 0,
      noEffectorNoWing: arms.wing.peak.wing === 0 && arms.wing.peak.pip > 0,
      curlNeedsAsp22: arms.noCurl.peak.grip === 0 && intact.peak.grip > 0,
      allTracedHingeInputs: arms.dnAndPosture.peak.efferent === 0 && arms.dnAndPosture.peak.wing === 0,
      noVibrationWithoutDN: arms.noDescending.peak.voice === 0 && arms.noDescending.peak.sound === 0,
      maturityDependence: arms.immature.peak.voice < intact.peak.voice,
      noIsolatedCue: arms.alone.peak.voice === 0 && arms.alone.peak.p1Max === 0,
      differentPeerResponse: arms.peer.peak.voice < intact.peak.voice,
      mixedInputSuppression:
        offsets.cva.peaks.motor < offsets.intact.peaks.motor && offsets.lc1.peaks.motor > offsets.cva.peaks.motor,
      noOr67dRestoresTrace: offsets.noOr67d.hash === offsets.intact.hash,
      closedLoopReconnect: arms.reconnect.hash === intact.hash,
    })
  return {
    scope:
      '6 s intact body; recorded 400 ms afferents and 29.6 s no cue component assay. Transfer and oviposition require separate lineage audit.',
    short,
    arms,
    offsets,
    checks,
    allPassed: Object.values(checks).every(Boolean),
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const gitHead = git('rev-parse', '--short', 'HEAD')
  const gitDirty =
    git(
      'status',
      '--porcelain',
      '--untracked-files=no',
      '--',
      'thirst_circuit',
      'audit',
      'reproduction',
      'unified',
      'motor',
      'tools/build_social.py',
    ) !== ''
  const res = runSocialPathway({ short: process.argv.includes('--short') })
  console.log('checks', JSON.stringify(res.checks))
  const pos = process.argv.indexOf('--out')
  if (pos >= 0) {
    const path = process.argv[pos + 1]
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(
      path,
      JSON.stringify(
        { gitHead, gitDirty, socialSha256: sha(readFileSync('thirst_circuit/social.json')), ...res },
        null,
        2,
      ) + '\n',
    )
  }
  if (!res.allPassed) process.exitCode = 1
}
