import {World} from '../endocrine/life.mjs'
import {Memory,names,receptor,encode,episode} from './memory.mjs'
export {Memory,names,receptor,encode,episode}
const {max,min,abs,exp}=Math
export const profile=names.map(receptor)
export const kc=profile.map(encode)
export const DEFAULT={feedback:true} // cut.feedback disables the optional prediction loop
export function train(m,a,b,sign=-1,n=3,cut=DEFAULT,delay=.1,first=true){
 for(let i=0;i<n;i++){
  if(first)episode(m,a,sign,cut,delay)
  episode(m,b,0,cut,delay)
  if(!first)episode(m,a,sign,cut,delay)
 }
 return m
}
export function probe(m,a,b,cut={}){
 const A=m.read(a,cut),B=m.read(b,cut)
 return {a:A.value,b:B.value,delta:A.value-B.value}
}
// Separate, serial sampling of two odor ports. This is an artificial arena interface.
// A choice is scored from the simulated body's trajectory, not from an MBON threshold.
export function walk(memory,left,right,seed=1,cut={}){
 const w=new World(seed,'empty'),a=w.flies[0]
 w.cut=cut
 a.x=0;a.y=0
 let lateral=0
 const va=memory.read(encode(left),cut).value,vb=memory.read(encode(right),cut).value
 a.brain.memory={sample(s,h,c,dt){
   const diff=va*s.portL-vb*s.portR
   lateral+=(1-exp(-dt/.075))*(diff-lateral)
   return c.smell?0:1.8*lateral
 }}
 const physical=w.sense.bind(w)
 w.sense=fly=>{
  const s=physical(fly)
  // Symmetric streams, with a weak gradient as the fly approaches an arm.
  s.portL=1+.2*Math.tanh(fly.y/3)
  s.portR=2-s.portL
  return s
 }
 const path=[]
 for(let k=0;k<135;k++){
  w.step()
  path.push([a.x,a.y,a.yaw,a.brain.steer])
  if(abs(a.y)>=3)break
 }
 return {side:abs(a.y)>=3?Math.sign(a.y):0,path}
}
export function rng(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
export function perturb(x,rand,noise=.12){
 return x.map(v=>max(0,v*(1+noise*(rand()+rand()+rand()-1.5)*2)))
}
export function choices(memory,A,B,n=24,cut={},seed=478){
 const rand=rng(seed)
 let l=0,r=0,none=0
 for(let i=0;i<n;i++){
  const rev=i%2===1
  const x=perturb(A,rand),y=perturb(B,rand)
  const side=walk(memory,rev?y:x,rev?x:y,(seed+i*997)>>>0,cut).side*(rev?-1:1)
  if(side>0)l++
  else if(side<0)r++
  else none++
 }
 return {A:l,B:r,noChoice:none,index:(l-r)/n}
}
