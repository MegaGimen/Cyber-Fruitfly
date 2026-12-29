// Read-only companion to takeoff_current.mjs. No behavioural intervention.
// Use the same scene, animal and condition. Record current, physical side,
// pulse, contact and impulse separately, including silent unloaded legs.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const [repo,out,condition='depleted',seconds='20',mask='']=process.argv.slice(2)
const ticks=+seconds*100
assert.ok(out&&!existsSync(out)&&Number.isInteger(ticks)&&ticks>0)
const get=k=>import(pathToFileURL(resolve(repo,k)))
const git=(...a)=>execFileSync('git',['-C',repo,...a],{encoding:'utf8'}).trim()
const clean=()=>!git('status','--porcelain','--untracked-files=no')
const {CandidateRoom}=await get('thirst_circuit/candidate.mjs')
const {scene}=await get('survival3/layout.mjs')
const {prepare}=await get('integrated/room_catalog.mjs')
const {side,mean}=await get('motor/connect.mjs')
const cfg=['depleted','open','normal'].includes(condition)?scene(1,1,'normal'):prepare(condition)
if(condition==='depleted'||condition==='open')cfg.food=[]
if(condition==='depleted')Object.assign(cfg.flies[0],{energy:.38,water:.72})
const cut=Object.fromEntries(mask.split(',').filter(Boolean).map(s=>[s,true]))
const w=new CandidateRoom(cfg,{cut}),a=w.flies[0],b=a.brain
const l=b.environment.flight,f=b.wings,t=a.mech.tdt,r=a.mech.stance
const hash=()=>createHash('sha256')
const d={gitHead:git('rev-parse','HEAD'),gitDirty:!clean(),harness:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),
  condition,ticks,cut,initial:cfg.flies[0],physicalOrder:[...side.jump],
  scope:'Current and post-contact state of the same actor after each 10 ms step. Spikes count muscle excitations. TTMn in physical left/right order. Vertical impulse is delta-v in mm/s. No current clamps.',
  complete:false,peaks:{},first:{},at:{},frames:[],motorTicks:0,pulses:[0,0],loaded:[0,0],wingSpikes:0,upward:0,maxError:0,maxOrderError:0}
assert.ok(!d.gitDirty&&l.terminal.shared&&l.terminal===f.terminal)
const {abs,max}=Math
const h=hash()
const save=()=>{writeFileSync(out+'.part',JSON.stringify(d,null,2)+'\n');renameSync(out+'.part',out)}
const pop=x=>{let v=0;while(x){x&=x-1;v++}return v}
for(let i=0;i<ticks;i++){
 const was=[...t.spikes]
 w.step()
 const s={ms:w.ms,z:a.z,vz:a.vz,stroke:a.body.stroke,wingForce:a.mech.wingForce,
   support:a.mech.foot,load:t.support,up:r.impulse*r.force.z,impulse:r.impulse,
   leg:a.drive.leg,upper:l.wingSignal,TTM:l.legSignal,GFC:max(...f.gfc),muscleGFC:max(...t.gfc),
   IFM:max(...f.ifm),onset:max(...f.onset),tonic:f.tonic,DLMin:max(...f.power.dlm.current),
   wingSpikes:f.power.spikes.reduce((sum,x)=>sum+pop(x),0),wing:b.power,flights:a.thorax.air.total}
 for(let j=0;j<2;j++){
  const k=side.jump.indexOf(j),m=j===0?'L':'R'
  const pulse=t.spikes[j]-was[j]
  d.maxOrderError=max(d.maxOrderError,abs(a.drive.twitch[j]-f.jump[k]))
  Object.assign(s,{['TTM'+m]:f.jump[k],['pad'+m]:t.pads[j],['depth'+m]:r.depth[j],['contact'+m]:r.contact[j],
    ['ready'+m]:t.ready[j],['motorBranch'+m]:t.jump[k],['voltage'+m]:t.voltage[j],
    ['calcium'+m]:t.calcium[j],['active'+m]:t.activation[j],['pulse'+m]:pulse})
  d.pulses[j]+=pulse
  d.loaded[j]+=pulse*r.contact[j]
 }
 d.wingSpikes+=s.wingSpikes
 d.upward+=s.up
 if(s.TTM>0)d.motorTicks++
 d.columns??=Object.keys(s)
 const row=Object.values(s)
 assert.ok(row.every(Number.isFinite))
 for(const [k,val] of Object.entries(s)){
   if(val>(d.peaks[k]??-Infinity)){d.peaks[k]=val;d.at[k]=w.ms}
   if(val>0)d.first[k]??=w.ms
 }
 d.maxError=max(d.maxError,w.maxError)
 h.update(JSON.stringify(row))
 if(i%100===0||i===ticks-1||s.pulseL||s.pulseR||s.impulse||w.ms===d.first.flights||w.ms===d.first.wingSpikes||(s.TTM&&d.motorTicks<=50))d.frames.push(row.map(x=>+x.toPrecision(9)))
 if(w.ms%10000===0){save();console.log(w.ms,s.flights,d.pulses,d.loaded,d.upward,d.wingSpikes)}
}
d.digest=h.digest('hex')
d.checks={order:d.maxOrderError===0,version:clean()&&git('rev-parse','HEAD')===d.gitHead,
  conservation:d.maxError<1e-5,contact:d.loaded.every((v,i)=>v<=d.pulses[i])}
d.integrity=Object.values(d.checks).every(Boolean)
d.complete=true
save()
console.log(condition,d.checks,d.pulses,d.loaded,d.upward,d.wingSpikes)
if(!d.integrity)process.exitCode=1
