import { decode as mouthAngles, rootPose } from '../labella/motion.mjs'
import * as T from '../node_modules/three/build/three.module.js'
import {createFlyAppearance} from '../fly-brain/src/fly-appearance.js'
const {min,max,cos,sin,PI}=Math
const axisQ=new T.Quaternion()
const transverse=new T.Vector3(1,0,0)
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
    const degrees=axes.map(([id,vector,range,adr,rest])=>joints[id]={angle:0,axis:new T.Vector3(...vector),physical:new T.Vector3(...data.physicsAxes[id]),adr,range,rest})
    const lobe=name==='labrum_left'?0:name==='labrum_right'?1:-1
    bones.push({obj,q,degrees,lobe})
  }
  const gait=data.gait,stroke=data.stroke
  const fold=[1.5,.7,-1]
  for(const m of meshes)m.userData.full=m.material
  // Display only. A stable mesh sample represents each region's load.
  // It never writes to the simulation or consumes the animal's RNG.
  let specks
  function particles(){
    let seed=493
    const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    const grain=new T.IcosahedronGeometry(.0014,0)
    const mat=new T.MeshLambertMaterial({color:0xf6d997})
    return ['head','thorax','thorax'].map((name,side)=>{
      const geo=meshes.find(m=>m.name===name).userData.high
      const pos=geo.attributes.position,norm=geo.attributes.normal
      const available=[]
      for(let i=0;i<pos.count;i++){
        if(side && (pos.getY(i)*(side===1?1:-1)<0||pos.getZ(i)<-.005))continue
        available.push(i)
      }
      const count=Math.min(180,available.length)
      const m=new T.InstancedMesh(grain,mat,count),p=new T.Vector3(),matrix=new T.Matrix4()
      for(let j=0;j<count;j++){
        const i=available[Math.floor(rand()*available.length)]
        p.fromBufferAttribute(pos,i).addScaledVector(new T.Vector3().fromBufferAttribute(norm,i),.0008)
        const r=.6+rand()*.95
        m.setMatrixAt(j,matrix.makeScale(r,r,r).setPosition(p))
      }
      m.userData.maxCount=count
      bodies[name].add(m)
      return m
    })
  }
  let old
  function pose(a,t,pixels,cheap,raw=a.qpos){
    if(old!==cheap){
      for(const m of meshes){
        m.geometry=cheap&&!m.name.startsWith('labrum_')?lite.get(m.name):m.userData.high
        m.material=cheap?short.get(m.name):m.userData.full
      }
      old=cheap
    }
    group.visible=shade.visible=true
    if(a.notumDust&&!specks)specks=particles()
    if(specks)for(let k=0;k<3;k++){
      const f=specks[k],v=a.notumDust?(k===0?a.debris:a.notumDust[k-1]):0
      f.count=Math.round(f.userData.maxCount*min(1,max(0,v)))
      f.visible=f.count>0&&pixels>28
    }
    // The local wing frame is rooted at its hinge. Reset even on reused
    // models, for example when moving through history across eclosion.
    bodies.wing_left.scale.setScalar(a.wingRatio??1)
    bodies.wing_right.scale.setScalar(a.wingRatio??1)
    const beating=min(1,max(a.wingL,a.wingR)),air=beating*(a.suspended??1)
    for(const h of hairs)h.visible=!cheap&&pixels>155&&h.userData.longSetae
    for(const h of sexComb)h.visible=!cheap&&sex==='M'&&pixels>155
    for(const m of meshes)m.castShadow=pixels>24&&!m.material.transparent
    if(raw){
     for(const {obj,q,degrees} of bones){
       obj.quaternion.copy(q)
       for(const joint of degrees)obj.quaternion.multiply(axisQ.setFromAxisAngle(joint.physical,raw[joint.adr]))
     }
     group.quaternion.set(raw[4],raw[5],raw[6],raw[3]).normalize()
     group.position.set(10*raw[0],10*raw[1],10*raw[2])
     shade.rotation.z=a.yaw
     shade.position.set(group.position.x-.25,group.position.y+.16,.011)
     shade.material.opacity=.48/(1+max(0,group.position.z-1.3))
     return
    }
    for(const sd of ['left','right']){
      const sign=sd==='left'?1:-1
      for(const seg of ['T1','T2','T3']){
       const leg=2*(Number(seg[1])-1)+(sign<0?1:0)
       // Align the measured stance of the gait template with the local
       // foot's support maximum, never set the phase of another leg.
       const phase0=PI*gait.duty-gait.adhPhase,phi=a.leg[leg],reverse=a.leg[26+leg]
       const walk=a.leg[6+leg]*(1-air),extension=a.leg[18+leg]
       for(const j of gait.joints){
        const [off,a1,p1,a2,p2]=gait.params[seg][j]
        const stride=j==='coxa'?a.leg[12+leg]:1
        const fwd=phase0+phi,back=phase0-phi
        const swing=a1*cos(fwd+p1)+a2*cos(2*fwd+p2)
        const opposed=reverse>0?a1*cos(back+p1)+a2*cos(2*back+p2):swing
        let v=walk*(off+stride*mix(swing,opposed,reverse))
        const joint=joints[j+'_'+seg+'_'+sd]
        v+=.60*air*min(1,a.z/.32)*(1-extension)*joint.rest
        if(j==='tibia'&&seg==='T2')v+=.72*a.jump
        if(j==='femur')v+=.68*air*extension
        if(seg==='T2'&&a.t2){
          if(j==='coxa_twist')v+=a.t2[sign<0?2:0]
          if(j==='coxa')v+=a.t2[sign<0?3:1]
          if(j==='femur')v+=a.t2[sign<0?5:4]
          if(j==='tibia')v+=a.t2[sign<0?7:6]
        }else if(seg==='T2'&&j==='coxa')v+=a.leg[24+(sign<0?1:0)]*.35
        if(seg==='T1'&&(j==='coxa'||j==='tibia'))v+=.25*a.hinge
        if(seg==='T1'&&j==='coxa')v+=a.groom*(.8+.22*sin(t*25)*sign)
        if(seg==='T1'&&j==='tibia')v-=a.groom
        if(a.wipe)v=a.wipe.pads[leg]*v+a.wipe.target[7*leg+gait.joints.indexOf(j)]
        joint.angle=v
       }
      }
      const seq=stroke[Math.floor(a.beat*stroke.length)%stroke.length]
      const amplitude=sign>0?a.wingL:a.wingR
      joints['haltere_'+sd].angle=-beating*.48*sin(a.beat*PI*2)
      const song=a.displays?.[sign>0?0:1]??(sign*a.turn>0?a.song:0)
      for(const [i,k] of ['yaw','roll','pitch'].entries()){
        const rest=a.hingeWing?.[(sign>0?0:3)+i]??(fold[i]-song*[1.2,.4,-1][i])
        joints['wing_'+k+'_'+sd].angle=mix(rest,i===0?.267+(seq[i]-.267)*amplitude:seq[i],min(1,amplitude*1.7))
      }
    }
    // Qualitative skin flexion uses the measured motor fraction.
    // Contact and transfer are computed in the physical worker only.
    if(a.flexion!=null)for(let i=1;i<=7;i++){
      const j=joints[i===1?'abdomen':'abdomen_'+i]
      if(j)j.angle=-.13*a.flexion
    }
    const mouth=mouthAngles(a)
    joints.head.angle=mouth.head
    joints.rostrum.angle=mouth.rostrum
    joints.labrum_left.angle=mouth.labrum_left
    joints.labrum_right.angle=mouth.labrum_right
    joints.haustellum_abduct.angle=mouth.haustellum_abduct??0
    joints.haustellum.angle=mouth.haustellum
    joints.head_abduct.angle=mouth.head_abduct
    for(const {obj,q,degrees,lobe} of bones){
      obj.quaternion.copy(q)
      if(a.lipPitch&&lobe>=0)obj.quaternion.premultiply(axisQ.setFromAxisAngle(transverse,a.lipPitch[lobe]))
      for(const j of degrees)obj.quaternion.multiply(axisQ.setFromAxisAngle(j.axis,max(j.range[0],min(j.range[1],j.angle))))
    }
    const root=rootPose(a)
    group.rotation.set(root.roll,root.pitch,a.yaw,'ZYX')
    group.position.set(a.x,a.y,root.z)
    shade.rotation.z=a.yaw;shade.position.set(a.x-.25,a.y+.16,.011)
    shade.material.opacity=.5/(1+a.z)
  }
  return {pose,hide(){group.visible=shade.visible=false}}
 }
}
