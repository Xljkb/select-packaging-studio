import {drawPrint,mailLabel,mailSide,mailFinish} from './print.js?v=17'

const ratios={wide:16/9,square:1,vertical:4/5}
const tiltKeys={pieceSize:'size',pieceRoll:'roll',pieceYaw:'yaw',pieceX:'x',pieceY:'y'}
const memberNames=['Левый конверт','Центральный конверт','Правый конверт']
const jpgNames=['Select-Left.jpg','Select-Centre.jpg','Select-Right.jpg']
const spanRatio=164.4/223
const fit=(v,a,b)=>Math.max(a,Math.min(b,v))
const filmPose=()=>({size:100,roll:0,yaw:-5,x:0,y:0,elev:4})
const visibleSide=yaw=>Math.abs(yaw)>90?'back':'face'
// Rotate around each envelope's vertical axis, preserving its angle to the camera.
function yawForSide(yaw,side){
  if(Math.abs(yaw)===90)return side==='back'?180:0
  if(visibleSide(yaw)===side)return yaw
  return yaw>0?yaw-180:yaw+180
}
function layoutPreset(name){
  const pos=[filmPose(),filmPose(),filmPose()]
  if(name==='ref'){
    Object.assign(pos[1],{size:114,y:5})
    pos[0].yaw=-3;pos[2].yaw=-7;pos[0].y=pos[2].y=-2
    return {pos,aspect:'square',spacing:18,magnification:1.42}
  }
  if(name==='fan'){
    Object.assign(pos[0],{size:94,roll:-11,y:3,yaw:-11})
    Object.assign(pos[2],{size:94,roll:11,y:3,yaw:6})
    Object.assign(pos[1],{size:108,y:-2})
    return {pos,aspect:'wide',spacing:-7,magnification:1}
  }
  pos[0].size=pos[2].size=94;pos[1].size=106
  return {pos,aspect:'wide',spacing:10,magnification:1}
}

// Store already-compressed JPEGs in a single standard ZIP so browsers
// with multiple-download protection can save the entire set in one action.
async function bundleJpegs(files){
 const table=new Uint32Array(256)
 for(let i=0;i<256;i++){
   let c=i
   for(let b=0;b<8;b++)c=(c>>>1)^((c&1)?0xedb88320:0)
   table[i]=c
 }
 const body=[],dir=[]
 let offset=0,len=0
 const stamp=new Date()
 const day=((stamp.getFullYear()-1980)<<9)|((stamp.getMonth()+1)<<5)|stamp.getDate()
 const time=(stamp.getHours()<<11)|(stamp.getMinutes()<<5)|(stamp.getSeconds()>>1)
 for(const {blob,name} of files){
   const bytes=new Uint8Array(await blob.arrayBuffer())
   let crc=0xffffffff
   for(let n=0;n<bytes.length;n++)crc=table[(crc^bytes[n])&255]^(crc>>>8)
   const file=new TextEncoder().encode(name)
   const a=new Uint8Array(30+file.length),b=new Uint8Array(46+file.length)
   const x=new DataView(a.buffer),y=new DataView(b.buffer)
   x.setUint32(0,0x04034b50,true);x.setUint16(4,20,true)
   x.setUint16(10,time,true);x.setUint16(12,day,true)
   x.setUint32(14,~crc,true);x.setUint32(18,blob.size,true);x.setUint32(22,blob.size,true)
   x.setUint16(26,file.length,true);a.set(file,30)
   y.setUint32(0,0x02014b50,true);y.setUint16(4,20,true)
   b.set(a.subarray(4,30),6);y.setUint32(42,offset,true);b.set(file,46)
   body.push(a,blob);dir.push(b);offset+=a.length+blob.size;len+=b.length
 }
 const tail=new DataView(new ArrayBuffer(22))
 tail.setUint32(0,0x06054b50,true);tail.setUint16(8,files.length,true);tail.setUint16(10,files.length,true)
 tail.setUint32(12,len,true);tail.setUint32(16,offset,true)
 return new Blob([...body,...dir,tail],{type:'application/zip'})
}

