import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const load = f=>import(pathToFileURL(resolve(f+'.mjs')))
const {CandidateRoom} = await load('thirst_circuit/candidate')
const {diskLab}=await load('radial/disk')
const {prepare}=await load('integrated/scenes')
const {mealNL}=await load('endocrine/hydration')
const sha=()=>createHash('sha256')
const result={gitHead:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),harness:sha().update(readFileSync(new URL(import.meta.url))).digest('hex'),node:process.version}
const save=(key,obj)=>{result[key]=obj;console.log(key,JSON.stringify(obj));writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');globalThis.gc?.()}
function trace(cut){
 const w=new CandidateRoom(diskLab({rv:20}),{cut})
 const a=w.flies[0],b=a.body,fn=b.millisecond,rows=[],masks=[]
 let ms=0
 b.millisecond=function(mask,u,...args){
  fn.call(this,mask,u,...args)
  ms++
  masks.push([w.ms,mask])
  if(w.ms>=180 && w.ms<=380 && ms%20===0){
    const [dL,vL,dR,vR]=this.groups
    const mean=this.calcium.reduce((s,v)=>s+v,0)/24
    const reported=cut.hillIFMForce?a.thirstCandidate.wingPower.fiber.readiness:1-Math.exp(-3.1*mean)
    const actual=(cut.hillIFMForce?reported:1-Math.exp(-3.1*Math.sqrt((dL+dR)*(vL+vR)/4)))*Math.exp(-6*(u.wingBrake||0))
    rows.push({ms:w.ms,reported,actual,stroke:this.stroke,brake:u.wingBrake||0})
  }
 }
 for(let i=0;i<150;i++)w.step()
 return {rows,masks,z:a.z}
}
const prior=trace({}),hill=trace({hillIFMForce:true})
const idx=prior.masks.findIndex(([t,m],i)=>!hill.masks[i]||hill.masks[i][0]!==t||hill.masks[i][1]!==m)
save('comparison',{idx,priorMask:prior.masks[idx],hillMask:hill.masks[idx],prior:prior.rows,hill:hill.rows})
const wing=trace({wingCS:true})
save('wingCS',{z:wing.z,rows:wing.rows})
