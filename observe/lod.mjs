import {MeshoptSimplifier as S} from '../node_modules/meshoptimizer/meshopt_simplifier.js'
import fs from 'node:fs'
await S.ready
const path='fly-brain/public/body/fly_visual.'
const meta=JSON.parse(fs.readFileSync(path+'json')),buf=fs.readFileSync(path+'bin')
const ab=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)
const chunks=[]
for(const p of meta.parts){
 const v=new Float32Array(ab,p.vOff,3*p.vCount),i=new Uint32Array(ab,p.iOff,p.iCount)
 const [out]=S.simplify(i,v,3,Math.min(i.length,3*Math.max(40,Math.round(i.length/24))),.12,['Prune','Permissive'])
 const u=out.length>12?out:i
 chunks.push(Uint32Array.of(u.length),u)
}
const data=Buffer.concat(chunks.map(x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength)))
console.log('triangles',(data.length/4-meta.parts.length)/3)
fs.writeFileSync('observe/lod.bin',data)
