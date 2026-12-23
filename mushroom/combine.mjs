// Reproduce the independent millisecond event trains, but before the very
// same CNS goes on to actuate wings and mouth. No second network is stepped.
import {inputs,profile,groups}from './pulse.mjs'
import {receptorCurrent} from '../unified/antenna.mjs'
import {createHash}from 'node:crypto'
import assert from 'node:assert/strict'
import coefficient from './gain.json'with{type:'json'}
export function addPulse(a,seed,level,cut,sensitive){
 const n=a.rival.core
 assert.equal(n,a.central.port.cns)
 assert.equal(n.clock,0)
 const phase=Float64Array.from(inputs,v=>createHash('sha256').update('ACV-MaleCNS-001/'+seed+'/'+v.id).digest().readUInt32LE(0)/2**32)
 const rates=inputs.map(v=>level<0?0:v.hz[level])
 const pulse=receptorCurrent(.001),inputHash=createHash('sha256')
 const run=n.advance.bind(n)
 const totals=new Uint8Array(n.graph.n)
 const merged=new Uint32Array(n.graph.n)
 const force=groups[cut]??[]
 if(cut)assert.ok(force.length)
 if(sensitive)for(const i of groups.MBON11)n.efficacy[i]*=coefficient.ratio
 const state={requested:0,fingerprint:()=>inputHash.copy().digest('hex')}
 n.advance=steps=>{
   assert.equal(steps,100)
   const start=n.clock/10
   let counts=0,fired=0,efferent=0,afferents=0,visited=0
   for(const i of force)n.silent[i]=1
   for(let ms=start;ms<start+10;ms++){
    if(ms>=100&&ms<100+profile.window){
     for(let j=0;j<inputs.length;j++){
      const key=inputs[j].i
      if(ms===100)assert.equal(n.current[key],0)
      phase[j]+=.001*rates[j]
      const event=phase[j]>=1
      if(event){phase[j]--;inputHash.update(ms+','+key+'\n');state.requested++}
      n.inject(key,event?pulse:0)
     }
    }else if(ms===100+profile.window)for(const v of inputs)n.inject(v.i,0)
    fired+=run(10);efferent+=n.efferent;afferents+=n.afferents;visited+=n.visited
    for(let j=0;j<n.nEmitted;j++){
     const i=n.emitted[j]
     if(!totals[i])merged[counts++]=i
     totals[i]+=n.spikes[i]
    }
   }
   for(let j=0;j<counts;j++){
    const i=merged[j]
    n.spikes[i]=totals[i];totals[i]=0;n.emitted[j]=i
   }
   n.nEmitted=counts;n.fired=fired
   n.efferent=efferent;n.afferents=afferents;n.visited=visited
   return fired
 }
 return state
}
