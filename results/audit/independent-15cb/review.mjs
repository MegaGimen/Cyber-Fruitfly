import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const load = f => import(pathToFileURL(resolve(f + '.mjs')))
const { CandidateRoom, ppk28Response } = await load('thirst_circuit/candidate')
const { prepare } = await load('integrated/scenes')
const { saveCandidate, restoreCandidate } = await load('thirst_circuit/checkpoint')
const { mealNL } = await load('endocrine/hydration')
const sha = () => createHash('sha256')
const out = {
  gitHead: execFileSync('git', ['rev-parse','HEAD'], {encoding:'utf8'}).trim(),
  node: process.version, harness: sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  receptor: [0,0.1,0.2,0.399,0.4,0.5,1].map(M=>({M,old:ppk28Response(M,{priorPpk28Tail:true}),current:ppk28Response(M)}))
}
const record = (key,data) => {
  out[key] = data
  writeFileSync(process.argv[2], JSON.stringify(out,null,2)+'\n')
  console.log(key,JSON.stringify(data).slice(0,300))
  globalThis.gc?.()
}
function factory(seed,prior,form='normal') {
  const cfg=prepare('thirstSolo')
  cfg.seed=seed
  if (form!=='normal') for(const f of cfg.food){ f[form]=true; f.molarity=0 }
  return {w:new CandidateRoom(cfg,{cut:prior?{priorPpk28Tail:true}:{}})}
}
for (const form of ['pure','water']) {
  const {w}=factory(4119,false,form)
  record('construct_'+form,w.food.map(({pure,molarity,aqueous,sweetness,protein,aroma})=>({pure,molarity,aqueous,sweetness,protein,aroma})))
}
const pools = a => a.thirstCandidate.circuit.gustation
const state = a => ({wetFast:[...pools(a).wetFast],wetSlow:[...pools(a).wetSlow],x:a.x,y:a.y,yaw:a.yaw})
const records=[]
for(const prior of [true,false]){
  const obj=factory(4119,prior), {w}=obj, a=w.flies[0]
  let firstWaterSignal=null
  while(w.ms<24000) {
    w.step()
    if(a.stimulus.waterFoot>0.5 || Math.max(...a.stimulus.waterLips)>0.5) firstWaterSignal??=w.ms
  }
  assert.equal(firstWaterSignal,null)
  const data={...state(a),ms:w.ms,foodNL:a.stats.foodNL,waterNL:a.stats.waterNL}
  records.push({prior,data,snap:saveCandidate(obj,'pre-water')})
  record('pre_'+(prior?'old':'current'),data)
}
for(const rec of records)for(const swap of [false,true]){
  const {w}=restoreCandidate(rec.snap,()=>factory(4119,rec.prior),'pre-water')
  const a=w.flies[0], c=a.thirstCandidate.circuit, q=pools(a)
  const donor=records.find(x=>x.prior!==rec.prior)
  if(swap) for (const key of ['wetFast','wetSlow']) q[key].set(donor.data[key])
  const trace={prior:rec.prior,swap,start:state(a),firstFootMs:null,firstLipMs:null,firstIntakeMs:null,lipMs:0,peakMeanLB3a:0}
  const begin=w.food[2].amount
  while(w.ms<30000){
    w.step()
    if(a.stimulus.waterFoot>0.5) trace.firstFootMs??=w.ms
    if(Math.max(...a.stimulus.waterLips)>0.5){trace.firstLipMs??=w.ms;trace.lipMs+=10}
    if(a.stats.waterNL>0)trace.firstIntakeMs??=w.ms
    const ii=c.g.byType.get('LB3a')
    trace.peakMeanLB3a=Math.max(trace.peakMeanLB3a,ii.reduce((s,j)=>s+c.v[j],0)/ii.length)
  }
  record((rec.prior?'old':'current')+(swap?'Swap':'Keep'),{...trace,waterNL:a.stats.waterNL,waterDrawNL:(begin-w.food[2].amount)*mealNL,foodNL:a.stats.foodNL})
}
const {w}=factory(319421,false),a=w.flies[0],d=w.food[0]
let bout=null
const bouts=[]
while(w.ms<60000){
  w.step()
  const x=a.x-d.x,y=a.y-d.y,r=Math.hypot(x,y),ang=Math.atan2(y,x)
  if(r>d.r+4||a.z>=1){bout=null;continue}
  if(!bout){
    bout={start:w.ms,end:w.ms,minR:r,net:0,abs:0,lo:0,hi:0,prev:ang}
    bouts.push(bout)
  }
  const da=Math.atan2(Math.sin(ang-bout.prev),Math.cos(ang-bout.prev))
  bout.net+=da; bout.abs+=Math.abs(da)
  bout.lo=Math.min(bout.lo,bout.net);bout.hi=Math.max(bout.hi,bout.net)
  bout.end=w.ms;bout.prev=ang;bout.minR=Math.min(bout.minR,r)
}
record('seed319421',{waterNL:a.stats.waterNL,foodNL:a.stats.foodNL,bouts,peakContinuousTurns:Math.max(...bouts.map(b=>(b.hi-b.lo)/(2*Math.PI)))})
