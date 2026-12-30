import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load = f => import(pathToFileURL(resolve(f+'.mjs')))
await load('unified/native_node')
const {CandidateRoom}=await load('thirst_circuit/candidate')
const {setup}=await load('unified/scenes')
const social=JSON.parse(readFileSync('thirst_circuit/social.json'))
const ids=social.groups.pc.map(j=>social.cells[j])
const mature=ids.map((c,j)=>c[1].startsWith('pC1_')?j:-1).filter(j=>j>=0)
const hash=()=>createHash('sha256')
const result={head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 script:hash().update(readFileSync(new URL(import.meta.url))).digest('hex'),n:ids.length,meanCount:mature.length}
function run(mode){
 const w=new CandidateRoom(setup('orchard'),{cut:mode==='off'?{P1:true}:{}})
 const {male:m,female:f,seal}=w.links[0],b=m.brain,z=m.thirstCandidate.court
 const h=hash(),hNeural=hash()
 let value=b.P1,reads=0,writes=0,peakAssigned=0
 const from=new Set()
 Object.defineProperty(b,'P1',{configurable:true,enumerable:true,get(){
   reads++
   if(reads<=200)from.add(new Error().stack.split('\n')[2].trim().replace(process.cwd(),'.'))
   return mode==='scalarHigh'?0.9639:value
 },set(v){value=v;writes++;peakAssigned=Math.max(peakAssigned,v)}})
 const pk={},ts={}
 let engagedMs=0,atMax=null
 for(let k=0;k<3000;k++){
   w.step()
   const pc=z.pc,top=Math.max(...pc),j=pc.indexOf(top)
   if(!atMax||top>atMax.top)atMax={top,ms:w.ms,cell:ids[j].slice(0,2),inMean:mature.includes(j),inPc16:social.views.pc16.includes(j),inPcSong:social.views.pcSong.includes(j),activeAboveHalf:pc.filter(v=>v>0.5).length}
   const a={mean:mature.reduce((s,i)=>s+pc[i],0)/mature.length,pc16:Math.max(...social.views.pc16.map(i=>pc[i])),pip:b.pip,songMotor:b.songMotor,emission:m.muscle.song,asp:Math.max(...m.reproductive.engagement.engage),clasp:seal.clasp,curl:m.reproductive.engagement.curl,opening:f.brain.banc.aperture,hearing:f.thirstCandidate.hearing.power,da:Math.max(...z.da)}
   for(const [key,v] of Object.entries(a)){
    if(!Number.isFinite(v))throw Error(key)
    if(!(key in pk)||v>pk[key]){pk[key]=v;ts[key]=w.ms}
   }
   if(seal.engaged)engagedMs+=10
   hNeural.update(JSON.stringify([...pc,...m.reproductive.song.pip,...m.reproductive.engagement.engage,...f.brain.banc.vpo]))
   h.update(JSON.stringify([m.x,m.y,m.z,m.yaw,f.x,f.y,f.z,f.yaw,m.muscle.song,seal.clasp,seal.engaged,f.reproductive.tract.spermReceived]))
 }
 return {mode,reads,writes,peakAssigned,from:[...from],atMax,pk,ts,engagedMs,physical:h.digest('hex'),neural:hNeural.digest('hex')}
}
for(const mode of ['control','scalarHigh','off']){
 result[mode]=run(mode)
 writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n')
 console.log(mode,JSON.stringify(result[mode]))
 globalThis.gc?.()
}
