// The manifest contains settings, previews and content-addressed file IDs.
// Raw originals follow it, so even large PDF files do not need base64 copies.
const magic='SelectStudio/1\n'
const products=['box','bag','mail','trio']
const tables=['uploads','originals','variants']
const utf8=new TextEncoder()
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
function check(ok){
 if(!ok)throw Error('archive')
}

export function snapshot(db){
 return new Promise((resolve,reject)=>{
   const tx=db.transaction(tables,'readonly')
   const [uploads,originals,variants]=tables.map(name=>tx.objectStore(name).getAll())
   const scenes=products.map(key=>JSON.parse(localStorage.getItem('ozon-select.studio.v1.'+key))).filter(Boolean)
   tx.onabort=()=>reject(tx.error)
   tx.oncomplete=()=>resolve({time:Date.now(),uploads:uploads.result,originals:originals.result,variants:variants.result,scenes})
 })
}

export async function pack({time,uploads,originals,variants,scenes}){
 const files=originals.map(({id,file})=>({id,name:file.name,size:file.size,type:file.type,lastModified:file.lastModified}))
 const index=utf8.encode(JSON.stringify({time,uploads,files,variants,scenes}))
 const header=magic+index.length.toString(16).padStart(8,'0')+await digest(index)
 return new Blob([header,index,...originals.map(row=>row.file)],{type:'application/octet-stream'})
}

export function download(blob){
 const a=document.createElement('a')
 a.download='Select-Studio-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.select'
 a.href=URL.createObjectURL(blob)
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

function validateScene(scene,files){
 const {v,product,items,settings,trio}=scene
 check(v===1&&products.includes(product)&&Array.isArray(items)&&items.length===(product==='trio'?3:1))
 check(Array.isArray(settings.bg)&&settings.bg.length===3&&settings.bg.every(x=>Number.isFinite(x)&&x>=0&&x<=255))
 check(Object.entries(settings).every(([k,x])=>k==='bg'||(typeof x==='boolean'||Number.isFinite(x))))
 check(items.every(item=>item.current))
 if(product==='trio'){
   check([0,1,2].includes(trio.index)&&['wide','square','vertical'].includes(trio.layout.aspect)&&trio.layout.pos.length===3)
 }
 function visit(obj,depth){
   if(!obj||typeof obj!=='object')return
   check(depth<80)
   if(obj.ref!=null)check(files.has(obj.ref))
   for(const value of Object.values(obj))visit(value,depth+1)
 }
 visit(scene,0)
}

export async function unpack(blob){
 const start=magic.length+8+64
 const header=await blob.slice(0,start).text()
 check(header.startsWith(magic))
 const length=parseInt(header.slice(magic.length,magic.length+8),16)
 let offset=start+length
 check(length>0&&length<=128*1024*1024&&offset<=blob.size)
 const index=await blob.slice(start,offset).arrayBuffer()
 check(await digest(index)===header.slice(-64))
 const meta=JSON.parse(new TextDecoder().decode(index),(k,v)=>{
   check(k!=='__proto__'&&k!=='constructor'&&k!=='prototype')
   if(typeof v==='number')check(Number.isFinite(v))
   return v
 })
 const {time,uploads,files,variants,scenes}=meta
 check(Number.isFinite(time)&&[uploads,files,variants,scenes].every(Array.isArray))
 const ids=new Set(),originals=[]
 for(const {id,name,size,type,lastModified} of files){
   check(Number.isSafeInteger(size)&&size>0&&offset+size<=blob.size&&!ids.has(id))
   check(typeof name==='string'&&typeof type==='string'&&Number.isFinite(lastModified))
   const bytes=await blob.slice(offset,offset+size).arrayBuffer()
   check(id===await digest(bytes)+'-'+name)
   const file=new File([bytes],name,{type,lastModified})
   ids.add(id)
   originals.push({id,file})
   offset+=size
 }
 check(offset===blob.size&&uploads.length===files.length)
 const preview=s=>typeof s==='string'&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s)
 for(const row of uploads){
   check(ids.has(row.id)&&row.id.slice(65)===row.name&&preview(row.preview)&&Number.isFinite(row.time))
 }
 for(const row of variants){
   check(typeof row.id==='string'&&typeof row.name==='string'&&Number.isFinite(row.time))
   check(preview(row.preview)||row.preview===null)
   validateScene(row.data,ids)
 }
 for(const scene of scenes)validateScene(scene,ids)
 return {time,uploads,originals,variants,scenes}
}

// Add missing records in one transaction. Never replace a live autosave or
// overwrite a newer local variant. Re-importing the same archive is safe.
export async function merge(db,data){
 const named=data.variants.slice()
 for(const scene of data.scenes){
   const id='scene-'+await digest(utf8.encode(JSON.stringify(scene)))
   named.push({id,name:'Автосохранение из копии',time:data.time,preview:null,data:scene})
 }
 return new Promise((resolve,reject)=>{
   const tx=db.transaction(tables,'readwrite')
   const [uploads,originals,variants]=tables.map(name=>tx.objectStore(name))
   const unique=new Set()
   const result={uploads:0,variants:0,scenes:0}
   const known=variants.getAll()
   known.onsuccess=()=>{
     for(const row of known.result)unique.add(JSON.stringify([row.name,row.data]))
     for(const row of named){
       const key=JSON.stringify([row.name,row.data])
       if(unique.has(key))continue
       unique.add(key)
       variants.add({...row,id:crypto.randomUUID()})
       result[row.preview===null?'scenes':'variants']++
     }
   }
   for(const [store,rows] of [[uploads,data.uploads],[originals,data.originals]]){
     for(const row of rows){
       const req=store.getKey(row.id)
       req.onsuccess=()=>{
         if(req.result!==undefined)return
         store.add(row)
         if(store===uploads)result.uploads++
       }
     }
   }
   tx.oncomplete=()=>resolve(result)
   tx.onabort=()=>reject(tx.error)
 })
}

// A separate rolling backup survives an incompatible change in the main
// database. Manual downloads also work outside this browser profile.
export async function beforeUpdate(archive){
 const db=await new Promise((resolve,reject)=>{
   const req=indexedDB.open('OzonSelectStudioBackup',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('copies')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
 })
 try{
   return await new Promise((resolve,reject)=>{
     const tx=db.transaction('copies',archive?'readwrite':'readonly')
     const store=tx.objectStore('copies')
     const req=archive?store.put(archive,'previous'):store.get('previous')
     tx.oncomplete=()=>resolve(req.result)
     tx.onabort=()=>reject(tx.error)
   })
 }finally{db.close()}
}
