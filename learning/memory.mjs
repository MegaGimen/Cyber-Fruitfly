// Only receptor activities, KC traces and compartment signals reach the synapses.
import graph from './mushroom.json' with {type:'json'}
export const names=Object.keys(graph.odor)
export const receptor=name=>graph.odor[name].map(x=>Math.max(x||0,0))
export const N=graph.pk.length, E=graph.km.flat().length
const sum=a=>a.reduce((s,x)=>s+x,0), zeros=n=>new Float64Array(n)
const dot=(r,x)=>{
 let y=0
 for(let j=0;j<r.length;j++)y+=x[r[j][0]]*r[j][1]
 return y
}
const positive=x=>Math.max(0,x)
const norm=r=>sum(r.map(e=>Math.abs(e[1])))||1
const origin=[]
graph.groups.forEach((n,i)=>{for(let k=0;k<n;k++)origin.push(i)})
const op=graph.op.map(r=>{
 const v=zeros(graph.groups.length)
 for(const [i,w] of r)v[origin[i]]+=w/norm(r)
 return Array.from(v,(v,i)=>[i,v]).filter(e=>e[1])
})
const dendrite=graph.pk.map(r=>Math.sqrt(norm(r)+25))
const kaNorm=graph.ka.map(norm),akNorm=graph.ak.map(norm)
export function encode(orn){
 if(orn.length!==graph.groups.length)throw Error('wrong receptor count')
 const pn=op.map(r=>positive(dot(r,orn)))
 const raw=graph.pk.map((r,i)=>positive(dot(r,pn))/dendrite[i])
 // APL-like pooled inhibition, plus competition for sparse recruitment.
 const apl=graph.ka.map((r,i)=>dot(r,raw)/kaNorm[i])
 const drive=graph.ak.map((r,i)=>positive(raw[i]+.55*(dot(r,apl)/akNorm[i])))
 const ranked=Float64Array.from(drive).sort()
 const threshold=ranked[N-1-Math.floor(N*.075)]
 const kc=Float64Array.from(drive,x=>Math.tanh(positive(x-threshold)*1.7))
 return kc
}
const masks=graph.dm.map((row,j)=>{
 const w=zeros(graph.ids.dan.length)
 for(const [i,n] of row)if((j<2)===(i<2))w[i]=n
 return w
})
// A DAN must contact both the KC and this MBON. Connectivity overlap is a proxy.
export const branches=graph.km.map((row,j)=>{
 const gate=row.map(([i])=>Math.sqrt(positive(dot(graph.dk[i],masks[j]))))
 const avg=sum(gate)/gate.length
 const total=norm(row)
 return row.map(([i,n],k)=>({i,w:n/total,gate:Math.min(2,gate[k]/avg)}))
})
export class Memory{
 constructor(){
  this.g=branches.map(r=>new Float64Array(r.length).fill(1))
  this.e=zeros(N);this.expect=0;this.pam=0;this.ppl=0
 }
 read(kc,cut={}){
  const y=branches.map((row,j)=>{
   let s=0;const gains=this.g[j]
   for(let k=0;k<row.length;k++){
    const {i,w}=row[k]
    s+=w*kc[i]*gains[k]
   }
   return s
  })
  const approach=y[0]+y[1],avoid=y[2]+y[3]
  return {y,approach,avoid,value:cut.read?0:(approach-avoid)/(.012+approach+avoid)}
 }
 tick(kc,sugar,aversive,dt=.05,cut={}){
  const out=this.read(kc)
  const alpha=1-Math.exp(-dt/.35)
  // Reduced opponent prediction feedback, not a measured DAN transfer function.
  const predicted=cut.feedback?0:this.expect
  const pe=sugar-aversive-predicted
  this.pam=cut.pam||cut.da?0:positive(pe)
  this.ppl=cut.ppl||cut.da?0:positive(-pe)
  this.expect+=(1-Math.exp(-dt/.3))*(out.value-this.expect)
  for(let i=0;i<N;i++)this.e[i]+=alpha*(kc[i]-this.e[i])
  if(!cut.frozen){
   for(let j=0;j<branches.length;j++){
    const da=j<2?this.ppl:this.pam
    if(!da)continue
    const r=branches[j]
    for(let k=0;k<r.length;k++){
     const {i,gate}=r[k]
     const trace=cut.trace?kc[i]:this.e[i]
     this.g[j][k]*=Math.exp(-2.5*dt*gate*trace*da)
    }
   }
  }
  return out
 }
 changes(){
  return this.g.map(row=>({n:row.reduce((s,v)=>s+Number(v<.999),0),loss:1-sum(row)/row.length}))
 }
}
export const silence=zeros(N)
export function expose(m,kc,seconds,sugar=0,pain=0,cut={}){
 const n=Math.round(seconds/.05)
 for(let i=0;i<n;i++)m.tick(kc,sugar,pain,.05,cut)
}
export function episode(m,kc,sign,cut={},delay=.1){
 const pulse=()=>expose(m,silence,.35,positive(sign),positive(-sign),cut)
 if(delay<0){pulse();expose(m,silence,-delay,0,0,cut)}
 expose(m,kc,1,0,0,cut)
 if(delay>=0){expose(m,silence,delay,0,0,cut);pulse()}
 expose(m,silence,4,0,0,cut)
}
