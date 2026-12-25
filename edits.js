// One timeline per product. A placement has its own timeline until Apply,
// when only the finished composition is added to the product's history.
const limit=60
function timeline(now){
 return {now,past:[],future:[],group:null}
}
function snapshot(data){
 // Selecting a different envelope is navigation. Remember the selection
 // with the next edit, but don't require an extra Undo to get past it.
 const key=JSON.stringify(data.trio?{...data,view:0,trio:{...data.trio,index:0}}:data)
 return {data,key}
}
function append(log,next,group){
 if(log.now.key===next.key){log.now=next;return}
 if(!group||group!==log.group){
   log.past.push(log.now)
   if(log.past.length>limit)log.past.shift()
 }
 log.group=group
 log.now=next
 log.future.length=0
 if(log.past.at(-1)?.key===next.key){log.past.pop();log.group=null}
}

export function createEdits({capture,restore,blocked,notify}){
 const products=new Map(),commands=[]
 let active,queued=false,playing=false,gesture=null
 function record(){
   if(playing||!active||blocked())return
   const next=snapshot(capture())
   if(next.data.draft){
     active.edit??=timeline(active.now)
     append(active.edit,next,gesture)
   }else{
     // Undo of the first placement step can be redone until the next edit.
     if(active.edit?.now.data.draft||active.now.key!==next.key)active.edit=null
     append(active,next,gesture)
   }
 }
 function enter(){
   gesture=null
   const data=capture()
   active=products.get(data.product)
   if(!active){
     active=timeline(snapshot({...data,draft:null}))
     products.set(data.product,active)
   }
   record()
 }
 function schedule(){
   if(playing||queued||!active||blocked())return
   queued=true
   queueMicrotask(()=>{queued=false;record()})
 }
 async function move(forward){
   commands.push(forward)
   if(playing)return
   record()
   gesture=null
   playing=true
   try{
     while(commands.length){
       const redo=commands.shift()
       const log=active.edit&&(active.edit.now.data.draft||redo)?active.edit:active
       const from=redo?log.future:log.past,to=redo?log.past:log.future
       const next=from.at(-1)
       if(!next){notify(redo?'Нечего повторять':'Нечего отменять',1250);continue}
       await restore(next.data)
       if(log===active)active.edit=null
       to.push(log.now)
       from.pop()
       log.now=snapshot(capture())
       log.group=null
     }
   }catch(error){
     commands.length=0
     console.error(error)
     notify('Не удалось восстановить шаг. Проверьте доступ к сохранённым макетам.')
   }finally{playing=false}
 }
 // Token identity groups all intermediate frames of a single gesture.
 const pointers=new Set()
 let wheelTime=0
 document.addEventListener('pointerdown',e=>{
   if(!pointers.size)gesture={}
   pointers.add(e.pointerId)
 },true)
 function release(e){
   pointers.delete(e.pointerId)
   if(!pointers.size)gesture=null
 }
 document.addEventListener('pointerup',release,true)
 document.addEventListener('pointercancel',release,true)
 window.addEventListener('blur',()=>{pointers.clear();gesture=null})
 document.addEventListener('wheel',e=>{
   if(e.target.id!=='photo')return
   const now=performance.now()
   if(!gesture?.wheel||now-wheelTime>280)gesture={wheel:true}
   wheelTime=now
 },{capture:true,passive:true})
 document.addEventListener('input',e=>{
   if(e.target.type==='color'&&gesture?.color!==e.target)gesture={color:e.target}
 },true)
 document.addEventListener('change',e=>{if(gesture?.color===e.target)gesture=null})
 document.addEventListener('keyup',e=>{if(gesture?.code===e.code)gesture=null})
 document.addEventListener('keydown',e=>{
   if(!e.repeat&&!pointers.size)gesture={code:e.code}
   if(e.defaultPrevented||e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return
   if(e.code!=='KeyZ'&&!/^[zя]$/i.test(e.key))return
   const el=e.target
   if(el.isContentEditable||el.closest?.('dialog,textarea,[role="textbox"],input:not([type="range"]):not([type="color"])'))return
   if(!active||document.querySelector('dialog[open]'))return
   e.preventDefault()
   if(!blocked()||playing)move(e.shiftKey)
 })
 return {enter,schedule}
}
