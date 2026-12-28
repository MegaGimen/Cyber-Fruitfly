// Continue one documented F1 individual in its own, unchanged nursery. No stimulation,
// storage reset or accelerated clock. --root points to the archived simulation checkout.
import { readFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { basename, resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const args = process.argv.slice(2)
function option(key) {
  const i = args.indexOf('--' + key)
  if (i < 0 || !args[i+1] || args[i+1].startsWith('--')) throw Error('Missing --' + key)
  return args[i+1]
}
const root = resolve(option('root')), src = resolve(option('artifacts')), out = resolve(option('out-dir'))
const hours = Number(option('hours'))
assert.ok(Number.isFinite(hours) && hours > 0 && src !== out)
const json = file => JSON.parse(readFileSync(file, 'utf8'))
const digest = b => createHash('sha256').update(b).digest('hex')
const report = json(option('lineage')), lineage = report.offspringEclosion
const git = (...argv) => execFileSync('git', ['-C',root,...argv], {encoding:'utf8'}).trim()
const commit = git('rev-parse', 'HEAD')
assert.equal(commit,git('rev-parse', report.gitHead + '^{commit}'))
assert.equal(git('status','--porcelain','--untracked-files=no'),'','Use a clean frozen checkout')
const artifact = key => join(src,basename(lineage.artifacts[key+'File']))
for (const key of ['egg','t0','end']) assert.equal(digest(readFileSync(artifact(key))),lineage.artifacts[key+'Sha256'])
const egg = json(artifact('egg'))
for (const k of ['lineageId','fatherGlobalId','motherGlobalId','eggUuid']) assert.equal(egg[k],lineage[k])
const load = file => import(pathToFileURL(join(root,file)).href)
await load('unified/native_node.mjs')
const {CandidateRoom} = await load('thirst_circuit/candidate.mjs')
const {saveCandidate, restoreCandidate} = await load('thirst_circuit/checkpoint.mjs')
const {setup} = await load('unified/scenes.mjs')
const factory = () => ({w:new CandidateRoom({...setup('nursery'),seed:340171,brood:[]})})
const rawTag = 'phase14-same-version-lineage'
const tag = digest(JSON.stringify([commit,process.versions.node,lineage.offspringGlobalId,lineage.artifacts.endSha256,'offspring-1']))
const birth = Math.round(lineage.birthTimeSec*1000), end = birth + Math.round(hours*3600000)
mkdirSync(out,{recursive:true})
const header = join(out,'state.json')
let state
if (existsSync(header)) {
  if (!args.includes('--resume')) throw Error('Existing checkpoint. Specify --resume.')
  const head=json(header)
  assert.equal(head.tag,tag)
  const bytes=readFileSync(join(out,basename(head.file)))
  assert.equal(digest(bytes),head.sha)
  state=restoreCandidate(bytes,factory,tag)
  assert.equal(state.w.ms,head.ms)
} else {
  if(args.includes('--resume')) throw Error('No state.json')
  state=restoreCandidate(readFileSync(artifact('end')),factory,rawTag)
  const a=state.w.flies[0]
  assert.equal(+a.e.toFixed(6),lineage.eEnd)
  assert.equal(+a.thermal.water.toFixed(6),lineage.wEnd)
  assert.equal(a.stats.foodNL,0)
  assert.equal(a.stats.waterNL,0)
  state.meta={startMs:state.w.ms,firstFood:null,firstDrink:null,firstLip:null,preFood:null,preDrink:null,
    firstRecovery:null,history:[],pathMm:0,airTicks:0,checkpoints:0}
}
const {w,meta:m}=state,a=w.flies[0]
assert.equal(w.flies.length,1)
assert.equal(a.id,lineage.offspringId)
assert.equal(a.sex,lineage.offspringSex)
assert.equal(a.thirstCandidate.circuit.g.n,lineage.offspringCircuitNodes)
assert.ok(end>=w.ms)
const atom=(file,data)=>{
 const tmp=file+'.'+process.pid+'.part'
 writeFileSync(tmp,data);renameSync(tmp,file)
}
const snap=()=>({ageSec:(w.ms-birth)/1000,alive:a.alive,water:a.thermal.water,energy:a.e,
  foodNL:a.stats.foodNL,waterNL:a.stats.waterNL,swallowedNL:a.thermal.fluid.swallowed,
  ingestedEnergy:a.thermal.fluid.ingestedEnergy,stored:a.digest.stored,crop:a.digest.crop,
  sips:a.digest.sips,flights:a.thorax.air.total,x:a.x,y:a.y,light:w.light,wake:a.sleep.wake})
const checkpoint=()=>{
 m.checkpoints++
 const file='child-'+(m.checkpoints%2)+'.v8.gz'
 const bytes=saveCandidate(state,tag)
 atom(join(out,file),bytes)
 const status={commit,node:process.versions.node,tag,ms:w.ms,file,sha:digest(bytes),
  lineageId:lineage.lineageId,offspringGlobalId:lineage.offspringGlobalId,eggUuid:lineage.eggUuid,
  sourceSha:lineage.artifacts.endSha256,ageSec:(w.ms-birth)/1000}
 atom(header,JSON.stringify(status,null,2)+'\n')
 atom(join(out,'record.json'),JSON.stringify({...status,...m,current:snap(),cause:a.vital?.cause??null,maxError:w.maxError},null,2)+'\n')
 console.log('checkpoint',JSON.stringify(snap()))
 globalThis.gc?.()
}
const period=300000
let due=w.ms+period
let lastLog=Date.now()
if(!m.history.length)m.history.push(snap())
while(w.ms<end && a.alive) {
 const px=a.x,py=a.y,pw=a.thermal.water,pe=a.e
 w.step()
 m.pathMm+=Math.hypot(a.x-px,a.y-py)
 m.airTicks+=+Boolean(a.thorax.air.airborne)
 if(!Number.isFinite(a.e+a.thermal.water+a.x+a.y+a.z)||!(w.maxError<1e-5))throw Error('Invalid state at '+w.ms)
 if(!m.firstLip && a.jaw.last?.hit.some(i=>i>=0))m.firstLip=snap()
 if(!m.firstFood && a.stats.foodNL>0){
   m.preFood={water:pw,energy:pe};m.firstFood=snap()
 }
 if(!m.firstDrink && a.stats.waterNL>0){
   m.preDrink={water:pw,energy:pe};m.firstDrink=snap()
 }
 // Observational endpoint only. The model never receives these measurements.
 if(!m.firstRecovery && ((m.firstFood && a.e>m.preFood.energy+0.01) ||
    (m.firstDrink && a.thermal.water>m.preDrink.water+0.01)))m.firstRecovery=snap()
 if(w.ms>=due || !a.alive || w.ms>=end){
   m.history.push(snap());checkpoint();due=w.ms+period
   if(args.includes('--until-recovery') && m.firstRecovery && (w.ms-birth)/1000>=m.firstRecovery.ageSec+300) break
 }
 if(Date.now()-lastLog>60000){console.log('progress',JSON.stringify(snap()));lastLog=Date.now()}
}
console.log('end',JSON.stringify(snap()))
