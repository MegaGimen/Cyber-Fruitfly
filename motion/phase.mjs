// The sign of the food location stays fixed within each phase comparison.
import {loadRuntime,createPhysical} from '../observe/world/node.mjs'
import {prepareScreen} from '../observe/world/screens.mjs'
import {attach} from './physiology.mjs'
import {readFile,writeFile,rename} from 'node:fs/promises'
import assert from 'node:assert/strict'
const { PI,abs,hypot,max }=Math
const args=process.argv.slice(2)
const novel=args.includes('--new')
const path=new URL('../results/life/'+(novel?'new-phases':'counter-phase')+'.json',import.meta.url)
const seeds=novel?[136147,89179]:[95387,61153,24953]
const cases=[]
const controls=['intact','prior','occluded']
const settings={edges:true,rapid:true,tripod:true,scale:1,highpass:.75}
for(const [j,seed]of seeds.entries())for(const side of [1,-1]){
 const phases=novel?[0,PI/2,PI,3*PI/2]:[[0,1.5,-1.2][j]+PI]
 const frequency=(novel?[.48,.58]:[.52,.43,.62])[j]
 for (const phase of phases)for(const arm of controls)cases.push({seed,side,phase,frequency,arm})
}
const steps=640
const plan={cases,settings,steps,columns:'step x y z up contact low high LPLC1slow visualMDN actualSwallowed'.split(' ')}
let rows=[]
if(args.includes('--resume')){
 const{rows:saved,...old}=JSON.parse(await readFile(path))
 assert.deepEqual(old,plan)
 rows=saved
}
const runtime=await loadRuntime(false)
function trial(q){
 const {seed,side,phase,frequency,arm}=q
 const w=createPhysical(runtime,6,seed,{
   initialWater:.94,initialEnergy:.32,tdt:true,frontAdapt:true,history:true,env:{windX:-8,windY:-side*2.7},measuredBristles:true,
   customize(v){
     prepareScreen(v,'moving',side,arm)
     Object.assign(v.boxes[0].motion,{phase,frequency})
   }
 })
 if(arm!=='prior')attach(w,settings)
 const a=w.flies[0],p=a.physical,b=w.boxes[0],food=w.food[0],solver=w.rig.solver
 let old=a.x,prior=false
 const row={...q,form:'moving',firstBump:null,contacts:0,hitTime:0,sideShift:0,firstTurn:null,crossed:null,cleared:null,arrival:null,lips:null,sip:null,through:0,over:0,history:[]}
 try{
   for(let k=1;k<=steps;k++){
    w.step()
    const actual=solver.d.geom_xpos[3*(solver.fixed+1)+1]*10
    assert.ok(abs(actual-(b.bottom+b.top)*.5)<1e-6)
    const v=a.brain.environment.image
    const touch=!!w.stats[0].touch
    const x=a.x,y=a.y,z=p.thZ
    if(touch){
      row.firstBump??=k
      row.hitTime+=.01
      row.contacts+=+!prior
    }
    if(row.firstBump===null&&x<-5.8){
       row.sideShift=max(row.sideShift,side*y)
       if(side*y>2)row.firstTurn??=k
    }
    if(x>=b.left&&x<=b.right){
       if(y>b.bottom&&y<b.top&&z<b.height-.25)row.through++
       if(z>b.height)row.over++
    }
    if(old<b.right&&x>=b.right)row.crossed??=k
    if(!touch&&x>b.right+1.5&&p.up>.6)row.cleared??=k
    if(hypot(x-food.x,y-food.y,a.z)<food.r)row.arrival??=k
    if(p.mouth)row.lips??=k
    if(a.intake>0)row.sip??=k
    if(k%5===0)row.history.push([k,x,y,z,p.up,+touch,b.bottom,b.top,v?.slowing??0,v?.observation??0,a.thermal.fluid.swallowed].map(x=>+x.toFixed(5)))
    old=x;prior=touch
   }
   row.around=w.stats[0].around;row.intake=a.thermal.fluid.swallowed
   assert.equal(row.through,0)
   if(row.intake)assert.ok(row.sip&&row.lips&&row.lips<=row.sip)
   return row
 }finally{w.rig.dispose()}
}
for(let i=rows.length;i<cases.length;i++){
 const x=trial(cases[i])
 rows.push(x)
 const t=new URL(path+'.tmp')
 await writeFile(t,JSON.stringify({...plan,rows})+'\n')
 await rename(t,path)
 console.log(i,x.seed,x.side,x.phase,x.arm,x.contacts,+x.hitTime.toFixed(2),x.cleared,x.sip,+x.intake.toFixed(2))
 global.gc?.()
}
