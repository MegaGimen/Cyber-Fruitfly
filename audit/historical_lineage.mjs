// Independent linkage of the archived parent and child records. Verifies
// origin and recorded accounting, not causality or trajectory equivalence.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {basename,join} from 'node:path'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const reports=fileURLToPath(new URL('../results/audit/',import.meta.url))
const root=join(reports,'survival-phase15')
const json=f=>JSON.parse(readFileSync(f))
const sha=b=>createHash('sha256').update(b).digest('hex')
function checkCompressed(b){
  assert.equal(sha(gunzipSync(b.subarray(64))),b.subarray(0,64).toString())
}
const source=json(join(reports,'phase14_reproduction_lineage.json'))
const p=source.parentSummary,z=source.offspringEclosion
const initial=p.initialLedgers,end=p.postLayLedgers,files=z.artifacts
assert.equal(source.gitHead,'524c0f7')
assert.equal(source.gitDirty,false)
assert.ok(['femaleSpermReceived','femaleSpermStored','femaleSpermUsed','femaleEggsArrayLen',
           'worldDeposited','worldBroodLen','worldOffspring'].every(k=>initial[k]===0))
assert.ok(initial.maleSpermLeft>0 && end.femaleSpermReceived===initial.maleSpermLeft-end.maleSpermLeft)
assert.ok(end.femaleSpermStored>0&&end.femaleSpermUsed>0&&end.worldDeposited>0)
assert.ok(p.lockedAtSec>0 && p.lockedAtSec<p.spermTransferAtSec &&
  p.spermTransferAtSec<p.unlockedAtSec && p.unlockedAtSec<p.laidAtSec)
for(const k of ['egg','t0','end']){
  const b=readFileSync(join(root,'f1-origin',basename(files[k+'File'])))
  assert.equal(sha(b),files[k+'Sha256'])
  if(k!=='egg')checkCompressed(b)
}
const egg=json(join(root,'f1-origin','egg.json'))
for(const k of ['fatherGlobalId','motherGlobalId','lineageId','eggUuid','laidAtSec']){
  assert.equal(egg[k],p[k])
  assert.equal(egg[k],z[k])
}
assert.equal(egg.eggRecord.mother,initial.femaleId)
assert.equal(egg.eggRecord.stage,0)
assert.deepEqual(z.transitions.map(x=>x.stage),[1,2,3,4,5])
assert.ok(z.transitions.every((x,i,t)=>x.age>(t[i-1]?.age??0)))
const all=readdirSync(root).filter(k=>/^f1-\d+$/.test(k)).sort((a,b)=>+a.slice(3)-b.slice(3))
let previous=[],last
for(const folder of all){
 const h=json(join(root,folder,'state.json')),r=json(join(root,folder,'record.json'))
 const bytes=readFileSync(join(root,folder,basename(h.file)))
 checkCompressed(bytes)
 assert.equal(sha(bytes),h.sha)
 assert.equal(+folder.slice(3),r.ageSec)
 for(const [k,v] of Object.entries(h)) assert.deepEqual(r[k],v)
 for(const k of ['lineageId','eggUuid','offspringGlobalId']) assert.equal(r[k],z[k])
 assert.equal(r.sourceSha,files.endSha256)
 assert.ok(r.commit.startsWith(source.gitHead))
 assert.equal(r.ms,Math.round((z.birthTimeSec+r.ageSec)*1000))
 assert.deepEqual(r.history.slice(0,previous.length),previous)
 assert.equal(r.history.at(-1).ageSec,r.ageSec)
 previous=r.history
 last=r
}
assert.ok(last.firstFood.ageSec>z.offspringObservedSec&&last.firstFood.foodNL>0)
assert.ok(last.firstRecovery.ageSec>last.firstFood.ageSec&&last.firstRecovery.energy>last.preFood.energy+.01)
assert.ok(last.current.foodNL>=last.firstFood.foodNL&&last.current.alive&&last.maxError<1e-6)
console.log(JSON.stringify({model:source.gitHead,egg:p.eggUuid,offspring:last.offspringGlobalId,
  savedStates:all.length,rows:last.history.length,firstFoodAge:last.firstFood.ageSec,
  recoveryAge:last.firstRecovery.ageSec,stopAge:last.ageSec,foodNL:last.current.foodNL,
  pureWaterNL:last.current.waterNL,energy:last.current.energy,bodyWater:last.current.water,
  nurseryTransfer:true,scope:'Archived model. The egg produced by this pair went to a separate nursery. No claim about the current controller.'},null,2))
