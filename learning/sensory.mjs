import {World} from '../endocrine/life.mjs'
import {Memory,silence} from './memory.mjs'
// Sensory transfer control. Teaching signal proxies are calculated after the older
// taste and looming circuits respond. Never look at an odor name or assigned value.
export function sensoryTrain(kc,us,cut={},repeats=3,m=new Memory(),delay=.1){
 const w=new World(23,'empty'),fly=w.flies[0]
 fly.e=.31
 const sense=w.sense.bind(w)
 let trace=silence,sweet=0,expansion=0
 w.sense=a=>({...sense(a),sweet,expansion,expandL:expansion,expandR:expansion})
 fly.brain.memory={sample(s,h,c,dt){
   m.tick(trace,fly.brain.mn,fly.brain.gf,dt,{feedback:true,...c})
   return 0
 }}
 w.cut=cut
 for(let j=0;j<repeats;j++){
  const lag=Math.round(delay*100)
  const start=lag<0?35-lag:0,pulse=lag<0?0:100+lag
  for(let i=0;i<Math.max(start+100,pulse+35)+405;i++){
   trace=i>=start&&i<start+100?kc:silence
   const usPulse=i>=pulse&&i<pulse+35
   sweet=Number(usPulse&&us==='sugar')
   expansion=Number(usPulse&&us==='shadow')
   w.step()
  }
 }
 return m
}
