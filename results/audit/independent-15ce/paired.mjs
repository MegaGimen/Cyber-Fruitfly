import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load=f=>import(pathToFileURL(resolve(f+'.mjs')))
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {setup}=await load('unified/scenes')
const {addCourtToLaunch,addLaunchToCourt}=await load('thirst_circuit/launch_court')
const hash=()=>createHash('sha256')
const out={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),script:hash().update(readFileSync(new URL(import.meta.url))).digest('hex')}
function run(mode){
 const w=new CandidateRoom(setup('orchard'),{cut:mode==='off'?{noLaunchCourt:true}:{}})
 const {male:m,female:f,seal}=w.links[0],s=m.reproductive.song,e=m.reproductive.engagement,q=m.thirstCandidate
 const peaks={},epochs=['before','during','after'].map(()=>({feedback:0,forward:0,frames:0})),trace=hash(),phys=hash(),neural=hash()
 let engaged=0,spikes=0
 const backward=new Float64Array(q.launch.rate.length),forward=new Float64Array(q.court.pc.length)
 for(let k=0;k<(mode==='pulse'?150:3000);k++){
  if(mode==='pulse' && k===50)w.cut.noLaunchCourt=true
  if(mode==='pulse' && k===80)delete w.cut.noLaunchCourt
  w.step()
  const a={P1:m.brain.P1,pip:Math.max(...s.pip),emit:m.muscle.song,clasp:seal.clasp,curl:e.curl,opening:f.brain.banc.aperture}
  for(const [key,v] of Object.entries(a))peaks[key]=Math.max(peaks[key]??0,v)
  if(seal.engaged)engaged+=10
  spikes+=e.terminal.events[0]+e.terminal.events[1]
  if(k%10===0||k===2999){
    phys.update(JSON.stringify([m.x,m.y,m.yaw,f.x,f.y,seal.clasp,m.muscle.song]))
    neural.update(JSON.stringify([m.brain.P1,s.pip[0],s.pip[1],e.engage[0],e.engage[1],e.terminal.events[0],e.terminal.events[1]]))
  }
  if(k<150){
   const epoch=epochs[k<50?0:k<80?1:2]
   addCourtToLaunch(m,backward.fill(0),w.cut)
   addLaunchToCourt(m,'pc',forward.fill(0),w.cut)
   for(const v of backward)epoch.feedback+=Math.abs(v)
   for(const v of forward)epoch.forward+=Math.abs(v)
   epoch.frames++
   trace.update(JSON.stringify([a,...q.court.pc,...q.launch.rate]))
  }
 }
 return {mode,epochs,peaks,spikes,engaged,ejected:m.reproductive.store.ejected,received:f.reproductive.tract.spermReceived,early:trace.digest('hex'),physicalSha:phys.digest('hex'),neuralSha:neural.digest('hex')}
}
for(const name of ['pulse','intact','off']){
 out[name]=run(name)
 writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n')
 console.log(name,out[name].peaks)
 globalThis.gc?.()
}