export function createTrio({engine,state,members,redraw,choose,artwork,onSave}){
 const el=id=>document.getElementById(id)
 const start=new URLSearchParams(location.search).get('view')
 let index=1,preset=['ref','fan'].includes(start)?start:'line',layout=layoutPreset(preset),bounds=[]
 let background=[0,0,0]
 const card=el('photo'),stage=el('stage')
 const previewPixels=2210
 const source=document.createElement('canvas')
 const pieces=[...el('pieces').children]
 const allSides=el('trioSides')
 const sideButtons=allSides.querySelectorAll('button')
 const finishes=[]
 const thumbs=pieces.map(()=>document.createElement('canvas'))
 function side(i=index){return visibleSide(layout.pos[i].yaw)}
 function showThumb(i){
    const preview=pieces[i].firstElementChild,ctx=preview.getContext('2d')
    const width=preview.height*153/223,half=thumbs[i].width/2
    ctx.clearRect(0,0,preview.width,preview.height)
    ctx.drawImage(thumbs[i],side(i)==='back'?half:0,0,half,thumbs[i].height,(preview.width-width)/2,0,width,preview.height)
    pieces[i].title=memberNames[i]+' · '+(mailSide(version(i),side(i))?.source.name||'Без печати')
 }
 const ratio=()=>ratios[layout.aspect]
 const baseSize=(w,h)=>Math.min(w/(spanRatio*3.54),h*.81)*layout.magnification*state.zoom
 const version=i=>i===index?artwork():members[i].current
 function configuration(i){
    const slot=members[i]
    return {...state,...(index===i?{}:slot.classic?slot.original:slot),mode:'mail',
      classic:index===i?state.classic:!!slot.classic,printRelief:!!slot.printRelief,
      label:mailLabel(version(i)),mailFinish:finishes[i],
      bg:background,detail:0}
 }
 function upload(i,design,pixels){
    const s=configuration(i)
    drawPrint(source,design,Math.min(pixels,engine.maxWidth),null,s)
    engine.upload(source,i+1)
    const thumb=thumbs[i]
    thumb.width=306;thumb.height=223
    thumb.getContext('2d').drawImage(source,0,0,306,223)
    finishes[i]=mailFinish(thumb)
    showThumb(i)
 }
 function prep(){
   for(let i=0;i<3;i++)upload(i,version(i),previewPixels)
   source.width=1;source.height=1
 }
 function frame(w,h,single){
   if(single!=null){
      const p=layout.pos[single]
      const a=Math.abs(p.roll)*Math.PI/180
      const x=Math.cos(a)*spanRatio+Math.sin(a),y=Math.sin(a)*spanRatio+Math.cos(a)
      const height=Math.min(w*.90/x,h*.88/y)
      return [{...p,height,x:w/2,y:h/2,slot:single+1,first:true}]
   }
   const size=baseSize(w,h)
   const pitch=size*spanRatio*(1+layout.spacing/100)
   return [0,2,1].map((i,n)=>{
     const p=layout.pos[i]
     return {...p,slot:i+1,first:n===0,height:size*p.size/100,
       x:w*(.5+state.panX)+(i-1)*pitch+size*p.x/100,
       y:h*(.5-state.panY)+size*p.y/100}
   })
 }
 function shots(w,h,single,orientation){
   return frame(w,h,single).map(placement=>{
     // Only change the per-shot copy during paired export, never the saved layout.
     if(orientation)placement.yaw=yawForSide(placement.yaw,orientation)
     return {...configuration(placement.slot-1),yaw:placement.yaw,elev:placement.elev,placement}
   })
 }
 function render(w,h,quality,jitter=[0,0],units=shots(w,h)){
   let shot
   for(const s of units)shot=engine.render(w,h,s,false,jitter[0],jitter[1],quality)
   return shot
 }
 function preview(out,quality){
   const mobile=innerWidth<=850,editing=stage.classList.contains('placing')
   const padding=mobile?12:Math.min(32,stage.clientWidth*.03)
   const top=editing&&mobile?42:Math.max(mobile?69:94,allSides.offsetTop+allSides.offsetHeight+12)
   const bottom=editing&&mobile?8:mobile?68:86
   const w=Math.min(stage.clientWidth-2*padding,(stage.clientHeight-top-bottom)*ratio())
   const h=w/ratio()
   if(w<1||h<1)return
   card.style.cssText='width:'+w+'px;height:'+h+'px;left:'+((stage.clientWidth-w)/2)+'px;top:'+(top+(stage.clientHeight-top-bottom-h)/2)+'px'
   const scale=Math.min(quality?Math.max(1.75,devicePixelRatio):1,quality?2.45:1,Math.sqrt((quality?5100000:1200000)/(w*h)))
   const W=Math.round(w*scale),H=Math.round(h*scale)
   if(card.width!==W||card.height!==H){card.width=W;card.height=H}
   out.globalAlpha=1
   out.drawImage(render(W,H,quality?1:0),0,0)
   bounds=frame(w,h,null)
   el('percent').textContent=Math.round(state.zoom*100)+'%'
 }
 function hit(x,y){
   const r=card.getBoundingClientRect()
   for(let k=bounds.length-1;k>=0;k--){
      const b=bounds[k],a=b.roll*Math.PI/180
      const dx=x-r.left-b.x,dy=y-r.top-b.y
      const width=b.height*spanRatio*Math.max(.12,Math.abs(Math.cos(b.yaw*Math.PI/180)))
      const inside=Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<=width*.51&&Math.abs(dy*Math.cos(a)-dx*Math.sin(a))<b.height*.51
      if(inside)return b.slot-1
   }
   return -1
 }
 function select(i){
   if(i<0||i>2||i===index)return
   const previous=index
   index=i
   if(choose(i)===false){index=previous;return}
   sync()
 }
 function paintInput(key,value,unit){
   const field=el(key);field.value=value
   field.style.setProperty('--amount',(value-field.min)/(field.max-field.min)*100+'%')
   el(key+'Value').textContent=Math.round(value)+unit
 }
 function sync(){
    for(const [i,b] of pieces.entries()){
      b.setAttribute('aria-pressed',i===index)
      if(b.dataset.side!==side(i)){b.dataset.side=side(i);showThumb(i)}
    }
    el('poseTitle').textContent=memberNames[index]
    for(const b of sideButtons)b.setAttribute('aria-pressed',layout.pos.every(p=>visibleSide(p.yaw)===b.dataset.allSide))
    for(const b of el('formats').children)b.setAttribute('aria-pressed',b.dataset.aspect===layout.aspect)
    for(const b of el('arrange').children)b.setAttribute('aria-pressed',b.dataset.arr===preset)
    paintInput('spacing',layout.spacing,'%')
    for(const [id,k] of Object.entries(tiltKeys))paintInput(id,layout.pos[index][k],['roll','yaw'].includes(k)?'°':'%')
    document.querySelector('.caption span').textContent=dimensions().join(' × ')+' px'
 }
 function reset(name='line'){
    preset=name;layout=layoutPreset(name)
    Object.assign(state,{panX:0,panY:0,zoom:1,detail:0})
    sync();redraw()
 }
 function drag(which,dx,dy){
   if(which<0){state.panX=fit(state.panX+dx/card.clientWidth,-.72,.72);state.panY=fit(state.panY-dy/card.clientHeight,-.72,.72)}
   else{
     const px=baseSize(card.clientWidth,card.clientHeight)
     const p=layout.pos[which]
     p.x=fit(p.x+dx*100/px,-70,70);p.y=fit(p.y+dy*100/px,-50,50)
     sync()
   }
   redraw()
 }
 function turn(back){
    Object.assign(layout.pos[index],{yaw:back?180:0,elev:0})
    sync();redraw()
 }
 function dimensions(){
   const a=ratio()
   return [Math.round(3840*Math.min(1,a)),Math.round(3840*Math.min(1,1/a))]
 }
 for(const [i,button] of pieces.entries())button.onclick=()=>select(i)
 for(const b of sideButtons)b.onclick=()=>{
   for(const p of layout.pos)p.yaw=yawForSide(p.yaw,b.dataset.allSide)
   sync();redraw()
 }
 for(const b of el('formats').children)b.onclick=()=>{
    layout.aspect=b.dataset.aspect;sync();redraw()
 }
 for(const b of el('arrange').children)b.onclick=()=>reset(b.dataset.arr)
 el('resetArrange').onclick=()=>reset()
 el('resetPiece').onclick=()=>{layout.pos[index]=layoutPreset(preset).pos[index];sync();redraw()}
 el('poseToggle').onclick=()=>{
   el('pose').hidden=!el('pose').hidden;el('poseToggle').setAttribute('aria-expanded',!el('pose').hidden)
   if(!el('pose').hidden)el('pose').scrollIntoView({block:'nearest',behavior:'smooth'})
 }
 for(const [id,k] of Object.entries(tiltKeys))el(id).oninput=e=>{
   layout.pos[index][k]=+e.target.value;sync();redraw()
 }
 el('spacing').oninput=e=>{layout.spacing=+e.target.value;sync();redraw()}
 const dialog=el('jpeg')
 function menu(){
   el('fullDim').textContent=dimensions().join(' × ')+' px'
   for(let i=0;i<3;i++)el('exports').querySelector('[data-file="'+i+'"] small').textContent='3072 × 3840 px · '+(mailSide(version(i),side(i))?.source.name||'Без печати')
   dialog.showModal()
 }
 el('dismiss').onclick=()=>dialog.close()
 dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}}
 for(const b of el('exports').children)b.onclick=()=>{dialog.close();onSave(b.dataset.file)}
 async function exportFiles(target,progress){
    const scene={name:'Select-Trio.jpg'}
    const singles=jpgNames.map((name,i)=>({name,i}))
    const list=target==='both'?[{name:'Select-Trio-Front.jpg',orientation:'face'},{name:'Select-Trio-Back.jpg',orientation:'back'}]
      :target==='set'?[scene,...singles]:target==='scene'?[scene]:[singles[Number(target)]]
    const files=[]
    const result=document.createElement('canvas')
    const ctx=result.getContext('2d',{alpha:false})
    const offsets=[[-.31,.13],[.13,.31],[.31,-.13],[-.13,-.31]]
    let done=0
    const tick=()=>new Promise(r=>requestAnimationFrame(r))
    try{
     for(const {i,name,orientation} of list){
       const [w,h]=i==null?dimensions():[3072,3840]
       result.width=w;result.height=h
       // Each uploaded texture already includes both faces.
       if(i!=null)upload(i,version(i),4490)
       else if(!files.length)for(let k=0;k<3;k++)upload(k,version(k),3036)
       source.width=1;source.height=1
       const units=shots(w,h,i,orientation)
       engine.centerExport(w,h,units)
       for(let j=0;j<offsets.length;j++){
         await tick()
         ctx.globalAlpha=1/(j+1)
         ctx.drawImage(render(w,h,2,offsets[j],units),0,0)
         progress(Math.round(++done*100/(list.length*offsets.length)))
       }
       const blob=await new Promise(r=>result.toBlob(r,'image/jpeg',.965))
       if(!blob||blob.type!=='image/jpeg')throw Error('JPEG')
       files.push({blob,name})
       if(i!=null)upload(i,version(i),previewPixels)
     }
     return files.length>1?{blob:await bundleJpegs(files),name:target==='both'?'Select-Trio-Both.zip':'Select-Trio.zip'}:files[0]
    }finally{result.width=1;result.height=1;prep()}
 }
 return {get index(){return index},members,prep,select,hit,sync,reset,drag,turn,side,menu,exportFiles,preview,
    snapshot(){return {index,preset,layout:structuredClone(layout)}},
    restore(data){
       if(!data||!data.layout||!ratios[data.layout.aspect]||data.layout.pos?.length!==3||!members[data.index])throw Error('layout')
       index=data.index;preset=data.preset;layout=structuredClone(data.layout)
    },
    setBG(c){background=c},get bg(){return background},
    update(v,fast){upload(index,v,fast?1280:previewPixels)}}
}
