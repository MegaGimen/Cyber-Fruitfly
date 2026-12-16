import * as T from '../node_modules/three/build/three.module.js'
export function wallView(scene){
 const wallGroup=new T.Group()
 const path=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(3*152),3).setUsage(T.DynamicDrawUsage)
 path.setAttribute('position',pos)
 const line=new T.Line(path,new T.LineBasicMaterial({color:0x07786b,transparent:true,opacity:.82}))
 line.frustumCulled=false
 scene.add(wallGroup,line)
 const side=new T.MeshStandardMaterial({color:0x547a81,roughness:.52})
 const lid=new T.MeshStandardMaterial({color:0x87aca4,roughness:.6})
 const mark=new T.MeshBasicMaterial({color:0xd9f1e8})
 let boxes=[]
 function set(spec){
   boxes=spec.walls||[]
   wallGroup.children.forEach(m=>m.geometry.dispose())
   wallGroup.clear()
   for(const b of boxes){
    const dx=b.right-b.left,dy=b.top-b.bottom
    const block=new T.Mesh(new T.BoxGeometry(dx,dy,b.height),[side,side,side,side,lid,side])
    block.position.set((b.left+b.right)/2,(b.top+b.bottom)/2,b.height/2)
    block.castShadow=block.receiveShadow=true
    wallGroup.add(block)
    for(const y of [b.bottom+.42,b.top-.42]){
     const stripe=new T.Mesh(new T.BoxGeometry(dx+.01,.32,b.height+.03),mark)
     stripe.position.set(block.position.x,y,block.position.z)
     wallGroup.add(stripe)
    }
   }
   line.visible=false
   document.getElementById('wallStatus').hidden=!boxes.length
 }
 function update(frame){
   if(!frame.walls)return
   const trail=frame.trail
   if(trail){
    pos.array.set(trail);pos.needsUpdate=true;path.setDrawRange(0,trail.length/3)
    line.visible=trail.length>3
   }
   const l=frame.walls.map((s,i)=>boxes[i].height+' mm · '+(s.over?'飞越':s.top?'触顶':s.around?'绕行':s.collisions?'碰壁':'待通过'))
   const intake=frame.flies[0].foodIntake
   if(intake>.01)l.push('已进食')
   const output=document.getElementById('wallStatus'),label=l.join('　')
   if(output.textContent!==label)output.textContent=label
 }
 function mini(c){
   c.fillStyle='#547a81'
   for(const b of boxes)c.fillRect(b.left,b.bottom,b.right-b.left,b.top-b.bottom)
 }
 return {set,update,mini}
}
