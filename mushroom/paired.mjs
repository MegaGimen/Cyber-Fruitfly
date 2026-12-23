import {addPulse}from './combine.mjs'
import {groups}from './pulse.mjs'
import {Observation}from '../central/record.mjs'
import {DropRoom}from '../meniscus/room.mjs'
import {prepare}from '../meniscus/scenes.mjs'
import {join}from '../central/room.mjs'
import {membrane}from '../unified/nerve_readout.mjs'
import {readFileSync,writeFileSync,renameSync}from 'node:fs'
import {createHash}from 'node:crypto'
import assert from 'node:assert/strict'
const d=new URL('../results/unified/',import.meta.url).pathname
const measured=JSON.parse(readFileSync(d+'mushroom/input.json'))
const orig=JSON.parse(readFileSync(d+'central/releases.json')).find(q=>q.key==='rivals')
const out=d+'mushroom/paired.json',tmp=process.env.CYBER_VINEGAR_PAIR??out+'.partial'
const check=process.argv.includes('--check'),pilot=process.argv.includes('--pilot')
const saved=check?JSON.parse(readFileSync(out)):process.argv.includes('--resume')?JSON.parse(readFileSync(tmp)):[]
const save=p=>{writeFileSync(p+'.tmp',JSON.stringify(saved)+'\n');renameSync(p+'.tmp',p)}
const hash=()=>createHash('sha256')
const plans=[
 ['natural',-1,null],['split',-1,null],['low',0,null],['high',1,null],
 ...['DM1','kc','PPL101','MBON11','CRE021'].map(c=>['off-'+c,1,c]),
 ['sensitise',1,null],['restore',1,null],
]
function make(one){
 if(!one){
  const replay=new Observation('rivals')
  return {w:replay.w,step:()=>replay.next(),frame:()=>replay.frame}
 }
 const start=prepare('rivals')
 start.flies=start.flies.slice(0,1)
 const w=join(new DropRoom(start))
 return {w,step:()=>w.step(),frame:()=>null}
}
function run(plan){
 const {solo,arm,cut,level,seed}=plan
 const {w,step,frame}=make(solo)
 const states=w.flies.map((a,j)=>{
   assert.equal(a.sex,'M')
   const n=a.rival.core
   const sample=arm==='natural'?null:addPulse(a,seed+j,level,j===0?cut:null,!j&&arm==='sensitise')
   const obs={id:a.id,input:null,stimuli:0,total:0,early:0,post:0,first:{},counts:{},peak:{},sampling:[]}
   return {a,n,sample,obs,events:hash(),body:hash()}
 })
 const record=hash()
 while(w.ms<900){
   step()
   if(!solo&&w.ms<=800)record.update(JSON.stringify(frame()))
   for(const {a,n,obs,events,body} of states){
    assert.equal(n.clock,w.ms*10)
    assert.equal(n,a.central.port.cns)
    assert.equal(a.rival.steps,w.ms/10)
    events.update(String(w.ms)+':')
    events.update(Buffer.from(n.raster().buffer))
    const posture=[w.ms,a.x,a.y,a.z,a.yaw,a.e,a.thermal.water,a.mech.foot,a.proboscis,a.muscle.song,a.rival.left,a.rival.right,a.stats.foodNL,a.stats.waterNL,a.stats.flights]
    assert.ok(posture.every(Number.isFinite))
    body.update(JSON.stringify(posture))
    obs.total+=n.fired
    if(w.ms<=100)obs.early+=n.fired
    if(w.ms>600)obs.post+=n.fired
    const note=(k,count)=>{
      if(count)obs.first[k]??=w.ms
      obs.counts[k]=(obs.counts[k]??0)+count
    }
    for(const [name,v]of Object.entries(groups)){
      const num=v.reduce((s,i)=>s+n.spikes[i],0)
      note(name,num)
      if(['MBON11','PPL101','CRE021','AVLP727m'].includes(name)){
       for(const id of v){
        note(String(n.graph.ids[id]),n.spikes[id])
        obs.peak[name]=Math.max(obs.peak[name]??0,membrane(n,id)+52)
       }
      }
    }
    for(const k of ['v2LN36','ORN_DA1','pC1cluster','VA1v_adPN','LgAG1','DNp60','DNpe050','left','right','tactile'])note(k,a.rival.counts[k]??0)
    for(const k of ['LgAG2','LB3b','LB3c','MN9','MN7'])note(k,a.palate.primary.counts[k])
    if(w.ms%100===0)obs.sampling.push(posture)
   }
 }
 if(cut)assert.equal(states[0].obs.counts[cut],0)
 const reference=record.digest('hex')
 if(!solo&&level<0)assert.equal(reference,orig.frames)
 return {reference,agents:states.map(({a,n,sample,obs,events,body},j)=>{
  const expected=measured.find(q=>q.spec.seed===seed+j&&q.spec.arm===(level===0?'low':level===1?'high':'off'))
  obs.input=sample?sample.fingerprint():hash().digest('hex')
  obs.stimuli=sample?.requested??0
  assert.equal(obs.input,expected.input)
  assert.equal(obs.stimuli,expected.requested)
  for(const k of Object.keys(obs.peak))obs.peak[k]=+obs.peak[k].toFixed(6)
  return {...obs,events:events.digest('hex'),body:body.digest('hex'),food:a.stats.foodNL,water:a.stats.waterNL,flights:a.stats.flights}
 })}
}
let i=0
for(const solo of [false,true])for(const seed of [0,1,2,3]){
 if(pilot&&seed)break
 let natural,high
 for(const [arm,level,cut]of plans){
  if(pilot&&!['natural','split','high','restore'].includes(arm))continue
  const plan={solo,seed,arm,level,cut}
  let item=saved[i]
  if(!item||check&&(process.argv.includes('--all')||seed===0)){
    const x=run(plan)
    if(check)assert.deepEqual(x,item.result)
    else{item={plan,result:x};saved.push(item);if(!pilot)save(tmp)}
  }
  assert.deepEqual(item.plan,plan)
  const r=item.result
  if(arm==='natural')natural=r
  if(arm==='split')assert.deepEqual(r,natural)
  if(arm==='high')high=r
  if(arm==='restore')assert.deepEqual(r,high)
  const a=r.agents[0]
  console.log(i++,+solo,seed,arm,a.stimuli,a.total,...['DM1','kc','MBON11','PPL101','CRE021','AVLP727m','LgAG1','pC1cluster','MN9'].map(k=>a.counts[k]),a.peak.CRE021,a.peak.AVLP727m,+(natural.agents[0].body===a.body))
  globalThis.gc?.()
 }
}
assert.equal(i,saved.length)
if(!pilot){assert.equal(i,88);if(!check)save(out)}
