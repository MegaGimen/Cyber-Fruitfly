// Millimetres. The body envelope has a 1.5 mm horizontal half-width.
// z denotes the model's free height above the ground. No waypoint is given to Brain.
import {World,dt} from '../endocrine/life.mjs'
const {min,max,cos,sin,atan2,hypot,abs}=Math
const pad=1.5
export function box(x,cy,half,height){
 return {left:x-1.5,right:x+1.5,bottom:cy-half,top:cy+half,height}
}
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
  if(this.boxes.some(b=>inside(a.x,a.y,b)&&a.z<=b.height+.05))s.foot=1
  if(this.variant==='passive')return s
  const eye=a.z+1.3
  const distance=angle=>{
   const ray=a.yaw+angle,dx=cos(ray),dy=sin(ray)
   return min(...this.boxes.map(b=>b.height>eye?hit(a.x,a.y,dx,dy,b):Infinity))
  }
  s.pixels=s.pixels.filter(i=>!Number.isFinite(distance((i*2-179)*Math.PI/180)))
  const response=x=>max(0,min(1,(9-x)/6))
  if(this.variant!=='loomOnly'){
   s.wallL=max(s.wallL,response(distance(.7)))
   s.wallR=max(s.wallR,response(distance(-.7)))
   s.front=max(s.front,response(distance(0)))
  }
  if(this.variant==='edge')return s
  // Elevation subtended by a vertical surface on each forward ray. New surfaces
  // entering the field have no previous sample and cannot trigger a false onset.
  const previous=this.hist.get(a)||[]
  const angles=[]
  let expansion=0
  for(let i=-4;i<=4;i++){
   const ray=a.yaw+i*.12
   let best=Infinity,angle=0
   for(const b of this.boxes){
    const near=hit(a.x,a.y,cos(ray),sin(ray),b)
    if(near<best){
     best=near
     angle=atan2(b.height-eye,near)+atan2(eye,near)
    }
   }
   const before=previous[i+4]
   if(before>0)expansion+=max(0,angle-before)
   angles.push(angle)
  }
  this.hist.set(a,angles)
  s.expansion=max(s.expansion,min(1,expansion/(9*.08)))
  return s
 }
 move(a){
  const x=a.x,y=a.y,z=a.z,dist=a.dist
  super.move(a)
  for(const [idx,b] of this.boxes.entries()){
   const st=this.stats[idx],l=b.left-pad,r=b.right+pad,d=b.bottom-pad,u=b.top+pad
   let contact=false
   if(inside(a.x,a.y,b)&&a.z<b.height){
    if(z>=b.height&&inside(x,y,b)){
     a.z=b.height;a.vz=max(0,a.vz)
    }else{
     if(x<=l)a.x=l
     else if(x>=r)a.x=r
     else if(y<=d)a.y=d
     else if(y>=u)a.y=u
     else throw Error('Illegal wall entry')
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
