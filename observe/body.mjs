import * as T from '../node_modules/three/build/three.module.js'
import {createFlyAppearance} from '../fly-brain/src/fly-appearance.js'
const {min,max,cos,sin,PI}=Math
const axisQ=new T.Quaternion()
const mix=(a,b,t)=>a+(b-a)*t
export function anatomy(data,buffer,lod){
 const skin=createFlyAppearance(data,buffer)
 const lite=new Map(),short=new Map(),indices=new Uint32Array(lod)
 let off=0
 for(const p of data.parts){
   const mesh=skin.meshes.find(m=>m.name===p.geom)
   const g=new T.BufferGeometry()
   g.setAttribute('position',mesh.geometry.attributes.position)
   g.setAttribute('normal',mesh.geometry.attributes.normal)
   const size=indices[off++]
   g.setIndex(new T.BufferAttribute(indices.subarray(off,off+size),1));off+=size
   lite.set(p.geom,g)
   const m=mesh.material
   const mat=new T.MeshLambertMaterial({color:m.color,side:m.side,transparent:m.transparent,opacity:m.opacity})
   if(p.geom.includes('membrane')){mat.transparent=true;mat.opacity=.4;mat.color.set(0xc2d5d8);mat.side=T.DoubleSide;mat.depthWrite=false}
   if(p.geom==='head_red')mat.color.set(0xad301c)
   if(/^abdomen_[46]$/.test(p.geom))mat.color.set(0x60351d)
   short.set(p.geom,mat)
 }
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128
 const c=shadowCanvas.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64)
 g.addColorStop(0,'#102822a8');g.addColorStop(.56,'#142e241f');g.addColorStop(1,'#142e2400')
 c.fillStyle=g;c.fillRect(0,0,128,128)
 const tex=new T.CanvasTexture(shadowCanvas)
 const shadowGeom=new T.PlaneGeometry(5,2.6)
 return function makeFly(scene,sex){
  const {bodies,group,meshes,hairs,sexComb}=skin.instantiate(sex.toLowerCase())
  group.matrixAutoUpdate=true;group.scale.setScalar(10)
  const shade=new T.Mesh(shadowGeom,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}))
  scene.add(group,shade)
  const bones=[],joints={}
  for(const [name,[parent,pos,quat,axes]] of Object.entries(data.local)){
    const obj=bodies[name];obj.matrixAutoUpdate=true
    if(bodies[parent])bodies[parent].add(obj)
    obj.position.fromArray(pos)
    const q=new T.Quaternion(quat[1],quat[2],quat[3],quat[0])
    const degrees=axes.map(([id,vector,range])=>joints[id]={angle:0,axis:new T.Vector3(...vector),range})
    bones.push({obj,q,degrees})
  }
  const gait=data.gait,stroke=data.stroke
  const fold=[1.5,.7,-1]
  for(const m of meshes)m.userData.full=m.material
  let old
  function pose(a,t,pixels,cheap){
    if(old!==cheap){
      for(const m of meshes){
        m.geometry=cheap?lite.get(m.name):m.userData.high
        m.material=cheap?short.get(m.name):m.userData.full
      }
      old=cheap
    }
    group.visible=shade.visible=true
    const air=min(1,max(a.wing,a.z/1.5)),walk=min(1,a.v/10)*(1-air)
    for(const h of hairs)h.visible=!cheap&&pixels>155&&h.userData.longSetae
    for(const h of sexComb)h.visible=!cheap&&sex==='M'&&pixels>155
    for(const m of meshes)m.castShadow=pixels>24&&!m.material.transparent
    for(const sd of ['left','right']){
      const sign=sd==='left'?1:-1
      for(const seg of ['T1','T2','T3']){
       const phase=a.phase+((seg==='T2')===(sign===1)?PI:0)
       for(const j of gait.joints){
        const [off,a1,p1,a2,p2]=gait.params[seg][j]
        const stride=1-(j==='coxa'?sign*a.turn*.07:0)
        let v=walk*(off+stride*(a1*cos(phase+p1)+a2*cos(2*phase+p2)))
        if(j==='tibia')v+=air*.84
        if(j==='femur')v-=air*.12
        if(seg==='T1'&&j==='coxa')v+=a.groom*(.8+.22*sin(t*25)*sign)
        if(seg==='T1'&&j==='tibia')v-=a.groom
        joints[j+'_'+seg+'_'+sd].angle=v
       }
      }
      const seq=stroke[Math.floor(t*8*stroke.length)%stroke.length]
      const song=sign*a.turn>0?a.song:0
      for(const [i,k] of ['yaw','roll','pitch'].entries()){
        const rest=fold[i]-song*[1.2,.4,-1][i]
        joints['wing_'+k+'_'+sd].angle=mix(rest,seq[i],air)
      }
    }
    joints.rostrum.angle=-1.15*a.pump
    joints.haustellum.angle=-.5*a.pump
    joints.head_abduct.angle=.018*a.turn
    for(const {obj,q,degrees} of bones){
      obj.quaternion.copy(q)
      for(const j of degrees)obj.quaternion.multiply(axisQ.setFromAxisAngle(j.axis,max(j.range[0],min(j.range[1],j.angle))))
    }
    group.rotation.set(a.alive?-a.turn*.023*air:PI,-.48*air,a.yaw,'ZYX')
    group.position.set(a.x,a.y,1.31+a.z)
    shade.rotation.z=a.yaw;shade.position.set(a.x-.25,a.y+.16,.011)
    shade.material.opacity=.5/(1+a.z)
  }
  return {pose,hide(){group.visible=shade.visible=false}}
 }
}
