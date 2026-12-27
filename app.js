import {studio,views as boxViews} from './studio.js?v=15'
import {flexViews,measure} from './flex.js?v=10'
import {createLibrary} from './library.js?v=20'
import {initUpdates} from './updates.js?v=20'
import {createTrio} from './trio.js?v=17'
import {createEdits} from './edits.js?v=19'
import {asset,image,initial,mailSide,mailLabel,mailFinish,mailFit,placeSide,targetFor,readSource,fits,region,drawPrint,editorPreview,stockPlate,drawPlate} from './print.js?v=17'

let views=boxViews,trio,carryBackground,groupView,library,edits,opening=false,viewIndex=0,flight
const $=id=>document.getElementById(id)
const symbols={
 trio:'M7 3h10v18H7zM4 5H1v14h3m16-14h3v14h-3',
 one:'M5 3h14v18H5z',
 layers:'m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
 trash:'M3 6h18M10 3h4M5 6l1 14h12l1-14M10 10v6m4-6v6',
 replace:'M4 10a8 8 0 0 1 14-4l2 3m0-5v5h-5m5 5a8 8 0 0 1-14 4l-2-3m0 5v-5h5',
 sheet:'M14 2H5v20h14V7l-5-5Zm0 0v5h5M9 10h2m-2 4h6m-6 4h4',
 file:'M14 2H5v20h14V7l-5-5Zm0 0v5h5',
 download:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 3v12m-5-5 5 5 5-5',
 upload:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M12 15V3m-5 5 5-5 5 5',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 reset:'M4 4v6h6M4 10a8.3 8.3 0 1 1 .8 6.2',
 full:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 shrink:'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5',
 edit:'m4 15 11-11a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L9 20l-6 1 1-6Zm9-9 5 5',
 close:'m6 6 12 12M6 18 18 6',chev:'m6 9 6 6 6-6',
 compare:'M12 3v18M9 5H4v14h5m6-14h5v14h-5',
 center:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M9 9h6v6H9z',
 turn:'M14 3a7 7 0 0 1 7 7m0 0-3-3m3 3 2-4M3 8h12v13H3z',
 check:'m4 12 5 5L20 6',
 update:'M5 8a8 8 0 1 1-1 7M5 3v5h5M12 16V8m-3 3 3-3 3 3',
}
const icon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+symbols[k]+'"/></svg>'
document.querySelectorAll('i[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const scene=$('photo'),stage=$('stage'),flat=$('flat'),alignment=$('align')
const headerEdge=$('headerEdge').getContext('2d',{alpha:false})
const sides=[...$('mailSides').children]
const bitmap=document.createElement('canvas'),out=scene.getContext('2d',{alpha:false})
const rgb=hex=>hex.slice(1).match(/../g).map(a=>parseInt(a,16))
const state={mode:'box',silver:false,fill:.43,bubble:1,folds:1,sketch:false,yaw:views[0][0],elev:views[0][1],panX:0,panY:0,zoom:1,bg:rgb('#f0f0f1'),rough:.77,t:2,exposure:0,light:0}
let engine,stock,mask,guide,current,previous,draft,alignmentScale=1
let frame=0,settle,refine,quality=false,story=0,toastTimer,saveBusy=false,editFrame,thumbTimer
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const next=()=>new Promise(r=>requestAnimationFrame(r))
const decimal=x=>String(x).replace('.',',')
function notify(message,ms=3700){
 clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false
 toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
function selected(i){viewIndex=i;[...$('views').children].forEach((el,j)=>el.setAttribute('aria-pressed',j===i))}
function previews(){
 if(state.trio||saveBusy)return
 views.forEach(([yaw,elev],i)=>{
  const c=$('views').children[i].firstChild
  const shot=engine.render(c.width,c.height,{...state,yaw,elev,detail:i===4?1:0,panX:0,panY:0,zoom:i===4?3.4:1,bg:[253,253,254]},true)
  c.getContext('2d').drawImage(shot,0,0)
 })
}
let lensFrame=0
function draw(){
 frame=0
 if(!current||saveBusy)return
 if(state.trio){trio.preview(out,quality);return}
 const w=stage.clientWidth,h=stage.clientHeight
 if(!w||!h)return
 const full=scene.clientWidth
 const ratio=Math.min(quality?Math.max(1.7,devicePixelRatio):1,quality?2.45:1,Math.sqrt((quality?6200000:1500000)/(full*h)))
 const W=Math.round(full*ratio),H=Math.round(h*ratio)
 const previewState={...state,frameWidth:Math.round(w*ratio)}
 // Keep both seams clear of the angle picker at 100%. This margin belongs
 // only to the editor, never to the saved composition or export.
 if(state.mode==='mail'&&!state.detail){
   const strip=$('views')
   if(strip.offsetHeight){
     const pad=strip.firstElementChild.offsetTop
     const space=h-strip.offsetTop-pad+15
     const usable=Math.max(h*.4,h-2*space)
     const {w:mw,h:mh,lip}=measure(state)
     const ideal=Math.min(w*(w<h?.85:.78)*mh/(mw+2*lip),h*(w/h<.87?.61:.65))
     previewState.zoom*=Math.min(1,usable/ideal)
   }
 }
 const lensCount=quality&&state.detail===1?10:1
 const shot=engine.render(W,H,previewState,false,0,0,quality?1:0,0,lensCount)
 if(scene.width!==W||scene.height!==H){scene.width=W;scene.height=H}
 out.globalAlpha=1
 out.drawImage(shot,0,0)
 // Carry the actual top edge of the lit background into the navbar corners.
 headerEdge.drawImage(scene,0,0,W,1,0,0,headerEdge.canvas.width,1)
 let pass=1
 function accumulate(){
   if(saveBusy||!quality||pass>=lensCount)return
   const c=engine.render(W,H,previewState,false,0,0,1,pass,lensCount)
   out.globalAlpha=1/(pass+1);out.drawImage(c,0,0);out.globalAlpha=1
   pass++
   if(pass<lensCount)lensFrame=requestAnimationFrame(accumulate)
 }
 if(lensCount>1)lensFrame=requestAnimationFrame(accumulate)
 $('percent').textContent=Math.round(state.zoom*100)+'%'
 stage.classList.toggle('macro',state.zoom>1.3)
}
function activeSide(){
 if(state.trio)return trio.side()
 const yaw=flight?.id===story?flight.yaw:state.yaw
 return Math.cos(yaw*Math.PI/180)<0?'back':'face'
}
function syncSide(force=false){
 if(state.mode!=='mail'||!current)return
 const side=activeSide()
 if(!force&&$('mailSides').dataset.side===side)return
 $('mailSides').dataset.side=side
 const layer=mailSide(current,side)
 for(const button of sides)button.setAttribute('aria-pressed',button.dataset.side===side)
 $('filename').textContent=layer?.source.name||'Без печати'
 $('filename').title=$('filename').textContent
 $('original').hidden=!layer||layer===stock||(!layer.panel&&layer.source===stock.source&&!layer.angle&&!layer.dy&&!layer.dx&&layer.scale===1)
 $('original').title=side==='back'?'Очистить оборот':'Вернуть исходную лицевую сторону'
 $('original').setAttribute('aria-label',$('original').title)
 $('adjust').title=layer?'Настроить расположение дизайна':'Загрузить дизайн на оборот'
 $('adjust').setAttribute('aria-label',$('adjust').title)
 $('upload').title=side==='back'?'Загрузить оборот или обе стороны':'Загрузить лицо или обе стороны'
}
function previewSides(){
 for(const [i,button] of sides.entries()){
   const c=button.firstElementChild,ctx=c.getContext('2d')
   ctx.imageSmoothingQuality='high'
   ctx.drawImage(flat,i*flat.width/2,0,flat.width/2,flat.height,0,0,c.width,c.height)
 }
}
function changed(){
 library?.schedule()
 edits?.schedule()
}
function redraw(quick=true,thumb=false){
 syncSide()
 changed()
 cancelAnimationFrame(lensFrame)
 quality=!quick
 clearTimeout(settle)
 if(!frame)frame=requestAnimationFrame(draw)
 if(quick)settle=setTimeout(()=>redraw(false),165)
 if(thumb){clearTimeout(thumbTimer);thumbTimer=setTimeout(previews,250)}
}
const plate=document.createElement('canvas')
flat.getContext('2d',{willReadFrequently:true})
const platePreview=document.createElement('canvas')
platePreview.getContext('2d',{willReadFrequently:true})
function uploadPrint(v){
 engine.upload(bitmap)
 if(state.mode==='box'&&state.silver){
   drawPlate(plate,v,bitmap.width)
   engine.uploadPlate(plate)
   plate.width=plate.height=1
 }
}
function switchTexture(v,low=false){
 if(saveBusy)return
 state.label=state.mode==='mail'&&mailLabel(v)
 if(state.mode==='mail'){
   drawPrint(flat,v,620,null,state)
   state.mailFinish=mailFinish(flat)
   previewSides()
 }
 if(state.trio){
   trio.update(v,low&&!!draft)
   if(draft){
     drawPrint(bitmap,v,low?1280:2210,null,state)
     alignmentScale=editorPreview(alignment,bitmap,guide,draft,state)
   }
   redraw(low)
   return
 }
 const max=engine.maxWidth
 const width=Math.min(max,low?2064:state.zoom>1.45?8192:6192)
 drawPrint(bitmap,v,width,null,state)
 uploadPrint(v)
 if(state.mode!=='mail')drawPrint(flat,v,620,mask,state)
 if(state.mode==='box'&&state.silver)drawPlate(platePreview,v,620,flat)
 if(draft)alignmentScale=editorPreview(alignment,bitmap,guide,draft,state)
 redraw(low)
}
function texture(v,fast=false){
 clearTimeout(refine)
 switchTexture(v,true)
 refine=setTimeout(()=>{
   switchTexture(v,false)
   previews()
 },fast?300:115)
}
function mark(){
 if(state.trio)Object.assign(trio.members[state.unit],{current,previous})
 $('filename').textContent=current.source.name
 $('filename').title=current.source.name
 $('compare').hidden=state.mode==='mail'&&!previous
 // Custom artwork does not change which colour owns the two sides.
 for(const el of $('variants').children)el.setAttribute('aria-pressed',state.mode==='mail'&&el.dataset.color===stock.source.variant)
 $('compare').innerHTML=icon('compare')+(previous?'Сравнить':'Другой пример')
 $('compare').title=previous?'Показать '+previous.source.name:'Примерить второй дизайн'
 $('original').hidden=current===stock
 syncSide(true)
}
function commit(v){
 if(v!==current){previous=current;current=v}
 mark();texture(v)
}
function camera(i,reset=true){
 if(state.trio){if(i===0)trio.reset();else trio.turn(i===2);return}
 const before={...state},[yaw,elev]=views[i],id=++story
 const destination={yaw,elev,...(reset?{detail:i===4?1:0,zoom:i===4?3.55:1,panX:0,panY:0}:{})}
 flight={id,...destination}
 const delta=((yaw-before.yaw)%360+540)%360-180
 const start=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:410
 function anim(time){
   if(story!==id)return
   const x=clamp((time-start)/duration,0,1),k=x*x*(3-2*x)
   state.yaw=before.yaw+k*delta;state.elev=before.elev+(elev-before.elev)*k
   if(reset){state.detail=(before.detail||0)*(1-k)+(i===4?k:0);state.zoom=before.zoom+((i===4?3.55:1)-before.zoom)*k;state.panX=before.panX*(1-k);state.panY=before.panY*(1-k)}
   redraw()
   if(x<1)requestAnimationFrame(anim)
   else{Object.assign(state,destination);flight=null}
 }
 selected(i);syncSide();changed();requestAnimationFrame(anim)
 if(i===4&&bitmap.width<engine.maxWidth){
   clearTimeout(refine);refine=setTimeout(()=>switchTexture(draft||current,false),465)
 }
}
function zoom(z,x=0,y=0){
 story++
 const value=clamp(z,.5,5),r=value/state.zoom
 state.panX=clamp((state.panX-x)*r+x,-value*.47,value*.47)
 state.panY=clamp((state.panY-y)*r+y,-value*.44,value*.44)
 state.zoom=value
 redraw()
 if(!state.trio&&z>1.45&&bitmap.width<Math.min(8192,engine.maxWidth)&&!draft){
    clearTimeout(refine);refine=setTimeout(()=>switchTexture(draft||current,false),270)
 }
}
function toggleFull(){
 const active=document.body.classList.toggle('focus')
 $('full').innerHTML=icon(active?'shrink':'full')
 $('full').title=active?'Выйти из полноэкранного режима':'На весь экран'
 $('full').setAttribute('aria-label',$('full').title)
}
function bindCamera(){
 const contacts=new Map()
 let moving=-1
 const gap=()=>{let [a,b]=contacts.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
 scene.onpointerdown=e=>{
    if(e.button!==0&&e.button!==1)return
    if(state.trio&&!contacts.size){
      moving=(e.shiftKey||draft||e.button===1)?-1:trio.hit(e.clientX,e.clientY)
      if(moving>=0)trio.select(moving)
    }
    story++;scene.setPointerCapture(e.pointerId)
    contacts.set(e.pointerId,{x:e.clientX,y:e.clientY});scene.classList.add('dragging')
 }
 scene.onpointermove=e=>{
   let prev=contacts.get(e.pointerId)
   if(!prev)return
   const dx=e.clientX-prev.x,dy=e.clientY-prev.y,d=gap()
   contacts.set(e.pointerId,{x:e.clientX,y:e.clientY})
   if(d>0){zoom(state.zoom*gap()/d);return}
   if(state.trio){trio.drag(moving,dx,dy);return}
   if(e.shiftKey||e.buttons===4){
     state.panX=clamp(state.panX+dx/scene.clientWidth,-.47*state.zoom,.47*state.zoom)
     state.panY=clamp(state.panY-dy/scene.clientHeight,-.44*state.zoom,.44*state.zoom)
   }else{
     selected(-1)
     state.yaw-=dx*.38
     state.elev=clamp(state.elev+dy*.32,-89.98,89.98)
   }
   redraw()
 }
 scene.onlostpointercapture=scene.onpointercancel=e=>{contacts.delete(e.pointerId);if(!contacts.size){moving=-1;scene.classList.remove('dragging')}}
 scene.onwheel=e=>{
   e.preventDefault()
   const r=(state.trio?scene:stage).getBoundingClientRect()
   zoom(state.zoom*Math.exp(-clamp(e.deltaY,-150,150)*(e.ctrlKey?.009:.002)),(e.clientX-r.left)/r.width-.5,(state.mode==='mail'?.5:.4265)-(e.clientY-r.top)/r.height)
 }
 scene.ondblclick=()=>camera(0)
 scene.onkeydown=e=>{
   if(e.key.startsWith('Arrow')){
     e.preventDefault();story++;selected(-1)
     if(state.trio){
       const inc=e.shiftKey?10:2
       trio.drag(state.unit,e.key==='ArrowRight'?inc:e.key==='ArrowLeft'?-inc:0,e.key==='ArrowUp'?-inc:e.key==='ArrowDown'?inc:0)
       return
     }
     state.yaw+=e.key==='ArrowRight'?8:e.key==='ArrowLeft'?-8:0
     state.elev=clamp(state.elev+(e.key==='ArrowUp'?6:e.key==='ArrowDown'?-6:0),-89.98,89.98)
     redraw()
   }else if(e.key==='+'||e.key==='=')zoom(state.zoom*1.2)
   else if(e.key==='-')zoom(state.zoom/1.2)
 }
 $('minus').onclick=()=>zoom(state.zoom-.1)
 $('plus').onclick=()=>zoom(state.zoom+.1)
 $('percent').onclick=()=>{state.detail=state.panX=state.panY=0;zoom(1)}
 $('reset').onclick=()=>camera(0)
 $('full').onclick=()=>{if(draft)return notify('Завершите размещение дизайна.');toggleFull()}
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&!saveBusy){
     if(draft)endEdit(false)
     else if(document.body.classList.contains('focus'))toggleFull()
   }
 })
 new ResizeObserver(()=>redraw()).observe(stage)
}
function makeViews(){
 $('views').replaceChildren()
 $('views').hidden=!!state.trio
 $('arrange').hidden=!state.trio
 $('trioSides').hidden=!state.trio
 if(state.trio){viewIndex=0;return}
 const labels=state.mode==='box'?['Общий','Сверху','Маркировка','Слоган','Детали']:['Общий','Спереди','Сзади','Сбоку',state.mode==='bag'?'Ручка':'Рельеф']
 labels.forEach((name,i)=>{
  const btn=document.createElement('button')
  btn.className='view';btn.innerHTML='<canvas width="300" height="198" aria-hidden="true"></canvas>'+name
  btn.onclick=()=>camera(i)
  $('views').append(btn)
 })
 selected(0)
}
function slider(id,change){
 const f=$(id)
 function update(){
    f.style.setProperty('--amount',100*(f.value-f.min)/(f.max-f.min)+'%')
    change(+f.value)
 }
 f.addEventListener('input',update);update()
}
function setupUI(){
 const colors=[['#ffffff','Белый'],['#f0f0f1','Светло-серый'],['#d5d3cf','Тёплый серый'],['#46474b','Графит'],['#c4d5ef','Голубой'],['#000000','Чёрный']]
 const selectColor=(el,v)=>{
   state.bg=rgb(v)
   if(state.trio)trio.setBG(state.bg)
   for(const c of $('colors').children)c.setAttribute('aria-pressed',c===el)
   $('custom').classList.toggle('selected',el===$('custom'))
   stage.classList.toggle('dark',state.bg.reduce((a,b)=>a+b)/3<145)
   redraw()
 }
 for(const [color,name] of colors){
    let el=document.createElement('button');el.className='swatch';el.title=name;el.setAttribute('aria-label',name)
    el.dataset.hex=color;el.style.background=color;el.setAttribute('aria-pressed',color==='#f0f0f1')
    el.onclick=()=>selectColor(el,color);$('colors').append(el)
 }
 $('colors').insertAdjacentHTML('beforeend','<label id="custom" title="Свой цвет"><i>'+icon('plus')+'</i><input id="customColor" type="color" value="#ebd5eb" aria-label="Свой цвет"></label>')
 $('customColor').oninput=e=>selectColor($('custom'),e.target.value)
 for(const el of $('lighting').children)el.onclick=()=>{
    for(const c of $('lighting').children)c.setAttribute('aria-pressed',c===el)
    state.light=+el.dataset.l;redraw(true,true)
 }
 $('material').onclick=()=>{
   $('options').hidden=!$('options').hidden
   $('material').setAttribute('aria-expanded',!$('options').hidden)
   if(!$('options').hidden)$('options').scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 slider('silverGloss',v=>{
    state.silverGloss=v
    $('silverGlossValue').textContent=v+'%'
    $('silverGloss').setAttribute('aria-valuetext',v+'%')
    redraw(true,true)
 })
 slider('exposure',v=>{
    state.exposure=v;$('ev').textContent=(v>0?'+':'')+v.toFixed(1).replace('.',',')+' EV';redraw(true,true)
 })
 slider('direction',v=>{
    state.direction=v;$('degrees').textContent=(v>0?'+':'')+v+'°';redraw(true,true)
 })
 slider('grain',v=>{
    state.grain=v;$('grainValue').textContent=Math.round(v*100)+'%';redraw(true,true)
 })
 slider('thick',v=>{
    state.t=v;$('thickValue').textContent=decimal(v)+' мм';$('mm').textContent='Толщина '+decimal(v)+' мм';redraw(true,true)
 })
 for(const id of ['fill','folds','bubble','wave'])slider(id,v=>{
    state[id]=v;$(id+'Value').textContent=Math.round(v*100)+'%';redraw(true,true)
 })
 slider('rough',v=>{
    state.rough=v;$('roughValue').textContent=Math.round(v*100)+'%'
    $('finish').textContent=state.mode==='mail'?(state.classic?'Плотная ВПП':v<.51?'Глянцевая ВПП':v<.75?'Сатиновая ВПП':'Матовая ВПП'):state.mode==='bag'?(v>=.69?'Матовая плёнка':v>=.51?'Сатиновая плёнка':'Глянцевая плёнка'):v>=.69?'Матовый картон':v>=.51?'Сатиновый картон':'Гладкий картон';redraw(true,true)
 })
}
async function run(){
 const updates=globalThis.studioUpdates
 try{
   engine=studio()
   const [pic,overlay,template]=await Promise.all([image('XL-artwork.svg'),image('XL-guides.svg'),fetch(asset('XL-guides.svg')).then(r=>r.text())])
   guide=overlay;mask=new Path2D(new DOMParser().parseFromString(template,'image/svg+xml').getElementById('cut').getAttribute('d'))
   stock=initial({pic,plate:await stockPlate(pic),name:'XL-artwork.svg',ratio:1548/556});stock.paper='#09090b'
   bindCamera();setupUI();bindEdits()
   await initModes(stock)
   $('loading').hidden=true
   draw();previews()
 }catch(e){
   updates?.fail()
   console.error(e);$('loading').hidden=false;$('loading').textContent=e.message
   return
 }
 if(updates){
   const trial=updates.testing
   const message=updates.ready()
   if(trial&&!updates.testing)library.ready()
   if(message)notify(message,5200)
   initUpdates(updates,()=>{
     if(saveBusy||opening||pendingImports||document.querySelector('dialog[open]:not(#updates)'))return 'busy'
     return library.checkpoint()
   })
 }
}
function bindEdits(){
 $('save').onclick=()=>state.trio?trio.menu():saveImage()
 $('compare').onclick=async()=>{
   if(draft||saveBusy)return
   if(previous){commit(previous);return}
   if(state.mode==='bag'){commit(wine);return}
   commit(rose)
 }
 $('original').onclick=()=>{
   if(state.mode!=='mail')return commit(stock)
   const side=activeSide()
   if(side==='back')return commit(mailSide(current,'face')||stock)
   commit(mailSide(current,'back')?placeSide(stock,'face',current):stock)
 }
 $('toggleTrio').onclick=()=>{
   if(!saveBusy&&!opening&&!draft)location.hash=state.trio?'mail':'trio'
 }
 $('printRelief').onclick=()=>{
   if(saveBusy||opening||draft||state.mode!=='mail')return
   activeConfig().printRelief=!state.printRelief
   syncPrintRelief()
   redraw(false,true)
 }
 for(const button of sides)button.onclick=()=>camera(button.dataset.side==='back'?2:1)
 $('adjust').onclick=()=>{
   if(state.mode!=='mail')return begin({...current})
   const side=activeSide(),layer=mailSide(current,side)
   if(!layer)return $('picker').click()
   camera(side==='back'?2:1)
   begin(placeSide(layer,side,current))
 }
 $('upload').onclick=()=>$('picker').click()
 $('picker').onchange=e=>{const files=[...e.target.files];e.target.value='';acceptFiles(files)}
 let counter=0
 window.addEventListener('dragenter',e=>{
   if(!e.dataTransfer.types.includes('Files'))return
   e.preventDefault();counter++;$('drop').hidden=false
 })
 window.addEventListener('dragover',e=>{e.preventDefault()})
 window.addEventListener('dragleave',()=>{if(--counter<=0){counter=0;$('drop').hidden=true}})
 window.addEventListener('drop',e=>{
   e.preventDefault();counter=0;$('drop').hidden=true
   if(saveBusy||opening||$('library').open)return
   if(state.trio&&!draft&&e.dataTransfer.files.length===1){
     const piece=e.target.closest?.('[data-piece]')
     const k=piece?Number(piece.dataset.piece):trio.hit(e.clientX,e.clientY)
     if(k>=0)trio.select(k)
   }
   const target=e.target.closest?.('[data-side]')
   if(target?.parentNode===$('mailSides'))camera(target.dataset.side==='back'?2:1)
   acceptFiles([...e.dataTransfer.files])
 })
 bindPlacement()
}
let versionId=0,pendingImports=0
function trackImport(work){
 return async(...args)=>{
   pendingImports++
   try{return await work(...args)}
   finally{pendingImports--}
 }
}
const acceptFiles=trackImport(importFiles),accept=trackImport(importDesign),selectMailColor=trackImport(changeMailColor)
async function importFiles(files){
 if(saveBusy||!files.length)return
 if(state.mode!=='mail'||files.length===1)return importDesign(files[0])
 const pair=files.length===2
 if(!pair&&(!state.trio||files.length!==3))return notify('Выберите один файл, два для лица и оборота или три для композиции.')
 if(draft)endEdit(false)
 const id=++versionId,rows=[]
 const snapshot={...state}
 const originals=pair?[current]:trio.members.map(slot=>slot.current)
 const targets=pair?['face','back']:trio.members.map((_,i)=>trio.side(i))
 try{
   // Decode the entire set before replacing any artwork.
   for(const [i,file] of files.entries()){
     notify('Загрузка '+(i+1)+' из '+files.length+' · '+file.name,30000)
     const slot=pair?activeConfig():trio.members[i]
     const src=await readSource(file,slot.stock.source,snapshot)
     if(src.upgrade){src.pic=await src.upgrade();delete src.upgrade}
     if(id!==versionId)return
     if(!Number.isFinite(src.ratio)||src.ratio<=0)throw Error('Размер')
     await library.remember(file,src)
     if(id!==versionId)return
     const area=targetFor(src.ratio,snapshot,src.pair)
     const side=targets[i]
     if(pair){
       if(area==='all')return notify('Файл уже содержит две стороны. Загрузите его отдельно.')
       rows.push(initial(src,side))
     }else rows.push(src.original?slot.stock:area==='all'?initial(src):placeSide(initial(src,side,originals[i]),side,originals[i]))
   }
   if(pair){
      if(draft||saveBusy||current!==originals[0])return notify('Макет изменился. Загрузите файлы ещё раз.')
      if(!state.trio)camera(1)
      commit(placeSide(rows[0],'face',rows[1]))
      notify('Первый файл на лице, второй на обороте',2300)
      return
   }
   if(draft||saveBusy||trio.members.some((item,i)=>item.current!==originals[i]))return notify('Композиция изменилась. Загрузите файлы ещё раз.')
   for(const [i,design] of rows.entries()){
     const slot=trio.members[i]
     if(slot.current!==design)Object.assign(slot,{previous:slot.current,current:design})
   }
   current=activeConfig().current;previous=activeConfig().previous
   clearTimeout(refine);mark();trio.prep();redraw(false)
   notify('Три дизайна размещены слева направо',2100)
 }catch(e){
   if(id===versionId)notify('Не удалось прочитать «'+files[rows.length]?.name+'». Исходные дизайны сохранены.')
 }
}
async function importDesign(file,ref){
 const id=++versionId,side=state.mode==='mail'?activeSide():null
 if(saveBusy)return
 if(draft)endEdit(false)
 if(document.body.classList.contains('focus'))toggleFull()
 notify('Открываем '+file.name+'…',20000)
 try{
   const src=await readSource(file,stock.source,{...state})
   if(id!==versionId)return
   if(!Number.isFinite(src.ratio)||src.ratio<=0)throw Error('Размер файла не определён.')
   if(ref)src.ref=ref
   else await library.remember(file,src)
   if(id!==versionId)return
   $('toast').hidden=true
   if(src.original){if(state.mode==='bag')specification(false);commit(stock);notify('Применён чистый макет из спецификации.');return}
   if(state.mode!=='box'){
     if(state.mode==='bag'&&[700,1400].some(a=>Math.abs(a/src.ratio-620)<2))specification(true)
     else if(state.mode==='bag'&&[700,1400].some(a=>Math.abs(a/src.ratio-590)<2))specification(false)
     const area=targetFor(src.ratio,state,src.pair)
     const v=initial(src,area,area==='all'?null:current)
     const {w,h}=measure(state)
     if(side){
       const pair=area==='all'
       const design=pair?v:placeSide(v,side,current)
       if(!state.trio)camera(side==='back'?2:1)
       if(pair||Math.abs(src.ratio*h/w-1)<.012){
         commit(design)
         notify(pair?'Лицо и оборот загружены':side==='back'?'Оборот обновлён':'Лицевая сторона обновлена',1900)
       }else begin(design)
     }else if(area==='all'||Math.abs(src.ratio*h/w-1)<.01||area==='faceBody'){
       commit(v)
       if(area!=='all'){camera(1);notify('Дизайн на лицевой стороне. Нажмите на миниатюру, чтобы выбрать оборот.')}
     }else begin(v)
   }
   else if(fits(src))commit(initial(src))
   else {
     const target=src.pdf||src.ratio>2.25?'all':'topC'
     begin(initial(src,target,target==='all'?null:current))
   }
   if(state.mode==='mail'&&src.pages>1&&!src.pair)notify('Открыта первая страница. Для другого варианта загрузите её отдельно.')
   if(src.pdf&&state.mode==='box')notify('Технические линии из PDF могут попасть на коробку. Для печати загрузите макет без разметки.',6200)
   if(src.upgrade){
     const pic=await src.upgrade()
     src.pic=pic;delete src.upgrade
     if(id===versionId)texture(draft||current)
   }
 }catch(e){if(id===versionId)notify(/\.ai$/i.test(file.name)?'Сохраните AI с включённой PDF-совместимостью.':e.message.includes('одностраничный')?e.message:'Не удалось прочитать файл. Проверьте формат и попробуйте ещё раз.')}
}
function begin(v){
 if(document.body.classList.contains('focus'))toggleFull()
 draft=v;$('editor').hidden=false;document.body.classList.add('editing')
 $('target').value=v.target
 $('target').disabled=!!v.panel
 $('target').parentElement.hidden=!!v.panel
 $('editTitle').textContent=v.panel?(v.target==='back'?'Размещение на обороте':'Лицевая сторона'):'Размещение дизайна'
 $('editor').scrollTop=0
 $('mailFit').hidden=state.mode!=='mail'
 $('paper').value=v.paper
 $('stage').classList.add('placing')
 if(innerWidth<=850)window.scrollTo(0,0)
 refreshEdit()
}
function endEdit(ok){
 cancelAnimationFrame(editFrame);editFrame=0
 const v=draft;draft=null
 $('editor').hidden=true;document.body.classList.remove('editing');$('stage').classList.remove('placing')
 if(ok)commit(v);else texture(current)
}
function refreshEdit(){
 if(!draft)return
 changed()
 $('factor').textContent=Math.round(draft.scale*100)+'%'
 $('magnify').value=Math.round(draft.scale*100)
 $('magnify').style.setProperty('--amount',(draft.scale*100-5)/345*100+'%')
 $('placementHint').textContent=['topD','topB'].includes(draft.target)?'Этот клапан скрыт внутри закрытой коробки.':'Перетащите рисунок для совмещения.'
 if(state.mode==='mail'){
   const fit=mailFit(draft)
   for(const b of $('mailFit').children)b.setAttribute('aria-pressed',b.dataset.fit===fit)
   $('placementHint').textContent=fit==='cover'?'Заполнение без растяжения. Края могут обрезаться.':'Вписывание без обрезки. По краям возможны поля.'
 }
 if(!editFrame)editFrame=requestAnimationFrame(()=>{editFrame=0;if(draft)texture(draft,true)})
}
function bindPlacement(){
 for(const b of $('mailFit').children)b.onclick=()=>{
   Object.assign(draft,{fit:b.dataset.fit,dx:0,dy:0,scale:1});refreshEdit()
 }
 $('target').onchange=e=>{
   draft.target=e.target.value
   draft.base=draft.target==='all'?null:state.mode==='mail'?placeSide(draft,draft.target,current).base:draft.base||current
   if(state.mode!=='box'&&draft.target!=='all')camera(draft.target.startsWith('back')?2:1)
   Object.assign(draft,{dx:0,dy:0,angle:0,scale:1});refreshEdit()
 }
 $('turn').onclick=()=>{draft.angle=(draft.angle+90)%360;refreshEdit()}
 $('recenter').onclick=()=>{Object.assign(draft,{dx:0,dy:0,scale:1});refreshEdit()}
 $('magnify').oninput=e=>{draft.scale=e.target.value/100;refreshEdit()}
 $('paper').oninput=e=>{draft.paper=e.target.value;refreshEdit()}
 let last
 alignment.onpointerdown=e=>{alignment.setPointerCapture(e.pointerId);last=e}
 alignment.onpointermove=e=>{
   if(!alignment.hasPointerCapture(e.pointerId)||!last)return
   const scale=alignmentScale*Math.min(alignment.clientWidth/alignment.width,alignment.clientHeight/alignment.height)
   draft.dx+=(e.clientX-last.clientX)/scale;draft.dy+=(e.clientY-last.clientY)/scale
   last=e;refreshEdit()
 }
 alignment.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return
   e.preventDefault();const m=e.shiftKey?10:1
   draft.dx+=e.key==='ArrowRight'?m:e.key==='ArrowLeft'?-m:0
   draft.dy+=e.key==='ArrowDown'?m:e.key==='ArrowUp'?-m:0
   refreshEdit()
 }
 $('apply').onclick=()=>endEdit(true)
 $('cancel').onclick=$('undo').onclick=()=>endEdit(false)
}
async function saveTrio(target){
 if(saveBusy||!state.trio)return
 const save=$('save'),title=save.querySelector('span')
 const frameControls=[$('modes'),document.querySelector('main'),$('editor')]
 saveBusy=save.disabled=true
 clearTimeout(refine);clearTimeout(thumbTimer);cancelAnimationFrame(lensFrame)
 for(const node of frameControls)node.inert=true
 title.textContent='Рендер…'
 try{
   const {blob,name}=await trio.exportFiles(target,p=>title.textContent='Рендер '+p+'%')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download=name
   document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   notify(target==='both'?'Готово · 2 JPEG в архиве':target==='set'?'Готово · 4 JPEG в архиве':'JPEG готов · '+name)
 }catch(e){console.error(e);notify('Не удалось сохранить рендер. Попробуйте ещё раз.')}
 finally{
   saveBusy=save.disabled=false
   for(const node of frameControls)node.inert=false
   title.textContent='Сохранить JPEG'
   redraw(false)
 }
}
async function saveImage(){
 if(saveBusy||!current)return
 if(flight?.id===story){
    const {id,...destination}=flight
    Object.assign(state,destination);flight=null
 }
 saveBusy=true;story++
 const button=$('save'),snapshot={...state},version=draft||current
 const aspect=stage.clientWidth/stage.clientHeight
 const w=Math.round(3840*Math.min(1,aspect)),h=Math.round(3840*Math.min(1,1/aspect))
 button.disabled=true;button.querySelector('span').textContent='Рендер…'
 $('modes').inert=true;document.querySelector('main').inert=true;$('editor').inert=true
 try{
    await sleep(60)
    const result=document.createElement('canvas');result.width=w;result.height=h
    const ctx=result.getContext('2d',{alpha:false})
    clearTimeout(refine);clearTimeout(thumbTimer)
    drawPrint(bitmap,version,engine.maxWidth,null,state);uploadPrint(version)
    engine.centerExport(w,h,[snapshot])
    const offsets=[[-.31,.13],[.13,.31],[.31,-.13],[-.13,-.31]]
    const total=snapshot.detail===1?20:4
    for(let i=0;i<total;i++){
      const [x,y]=offsets[i%4]
      ctx.globalAlpha=1/(i+1)
      ctx.drawImage(engine.render(w,h,snapshot,false,x,y,2,i,total),0,0)
      if(total>4)button.querySelector('span').textContent='Рендер '+Math.round((i+1)*100/total)+'%'
      await next()
    }
    const blob=await new Promise(r=>result.toBlob(r,'image/png'))
    if(!blob)throw Error('PNG')
    const link=document.createElement('a')
    const name=state.mode==='mail'?mailSide(version,activeSide())?.source.name||version.source.name:version.source.name
    link.href=URL.createObjectURL(blob);link.download=({bag:'Select-ZIP-XL-',mail:'Select-VPP-S-'+(activeSide()==='back'?'Back-':'Front-'),box:state.silver?'Select-XL-Silver-':'Select-XL-'})[state.mode]+name.replace(/\.[^.]*$/,'')+'.png'
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    notify('PNG готов · '+w+' × '+h+' пикселей')
 }catch(e){notify('Не удалось сохранить PNG. Уменьшите размер окна и повторите.');console.error(e)}
 finally{button.disabled=false;button.querySelector('span').textContent='Сохранить PNG';saveBusy=false;$('modes').inert=false;document.querySelector('main').inert=false;$('editor').inert=false;texture(draft||current)}
}

