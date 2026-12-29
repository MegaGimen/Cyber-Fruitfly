// Each capture runs in a separate process. Raw JS, projections alone,
// and the batched implementation all start with fresh identical inputs.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {gunzipSync} from 'node:zlib'
import {deserialize} from 'node:v8'
import {resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const script=fileURLToPath(import.meta.url)
const root=resolve(process.argv[2]??'.')
const sha=()=>createHash('sha256')
const git=(...a)=>execFileSync('git',['-C',root,...a],{encoding:'utf8'}).trim()
const hash=file=>sha().update(readFileSync(new URL(file,import.meta.url))).digest('hex')
assert.equal(git('status','--porcelain','--untracked-files=no'),'')
if(process.argv[3]!=='capture'){
 // The V8 serializer can choose an integer or a double tag for the
 // very same Number, even across two unmodified processes. Retain the
 // checksums, verify each payload, and compare every decoded field and
 // typed-array element without a tolerance. All artifact names are local.
 const folder=mkdtempSync(resolve(tmpdir(),'local-iteration-'))
 function snapshot(bytes){
  const raw=gunzipSync(bytes.subarray(64))
  assert.equal(sha().update(raw).digest('hex'),bytes.subarray(0,64).toString('ascii'))
  return deserialize(raw)
 }
 const report={gitHead:git('rev-parse','HEAD'),gitDirty:false,complete:false,node:process.versions.node,
   source:hash('step.cc'),loader:hash('preload.mjs'),test:hash('verify.mjs'),
   scope:'CPU seconds in isolated processes, including model initialization and state checks. Timings are local, not a biological test. The check arm repeats every new numerical output against the original scalar formula.',
   runs:{}}
 const prepare=(name,mode,test)=>{
   const flags=['--expose-gc','--max-old-space-size=201','--max-semi-space-size=3']
   if(mode)flags.push('--import',fileURLToPath(new URL(mode===1?'../retina/preload.mjs':'preload.mjs',import.meta.url)))
   flags.push(script,root,'capture',folder,name)
   const env={...process.env,NODE_OPTIONS:'',CF_KERNEL_VERIFY:'0',CF_STEP_VERIFY:test?'1':'0'}
   const data=JSON.parse(execFileSync(process.execPath,flags,{encoding:'utf8',env}))
   for(const [i,t] of data.trials.entries()){
     const bytes=readFileSync(resolve(folder,name+'-'+i))
     assert.equal(sha().update(bytes).digest('hex'),t.checkpoint)
     const parsed=snapshot(bytes)
     if(name!=='vanilla'){
       const prev=readFileSync(resolve(folder,'vanilla-'+i))
       const base=snapshot(prev)
       assert.deepEqual(parsed,base,'Changed decoded checkpoint in '+name+' '+i)
       t.sameBytes=bytes.equals(prev)
       t.sameState=true
     }
     t.savedObjects=parsed.payload.items.length
   }
   report.runs[name]=data
   console.error(name,data.cpu)
 }
 try {
 prepare('vanilla',0,false)
 prepare('repeat',0,false)
 prepare('projection',1,false)
 prepare('batch',2,false)
 prepare('checked',2,true)
 const records=run=>run.trials.map(({key,count,cut,hash,savedObjects})=>({key,count,cut,hash,savedObjects}))
 const ref=records(report.runs.vanilla)
 for(const x of Object.values(report.runs))assert.deepEqual(records(x),ref)
 report.byteIdentical=Object.values(report.runs).every(x=>x.trials.every(t=>t.sameBytes!==false))
 report.decodedIdentical=true
 for(const key of ['release','motion','project','checked'])assert.ok(report.runs.checked.calls[key]>0)
 assert.equal(git('rev-parse','HEAD'),report.gitHead)
 report.same=true
 report.complete=true
 console.log(JSON.stringify(report,null,2))
 } finally {
   rmSync(folder,{recursive:true,force:true})
 }
}else{
 const load=file=>import(pathToFileURL(resolve(root,file)))
 const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
 const {prepare}=await load('integrated/room_catalog.mjs')
 const {saveCandidate,restoreCandidate}=await load('thirst_circuit/checkpoint.mjs')
 const configurations=[
  ['life',315,{}],['pool',125,{}],['orchard',140,{}],['rivals',70,{T5:true}],
  ['loomFast',112,{T4:true,Dm3:true}],['dropHalf',110,{bodyIds:[10504,17610]}],
  ['dropSip',119,{frontalCells:true,LPLC4:true}],['life',100,{T4:true,T5:true,gradedIntermediates:true}],
 ]
 const trials=[]
 const time=process.cpuUsage()
 for(const [key,count,cut] of configurations){
   const factory=()=>({w:new CandidateRoom(prepare(key),{cut:structuredClone(cut)})})
   let {w}=factory()
   const h=sha()
   const add=q=>{if(q)h.update(new Uint8Array(q.buffer,q.byteOffset,q.byteLength))}
   const addBank=b=>{for(const q of ['vm','current','previous','refractory','count','total','time'])add(b[q])}
   for(let k=0;k<count;k++){
     if(k===Math.floor(count/2)){
       const record=saveCandidate({w},key)
       w=restoreCandidate(record,factory,key).w
     }
     w.step()
     for(const a of w.flies){
       const tc=a.thirstCandidate,c=tc.circuit,z=tc.court
       add(c.v);add(c.vMean)
       add(tc.lplc4.input);add(tc.lplc4.current);add(tc.lplc4.rate);addBank(tc.lplc4.spikes)
       if(z){
        add(z.front.transfer);add(z.front.local);addBank(z.front.spikes)
        add(z.convergence.membrane);addBank(z.convergence.spikes)
        add(z.convergence.reserve?.filtered)
        add(z.pc)
       }
       h.update(JSON.stringify([w.ms,a.x,a.y,a.z,a.yaw,a.thermal.water,a.e,
        a.stats.waterNL,a.stats.foodNL,a.digest.volume,a.brain.mouth.open,a.sleep.wake,
        a.h.insulin,a.h.akh,a.h.dsk,a.thorax.air.total]))
     }
   }
   const bytes=saveCandidate({w},key)
   writeFileSync(resolve(process.argv[4],process.argv[5]+'-'+trials.length),bytes,{flag:'wx'})
   trials.push({key,count,cut,hash:h.digest('hex'),checkpoint:sha().update(bytes).digest('hex')})
   globalThis.gc?.()
 }
 const delta=process.cpuUsage(time)
 process.stdout.write(JSON.stringify({trials,cpu:(delta.user+delta.system)/1e6,
  calls:globalThis[Symbol.for('cyber.iteration.1')]?.counters}))
}
