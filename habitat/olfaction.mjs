import {mix} from '../endocrine/brain.mjs'
// Times in seconds from the ACF fits in Álvarez-Salvado et al. Table 1.
// The arena is normalized to a nominal 10% vinegar stimulus, not measured ppm.
export class OdorHistory{
 constructor(){this.on=this.fast=this.slow=this.baseline=this.offBase=this.off=0}
 update(pn,dt,cut){
  const input=pn*10
  const on=input/(7.3+this.baseline+input),off=input/(.6+this.offBase+input)
  this.on=mix(this.on,on,.72,dt)
  this.fast=mix(this.fast,off,.62,dt)
  this.slow=mix(this.slow,off,4.84,dt)
  this.baseline=mix(this.baseline,input,9.8,dt)
  this.offBase=mix(this.offBase,input,10.08,dt)
  this.off=cut.odorHistory?0:Math.max(0,this.slow-this.fast)
  return cut.odorHistory?1:1/(1+this.baseline/7.3)
 }
}
