import * as T from '../node_modules/three/build/three.module.js'
const {PI}=Math
export function fruit(){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=768
 const c=canvas.getContext('2d');c.translate(384,384)
 const dot=(r,f)=>{c.fillStyle=f;c.beginPath();c.arc(0,0,r,0,2*PI);c.fill()}
 dot(384,'#c66413');dot(373,'#ffce65');dot(366,'#ffeeb3')
 for(let i=0;i<10;i++){
  c.save();c.rotate(PI*i/5);c.beginPath();c.moveTo(15,0)
  c.arc(0,0,345,-.296,.296);c.closePath()
  c.fillStyle=['#f89a1e','#f6a02a','#ffae2e'][i%3];c.fill();c.clip()
  for(let j=0;j<800;j++){
    c.save();c.rotate((Math.random()-.5)*.65);c.translate(40+Math.random()*300,0)
    c.beginPath();c.ellipse(0,0,12+Math.random()*22,1+Math.random()*4,(Math.random()-.5)*.38,0,2*PI)
    c.fillStyle=Math.random()<.5?'#ffd97067':'#da540c23';c.fill()
    c.strokeStyle='#ffedb16a';c.stroke();c.restore()
  }
  c.restore()
 }
 dot(36,'#ffe9a4')
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 const mesh=new T.Mesh(new T.CircleGeometry(5.8,96),new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.03,roughness:.55}))
 mesh.receiveShadow=true
 return mesh
}
