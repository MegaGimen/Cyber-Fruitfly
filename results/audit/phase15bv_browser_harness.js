async (page) => {
 const errors=[],trials={},fetches=[]
 page.on('request',r=>{if(r.url().includes('/cns/'))fetches.push(r.url())})
 page.on('pageerror',error=>errors.push(String(error.message)))
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,180))})
 await page.setViewportSize({width:1220,height:780})
 const wait=fn=>page.waitForFunction(fn,null,{timeout:180000})
 const read=()=>page.evaluate(()=>{
  const id=k=>document.getElementById(k),num=k=>+id(k).value,bb=k=>{const q=id(k).getBoundingClientRect();return [q.x,q.width]}
  const values=k=>Array.from(id(k).querySelectorAll('b'),t=>t.textContent)
  return {scene:id('scene').value,frame:num('position'),time:id('time').textContent,status:id('state').textContent,
    body:bb('body'),brain:bb('neural'),channel:id('channel').value,phys:values('phys'),signal:values(id('channel').value==='auto'?'signals':id('channel').value),
    sugar:id('ate').textContent,water:id('drank').textContent,webgl:!id('mouthView').disabled,mouth:id('mouthView').getAttribute('aria-pressed'),invalid:/NaN|undefined|Infinity/.test(document.body.innerText)}
 })
 await wait(()=>!document.getElementById('start').disabled&&document.getElementById('state').innerText==='待启动')
 const count=await page.locator('#scene option').count()
 for (const key of ['orchard','dropSip','dropHalf','pool','loomFast','life','landLight','landShade','landStop']){
  const current=await page.locator('#scene').inputValue()
  if(current!==key)await page.selectOption('#scene',key)
  await wait(()=>!document.getElementById('start').disabled&&document.getElementById('state').innerText==='待启动')
  if(key.startsWith('land'))await page.selectOption('#channel','auto')
  const initial=await read()
  await page.click('#start',{timeout:50000})
  await page.waitForFunction(k=>+document.querySelector('#position').value>=(k.startsWith('land')?144:k==='life'?223:k==='orchard'?34:78),key,{timeout:180000})
  await page.click('#start',{timeout:50000})
  await wait(()=>document.querySelector('#state').innerText==='已暂停')
  if(key.startsWith('land')){
    await page.waitForFunction(()=>!document.getElementById('airCells').hidden,null,{timeout:12000})
    await page.evaluate(()=>{
      const p=document.getElementById('position')
      p.value=119
      p.dispatchEvent(new Event('input',{bubbles:true}))
    })
    await page.waitForFunction(()=>+document.getElementById('position').value===119,null,{timeout:12000})
  }
  const selection=key.startsWith('land')?'airCells':key==='loomFast'?'flightCells':key==='orchard'?'court':'oralCells'
  await page.selectOption('#channel',selection)
  await page.waitForFunction(k=>!document.getElementById(k).hidden,selection,{timeout:30000})
  await page.waitForTimeout(350)
  const active=await read()
  if(key.startsWith('land')&&(active.invalid||active.signal.length!==17||active.channel!=='airCells'||active.signal.some(x=>!Number.isFinite(Number(x)))))throw Error('Invalid leg readout: '+key+JSON.stringify(active))
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(n=>+document.getElementById('position').value===n,active.frame-1,{timeout:45000})
  const back=await read()
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(n=>+document.getElementById('position').value===n,active.frame,{timeout:45000})
  const restored=await read()
  await page.screenshot({path:'bv-'+key+'.png'})
  let closeup
  if(key==='dropSip'&&active.webgl){
    await page.click('#mouthView')
    await page.waitForTimeout(700)
    closeup=await read()
    await page.screenshot({path:'bv-mouth.png'})
    await page.click('#mouthView')
  }
  let wet
  if(key==='pool'||key==='life'){
    await page.selectOption('#channel','waterCells')
    await wait(()=>!document.querySelector('#waterCells').hidden)
    await page.waitForTimeout(170)
    const start=await read()
    if(start.signal.length!==14||start.invalid)throw Error('Invalid water panel')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(n=>+document.getElementById('position').value===n,start.frame-1,{timeout:45000})
    const previous=await read()
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(n=>+document.getElementById('position').value===n,start.frame,{timeout:45000})
    const replay=await read()
    if(JSON.stringify(start)!==JSON.stringify(replay))throw Error('Imprecise water replay')
    await page.screenshot({path:'bv-wet-'+key+'.png'})
    wet={start,previous,replay}
  }
  const extra={}
  for(const panel of ['tractCells','wingCells','contactCells']){
     await page.selectOption('#channel',panel)
     await page.waitForFunction(k=>!document.getElementById(k).hidden,panel,{timeout:15000})
     await page.waitForTimeout(160)
     const view=await read()
     if(view.invalid||view.channel!==panel||view.signal.length!==18||view.signal.some((x,i)=>panel==='contactCells'&&[2,3].includes(i)?!['是','否'].includes(x):!Number.isFinite(Number(x))))throw Error('Invalid '+panel+' '+key+' '+JSON.stringify(view))
     const values=view.signal.map(x=>x==='是'?1:x==='否'?0:Number(x))
     if(panel==='contactCells'){
       if(values[0]>23||values[1]>17||values[4]<0||values[5]<0||values[4]&&!(values[2]+values[3]))throw Error('Mouth at pixel')
       if(Math.abs(values[6]-Number(extra.tractCells.view.signal[1]))>.001)throw Error('Actual bolus mismatch')
       if(['dropHalf','pool','dropSip'].includes(key))await page.screenshot({path:'bv-contactCells-'+key+'.png'})
     }
     if(panel==='tractCells'&&(Math.abs(values[0]-values[1]-values[2])>.002||Math.abs(values[3]+values[4]-values[2])>.002||Math.abs(values[3]-values[5]-values[6])>.002))throw Error('Bad on-screen body balance')
     if(panel==='wingCells'&&(values[6]>values[4]||values[7]>values[5]))throw Error('Bad on-screen wing inhibition')
     if(new URL(page.url()).searchParams.get('channel')!==panel) throw Error('Panel did not persist')
     await page.keyboard.press('ArrowLeft')
     await page.waitForFunction(n=>+document.getElementById('position').value===n,view.frame-1,{timeout:45000})
     const previous=await read()
     await page.keyboard.press('ArrowRight')
     await page.waitForFunction(n=>+document.getElementById('position').value===n,view.frame,{timeout:45000})
     const replay=await read()
     if(JSON.stringify(view)!==JSON.stringify(replay))throw Error('Imprecise '+panel+' replay')
     if((panel==='tractCells'&&['dropSip','dropHalf','life'].includes(key))||(panel==='wingCells'&&['landLight','loomFast'].includes(key)))await page.screenshot({path:'bv-'+panel+'-'+key+'.png'})
     const geometry=await page.evaluate(k=>{const el=document.getElementById(k),r=el.getBoundingClientRect(),bottom=el.lastElementChild.getBoundingClientRect().bottom;let p=el,max=window.innerHeight
     while(p){if(getComputedStyle(p).overflowY!=='visible')max=Math.min(max,p.getBoundingClientRect().bottom);p=p.parentElement}return {top:r.top,bottom,max}},panel)
     extra[panel]={view,previous,replay,geometry}
  }
  trials[key]={extra,initial,wet,active,back,restored,match:JSON.stringify(active)===JSON.stringify(restored),closeup}
 }
 const backend=await page.evaluate(()=>({...document.body.dataset}))
 const deep=[]
 for(const [scene,panel] of [['dropHalf','tractCells'],['landLight','wingCells'],['life','contactCells']]){
  const url=new URL(page.url());url.searchParams.set('scene',scene);url.searchParams.set('channel',panel)
  await page.goto(url.toString(),{timeout:90000})
  await page.waitForFunction(k=>document.getElementById('state').innerText==='待启动'&&!document.getElementById(k).hidden,panel,{timeout:90000})
  const check=await read()
  if(check.frame!==0||check.scene!==scene||check.channel!==panel||check.signal.length!==18||check.invalid)throw Error('Deep link data')
  deep.push(check)
 }
 return {count,trials,deep,errors,fetches,backend}
}
