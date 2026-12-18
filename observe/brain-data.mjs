import {decodeSkel} from '../fly-brain/src/codec/skel.js'
import fs from 'node:fs'
import {cells} from './activity.mjs'
const r=fs.readFileSync('fly-brain/public/data/skeletons.flys')
const sk=decodeSkel(r.buffer.slice(r.byteOffset,r.byteOffset+r.byteLength))
console.log(sk.N,sk.V,sk.bbox)
const index=new Int32Array(sk.N).fill(-1)
let offset=0
for(const i of cells)index[i]=offset++
const cloud=[],lines=[]
let cell=0
for(let k=0;k<sk.seg.length;k+=2){
 const a=sk.seg[k],b=sk.seg[k+1]
 while(sk.vOff[cell+1]<=a)cell++
 const add=(v,arr)=>arr.push(...[0,1,2].map(j=>Math.round(sk.pos[3*v+j]*8)))
 if(k%194===0){add(a,cloud)}
 if(index[cell]>=0){for(const v of [a,b]){add(v,lines);lines.push(index[cell])}}
}
console.log(cloud.length/3,lines.length/8,offset)
// Centroids of the simplified vertices are for rendering, not soma positions.
const centres=new Int16Array(sk.N*3)
let valid=0
for(let i=0;i<sk.N;i++){
   const a=sk.vOff[i],b=sk.vOff[i+1]
   if(a===b){centres[3*i]=-32768;continue}
   valid++
   for(let j=0;j<3;j++){
     let sum=0
     for(let v=a;v<b;v++)sum+=sk.pos[3*v+j]
     centres[3*i+j]=Math.round(8*sum/(b-a))
   }
}
console.log('Centroids',valid)
fs.writeFileSync('observe/anatomy.bin' ,Buffer.concat([Buffer.from(new Int32Array([cloud.length/3,lines.length/4]).buffer),Buffer.from(new Int16Array(cloud).buffer),Buffer.from(new Int16Array(lines).buffer),Buffer.from(centres.buffer)]))
