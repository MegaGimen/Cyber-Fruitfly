// Test whether an ongoing meal is held by neural memory, ongoing sensory
// input or simple mechanics. Resume an actual meal and compare exactly
// the same pose and fluid inventory. No target or desired food is supplied.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const opt = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d)
const root = resolve(opt('--source', '.')),
  start = opt('--start'),
  out = opt('--out'),
  ticks = Number(opt('--ticks', 300))
assert.ok(start && out && !existsSync(out) && Number.isInteger(ticks) && ticks >= 100)
const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim()
const sha = () => createHash('sha256')
const source = (k) => import(pathToFileURL(resolve(root, k)))
const h = JSON.parse(readFileSync(resolve(start, 'state.json')))
const bin = readFileSync(resolve(start, h.name))
const { scene } = await source('survival3/layout.mjs')
const { restoreCandidate } = await source('thirst_circuit/checkpoint.mjs')
const { CandidateRoom, UNIFIED_G } = await source('thirst_circuit/candidate.mjs')
const peptide = process.argv.includes('--dsk')
const identity = process.argv.includes('--identity')
const legs = process.argv.includes('--legs')
const washout = process.argv.includes('--washout')
assert.ok([peptide, identity, legs, washout].filter(Boolean).length <= 1, 'Keep the separate experiments independent')
assert.ok(!(peptide && identity), 'Use either a dose substitution or an identity lesion')
const ratios = peptide ? JSON.parse(readFileSync(new URL('./dsk_measurement.json',import.meta.url))) : null
const original = peptide ? UNIFIED_G.edgeW.slice() : null
const counts = peptide ? UNIFIED_G.inSum.slice() : null
const current = git('rev-parse', 'HEAD')
const clean = () => !git('status', '--porcelain', '--untracked-files=no')
assert.equal(git('rev-parse', h.gitHead), current)
assert.ok(clean() && h.mode === 'normal')
const cfg = scene(1, 1, h.mode)
assert.equal(h.seed, cfg.seed)
const r = {
  gitHead: current,
  gitDirty: false,
  complete: false,
  harness: sha()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  checkpoint: { ms: h.ms, tag: h.tag, hash: sha().update(bin).digest('hex') },
  ticks,
  scope:
    'Acute interventions on a free animal in the original room. Distinguish source withdrawal and delayed swallow, and the mechanics of crop filling. Sampled presynaptic drive is a structural snapshot, not an integration over a substep.',
  arms: {},
  checks: {},
}
function save() {
  writeFileSync(out + '.part', JSON.stringify(r, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max, abs } = Math
const qmean = (x) => x.reduce((s, v) => s + v, 0) / x.length
const peak = (x) => x.reduce((s, v) => max(s, v), 0)
const compact = (v) => +v.toFixed(9)
function trial(cut, gain = null) {
  const { w } = restoreCandidate(bin, () => ({ w: new CandidateRoom(structuredClone(cfg)), meta: {} }), h.tag)
  assert.ok(w.ms === h.ms && w.flies.length === 1)
  const a = w.flies[0],
    c = a.thirstCandidate.circuit,
    brain = a.brain,
    t = c.gustation,
    p = a.reproductive.engagement
  const get = (k) => Array.from(c.g.byType.get(k) ?? [])
  const sites = new Set()
  if (gain) {
    assert.equal(c.g,UNIFIED_G)
    const [which, factor] = gain
    for (const i of [...get('LB3b'),...get('LB3c')]) sites.add(i)
    for (const i of [...get('LgAG2'),...get('LgLG4')])
      if (which==='all' || (which==='front' && c.g.nodes[i].leg<2)) sites.add(i)
    for (let k=0;k<original.length;k++)
      if(sites.has(c.g.srcIdx[k])) c.g.edgeW[k]=original[k]*factor
  }
  const summary = (k) => qmean(get(k).map((i) => c.v[i]))
  function afferents(type) {
    const table = {}
    for (const to of get(type)) {
      const denom = c.g.dendriticLoad[to] || c.g.inSum[to]
      for (const [i, n] of c.g.incoming[to]) {
        const k = c.g.nodes[i].type
        const fraction = gain && sites.has(i) ? gain[1] : 1
        table[k] = (table[k] ?? 0) + (c.v[i] * n * fraction) / denom
      }
    }
    return Object.entries(table)
      .sort((a, b) => abs(b[1]) - abs(a[1]))
      .slice(0, 9)
  }
  const projection = () =>
    Object.fromEntries(['MN9', 'MN7', 'GNG588', 'GNG228', 'GNG108'].map((t) => [t, afferents(t)]))
  const read = () => ({
    ms: w.ms,
    x: a.x,
    y: a.y,
    z: a.z,
    yaw: a.yaw,
    water: a.thermal.water,
    energy: a.e,
    waterNL: a.stats.waterNL,
    foodNL: a.stats.foodNL,
    sourceNL: a.stats.intakeBySource.reduce((y, v) => y + v, 0),
    oralNL: a.digest.volume * 150,
    cropNL: a.digest.crop * 150,
    gutWaterNL: a.thermal.fluid.gut,
    overflow: a.thermal.fluid.overflow,
    AKH: a.h.akh,
    insulin: a.h.insulin,
    satiety: a.h.satiety,
    ISN: summary('ISN'),
    BiT: summary('PRW004'),
    RA: summary('PRW075'),
    IPC: summary('IPC'),
    tasteWater: peak(t.water),
    lipSugar: peak(t.sweet),
    legSugar: peak(t.tarsal),
    segments: peak(t.segments),
    LB3a: summary('LB3a'),
    LB3b: summary('LB3b'),
    LB3c: summary('LB3c'),
    LgAG2: summary('LgAG2'),
    LgLG4: summary('LgLG4'),
    GNG588: summary('GNG588'),
    GNG228: summary('GNG228'),
    GNG108: summary('GNG108'),
    GNG175: summary('GNG175'),
    GNG458: summary('GNG458'),
    MN9: c.mn9,
    MN4: c.mn4,
    labL: c.labL,
    labR: c.labR,
    gate: a.oral.gate,
    open: brain.mouth.open,
    valve: +!!a.jaw.last?.valve,
    sourceIndex: a.jaw.last?.index ?? -1,
    lips: peak(a.stimulus.lipTouch),
    activity: p.curl,
    aspDrive: peak(c.aspDrive),
    aspLeft: p.terminal.total[0],
    aspRight: p.terminal.total[1],
    ...(identity ? {
      glucose: a.endocrine.glucose, dsk: a.h.dsk,
      MP1B: qmean(a.thirstCandidate.sulfakinin.v.subarray(0, 2)),
      MP3: qmean(a.thirstCandidate.sulfakinin.v.subarray(2)),
    } : {}),
  })
  const s = {
    cut,
    transmission: peptide ? { gain, altered:sites.size, legDrive:[...t.tarsal],
      fourth:[...t.segments.slice(0,6)], distal:[...t.segments.slice(6)],
      distalMM:[...a.stimulus.distalMM], fourthMM:[...a.stimulus.fourthMM] } : undefined,
    pads: legs ? {
      distalMM: [...a.stimulus.distalMM], fourthMM: [...a.stimulus.fourthMM],
      tasteAge: [...t.adapt], input: [...t.tarsal],
      ascending: get('LgAG2').map(i => [c.g.nodes[i].bodyId, c.g.nodes[i].leg, c.v[i]]),
    } : undefined,
    start: read(),
    incoming: projection(),
    lastDrawMs: null,
    drawTicks: 0,
    lipTicks: 0,
    activeSourceTicks: 0,
    lateDrawNL: 0,
    lateSwallowedNL: 0,
    miss: 0,
    maxError: 0,
    samples: [],
    stock: w.food.map((f) => f.amount),
  }
  if (!r.columns) r.columns = Object.keys(s.start)
  assert.ok(s.start.open > 0 && a.alive, 'Checkpoint must be within an active meal')
  Object.assign(w.cut, cut)
  const sig = sha()
  // A receptor lesion removes current. It does not discard an already
  // charged membrane. Predict EVERY unpowered substep from its initial
  // voltage, comparing without a tolerance or a rounding step.
  const controls = washout ? c.g.nodes.flatMap((n, i) => {
    const type = n.type
    const group = ['LgAG2', 'LgLG4', 'LB3b', 'LB3c'].includes(type)
    const cutHere = cut[type] || (type === 'LgAG2' && cut.atGRN) ||
      (type === 'LgLG4' && cut.stGRN) || cut.bodyIds?.includes(n.bodyId)
    return group && cutHere ? [{i, type, bodyId:n.bodyId, from:c.v[i], expected:c.v[i]}] : []
  }) : []
  const decay = 1 - Math.exp(-(0.01/4)/0.007)
  if(washout) s.membrane={control:controls, comparisons:0,mismatches:0,maxError:0}
  const beforeSources = [...a.stats.intakeBySource]
  let b = s.start
  for (let step = 0; step < ticks; step++) {
    w.step()
    for (const z of controls) {
      for (let j=0;j<4;j++) z.expected+=decay*(0-z.expected)
      z.actual=c.v[z.i]
      s.membrane.comparisons++
      if (z.expected!==z.actual) s.membrane.mismatches++
      s.membrane.maxError=max(s.membrane.maxError,abs(z.expected-z.actual))
    }
    const t = read(),
      row = Object.values(t)
    if (!row.every(Number.isFinite))
      throw Error('nonfinite fields ' + Object.keys(t).filter((k) => !Number.isFinite(t[k])))
    const draw = t.sourceNL - b.sourceNL
    if (draw > 1e-9) {
      s.drawTicks++
      if (!t.valve || t.sourceIndex < 0 || a.stats.intakeBySource[t.sourceIndex] <= beforeSources[t.sourceIndex])
        s.miss++
      s.lastDrawMs = t.ms
    }
    if (t.lips > 0) s.lipTicks++
    if (t.valve) s.activeSourceTicks++
    if (step >= Math.floor(ticks / 2)) {
      s.lateDrawNL += draw
      s.lateSwallowedNL += t.waterNL + t.foodNL - b.waterNL - b.foodNL
    }
    for (let k = 0; k < w.food.length; k++) beforeSources[k] = a.stats.intakeBySource[k]
    assert.ok(a.alive)
    s.maxError = max(s.maxError, w.maxError)
    sig.update(JSON.stringify(row))
    if (step % 10 === 9 || step < 5) s.samples.push(row.map(compact))
    b = t
  }
  s.digest = sig.digest('hex')
  s.end = b
  s.totalDrawNL = b.sourceNL - s.start.sourceNL
  s.totalSwallowedNL = b.waterNL + b.foodNL - s.start.waterNL - s.start.foodNL
  s.massError = abs(s.totalDrawNL - s.totalSwallowedNL - (b.oralNL - s.start.oralNL))
  s.stockLostNL = s.stock.map((v, j) => (v - w.food[j].amount) * 150)
  s.sourceError = abs(s.stockLostNL.reduce((a, b) => a + b) - s.totalDrawNL)
  if (legs) s.terminal = get('LgAG2').map(i => [c.g.nodes[i].bodyId, c.g.nodes[i].leg, c.v[i]])
  s.lastInput = projection()
  return s
}
const interventions = peptide ? {
  opticalLip: ['lip', ratios.panel7G.lightOverStarved],
  opticalFront: ['front', ratios.panel7G.lightOverStarved],
  opticalAll: ['all', ratios.panel7G.lightOverStarved],
  refedFront: ['front', ratios.panel7G.refedOverStarved],
  refedAll: ['all', ratios.panel7G.refedOverStarved],
} : {}
if(peptide) r.transfer = {
  sha:ratios.sha256, clamp:'Acute changes of projection amplitudes at an ongoing meal, without changing the physical input or any somatic rate at re-entry. Only the isolated labellar effect at 100 mM was measured in the cited experiment. The timing and other locations are hypothetical.',
}
// Distinguish anatomically ascending from segmental foot afferents. The
// Gr5a driver does not span both. Peptide release and acute receptor loss
// must be kept separate since the pool persists after release is blocked.
const byLeg = (legs) => ({
  bodyIds: UNIFIED_G.nodes.filter(n => n.type === 'LgAG2' && legs.includes(n.leg)).map(n => n.bodyId),
})
const identities = legs ? {
  noFront: byLeg([0,1]),
  noMid: byLeg([2,3]),
  noHind: byLeg([4,5]),
  noLeft: byLeg([0,2,4]),
  noRight: byLeg([1,3,5]),
  noAscendingIds: byLeg([0,1,2,3,4,5]),
  noAscending: { atGRN: true },
  noDNReturn: { noDNReturn: true },
  noANReturn: { noANReturn: true },
  noTasteReturn: { noTasteReturn: true },
} : identity ? {
  noAscending: { atGRN: true },
  noSegmental: { stGRN: true },
  noLabellarSweet: { LB3b: true, LB3c: true },
  noSegmentalOrLabellarSweet: { stGRN: true, LB3b: true, LB3c: true },
  noAscendingOrLabellarSweet: { atGRN: true, LB3b: true, LB3c: true },
  noLegSweet: { atGRN: true, stGRN: true },
  noMP1B: { DNp62: true },
  noRelease: { noDskRelease: true },
  noFrontReceptor: { noDskProleg: true },
  noDskReceptors: { dskReceptors: true },
} : {}
if (identity) r.identity = 'Same frozen meal. No substitution of a Gr5a, glucose or DSK response amplitude. The aggregate terminal cuts are upper bounds, not genetic equivalences.'
const washoutArms = {
  intact: {},
  noFront: byLeg([0,1]),
  noAscendingIds: byLeg([0,1,2,3,4,5]),
  noAscending: {atGRN:true},
  noSegmental: {stGRN:true},
  noLabellarSweet: {LB3b:true, LB3c:true},
  reconnect: {},
}
for (const [name, cut] of Object.entries(washout ? washoutArms : {
  intact: {},
  ...Object.fromEntries(Object.keys(interventions).map(k=>[k,{}])),
  ...identities,
  noTarsi: { tarsus: true },
  noLips: { labellar: true },
  noTaste: { taste: true },
  noPiezo: { Piezo: true },
  legsOffStretchOff: { tarsus: true, Piezo: true },
  noMN9: { MN9: true },
  noRA: { PRW075: true },
  noBit: { BiT: true },
  reconnect: {},
})) {
  let arm
  try { arm = trial(cut,interventions[name]) }
  finally { if(peptide) UNIFIED_G.edgeW.set(original) }
  r.arms[name] = arm
  console.log(
    name,
    arm.totalDrawNL.toFixed(5),
    arm.lateDrawNL.toFixed(5),
    arm.end.open.toFixed(5),
    arm.end.MN9.toFixed(5),
    arm.lastDrawMs,
  )
  save()
  globalThis.gc?.()
}
const q = r.arms,
  rows = Object.values(q)
if(washout) {
  const decayArms=rows.filter(arm=>arm.membrane.control.length)
  r.scope='Only an electrical test. Zero input predicts the exact passive decay of pre-existing receptor membrane potential for each step. The original all-stock and exact zero-state fields are unchanged in the separate meal reports.'
  r.checks = {
    sameStart:rows.every(s=>JSON.stringify(s.start)===JSON.stringify(q.intact.start)),
    reconnect:q.intact.digest===q.reconnect.digest,
    byCategory:q.noAscending.digest===q.noAscendingIds.digest,
    eachTested:decayArms.length===5 && decayArms.every(s=>s.membrane.control.some(z=>z.from>0)),
    perSample:decayArms.every(s=>s.membrane.comparisons===ticks*s.membrane.control.length && !s.membrane.mismatches),
    noDrive:decayArms.every(s=>s.membrane.maxError===0),
    integrity:rows.every(s=>s.miss===0 && s.massError < 1e-6 && s.sourceError < 1e-6 && s.maxError < 1e-5),
  }
  r.complete=true
  r.allPassed=Object.values(r.checks).every(Boolean)
  assert.ok(clean() && git('rev-parse','HEAD')===r.gitHead)
  save()
  console.log(r.checks)
  process.exit(r.allPassed?0:1)
}
r.checks = {
  identicalStart: rows.every((s) => JSON.stringify(s.start) === JSON.stringify(q.intact.start)),
  reconnect: q.intact.digest === q.reconnect.digest,
  integrity: rows.every((s) => s.miss === 0 && s.massError < 1e-6 && s.sourceError < 1e-6 && s.maxError < 1e-5),
  liquidLeft: rows.every((s) => s.stock.every((v, i) => 150 * v > s.stockLostNL[i])),
  actuator: q.intact.lateDrawNL > 0 && q.noMN9.lateDrawNL < 1e-7,
  noChemicalLatch: q.noTaste.lateDrawNL < 1e-7,
}
if(peptide) {
  r.checks.sameState=rows.every(s=>JSON.stringify(s.start)===JSON.stringify(q.intact.start))
  r.checks.sameLoads=UNIFIED_G.inSum.every((x,i)=>x===counts[i])
  r.checks.restored=UNIFIED_G.edgeW.every((x,i)=>x===original[i])
}
r.outcome = {
  needsTarsalTaste: q.noTarsi.lateDrawNL < 1e-7,
  needsLipTaste: q.noLips.lateDrawNL < 1e-7,
  stretchEffectNL: q.noPiezo.totalDrawNL - q.intact.totalDrawNL,
  durationEffectMs: (q.noPiezo.drawTicks - q.intact.drawTicks) * 10,
}
if (legs) {
  r.checks.samePads = rows.every(s => JSON.stringify(s.pads) === JSON.stringify(q.intact.pads))
  r.checks.byLeg = rows.every(s => s.terminal.every(([id,,rate]) => !s.cut.bodyIds?.includes(id) || rate === 0))
  r.checks.byCategory = q.noAscendingIds.digest === q.noAscending.digest
  r.checks.earlyActive = q.intact.pads.ascending.some(([,,rate]) => rate > 0)
}
if (identity || legs) {
  // Keep the legacy all-stock criterion even if another dish ran dry
  // before this checkpoint. Report the consumed source separately.
  const reservoir = q.intact.stockLostNL.map((v,i) => v > 1e-9 ? i : -1).filter(i => i >= 0)
  r.outcome.withdrawalReservoirs = reservoir
  r.checks.mealHasSupply = reservoir.length > 0 && rows.every(s => reservoir.every(i =>
    150 * s.stock[i] > s.stockLostNL[i]))
}
if (identity) {
  r.checks.ascSilent = q.noAscending.end.LgAG2 === 0
  r.checks.segSilent = q.noSegmental.end.LgLG4 === 0
  r.checks.labSilent = q.noLabellarSweet.end.LB3b === 0 && q.noLabellarSweet.end.LB3c === 0
  r.checks.mpSilent = q.noMP1B.end.MP1B === 0
}
r.allPassed = Object.values(r.checks).every(Boolean)
r.complete = true
assert.ok(clean() && git('rev-parse', 'HEAD') === r.gitHead)
save()
console.log(r.checks, r.outcome)
if (!r.allPassed) process.exitCode = 1
