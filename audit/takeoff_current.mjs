// Passive inspection of takeoff volleys and the actual motor output.
// Initial energy/water and release match launch_pathway.mjs. No motor
// current, flight time or desired direction is sent to the animal.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [repo,out,condition='depleted',seconds='40',mask='']=process.argv.slice(2)
const ticks=+seconds*100
assert.ok(out&&!existsSync(out)&&Number.isInteger(ticks)&&ticks>0)
const read=k=>JSON.parse(readFileSync(resolve(repo,k)))
const get=k=>import(pathToFileURL(resolve(repo,k)))
const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const {CandidateRoom}=await get('thirst_circuit/candidate.mjs')
const {scene}=await get('survival3/layout.mjs')
const {prepare}=await get('integrated/room_catalog.mjs')
const {projectors}=await get('motor/subgraph.mjs')
const {project,mean}=await get('motor/connect.mjs')
const init=read('motor/initiation.json')
const {P}=projectors(init)
const cfg=['depleted','open','normal'].includes(condition)?scene(1,1,'normal'):prepare(condition)
if(condition==='depleted'||condition==='open')cfg.food=[]
if(condition==='depleted')Object.assign(cfg.flies[0],{energy:.38,water:.72})
const cut=Object.fromEntries(mask.split(',').filter(Boolean).map(s=>[s,true]))
const w=new CandidateRoom(cfg,{cut}),a=w.flies[0],b=a.brain
const l=b.environment.flight,v=b.wings
const key=k=>init.groups[k].map(id=>init.cells[id].slice(0,2))
const hash=()=>createHash('sha256')
const d={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  condition,ticks,cut,initial:cfg.flies[0],units:{drive:key('drive'),lower:key('lower'),leg:key('legIN'),long:key('long'),jump:key('jump')},
  scope:'No current clamps. The slow contribution is the previous terminal value, since the leg relay reaches TTMn one sample later. Reconstructed conductances and elapsed times are readouts only.',
  complete:false,peaks:{},first:{},at:{},frames:[],events:[],motorCount:0,flightMS:0,maxError:0,maxMotorError:0,maxProjectionError:0,
  driveAtMax:[],relayAtMax:[],upperAtMax:[]}
assert.ok(!d.gitDirty&&l.terminal.shared&&l.terminal===v.terminal)
const {abs,max,tanh}=Math
const h=hash()
const pair=()=>new Float64Array(2)
const slow=pair(),vis=pair(),posts=pair(),gf=pair(),long=pair(),chemical=pair()
const save=()=>{writeFileSync(out+'.part',JSON.stringify(d,null,2)+'\n');renameSync(out+'.part',out)}
for(let i=0;i<ticks;i++){
 slow.set(l.terminal.current)
 w.step()
 P['legIN>jump'](l.legIN,posts.fill(0),(cut.inhibitoryTTM?1:-1)/122)
 P['drive>jump'](l.drive,posts,1/60)
 project['gf>jump'](v.gf,vis.fill(0),1/105)
 gf.set(vis)
 project['long>jump'](v.long,vis,1/48)
 long.set(vis)
 project['gfc>jump'](v.gfc,vis,1/86)
 const sample={ms:w.ms,energy:a.e,water:a.thermal.water,AKH:a.h.akh,arousal:b.environment.arousal,
   wake:a.sleep.wake,OA:l.oa,drive:l.driveMean,maxDrive:max(...l.drive),upper:l.wingSignal,lower:mean(l.lower),
   inhibit:mean(l.inhibit),leg:mean(l.legIN),legMax:max(...l.legIN),preMax:max(...l.buf.legIN),
   long:mean(v.long),giant:mean(v.gf),jump:l.legSignal,wing:b.power,stroke:a.body.stroke,
   z:a.z,support:a.mech.foot,flights:a.thorax.air.total}
 for(let j=0;j<2;j++){
  const gap=cut.fastGap?0:1.8*v.gf[j]
  chemical[j]=vis[j]+slow[j]
  d.maxProjectionError=max(d.maxProjectionError,abs(posts[j]-l.buf.jump[j]),abs(chemical[j]-v.buf.jump[j]))
  const predicted=cut.TTMn||cut.flight?0:max(0,tanh(13*(chemical[j]+gap-.34)))
  d.maxMotorError=max(d.maxMotorError,abs(predicted-v.jump[j]),abs(l.jump[j]-v.jump[j]))
  Object.assign(sample,{['newContact'+j]:posts[j],['lagged'+j]:slow[j],['giantChemical'+j]:gf[j],
    ['longContact'+j]:long[j]-gf[j],['gfc'+j]:vis[j]-long[j],['electrical'+j]:gap,
    ['post'+j]:v.buf.jump[j]+gap,['TTM'+j]:v.jump[j]})
 }
 sample.inputMax=max(sample.post0,sample.post1)
 d.columns??=Object.keys(sample)
 const row=Object.values(sample)
 assert.ok(row.every(Number.isFinite))
 if(sample.inputMax>(d.peaks.inputMax??-Infinity)){
   d.driveAtMax=[...l.drive]
   d.relayAtMax=[...l.legIN]
   d.upperAtMax=[...l.upper]
 }
 for(const [k,val]of Object.entries(sample)){
   if(val>(d.peaks[k]??-Infinity)){d.peaks[k]=val;d.at[k]=w.ms}
   if(val>0)d.first[k]??=w.ms
 }
 d.maxError=max(d.maxError,w.maxError)
 if(sample.jump>0)d.motorCount++
 if(a.airborne || (a.z>.6&&a.stimulus.foot<.1&&b.flight>.05))d.flightMS+=10
 h.update(JSON.stringify(row))
 if(i%20===0||i===ticks-1||w.ms===d.first.jump||w.ms===d.first.flights)d.frames.push(row.map(x=>+x.toPrecision(9)))
 if(w.ms===4000){d.firstFourSeconds={...d.peaks};save()}
 if(w.ms%10000===0){save();console.log(w.ms, sample.flights,d.peaks.inputMax,d.peaks.jump,d.flightMS)}
}
d.digest=h.digest('hex')
d.checks={transfer:d.maxMotorError<1e-12,projection:d.maxProjectionError<1e-12,
  version:clean()&&git('rev-parse','HEAD')===d.gitHead,conservation:d.maxError<1e-5}
d.integrity=Object.values(d.checks).every(Boolean)
d.complete=true
save()
console.log(condition,d.checks,d.maxMotorError,d.maxProjectionError,d.peaks.inputMax,d.peaks.jump,d.flightMS)
if(!d.integrity)process.exitCode=1
