// Compare free, tethered and sensory preparations. Only the physical
// mouth geometry, aperture and hydraulic state can withdraw liquid.
// Wiring contrasts are post-neural and never inject a pump command.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [repo,out,scene='pool',ticks='500',spec='',mask='']=process.argv.slice(2)
const N=Number(ticks)
assert.ok(repo&&out&&!existsSync(out)&&Number.isInteger(N)&&N>0)
const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8'}).trim()
const load=k=>import(pathToFileURL(resolve(repo,k+'.mjs')))
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {prepare}=await load('integrated/room_catalog')
const {max,min,abs,tanh}=Math
const {sensorLevel}=await load('labella/wet')
const cfg=prepare(scene)
const cut=Object.fromEntries(mask.split(',').filter(Boolean).map(k=>[k,true]))
const opt=new Set(spec.split(',').filter(Boolean))
for(const k of opt)assert.ok(['tether','padElectrode','lipElectrode','hinge','lobes','quiet','noTouch'].includes(k),k)
const w=new CandidateRoom(cfg,{cut}),a=w.flies[0],b=a.brain,m=b.mouth,feed=b.feeding,c=a.thirstCandidate.circuit,g=c.gustation
const hash=()=>createHash('sha256'), neural=hash(),motion=hash(),sensing=hash()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const d={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
 initial:cfg,scene,cut,spec,ticks:N,complete:false,sensorLevel,
 scope:'Intervention controls in a separate test. Tether holds trunk from 500 ms. Both limb and oral sensory probes deliver the same water stimulus as a continuously wetted organ, from t=0 even without mechanical contact. No change to liquid surface, taste adaptation, volume, hydraulic flow or neural outputs. Hinge and lobes are hypothetical independent effectors with the preexisting motor gains. They remove MN9 from that actuator only, never substitute another activity for it. Not used in the public room.',
 first:{},last:{},durations:{},maxima:{},minima:{},frames:[],events:[],reservoirError:0,maxError:0}