const slots={},variants={},boxTargets=$('target').innerHTML
let wine,rose,stockList
function inkControls(){
 $('ink').hidden=state.mode!=='box'
 $('silverControls').hidden=state.mode!=='box'||!state.silver
 for(const el of $('ink').children)el.setAttribute('aria-pressed',(el.dataset.ink==='silver')===state.silver)
}
function updateHeader(){
 inkControls()
 const {mode,sketch}=state
 const title=state.trio?'Три конверта':{box:'Коробка XL',bag:'Пакет XL',mail:'Конверт S'}[mode]
 const dims={box:'415 × 340 × 186 мм',bag:sketch?'700 × 620 мм':'700 × 590 мм',mail:'153 × 223 мм'}[mode]
 document.querySelector('.caption h2').textContent=title
 document.querySelector('.caption span').textContent=dims
 scene.setAttribute('aria-label',title+'. Перетаскивайте для вращения, используйте колесо для приближения. С Shift можно перемещать кадр.')
 const file=mode==='box'?'XL-guides.svg':mode==='mail'?'VPP-pair.svg':sketch?'ZIP-sketch.svg':'ZIP-template.svg'
 const link=document.querySelector('.template')
 link.href=asset(file)
 link.download=file
 link.title='Скачать шаблон SVG · '+title+' · '+(mode==='mail'?'306 × 223 мм · лицо и оборот':dims)
 link.setAttribute('aria-label',link.title)
 $('mm').textContent=mode==='mail'?'Вогнутый рельеф':mode==='bag'?'ZIP · ручка '+(sketch?'120 × 50':'90 × 20')+' мм':'Толщина '+decimal(state.t)+' мм'
 for(const el of $('modes').children)el.setAttribute('aria-pressed',el.dataset.mode===mode)
 const toggle=$('toggleTrio')
 toggle.hidden=mode!=='mail'
 toggle.innerHTML=state.trio?icon('one')+'Один':icon('trio')+'Трио'
 toggle.title=state.trio?'Вернуться к одному конверту':'Показать три конверта'
 if(mode!=='mail'){
   $('original').title='Вернуть исходный дизайн'
   $('original').setAttribute('aria-label',$('original').title)
   $('adjust').title='Настроить расположение дизайна'
   $('adjust').removeAttribute('aria-label')
 }
 if(state.trio){
    trio.sync()
    scene.setAttribute('aria-label','Перетащите конверт для перемещения или нажмите, чтобы выбрать его. Колесо меняет масштаб всего кадра.')
 }
 $('save').querySelector('span').textContent=state.trio?'Сохранить JPEG':'Сохранить PNG'
 for(const [i,el] of [...$('spec').children].entries())el.setAttribute('aria-pressed',i===Number(sketch))
}
function specification(sketch){
 state.sketch=sketch
 updateHeader()
 texture(current)
}
// The two versions have independent material settings. A/B the current
// artwork and camera without reloading the document or resetting the light.
const surfaceKeys=['fill','folds','bubble','wave','rough']
// One choice per envelope, shared by both faces and both film finishes.
function syncPrintRelief(){
 const toggle=$('printRelief')
 toggle.hidden=state.mode!=='mail'
 state.printRelief=!toggle.hidden&&!!activeConfig().printRelief
 toggle.setAttribute('aria-checked',state.printRelief)
}
function saveMaterial(){
 const config=activeConfig()
 const target=config.classic?config.original:config
 for(const key of surfaceKeys)target[key]=state[key]
}
function restoreMaterial(){
 const config=activeConfig()
 syncPrintRelief()
 state.classic=!!config.classic
 const settings=config.classic?config.original:config
 $('versions').hidden=state.mode==='box'
 $('ripples').hidden=state.classic
 for(const button of $('versions').children)
   button.setAttribute('aria-pressed',(button.dataset.version==='classic')===state.classic)
 $('rough').min=state.mode==='box'||state.classic?'.38':'.08'
 for(const key of surfaceKeys){
   $(key).value=settings[key]??1
   $(key).dispatchEvent(new Event('input'))
 }
}
function activeConfig(){
 return state.trio?trio.members[state.unit]:slots[state.mode]
}
// A one-way link per colour. Share immutable originals, never the material,
// pose or history of the single-envelope editor.
let singleDesigns={}
function sideKey(layer){
 if(!layer)return null
 const {source,panel,dx,dy,angle,scale,paper,fit}=layer
 return JSON.stringify([source.ref||source.name,panel,dx,dy,angle,scale,paper,fit])
}
function masterKeys(design){
 return {face:sideKey(mailSide(design,'face')),back:sideKey(mailSide(design,'back'))}
}
function syncTrioDesign(item,color){
 const source=singleDesigns[color]
 if(!source)return
 const incoming=masterKeys(source),local=masterKeys(item.current)
 const changed=side=>{
   if(local[side]===incoming[side])return false
   // Keep local replacements until the matching side changes in Single.
   if(item.lastSingle)return item.lastSingle[side]!==incoming[side]
   // On migration, a stock sample must not displace a custom trio design.
   const layer=mailSide(source,side)
   if(!layer)return !!mailSide(item.current,side)?.source.variant
   return !!(layer.source.ref||layer.dx||layer.dy||layer.angle||layer.scale!==1)
 }
 const face=changed('face'),back=changed('back')
 item.lastSingle=incoming
 if(!face&&!back)return
 item.previous=item.current
 if((face||local.face===incoming.face)&&(back||local.back===incoming.back)){
   item.current=source
 }else{
   const front=mailSide(face?source:item.current,'face')
   const reverse=mailSide(back?source:item.current,'back')
   item.current=reverse?placeSide(front,'face',reverse):front
 }
}
async function loadSingleDesigns(){
 let single
 if(state.mode==='mail'&&!state.trio&&current)single={...slots.mail,current}
 else{
   const saved=library.read('mail')
   if(!saved)return {}
   // Read only the current pair per colour on a direct visit to #trio.
   // Earlier versions need the normal scene migration to recover the colour.
   const row=saved.items[0]
   if(Object.hasOwn(variants,row.color)){
     const designs={}
     for(const [color,base] of Object.entries(variants)){
       const entry=color===row.color?row:row.otherColors?.[color]
       if(entry?.current)designs[color]=await designDecoder('mail',base)(entry.current)
     }
     return designs
   }
   single=(await decodeScene(saved)).items[0]
 }
 const designs={[single.stock.source.variant]:single.current}
 for(const [color,pair] of Object.entries(single.otherColors||{})){
   designs[color]=pair.saved?await designDecoder('mail',variants[color])(pair.saved.current):pair.current
 }
 return designs
}
// Switching colours navigates between independent pairs. It is not an edit
// in the Compare history and keeps the selected side and camera unchanged.
async function changeMailColor(color,initialDesign){
 if(saveBusy||opening||draft||state.mode!=='mail')return
 const slot=activeConfig(),from=stock.source.variant
 const id=++versionId
 $('toast').hidden=true
 if(color===from)return
 const others=slot.otherColors??={}
 let pair=others[color]||{current:initialDesign,previous:null}
 if(pair.saved){
   // Decode saved PDFs only when their colour is first shown.
   try{
     const decode=designDecoder('mail',variants[color])
     const {current,previous,lastSingle}=pair.saved
     pair={current:await decode(current),previous:await decode(previous),lastSingle}
     if(!pair.current)throw Error('print')
   }catch{
     if(id===versionId)notify('Не удалось открыть макеты этого цвета. Текущая пара сохранена.')
     return
   }
 }
 if(id!==versionId||slot!==activeConfig()||draft||opening||saveBusy)return
 if(state.trio)syncTrioDesign(pair,color)
 others[from]={current,previous,lastSingle:slot.lastSingle}
 delete others[color]
 stock=slot.stock=variants[color]
 current=pair.current;previous=pair.previous
 Object.assign(slot,{current,previous,lastSingle:pair.lastSingle})
 mark();texture(current)
}
function selectEnvelope(i){
 if(!state.trio||draft||saveBusy)return false
 saveMaterial()
 Object.assign(activeConfig(),{current,previous})
 ++versionId;clearTimeout(refine);clearTimeout(thumbTimer)
 state.unit=i
 const cfg=activeConfig()
 stock=cfg.stock;previous=cfg.previous;current=cfg.current
 $('toast').hidden=true
 restoreMaterial();mark();texture(current)
}
function toggleBackground(enter){
 if(enter){
   carryBackground={bg:state.bg,custom:$('customColor').value}
   state.bg=trio.bg
 }else if(carryBackground){
   state.bg=carryBackground.bg
   $('customColor').value=carryBackground.custom
 }
 syncBackground()
}
function syncBackground(){
 const hex='#'+state.bg.map(n=>n.toString(16).padStart(2,'0')).join('')
 let preset=false
 for(const button of $('colors').children){
   if(!button.dataset.hex)continue
   const active=button.dataset.hex===hex
   button.setAttribute('aria-pressed',active);preset||=active
 }
 $('custom').classList.toggle('selected',!preset)
 if(!preset)$('customColor').value=hex
 stage.classList.toggle('dark',state.bg.reduce((a,b)=>a+b)/3<145)
}
function switchMode(id,data,replay=false){
 const group=id==='trio',mode=group?'mail':id
 if(!slots[mode]||saveBusy)return
 if(!data&&current&&state.mode===mode&&!!state.trio===group)return
 if(draft)endEdit(false)
 ++story;++versionId
 clearTimeout(refine);clearTimeout(thumbTimer);clearTimeout(toastTimer)
 $('toast').hidden=true
 if(current){saveMaterial();Object.assign(activeConfig(),{current,previous})}
 if(!!state.trio!==group){
    if(!group)groupView={zoom:state.zoom,panX:state.panX,panY:state.panY}
    engine.release()
    toggleBackground(group)
 }
 if(data){
   if(group){
      trio.restore(data.trio)
      for(const [i,slot] of data.items.entries())trio.members[i]=slot
      trio.setBG(data.settings.bg)
   }else slots[mode]=data.items[0]
 }
 state.trio=group;state.unit=trio.index;state.mode=mode
 const config=activeConfig()
 stock=config.stock;previous=config.previous;current=config.current||stock
 scene.style.cssText=''
 stage.classList.remove('macro')
 $('composition').hidden=$('pieces').hidden=!group
 $('upload').title=''
 $('picker').multiple=mode==='mail'
 views=mode==='box'?boxViews:flexViews[mode]
 Object.assign(state,{mode,yaw:views[0][0],elev:views[0][1],detail:0,panX:0,panY:0,zoom:1})
 if(group&&groupView)Object.assign(state,groupView)
 if(data){
    Object.assign(state,data.settings)
    $('customColor').value=data.custom
    syncBackground()
    for(const key of ['exposure','direction','grain','thick']){
      $(key).value=state[key==='thick'?'t':key]
      $(key).dispatchEvent(new Event('input'))
    }
    for(const b of $('lighting').children)b.setAttribute('aria-pressed',+b.dataset.l===state.light)
 }
 state.silver=mode==='box'&&(data?.settings.silver??(new URLSearchParams(location.search).get('ink')==='silver'))
 if(mode==='box'){
   const slider=$('silverGloss')
   slider.value=data?.settings.silverGloss??slider.defaultValue
   slider.dispatchEvent(new Event('input'))
 }
 document.body.dataset.product=id
 for(const [id,visible] of Object.entries({variants:mode==='mail',mailSides:mode==='mail',sideHelp:mode==='mail',spec:mode==='bag',card:mode==='box',plastic:mode!=='box',cells:mode==='mail'}))$(id).hidden=!visible
 $('target').innerHTML=mode==='box'?boxTargets:'<option value="face">Лицевая сторона</option><option value="back">Оборот</option><option value="all">Обе стороны рядом</option>'+(mode==='bag'?'<option value="faceBody">Лицо · 700 × 500 мм</option><option value="backBody">Оборот · 700 × 500 мм</option>':'')
 if(!replay){
   const material=document.querySelector('.material')
   if(mode==='box')document.querySelector('aside').append(material)
   else document.querySelector('.lights').before(material)
   document.querySelector('aside').scrollTop=0
   makeViews()
 }
 restoreMaterial()
 mark();updateHeader()
 if(data&&!group)selected(data.view)
 if(group){
   bitmap.width=bitmap.height=1
   trio.prep()
 }
 texture(current)
 if(data?.draft)begin(data.draft)
}
// The material presets and the print layers are independent. Serialize only
// numbers, colours and source references, never DOM images or GPU buffers.
const sceneKeys=['bg','exposure','direction','light','t','grain','sketch','yaw','elev','zoom','panX','panY','detail']
// When storage is unavailable, keep only unsaved originals in memory. A
// symbol keeps image objects out of JSON and saved variants still fail safe.
const memorySource=Symbol('unsaved source'),temporaryIds=new WeakMap()
let temporaryId=0
function captureScene(forHistory=false){
 const product=document.body.dataset.product
 const settings={}
 const pose=flight?.id===story?flight:{}
 for(const key of sceneKeys)settings[key]=pose[key]??state[key]
 function encode(v,depth=0){
   if(!v||depth>32)return null
   const preset=stockList.indexOf(v)
   if(preset>=0)return {preset}
   const {target,scale,dx,dy,angle,paper,source,panel,fit}=v
   const builtin=stockList.findIndex(stock=>stock.source===source)
   const layer={builtin,ref:source.ref,target,panel,fit,scale,dx,dy,angle,paper,base:encode(v.base,depth+1)}
   if(builtin===-1&&!source.ref){
     if(!forHistory)throw Error('unsaved original')
     if(!temporaryIds.has(source))temporaryIds.set(source,++temporaryId)
     layer.temp=temporaryIds.get(source)
     layer[memorySource]=source
   }
   return layer
 }
 saveMaterial()
 if(product==='box'){
   settings.silver=!!state.silver
   settings.silverGloss=state.silverGloss
 }
 const items=(state.trio?trio.members:[activeConfig()]).map(item=>{
   const live=item===activeConfig()
   const row={classic:!!item.classic,original:{...item.original}}
   if(state.mode==='mail'){
     row.printRelief=!!item.printRelief
     row.color=item.stock.source.variant
     row.lastSingle=item.lastSingle
     row.otherColors={}
     for(const [color,pair] of Object.entries(item.otherColors||{})){
       row.otherColors[color]=pair.saved||{current:encode(pair.current),previous:encode(pair.previous),lastSingle:pair.lastSingle}
     }
   }
   for(const key of surfaceKeys)row[key]=item[key]
   row.current=encode(live?current:item.current)
   row.previous=encode(live?previous:item.previous)
   return row
 })
 return {v:1,product,settings,view:viewIndex,items,draft:encode(draft),
    custom:$('customColor').value,trio:state.trio?trio.snapshot():null}
}
function designDecoder(mode,base,sketch=false){
 return async function decode(v){
   if(!v)return null
   if(v.preset!=null)return stockList[v.preset]
   const {target,scale,dx,dy,angle,paper,panel,fit}=v
   const dual=target==='all'||!!panel
   const cacheMode=mode==='mail'&&!dual?'mailSingle':mode
   const source=v[memorySource]??(v.ref?await library.source(v.ref,cacheMode,async file=>{
      const src=await readSource(file,base.source,{mode,sketch},dual)
      if(src.upgrade){src.pic=await src.upgrade();delete src.upgrade}
      return src
   }):stockList[v.builtin].source)
   return {source,target,panel,fit,scale,dx,dy,angle,paper,base:await decode(v.base)}
 }
}
function restoreMailColors(item,row,fallback){
 // Pre-colour scenes have just two revisions. Preserve the active design
 // and recover the last other colour when it was still in Compare.
 const variant=v=>mailSide(v,'face')?.source.variant
 const old=variant(item.previous)
 const paper=mailSide(item.current,'face')?.paper
 const color=Object.hasOwn(variants,row.color)?row.color:
   variant(item.current)||Object.keys(variants).find(k=>variants[k].paper===paper)||old||fallback
 item.stock=variants[color]
 item.lastSingle=row.lastSingle
 item.otherColors={}
 for(const key of Object.keys(variants)){
   const saved=row.otherColors?.[key]
   if(key!==color&&saved?.current)item.otherColors[key]={saved}
 }
 if(!row.color&&old&&old!==color){
   item.otherColors[old]={current:item.previous,previous:null}
   item.previous=null
 }
}
async function decodeScene(data){
 const group=data.product==='trio',mode=group?'mail':data.product
 const bases=group?trio.members:[slots[mode]]
 if(data.v!==1||data.items?.length!==bases.length||!data.settings?.bg)throw Error('scene')
 const items=[]
 // Decode in sequence to keep PDF rasterization memory bounded.
 for(const [i,row] of data.items.entries()){
   const next={stock:bases[i].stock,original:{...row.original},classic:row.classic}
   if(mode==='mail')next.printRelief=!!row.printRelief
   for(const key of surfaceKeys)next[key]=row[key]
   const base=mode==='mail'&&Object.hasOwn(variants,row.color)?variants[row.color]:next.stock
   const decode=designDecoder(mode,base,data.settings.sketch)
   next.current=await decode(row.current)
   next.previous=await decode(row.previous)
   if(!next.current)throw Error('print')
   if(mode==='mail')restoreMailColors(next,row,group?['red','teal','black'][i]:'red')
   items.push(next)
 }
 const decode=designDecoder(mode,items[group?data.trio.index:0].stock,data.settings.sketch)
 return {...data,items,draft:await decode(data.draft)}
}
function thumbnail(pic,file){
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 const cut=!file&&!state.trio?Math.min(1,stage.clientWidth/pic.clientWidth):1
 const w=(pic.naturalWidth||pic.width)*cut,h=pic.naturalHeight||pic.height
 const k=Math.min(300/w,184/h)
 c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k))
 ctx.fillStyle='#f4f4f5';ctx.fillRect(0,0,c.width,c.height)
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(pic,0,0,w,h,0,0,c.width,c.height)
 return c.toDataURL('image/jpeg',.88)
}
async function replayScene(data){
 const rail=document.querySelector('aside'),top=rail.scrollTop,editTop=$('editor').scrollTop
 const main=document.querySelector('main')
 opening=true
 ++versionId
 // Cached scenes restore within the same task. Only lock the controls if
 // an older upload actually has to be read from IndexedDB.
 const lock=setTimeout(()=>{main.inert=$('editor').inert=$('modes').inert=$('save').disabled=true},0)
 try{
   const decoded=await decodeScene(data)
   switchMode(data.product,decoded,true)
   rail.scrollTop=top
   if(draft)$('editor').scrollTop=editTop
 }finally{
   clearTimeout(lock)
   opening=false
   main.inert=$('editor').inert=$('modes').inert=$('save').disabled=false
 }
}
async function openSaved(data){
 if(data.product!==document.body.dataset.product||saveBusy||opening)throw Error('mode')
 const decoded=await decodeScene(data)
 // Opening a named composition restores its exact snapshot. Track future
 // changes from this point, including colours not currently on screen.
 if(data.product==='trio')for(const item of decoded.items){
   for(const [color,source] of Object.entries(singleDesigns)){
     const pair=item.stock.source.variant===color?item:item.otherColors[color]
     if(pair)(pair.saved||pair).lastSingle=masterKeys(source)
   }
 }
 // Preserve the finish of named variants saved before the gloss slider.
 if(data.product==='box'){
    decoded.settings.silver??=false
    if(decoded.settings.silver)decoded.settings.silverGloss??=25
 }
 library.pause()
 try{switchMode(data.product,decoded)}
 finally{library.ready()}
}
async function openProduct(id){
 if(opening||saveBusy||document.body.dataset.product===id)return
 opening=true
 library.flush();library.pause()
 const main=document.querySelector('main')
 main.inert=$('modes').inert=$('save').disabled=true
 let data,success=true,syncFailed=false
 try{
    const local=library.read(id)
    if(local)data=await decodeScene(local)
 }catch(e){success=false}
 if(id==='trio'&&success){
   try{
     singleDesigns=await loadSingleDesigns()
     const members=data?.items||trio.members
     for(const [i,item] of members.entries()){
       if(data?.draft&&i===data.trio.index)continue
       syncTrioDesign(item,item.stock.source.variant)
     }
   }catch{
     singleDesigns={}
     syncFailed=true
   }
 }
 try{
   switchMode(id,data)
   const testing=globalThis.studioUpdates?.testing
   library.ready(success&&(!testing||!syncFailed),testing)
   if(!success)notify('Не удалось открыть автосохранение. Исходная копия осталась в хранилище.',6200)
   else if(syncFailed)notify('Не удалось загрузить макеты из одиночного режима. Открыта композиция «Трио».',5200)
 }finally{
   opening=false
   main.inert=$('modes').inert=$('save').disabled=false
 }
 edits.enter()
}
async function initModes(carton){
 const names=['ZIP-artwork','ZIP-wine','VPP-teal','VPP-red','VPP-black','Select-Rose','VPP-red-pair']
 const pics=await Promise.all(names.map(n=>image(n+'.svg')))
 const design=(i,paper,variant)=>{
   const pic=pics[i]
   return {...initial({pic,name:names[i]+'.svg',ratio:pic.naturalWidth/pic.naturalHeight,variant},variant?'face':'all'),paper}
 }
 wine=design(1,'#691730')
 rose=design(5,'#831637')
 rose.source.plate=await stockPlate(rose.source.pic,true)
 variants.teal=design(2,'#008f83','teal')
 variants.red=design(3,'#da0031','red')
 variants.black=design(4,'#101820','black')
 slots.box={stock:carton,rough:.77,fill:.43}
 slots.mail={stock:variants.red,rough:.23,fill:.29,folds:.94,bubble:1,wave:1,original:{rough:.41,fill:.29,folds:.86,bubble:1}}
 slots.bag={stock:design(0,'#101820'),rough:.44,fill:.46,folds:1,wave:1,original:{rough:.54,fill:.48,folds:1}}
 stockList=[carton,slots.bag.stock,wine,rose,variants.red,variants.teal,variants.black]
 // Append only: existing compositions reference the original preset indices.
 const redPair=design(6,'#da0031')
 redPair.source.variant='red'
 stockList.push(redPair)
 slots.mail.current=redPair
 const members=['red','teal','black'].map((name,i)=>({
    ...slots.mail,stock:variants[name],current:i===0?redPair:variants[name],
    original:{...slots.mail.original},fill:[.33,.29,.26][i],folds:[1.1,.94,.96][i]
 }))
 trio=createTrio({engine,state,members,redraw,choose:selectEnvelope,artwork:()=>draft||current,onSave:saveTrio})
 for(const button of $('versions').children)button.onclick=()=>{
   const classic=button.dataset.version==='classic'
   if(saveBusy||state.mode==='box'||classic===state.classic)return
   saveMaterial()
   activeConfig().classic=classic
   restoreMaterial()
   redraw(false,true)
 }
 for(const el of $('ink').children)el.onclick=()=>{
    if(saveBusy||state.mode!=='box'||draft)return
    const silver=el.dataset.ink==='silver'
    if(silver===state.silver)return
    state.silver=silver
    inkControls()
    texture(current)
 }
 for(const el of $('variants').children){
    const color=el.dataset.color
    el.onclick=()=>selectMailColor(color,color==='red'?redPair:variants[color])
 }
 for(const [i,el] of [...$('spec').children].entries())el.onclick=()=>specification(Boolean(i))
 library=createLibrary({capture:captureScene,restore:openSaved,reuse:accept,thumbnail,notify,icon})
 edits=createEdits({capture:()=>captureScene(true),restore:replayScene,blocked:()=>opening||saveBusy,notify})
 const last=await library.init()
 const requested=()=>['box','bag','mail','trio'].find(name=>location.hash==='#'+name)
 for(const el of $('modes').children)el.onclick=()=>{
   if(!saveBusy&&!opening)location.hash=el.dataset.mode
 }
 await openProduct(requested()||(['box','bag','mail','trio'].includes(last)?last:'box'))
 window.addEventListener('hashchange',()=>openProduct(requested()||'box'))
}
run()
