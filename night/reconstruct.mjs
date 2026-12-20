// Replay one completed life up to the registered interval of interest.
// Only this audit reads the old trajectory. None of it enters the simulator.
import {Habitat} from '../habitat/world.mjs'
import {environment,sample} from '../habitat/daily.mjs'
import {freeze,resume,revision} from '../habitat/checkpoint.mjs'
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mean} from '../motor/connect.mjs'
import assert from 'node:assert/strict'
const id='1-01-normal'
const origin=JSON.parse(await readFile(new URL('../results/cohort/'+id+'.json',import.meta.url)))
assert.equal(origin.revision,revision)
const H=3600000
const source=origin.cfg
const path=join(tmpdir(),'cf-night-'+revision.slice(0,12))
await mkdir(path,{recursive:true,mode:0o700})
async function atomic(file,bytes){
 const tmp=file+'.part'
 await writeFile(tmp,bytes)
 await rename(tmp,file)
}
const elapsedFile=join(path,'verified.json')
let w=new Habitat(source),time=0,wall=0,cpu=0,lastPeak=0
try{
 const check=JSON.parse(await readFile(elapsedFile))
 assert.equal(check.id,id); assert.equal(check.revision,revision)
 assert.ok(check.hour>0&&check.hour<=15)
 time=check.hour
 w=resume(await readFile(join(path,'base-'+time+'.gz')),source)
 assert.equal(w.ms,H*time)
 wall=check.wall;cpu=check.cpu;lastPeak=check.peakKiB
}catch(e){if(e.code!=='ENOENT')throw e}
const start=performance.now(),usage=process.cpuUsage()
const statistics=()=>{
 const u=process.cpuUsage(usage)
 return {wall:wall+(performance.now()-start)*.001,cpu:cpu+1e-6*(u.user+u.system),peakKiB:Math.max(lastPeak,process.resourceUsage().maxRSS)}
}
const compare=()=>assert.deepEqual(JSON.parse(JSON.stringify(sample(w))),origin.trace[Math.round(w.ms/300000)])
compare()
const a=w.flies[0],t=a.thorax,rows=[],events=[]
const labels='time dt x y z verticalSpeed foot forward beat amplitude force spikes optic unloaded mood oa ready initiation motor reach extension flex ceiling side pressed starts landed'.split(' ')
const rounded=x=>+x.toFixed(6)
let prev=t.landed,top=t.ceilingHits
const startHour=15,endHour=16
for(let h=time;h<endHour;h++){
 const until=(h+1)*H
 const initial=t.air.total
 if (h===startHour){prev=t.landed;top=t.ceilingHits}
 while(w.ms<until){
   const ms=w.stepUntil(environment(w,until))
   if(w.ms%300000===0) compare()
   if(h!==startHour)continue
   // Keep a full 30-second diagnostic, including the first transition
   // from a supported stance. Other episodes have individual summaries.
   const f=a.brain.wings,u=a.brain.environment.flight
   if(t.air.total>initial&&!rows.length) {
      console.log('recording begins at',w.t)
   }
   if(t.air.total>initial&&(!rows.length||w.t<rows[0][0]+30)){
     const q=[w.t,ms,a.x,a.y,a.z,a.vz,a.mech.foot,a.speed,a.body.frequency,a.body.stroke,a.mech.wingForce,t.pulses,mean(f.flow),f.unloaded,u.evidence,u.oa,u.ready,u.output,f.tonic,f.reach,t.extension,t.flex,t.ceilingHits-top,a.mech.side,a.mech.strike,t.air.total,t.landed]
     assert.equal(q.length,labels.length)
     rows.push(q.map(rounded))
   }
   if(t.landed>prev){
    const e=t.events.at(-1)
    assert.equal(prev+1,t.landed)
    assert.ok(e.touch&&e.impulse>0)
    events.push({...e,ceilingSubsteps:t.ceilingHits-top})
    top=t.ceilingHits
    prev=t.landed
   }
   if(w.ms===15*H+1200000)await atomic(join(path,'early.gz'),freeze(w))
 }
 if(h<startHour){
   await atomic(join(path,'base-'+(h+1)+'.gz'),freeze(w))
   await atomic(elapsedFile,JSON.stringify({hour:h+1,id,revision,...statistics()}))
 }
 console.log(id,h+1,t.air.total,t.landed,t.repeat,t.resolved,statistics().cpu)
}
assert.equal(events.length,origin.trace[endHour*12].flies[0].motor.landings-origin.trace[startHour*12].flies[0].motor.landings)
const target=new URL('../results/night/reconstruction.json',import.meta.url)
const value={id,revision,startHour,endHour,comparedAtFiveMinutes:192,...statistics(),labels,rows,events}
await atomic(target.pathname,JSON.stringify(value)+'\n')
