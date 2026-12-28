// A time-locked observer of the source of spikes to DNa12. All replays
// see exactly the sensory trajectory produced by the intact reference.
import assert from 'node:assert/strict'
import {execFileSync}from'node:child_process'
import {readFileSync,existsSync,writeFileSync,renameSync} from 'node:fs'
import {createHash}from'node:crypto'
import {resolve}from'node:path'
import {pathToFileURL}from'node:url'
const [root,condition,count,out]=process.argv.slice(2)
const ticks=Number(count)
assert.ok(out&&Number.isInteger(ticks)&&ticks>0&&!existsSync(out))
const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const load=k=>import(pathToFileURL(resolve(root,k)))
const graph=k=>JSON.parse(readFileSync(resolve(root,'thirst_circuit',k+'.json')))
const {prepare}=await load('integrated/room_catalog.mjs')
const {scene}=await load('survival3/layout.mjs')
const {CandidateRoom}=await load('thirst_circuit/candidate.mjs')
const {makeBank,integrateRelease}=await load('thirst_circuit/release_bank.mjs')
const {readCourtPool}=await load('thirst_circuit/court_projection.mjs')
const db=graph('court_inputs'), rate=graph('engagement').reference.referenceHz
const w=new CandidateRoom(condition==='normal'?scene(1,1,'normal'):prepare(condition))
const a=w.flies.find(v=>v.sex==='M'), t=a.thirstCandidate, c=t.court, d=c.convergence
const label='PLP092'
const slots=db.groups.middle.flatMap((v,j)=>db.cells[v][1]===label?[j]:[])
assert.equal(slots.length,1)
const slot=slots[0]
const sources=[]
for(const [name,edges]of Object.entries(db.edges)){
  const [bank,k]=name.split('>')
  if(k!=='middle')continue
  const links=[]
  for(let j=0;j<edges.length;j+=3){
    if(edges[j]!==slot)continue
    const index=edges[j+1], id=db.groups[bank][index]
    const [body,type,,sign]=db.cells[id]
    links.push([index,edges[j+2]*sign,type,body])
  }
  if(!links.length)continue
  const when=db.maps[bank]?'mapped':'atProjection'
  sources.push({bank,links,when,old:new Float64Array(db.groups[bank].length)})
}
// Sample at the actual summation boundary. In particular, the flight
// preparation may already have been updated since the previous world
// tick. A passive read of the scratch buffer preserves the same array,
// values, loop order and clocks, with no write to any membrane.
let observations=0
const scratch=d.u
Object.defineProperty(d,'u',{configurable:true,get(){
  for(const g of sources)if(g.when==='atProjection')g.old.set(readCourtPool(a,g.bank))
  observations++
  return scratch
}})
const keys=['intact','frontal',...sources.map(x=>x.bank),'restore']
const probes=Object.fromEntries(keys.map(k=>[k,makeBank(1)]))
const result={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'),
 condition,ticks,body:db.cells[db.groups.middle[slot]][0],slot,complete:false,
 scope:'Isolated presynaptic projections on a single PLP092 neuron in the original setup. Each named arm removes only that input to a shadow voltage. Body, movement and other cells remain controlled by the reference.',
 source:sources.map(({bank,when,links})=>[bank,when,links.length]),maxError:0,
 maxCharge:{},maxInput:0,bouts:[],readout:{},postsynaptic:[]}
assert.ok(!result.gitDirty)
const {max,abs}=Math
const save=()=>{writeFileSync(out+'.tmp',JSON.stringify(result,null,2)+'\n');renameSync(out+'.tmp',out)}
let history=[],highest=0
for(let i=0;i<ticks;i++){
 w.step()
 const all={frontal:c.front.output.middle[slot]},byType={}
 let q=all.frontal
 for(const g of sources){
   const v=g.when==='mapped'?d.mapped[g.bank]:g.old
   const origin=q
   for(const [index,weight,type]of g.links){
     const charging=weight*v[index]
     q+=charging
     byType[type]=(byType[type]??0)+charging
   }
   all[g.bank]=q-origin
 }
 result.maxError=max(result.maxError,abs(q-scratch[slot]))
 result.maxInput=max(result.maxInput,q)
 if(result.maxError>1e-7)throw Error(JSON.stringify({ms:w.ms,expected:scratch[slot],q,all}))
 for(const k of keys){
   integrateRelease(probes[k],0,q-(all[k]??0),rate)
   if(k==='intact'||k==='restore'){
     for(const key of ['total','count'])assert.equal(probes[k][key][0],d.spikes[key][slot])
   }
 }
 for(const [k,value] of Object.entries(all))result.maxCharge[k]=max(result.maxCharge[k]??-Infinity,value)
 const event=a.reproductive.engagement.terminal
 const item={
    ms:w.ms,q,all,types:Object.entries(byType).sort((a,b)=>abs(b[1])-abs(a[1])).slice(0,6),
    vm:d.spikes.vm[slot],count:d.spikes.count[slot],position:[a.x,a.y,a.z,a.yaw],
    expansion:a.stimulus.expansion,peers:w.flies.filter(x=>x!==a).map(x=>[x.x,x.y,x.z,x.yaw])}
 history.push(item)
 if(history.length>21)history.shift()
 if(item.count)result.bouts.push(item)
 if(q>highest){highest=q;result.maximum=item}
 if(event.events[0]||event.events[1]){
   result.postsynaptic.push({ms:w.ms,history:[...history]})
   console.log('crossing',w.ms,q,item.types.slice(0,3),d.spikes.total[slot])
 }
 if(i%500===499){console.log('frame',i+1,q,d.spikes.total[slot]);save()}
}
for(const [key,p]of Object.entries(probes)) result.readout[key]=p.total[0]
Object.defineProperty(d,'u',{configurable:true,writable:true,value:scratch})
result.observations=observations
result.checks={singleRead:observations===ticks,replay:result.readout.intact===d.spikes.total[slot],charge:result.maxError<1e-8,unchanged:clean()&&result.gitHead===git('rev-parse','HEAD')}
result.integrity=Object.values(result.checks).every(Boolean)
result.complete=true
save()
console.log(result.readout,result.checks)
