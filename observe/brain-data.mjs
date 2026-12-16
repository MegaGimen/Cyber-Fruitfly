import {decodeSkel} from '../fly-brain/src/codec/skel.js'
import fs from 'node:fs'
import net from '../ecology/circuits.json' with {type:'json'}
import ext from '../endocrine/extra.json' with {type:'json'}
const r=fs.readFileSync('fly-brain/public/data/skeletons.flys')
const sk=decodeSkel(r.buffer.slice(r.byteOffset,r.byteOffset+r.byteLength))
console.log(sk.N,sk.V,sk.bbox)
const sets=[net.optic.src,net.optic.dst,net.down.dst,net.smell.dst,net.cpg.src,net.jump.dst,ext.male.wing.dst,net.taste[1].dst,net.song[1].dst]
const index=new Int32Array(sk.N).fill(-1)
let offset=0
for(const set of sets)for(const i of set)index[i]=offset++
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
fs.writeFileSync('observe/anatomy.bin',Buffer.concat([Buffer.from(new Int32Array([cloud.length/3,lines.length/4]).buffer),Buffer.from(new Int16Array(cloud).buffer),Buffer.from(new Int16Array(lines).buffer)]))
