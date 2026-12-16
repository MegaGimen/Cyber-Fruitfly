import {create} from './scenes.mjs'
import {dt} from '../endocrine/life.mjs'
import {Timeline} from './history.mjs'
let history,epoch,running=false,visible=true,brain=false,rate=1,prev=0,acc=0,timer,brainT=-1,subject=0
function snap(force=false,stepped=false){
 const show=brain&&(force||history.tick-brainT>=9)
 if(show)brainT=history.tick
 postMessage({epoch,stepped,...history.sample(subject,show)})
}
function loop(){
 clearInterval(timer)
 if(!running||!visible||!history)return
 prev=performance.now()
 timer=setInterval(()=>{
   const now=performance.now()
   acc+=Math.min(80,now-prev)*.001*rate;prev=now
   let count=0
   while(acc>=dt){history.advance();acc-=dt;count++}
   if(count)snap()
 },1000/40)
}
self.onmessage=({data:m})=>{
 if(m.reset!==undefined){
  epoch=m.epoch
  const prior=m.keep&&history?.tick===history?.end?history?.w.flies[0].brain.memory:null
  const world=create(m.reset,m.seed,prior,m.swap)
  if(m.cut&&m.cut!=='intact')world.cut[m.cut]=true
  history=new Timeline(world);running=false;acc=0;brainT=-1;subject=0
 }else if(m.epoch!==undefined&&m.epoch!==epoch)return
 if(m.detail){
  postMessage({epoch,detail:history.detail(subject)})
  return
 }
 if(m.point)history.point(m.point)
 if(m.run!==undefined)running=m.run
 if(m.subject!==undefined)subject=m.subject
 if(m.visible!==undefined)visible=m.visible
 if(m.brain!==undefined)brain=m.brain
 if(m.rate)rate=m.rate
 if(m.seek!==undefined||m.step!==undefined){
  running=false;acc=0
  if(m.seek!==undefined)history.seek(m.seek)
  if(m.step>0)history.advance()
  if(m.step<0)history.seek(history.tick-1)
 }
 if(history)snap(true,m.step!==undefined)
 if(m.run!==undefined||m.reset!==undefined||m.visible!==undefined||!running)loop()
}
