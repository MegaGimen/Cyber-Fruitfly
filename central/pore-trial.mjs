// The same initial geometry under alternative mappings of sensation.
// Only the normal contact and intake model can alter either liquid ledger.
import {graph}from '../unified/native_node.mjs'
import {Observation}from './record.mjs'
import {IntakeLedger}from '../labella/ledger.mjs'
import {additional}from '../meniscus/scenes.mjs'
import {maskCount}from '../bristle/tips.mjs'
import previous from '../results/unified/central/gap.json' with{type:'json'}
import {readFileSync,writeFileSync,renameSync}from 'node:fs'
import {createHash}from 'node:crypto'
import assert from 'node:assert/strict'
const dir=new URL('../results/unified/central/',import.meta.url).pathname
const check=process.argv.includes('--check'),pilot=process.argv.includes('--pilot')
const more=process.argv.includes('--map')
const output=dir+(more?'maps':'pores')+'.json'
const tmp=process.env.CYBER_PORES??output+'.partial'
const saved=check?JSON.parse(readFileSync(output)):process.argv.includes('--resume')?JSON.parse(readFileSync(tmp)):[]
const store=p=>{writeFileSync(p+'.tmp',JSON.stringify(saved)+'\n');renameSync(p+'.tmp',p)}
const comparison=more?[
 ['reference',{}],['axis',{frame:'axis'}],['oblique',{deg:60}],['middleShort',{I:'short'}],
 ['middleLong',{I:'long'}],['longOnly',{longOnly:true}],['swap',{mapId:701}],['swapB',{mapId:1297}],['swapC',{mapId:4281}]]:[
 ['tissue',null],['onlyTouch',{surfaceTaste:true}],['onlyTaste',{surfaceTouch:true}],
 ['both',{}],['timed',{timed:true}],['restore',null]]
const active=more?['dropHalf','dropSip','dropWater','dropFruit']:additional.map(v=>v[0])
function run(key,cfg){
 const room=new Observation(key,cfg),w=room.w,[a]=w.flies
 const h=createHash('sha256'),ref=previous.find(x=>x.key===key)
 const mass=new IntakeLedger(w)
 const first={},sum={},peak={},start=[]
 const wiring=a.central.field?.correspondence??null
 assert.equal(a.central.port.cns.graph.links,graph.links)
 const hash=createHash('sha256')
 for(let i=0;i<80;i++){
   const old=w.food[0].amount
   room.next()
   if(room.end<=ref.prefix)h.update(JSON.stringify(room.frame))
   mass.tick(w)
   const d=a.palate.primary,n=a.central.port.cns,b=a.palate.lobes.dendrites,f=a.central.field
   assert.equal(w.ms*10,n.clock)
   assert.equal(w.ms,d.steps*10)
   const physicallyWet=a.jaw.last?.index>=0
   assert.ok(old===w.food[0].amount||physicallyWet)
   if(f&& !cfg.surfaceTaste){
    if(!f.wet.some(Boolean))assert.ok(!d.grnSweet.some(Boolean)&&!d.grnWater.some(Boolean))
    if(f.chemicals[0].pure)assert.ok(!d.grnSweet.some(Boolean))
    else assert.ok(!d.grnWater.some(Boolean))
   }
   const note=(label,x)=>{
    if(x)first[label]??=w.ms
    sum[label]=(sum[label]??0)+x
    peak[label]=Math.max(peak[label]??0,x)
   }
   note('pore',f?maskCount(f.wet[0])+maskCount(f.wet[1]):0)
   note('touchCommand',b.active)
   note('skin',+physicallyWet)
   note('bristles',b.output[0]+b.output[1])
   note('waterRequest',d.rank.slice(d.base).reduce((z,x)=>z+x,0))
   note('sweetRequest',d.rank.slice(d.foot.length,d.base).reduce((z,x)=>z+x,0))
   for(const [k,v]of Object.entries(d.counts))note(k,v)
   note('draw',+(old>w.food[0].amount))
   note('gulp',+(a.stats.waterNL+a.stats.foodNL>0))
   if((!first.pore||first.pore===w.ms)&&(!first.skin||first.skin===w.ms))start.push([a.x,a.y,a.z,a.yaw])
   hash.update(Buffer.from(n.raster().buffer))
 }
 const prefix=h.digest('hex')
 if(!cfg)assert.equal(prefix,ref.digest)
 const acc=mass.finish();assert.ok(acc.maxError<1e-5)
 return {wiring,first,sum,peak,early:start.slice(0,8),prefix,events:hash.digest('hex'),acc}
}
let j=0
for(const key of active){
 if(pilot&&!['dropHalf','dropSip'].includes(key))continue
 let reference
 for(const [arm,cfg]of comparison){
  if(pilot&&!['tissue','both','timed','reference'].includes(arm))continue
  let t=saved[j]
  if(!t||check&&(process.argv.includes('--all')||key==='dropSip'||key==='dropHalf')){
    const r=run(key,cfg)
    if(check)assert.deepEqual(t.r,r)
    else{t={key,arm,cfg,r};saved.push(t);if(!pilot)store(tmp)}
  }
  assert.deepEqual([t.key,t.arm,t.cfg],[key,arm,cfg])
  reference??=t.r
  if(arm==='restore')assert.deepEqual(t.r,reference)
  assert.deepEqual(t.r.early,reference.early)
  const {first,sum,acc}=t.r
  console.log(j++,key,arm,first.pore,first.skin,sum.bristles,sum.LB3a,sum.LB3b+sum.LB3c,sum.MN6,sum.MN7,sum.MN9,acc.subjects[0].drawn,acc.subjects[0].swallowed)
  globalThis.gc?.()
 }
}
if(!pilot)assert.equal(j,more?36:48)
if(!check&&!pilot)store(output)