assert.ok(!d.gitDirty)
if(opt.has('tether')){
 const integrate=a.mech.integrate
 a.mech.integrate=function(...args){
  if(w.ms===510)d.fixture={x:a.x,y:a.y,yaw:a.yaw}
  integrate.apply(this,args)
  if(!d.fixture)return
  Object.assign(a,{...d.fixture,z:0,vz:0,turn:0,speed:0})
  Object.assign(a.body,{vx:0,vy:0,rot:0})
 }
}
const oral=b.oral
let maskFoot,maskLip
b.oral=(s,...args)=>{
 maskFoot=Number(s.waterPads[0]>0)+2*Number(s.waterPads[1]>0)
 maskLip=Number(s.waterLips[0]>0)+2*Number(s.waterLips[1]>0)
 if(opt.has('padElectrode'))s.waterPads.fill(1)
 if(opt.has('lipElectrode'))s.waterLips.fill(1)
 if(opt.has('noTouch'))s.waterLips.fill(0)
 if(opt.has('quiet'))s.waterPads.fill(0)
 const ret=oral.call(b,s,...args)
 if(opt.has('hinge'))m.hinge=tanh(1.8*c.mn4)
 if(opt.has('lobes')){
  m.lab[0]=tanh(c.labL*1.8)*(s.oral?.gate??1)
  m.lab[1]=tanh(c.labR*1.8)*(s.oral?.gate??1)
 }
 if(opt.has('hinge')||opt.has('lobes'))m.open=min(1,max(0,1.4*m.hinge*.5*(m.lab[0]+m.lab[1])))
 return ret
}
const list=['GNG228','ANXXX462a','GNG042','GNG175','GNG585','GNG108','GNG120','GNG588','GNG414','GNG015','GNG017','MN9','MN4a','MN4b','MN6','MN7']
const groups=list.map(k=>[k,c.g.byType.get(k)])
const stock=()=>w.food.reduce((r,y)=>r+150*y.amount,0),amount=stock()
const base=a.digest.volume*150
let prev=0,draw=0
const state={}
const event=(k,v)=>{
 if(v){d.first[k]??=w.ms;d.last[k]=w.ms;d.durations[k]=(d.durations[k]??0)+10}
 if(Boolean(v)!==Boolean(state[k]))d.events.push([w.ms,k,Boolean(v)])
 state[k]=v
}
for(let i=0;i<N;i++){
 w.step()
 const s=a.stimulus,q=a.digest,j=a.jaw.last,ms=w.ms
 const food=a.stats.foodNL,water=a.stats.waterNL,x=amount-stock()
 const v={ms,foot:maskFoot,lip:maskLip,sensedPad:max(...s.waterPads),sensedLip:max(...s.waterLips),
    T1:g.waterTerminals[0],T2:g.waterTerminals[1],L1:g.waterTerminals[2],L2:g.waterTerminals[3],gain:g.ppkGain,release:max(...g.waterRelease),
    lb3a:max(...c.lb3aIdx.map(k=>c.v[k])),buccal:c.motif.water,highSug:c.motif.sugar,
    mn9:c.mn9,mn4:c.mn4,labL:c.labL,labR:c.labR,spread:s.oral?.gate??1,hinge:m.hinge,left:m.lab[0],right:m.lab[1],
    open:m.open,angle:a.proboscis,low:j?.low??null,postLow:j?.valve?.low??null,
    pressure:feed.swallow,chamber:150*q.volume,crop:150*q.crop,water,food,draw:x,newDraw:x-draw,intake:food+water-prev,
    body:a.thermal.water,X:a.x,Y:a.y,Z:a.z,yaw:a.yaw,walking:b.legs.activity}
 for(const [k,ix] of groups)v[k]=max(...ix.map(z=>c.v[z]))
 d.reservoirError=max(d.reservoirError,abs(v.draw+base-v.chamber-food-water));d.maxError=max(d.maxError,w.maxError)
 assert.ok(v.newDraw<1e-8||max(...s.lipTouch)>0,'Withdrawal without real contact')
 if(opt.has('tether')&&ms>=510)assert.ok(d.fixture&&v.X===d.fixture.x&&v.Y===d.fixture.y)
 for(const [key,num] of Object.entries(v))if(num!==null){
   assert.ok(Number.isFinite(num),key)
   d.maxima[key]=max(d.maxima[key]??-Infinity,num)
   d.minima[key]=min(d.minima[key]??Infinity,num)
 }
 event('physicalPad',maskFoot>0);event('physicalLip',max(...s.lipTouch)>0)
 event('draw',v.newDraw>1e-8);event('swallow',v.intake>1e-8)
 event('abovePlane',j&&j.low>sensorLevel)
 event('release',v.release>0);event('pressure',v.pressure>0.001)
 event('MN9',v.mn9>0.05);event('open',v.open>0.05)
 sensing.update(JSON.stringify([maskFoot,maskLip,...g.waterTerminals,...g.waterRelease]))
 neural.update(JSON.stringify([v.mn9,v.mn4,v.labL,v.labR,v.buccal,v.pressure,v.lb3a,v.GNG108,v.GNG228]))
 motion.update(JSON.stringify([ms,v.X,v.Y,v.Z,v.yaw,v.angle,v.open,x,food,water]))
 d.columns??=Object.keys(v)
 if(ms<=2500||i%5===0||i===N-1)d.frames.push(Object.values(v).map(x=>x===null?null:Number(x.toPrecision(8))))
 if(i===N-1)d.end=v
 prev=food+water;draw=x
}
d.gitDirty=!clean();d.complete=true;d.integrity=!d.gitDirty&&d.maxError<1e-7&&d.reservoirError<1e-7
d.sensing=sensing.digest('hex');d.neural=neural.digest('hex');d.motion=motion.digest('hex')
writeFileSync(out+'.part',JSON.stringify(d)+'\n')
renameSync(out+'.part',out)
console.log(scene,spec,cut,'water',d.end.water,'food',d.end.food,'lip',d.last.physicalLip,'pad',d.last.physicalPad,'draw',d.last.draw,'swallow',d.last.swallow,'MN9',d.last.MN9,'error',d.reservoirError)
assert.ok(d.integrity)
