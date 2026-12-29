// Follow an animal that actually drank, holding the entire initial state
// fixed. Only change pathways at t=0. Distinguish mouth residuals from
// additional withdrawals from the dish and body water saturation.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
const [repo, out, start, ticks = '250'] = process.argv.slice(2)
const N = Number(ticks)
const oral=process.argv[6]==='oral'
assert.ok(out && !existsSync(out) && start && N > 0)
const git = (...cmd) => execFileSync('git', ['-C', repo, ...cmd], { encoding: 'utf8' }).trim()
const load = (k) => import(pathToFileURL(resolve(repo, k + '.mjs')))
const head = git('rev-parse', 'HEAD'),
  clean = () => !git('status', '--porcelain', '--untracked-files=no')
const h = JSON.parse(readFileSync(resolve(start, 'state.json')))
const bytes = readFileSync(resolve(start, h.name))
const { CandidateRoom } = await load('thirst_circuit/candidate')
const { restoreCandidate } = await load('thirst_circuit/checkpoint')
const { scene } = await load('survival3/layout')
const cfg = scene(1, 1, h.mode)
const hash = () => createHash('sha256')
assert.ok(head.startsWith(h.gitHead) && clean() && h.seed === cfg.seed)
const d = {
  gitHead: head,
  gitDirty: !clean(),
  complete: false,
  harness: hash()
    .update(readFileSync(new URL(import.meta.url)))
    .digest('hex'),
  ms: h.ms,
  ticks: N,
  source: hash().update(bytes).digest('hex'),
  scope:
    'Natural history up to the checkpoint. Acute cut only. Downstream muscle and water transfer are not inferred from the stimulus. Negative results retained.',
  arms: {},
}
const save = () => {
  writeFileSync(out + '.part', JSON.stringify(d, null, 2) + '\n')
  renameSync(out + '.part', out)
}
const { max } = Math
function run(cut) {
  const { w } = restoreCandidate(
    bytes,
    () => ({ w: new CandidateRoom(structuredClone(cfg)), meta: {} }),
    h.tag,
  )
  assert.equal(w.ms, h.ms)
  const a = w.flies[0],
    c = a.thirstCandidate.circuit,
    s = a.stimulus,
    q = c.gustation,
    p = a.brain.feeding,
    t = a.thermal,
    f = t.fluid,
    l = a.brain.legs
  const stock = () => w.food.reduce((r, v) => r + v.amount * 150, 0)
  const receptors=['ANXXX462a','GNG042','GNG228','GNG015','GNG017','GNG585','GNG120','GNG472','GNG175','GNG229','GNG108','GNG089','GNG588','GNG054','GNG414','GNG256','GNG094','PhG1a','PhG1b','PhG3','PhG4','MN7']
  const motorGroups=receptors.map(name=>c.g.byType.get(name))
  const read = () => ({
    ms: w.ms,
    cropNL: a.digest.crop * 150,
    body: t.water,
    gut: f.gut,
    stock: stock(),
    mouth: a.digest.volume * 150,
    ingested: f.swallowed,
    water: a.stats.waterNL,
    food: a.stats.foodNL,
    overflow: f.overflow,
    pressure: p.swallow,
    foot: max(...(s.waterPads ?? [0])),
    lip: max(...(s.waterLips ?? [0])),
    input: max(...q.waterTerminals),
    signal: max(...q.waterRelease),
    left: q.waterRelease[0],
    right: q.waterRelease[1],
    lag: max(...q.waterExposure),
    continuous: max(...(q.wetTotalMs ?? q.waterExposure)),
    front: max(q.waterTerminals[0],q.waterTerminals[1]),
    labellar: max(q.waterTerminals[2],q.waterTerminals[3]),
    LB3a: max(...c.lb3aIdx.map((i) => c.v[i])),
    MN9: c.mn9,
    open: a.brain.mouth.open,
    IPC: c.ipcActivity,
    ISN: c.isnActivity,
    BiT: c.bitActivity,
    load: c.cropSensor.opening,
    capacity: a.digest.cavity.limitedSteps,
    x: a.x,
    y: a.y,
    support: a.mech.foot,
    walk: l.activity,
    ...(oral?{
      ...Object.fromEntries(receptors.map((k,j)=>[k,max(...motorGroups[j].map(i=>c.v[i]))])),
      sweetLip:max(...q.sweet),sweetFoot:max(...q.tarsal),tasteInMouth:c.motif.sugar,contact:max(...s.lipTouch),
      activePad:max(...s.tarsal),pressureInput:c.cropSensor.increment.reduce((x,y)=>x+y,0),insulin:a.h.insulin,
      dsk:a.h.dsk, gate:a.oral.gate,foodRemaining:w.food.filter(v=>!v.pure).reduce((x,y)=>x+y.amount*150,0),
      pendingSugar:a.digest.cavity.tract.oralNMol
    }:{}),
  })
  const initial = read(),
    z = { cut, initial, last: {}, peaks: {}, frames: [], seconds: 0 }
  Object.assign(w.cut, cut)
  const removed=oral&&cut.removeDish
  if(removed)for(const dish of w.food){
    dish.removed=(dish.removed??0)+dish.amount
    dish.amount=0
  }
  const actualStart=stock()
  const physical = hash(),
    activity = hash()
  for (let i = 0; i < N; i++) {
    w.step()
    const r = read()
    const row = Object.values(r)
    for (const [k, x] of Object.entries(r)) {
      assert.ok(Number.isFinite(x), k)
      z.peaks[k] = max(z.peaks[k] ?? -Infinity, x)
      if (i >= N - 50) z.last[k] = (z.last[k] ?? 0) + x / Math.min(N, 50)
    }
    z.columns ??= Object.keys(r)
    physical.update(JSON.stringify([w.ms, r.stock, r.ingested, r.open, r.x, r.y, r.cropNL]))
    activity.update(JSON.stringify([w.ms, r.signal, r.LB3a, r.MN9, r.ISN, r.IPC, r.BiT]))
    if (i % 10 === 0 || i === N - 1) z.frames.push(row)
  }
  const end = read()
  z.end = end
  z.drawNL = actualStart - end.stock
  z.ingestedNL = end.ingested - initial.ingested
  z.limited = end.capacity - initial.capacity
  z.maxError = w.maxError
  z.physical = physical.digest('hex')
  z.activity = activity.digest('hex')
  return z
}
const A = d.arms
for (const [name, cut] of Object.entries({
  intact: {},
  noPpk: { ppk28: true },
  noReceptor: { LB3a: true },
  oldGate: { oldCropGate: true },
  noStretch: { Piezo: true },
  noIPC: { IPC: true },
  noBit: { BiT: true },
  noTaste: { taste: true },
  ...(oral?{
    removeDish:{removeDish:true},noSensing:{taste:true,noMalePharynx:true},noSweetFoot:{tarsus:true},
    noLips:{labellar:true},noExternal:{labellar:true,tarsus:true},noThroat:{noMalePharynx:true},
    noSugarThroat:{noMalePhSugar:true},noMotifs:{priorOralMotifs:true},noOut:{noMotifOutput:true},
    noClavicle:{Clavicle:true},noQuasi:{Quasimodo:true},oldName:{GNG228:true},
    noSternum:{Sternum:true}, noRoundtree:{Roundtree:true},noRoundup:{Roundup:true},
    noFdg:{Fdg:true},noMN9:{MN9:true},offInhibition:{GNG015:true,GNG017:true}
  }:{}),
  ...(process.argv[6]==='tails'?{
    hold:{holdWaterTail:true},single:{waterTail:'relax'},pureDecay:{waterTail:'two'},power:{waterTail:'power'},
    lipOnly:{waterFootProxy:true},footOnly:{labellar:true},
    slowRecovery:{wetSlowRecovery:true},decayLipOnly:{waterTail:'two',waterFootProxy:true},
    decaySlow:{waterTail:'two',wetSlowRecovery:true},powerSlow:{waterTail:'power',wetSlowRecovery:true}
    }:{}),
  restore: {},
})) {
  const v = (A[name] = run(cut))
  console.log(
    name,
    v.drawNL.toFixed(4),
    v.ingestedNL.toFixed(4),
    v.last.MN9.toFixed(5),
    v.last.lip.toFixed(4),
    v.limited,
  )
  save()
  global.gc?.()
}
for (const v of Object.values(A)) assert.deepEqual(v.initial, A.intact.initial)
d.checks = {
  clean: clean() && git('rev-parse', 'HEAD') === head,
  conserved: Object.values(A).every((v) => v.maxError < 1e-5),
  replay: A.restore.physical === A.intact.physical && A.restore.activity === A.intact.activity,
  ppk: A.noPpk.peaks.signal === 0,
  ipc: A.noIPC.peaks.IPC === 0,
}
d.outcome = {
  continuedDraw: A.intact.drawNL > 0,
  stopsWithoutPpk: A.noPpk.drawNL < A.intact.drawNL,
  noNewDrawWithoutPpk: A.noPpk.drawNL === 0,
  lessWithStretch: A.intact.drawNL < A.noStretch.drawNL,
}
if(oral){
 d.checks.removed=A.removeDish.drawNL===0
 d.outcome.noSustainedResponse=A.removeDish.last.MN9<.05
 d.outcome.noTasteNoResponse=A.noSensing.last.MN9<.05
 d.scope='Acute perturbations after real free feeding. No numerical change in the simulated animal history before this sample. The dish-removal control preserves material already in the mouth.'
}
d.complete = true
d.integrity = Object.values(d.checks).every(Boolean)
save()
console.log(d.checks, d.outcome)
if (!d.integrity) process.exitCode = 1
