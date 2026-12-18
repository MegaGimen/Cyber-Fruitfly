// Millimetres. The body envelope has a 1.5 mm horizontal half-width.
// z denotes the model's free height above the ground. No waypoint is given to Brain.
import {World} from '../endocrine/life.mjs'
const {min,max,cos,sin,atan2,hypot,abs}=Math
const pad=1.5
export {box} from './catalog.mjs'
const inside=(x,y,b)=>x>b.left-pad&&x<b.right+pad&&y>b.bottom-pad&&y<b.top+pad
export function hit(x,y,dx,dy,b){
 let lo=0,hi=Infinity
 for(const [start,d,a,z] of [[x,dx,b.left,b.right],[y,dy,b.bottom,b.top]]){
  if(abs(d)<1e-10){if(start<a||start>z)return Infinity;continue}
  const u=(a-start)/d,v=(z-start)/d
  lo=max(lo,min(u,v));hi=min(hi,max(u,v))
 }
 return hi>=lo?lo:Infinity
}
export class ObstacleWorld extends World{
 constructor(seed,boxes,variant='visual'){
  super(seed,'solo')
  this.boxes=boxes;this.variant=variant
  this.stats=boxes.map(()=>({front:0,collisions:0,over:0,around:0,minClearance:null}))
  this.hist=new WeakMap()
 }
 sense(a){
  const s=super.sense(a)
  const prior=[s.expansion,s.expandL,s.expandR]
  if(this.boxes.some(b=>inside(a.x,a.y,b)&&a.z<=b.height+.05))s.foot=1
  if(this.variant==='passive')return s
  // Physical anterior contact remains available in the touch-only arm.
  // 'passive' deliberately removes both wall senses, retaining collisions.
  for(const sign of [1,-1]){
   const az=a.yaw+sign*.39
   let pressure=sign>0?max(s.bristleL||0,a.impactL||0):max(s.bristleR||0,a.impactR||0)
   for(const b of this.boxes)if(a.z+.32<b.height){
    const gap=hit(a.x,a.y,cos(az),sin(az),b)
    pressure=max(pressure,min(1,(1.87-gap)/.29))
   }
   s[sign>0?'bristleL':'bristleR']=pressure
  }
  if(this.variant==='touch'||this.cut.blind)return s
  const eye=a.z+1.3
  const distance=angle=>{
   const ray=a.yaw+angle,dx=cos(ray),dy=sin(ray)
   return min(...this.boxes.map(b=>b.height>eye?hit(a.x,a.y,dx,dy,b):Infinity))
  }
  s.pixels=s.pixels.filter(i=>!Number.isFinite(distance((i*2-179)*Math.PI/180)))
  const response=angle=>{
   // Retinal coverage, not a binary wall at eye height. Sky above a low
   // silhouette reduces the occupied fraction of a vertical visual column.
   const d=distance(angle)
   if(!Number.isFinite(d))return 0
   let span=0
   for(const b of this.boxes)if(hit(a.x,a.y,cos(a.yaw+angle),sin(a.yaw+angle),b)===d){
    span=max(span,atan2(b.height-eye,d)+atan2(eye,d))
   }
   return max(0,min(1,(9-d)/6))*min(1,span)
  }
  if(this.variant!=='loomOnly'){
   s.wallL=max(s.wallL,response(.7))
   s.wallR=max(s.wallR,response(-.7))
   s.front=max(s.front,response(0))
  }
  if(this.variant==='edge')return s
  // Elevation subtended by a vertical surface on each forward ray. New surfaces
  // entering the field have no previous sample and cannot trigger a false onset.
  const previous=this.hist.get(a)||[]
  const angles=[]
  angles.x=a.x;angles.y=a.y;angles.eye=eye
  let expansion=0,lateral=0,vertical=0,ventral=0
  for(let i=-4;i<=4;i++){
   const ray=a.yaw+i*.12
   let best=Infinity,angle=0,surface=null
   for(const b of this.boxes){
    const near=hit(a.x,a.y,cos(ray),sin(ray),b)
    if(near<best){
     best=near;surface=b
     angle=atan2(b.height-eye,near)+atan2(eye,near)
    }
   }
   let before=previous[i+4]
   if(this.rig&&surface&&previous.eye!==undefined){
     // Compare the same surface along the same world direction. Turning
     // the head alone must not count as a rapidly growing dark object.
     const old=hit(previous.x,previous.y,cos(ray),sin(ray),surface)
     before=Number.isFinite(old)?atan2(surface.height-previous.eye,old)+atan2(previous.eye,old):0
   }
   if(before>0){
     const delta=max(0,angle-before)
     if(this.rig){
     // A large static facade occupies the upper field too. Separate it
     // from a localized expanding patch or edge against open sky.
     const elevation=angle-atan2(eye,best)
     vertical+=delta*max(0,elevation)
     // Positive expansion weighted by the portion below the equator.
     // Use angular motion, never transmit surface height to the controller.
     const lower=atan2(eye,best)
     ventral+=delta*max(0,min(1,(lower-elevation)/max(.05,angle)))
    }
    expansion+=delta
     lateral+=delta*i*.25
   }
   angles.push(angle)
  }
  this.hist.set(a,angles)
  if(expansion/(9*.08)>s.expansion)s.loomAngle=.48*lateral/expansion
  s.expansion=max(s.expansion,min(1,expansion/(9*.08)))
  s.expandL=max(s.expandL,min(1,(expansion+lateral)/(9*.08)))
  s.expandR=max(s.expandR,min(1,(expansion-lateral)/(9*.08)))
  if(this.rig){
    s.ventral=min(1,ventral/(9*.052))
    const upper=vertical/(expansion+1e-10)
    const contrast=Math.exp(-10*upper**2)
    s.expansion=max(prior[0],contrast*s.expansion)
    s.expandL=max(prior[1],contrast*s.expandL)
    s.expandR=max(prior[2],contrast*s.expandR)
  }
  return s
 }
 move(a){
  const x=a.x,y=a.y,z=a.z,dist=a.dist
  let floor=0
  for(const b of this.boxes)if(inside(x,y,b)&&z>=b.height)floor=max(floor,b.height)
  super.move(a,floor)
  a.impactL=a.impactR=0
  for(const [idx,b] of this.boxes.entries()){
   const st=this.stats[idx],l=b.left-pad,r=b.right+pad,d=b.bottom-pad,u=b.top+pad
   let contact=false
   if(inside(a.x,a.y,b)&&a.z<b.height){
    if(z>=b.height&&inside(x,y,b)){
     a.z=b.height;a.vz=max(0,a.vz)
    }else{
     const tx=min(b.right,max(b.left,a.x))-x,ty=min(b.top,max(b.bottom,a.y))-y
     const az=atan2(ty,tx)-a.yaw
     const pressure=min(1,a.speed/4)*max(0,cos(az))
     a.impactL=max(a.impactL,pressure*min(1,1+sin(az)))
     a.impactR=max(a.impactR,pressure*min(1,1-sin(az)))
     if(x<=l||x>=r){
      a.x=x<=l?l:r
      a.body.vx=0
     }else if(y<=d||y>=u){
      a.y=y<=d?d:u
      a.body.vy=0
     }else throw Error('Illegal wall entry')
     contact=true
    }
   }
   if(contact&&!st.touch)st.collisions++
   st.touch=contact
   if(inside(a.x,a.y,b)){
    st.floor=min(st.floor??Infinity,a.z-b.height)
   }
   if(a.x<=l){st.front=1;st.floor=null;st.cross=false}
   if(x<=(l+r)/2 && a.x>(l+r)/2)st.cross=(a.y>b.bottom&&a.y<b.top)

   if(a.x>=r&&st.front){
    if(st.cross&&st.floor!=null&&st.floor>0.001){st.over++;st.minClearance=st.floor}
    else if(st.cross&&st.floor!=null)st.top=(st.top||0)+1
    else st.around++
    st.front=0
   }
   if(inside(a.x,a.y,b)&&a.z<b.height-1e-9)throw Error('wall penetration')
  }
  a.dist=dist+hypot(a.x-x,a.y-y)
 }
}
