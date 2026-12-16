import {create} from './scenes.mjs'
for(const id of [3,5])for(const seed of [495,42,137,71,19,606,303,911,10,202]){
 const w=create(id,seed),[a,b]=w.flies
 let nearest=100,when=0,pip=0,vpo=0,song=0,rows=[]
 for(let k=0;k<2000;k++){
   w.step()
   const dist=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
   if(dist<nearest){nearest=dist;when=k+1}
   pip=Math.max(pip,a.brain.pip);song=Math.max(song,a.muscle.song);vpo=Math.max(vpo,b.muscle.open)
   if(seed===495&&[99,199,399,599,799,1199,1999].includes(k))rows.push({t:k+1,e:a.e,tyr:a.h.tyramine,h:a.brain.hunger,P1:a.brain.P1,SP:b.h.sp,satiety:a.h.satiety,dist})
 }
 console.log(JSON.stringify({id,seed,nearest,when,pip,song,vpo,...w.count,rows}))
}
