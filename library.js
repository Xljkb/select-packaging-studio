import {snapshot,pack,download,unpack,merge,beforeUpdate} from './backup.js'

// Originals live in IndexedDB. A small synchronous snapshot points at their
// immutable IDs, so reloads never have to wait for a canvas or a timer.
export function createLibrary({capture,restore,reuse,thumbnail,notify,icon}){
 const el=id=>document.getElementById(id)
 const modal=el('library'),list=el('shelf'),form=el('nameForm'),field=el('variantName')
 const prefix='ozon-select.studio.v1.'
 const product=()=>document.body.dataset.product
 const labels={box:'Коробка XL',bag:'Пакет XL',mail:'Конверт S',trio:'Три в ряд'}
 const storeNames=['originals','uploads','variants']
 const media=new Map(),saved=new Map()
 let db,queued=false,paused=true,blocked=false,failed=false,section='variants',intent=null,openId=0
 let pendingCopy=null
 const stamp=t=>new Date(t).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
 const tag=(type,text,cls)=>{
   const node=document.createElement(type)
   if(text!=null)node.textContent=text
   if(cls)node.className=cls
   return node
 }
 const status=(msg,warning=false)=>{
   el('syncStatus').textContent=msg
   el('syncStatus').classList.toggle('unsaved',warning)
 }
 function warn(error){
   const full=error?.name==='QuotaExceededError'
   status(full?'Хранилище заполнено':'Не сохранено',true)
   if(!failed)notify(full?'В браузере нет места для сохранения. Освободите место и повторите попытку.':'Браузер не смог сохранить работу. Проверьте доступ к данным сайта.',6500)
   failed=true
 }
 function transaction(stores,mode,work){
   return new Promise((resolve,reject)=>{
     const tx=db.transaction(stores,mode)
     tx.onabort=()=>reject(tx.error)
     const req=work(name=>tx.objectStore(name))
     tx.oncomplete=()=>resolve(req?.result)
   })
 }
 const get=(name,key)=>transaction(name,'readonly',s=>s(name).get(key))
 const all=name=>transaction(name,'readonly',s=>s(name).getAll())
 const put=(name,value)=>transaction(name,'readwrite',s=>s(name).put(value))
 async function init(){
   try{
     db=await new Promise((resolve,reject)=>{
       const req=indexedDB.open('OzonSelectStudio',1)
       req.onupgradeneeded=()=>{for(const n of storeNames)req.result.createObjectStore(n,{keyPath:'id'})}
       req.onsuccess=()=>resolve(req.result)
       req.onerror=()=>reject(req.error)
       req.onblocked=()=>reject(new Error('blocked'))
     })
     db.onversionchange=()=>{db.close();blocked=true;warn()}
     return localStorage.getItem(prefix+'last')
   }catch(e){blocked=true;warn(e)}
 }
 function read(mode){
   if(blocked)return null
   const raw=localStorage.getItem(prefix+mode)
   if(!raw)return null
   const data=JSON.parse(raw)
   if(data.product!==mode||data.v!==1)throw Error('version')
   return data
 }
 function flush(force=false){
   queued=false
   if(paused||blocked||!product())return false
   try{
      const data=capture()
      const raw=JSON.stringify(data)
      if(!force&&saved.get(data.product)===raw&&!failed)return true
      localStorage.setItem(prefix+data.product,raw)
      saved.set(data.product,raw)
      if(force)localStorage.setItem(prefix+'last',data.product)
      failed=false
      status('Сохранено в браузере')
      return true
   }catch(e){warn(e);return false}
 }
 // An inactive tab may still show an older scene than the one on disk.
 // Don't let its update overwrite work already saved in another tab.
 function checkpoint(){
   if(paused||blocked||!product())return 'save'
   try{
     const last=saved.get(product())
     if(last!==undefined&&localStorage.getItem(prefix+product())!==last)return 'conflict'
   }catch{return 'save'}
   if(!flush(true))return 'save'
 }
 function schedule(){
   if(paused||queued||blocked)return
   queued=true;queueMicrotask(flush)
 }
 function ready(write=true,trial=false){
   if(trial){
     if(!write||blocked)throw Error('restore')
     return
   }
   paused=!write
   if(!write||blocked){status('Автосохранение недоступно',true);return}
   try{localStorage.setItem(prefix+'last',product())}catch(e){warn(e)}
   saved.delete(product());flush()
 }
 window.addEventListener('pagehide',()=>flush())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 // Do not store browser file handles. Copy the bytes before displaying
 // a successful upload, so the file can be moved or removed afterwards.
 async function remember(file,src){
    if(src.ref||blocked)return
    try{
       const bytes=await file.arrayBuffer()
       const digest=await crypto.subtle.digest('SHA-256',bytes)
       const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')+'-'+file.name
       const original=new File([bytes],file.name,{type:file.type,lastModified:file.lastModified})
       const info={id,name:file.name,time:Date.now(),preview:thumbnail(src.pic,true)}
       await transaction(['originals','uploads'],'readwrite',s=>{
          s('originals').put({id,file:original})
          s('uploads').put(info)
       })
       src.ref=id
       if(!src.original)cache(productKey(id),src)
    }catch(e){warn(e)}
 }
 // Bound the decoded-image cache. Scene references and the database keep
 // their own copies, so older PDFs can be released without losing artwork.
 function cache(key,value){
   media.delete(key);media.set(key,value)
   if(media.size>10)media.delete(media.keys().next().value)
 }
 const productKey=id=>(product()==='trio'?'mail':product())+'/'+id
 async function original(id){
   const row=await get('originals',id)
   if(!row?.file)throw Error('missing file')
   return row.file
 }
 async function source(id,mode,decode){
   const key=mode+'/'+id
   if(!media.has(key)){
      const pending=original(id).then(decode).then(src=>Object.assign(src,{ref:id}))
      cache(key,pending)
      try{await pending}catch(e){media.delete(key);throw e}
   }
   return media.get(key)
 }
 function action(label,symbol,run){
   const button=tag('button',null,'itemAction')
   button.title=label;button.setAttribute('aria-label',label)
   button.innerHTML=icon(symbol)
   button.onclick=run
   return button
 }
 function formMode(kind,row){
   intent=kind?{kind,row}:null
   form.hidden=!intent
   for(const node of [list,el('shelfTabs'),el('addVariant')])node.hidden=!!intent
   el('backupPanel').hidden=true
   el('libraryTitle').textContent=({new:'Сохранить вариант',rename:'Переименовать',remove:'Удалить вариант?',replace:'Обновить вариант?'})[kind]||'Моя студия'
   if(!intent)return
   const text=kind==='new'||kind==='rename'
   el('nameLabel').hidden=!text
   field.required=text
   field.value=row?.name||''
   el('confirmMessage').hidden=text
   el('confirmMessage').textContent=kind==='replace'?'Текущая композиция заменит «'+field.value+'».':'«'+field.value+'» исчезнет из списка. Загруженные файлы останутся.'
   const button=el('writeVariant')
   button.classList.toggle('danger',kind==='remove')
   button.textContent=({new:'Сохранить',rename:'Готово',remove:'Удалить',replace:'Обновить'})[kind]
   if(text){field.focus();field.select()}else el('cancelNaming').focus()
 }
 function message(text=''){
   el('libraryMessage').hidden=!text
   el('libraryMessage').textContent=text
 }
 function lock(value){
   el('libraryBody').inert=value
   el('dismissLibrary').disabled=value
   if(value)message('Подождите…')
   else if(el('libraryMessage').textContent==='Подождите…')message()
 }
 async function load(row,files){
   if(!modal.open)return
   lock(true)
   try{
     if(files)await reuse(await original(row.id),row.id)
     else await restore(row.data)
     modal.close()
     if(!files)notify('Открыт вариант «'+row.name+'»',2300)
   }catch(e){
     lock(false)
     message('Не удалось открыть сохранённые данные. Текущая работа осталась в студии.')
   }finally{if(!modal.open)lock(false)}
 }
 async function show(tab){
   const token=++openId
   section=tab;formMode(null);message()
   for(const b of el('shelfTabs').children)b.setAttribute('aria-pressed',b.dataset.shelf===section)
   const files=section==='uploads',backup=section==='backup'
   pendingCopy=null
   el('addVariant').hidden=files||backup
   el('shelfProduct').textContent=backup?'Все изделия':labels[product()]
   list.hidden=backup
   list.replaceChildren()
   if(blocked){message('Нет доступа к хранилищу браузера. Разрешите сайту сохранять данные.');return}
   if(backup){
      try{
         const copy=await snapshot(db)
         if(token!==openId||!modal.open)return
         describeCopy(copy,false)
         const last=await beforeUpdate().catch(()=>null)
         if(token===openId&&!pendingCopy)el('backupLast').hidden=!last
      }catch{message('Не удалось прочитать данные библиотеки.')}
      return
   }
   let rows
   try{rows=await all(tab)}catch(e){message('Не удалось прочитать данные браузера.');return}
   if(token!==openId||!modal.open||intent)return
   const items=rows.filter(r=>files||r.data.product===product()).sort((a,b)=>b.time-a.time)
   if(!items.length){
      list.append(tag('p',files?'Здесь появятся ваши загруженные макеты.':'Сохраните первый вариант, чтобы вернуться к нему после изменений.','emptyShelf'))
   }
   for(const row of items){
     const card=tag('div',null,'shelfRow')
     const open=tag('button',null,'openItem')
     const image=tag('img')
     image.alt='';image.loading='lazy'
     if(row.preview)image.src=row.preview
     else image.hidden=true
     if(files)image.className='artThumb'
     const text=tag('span')
     text.append(tag('strong',row.name),tag('small',stamp(row.time)))
     open.title=(files?'Применить макет «':'Открыть вариант «')+row.name+'»'
     open.setAttribute('aria-label',open.title)
     open.append(image,text)
     open.onclick=()=>load(row,files)
     card.append(open)
     if(!files){
       for(const [kind,title,symbol] of [['replace','Заменить текущей композицией','replace'],['rename','Переименовать','edit'],['remove','Удалить','trash']])
         card.append(action(title,symbol,()=>{message();formMode(kind,row)}))
     }
     list.append(card)
   }
   list.scrollTop=0
 }
 function open(newVariant){
   if(blocked)return notify('Хранилище недоступно. Разрешите браузеру сохранять данные этого сайта.',5400)
   flush()
   el('shelfProduct').textContent=labels[product()]
   modal.showModal()
   show('variants')
   if(newVariant)formMode('new')
 }
 form.onsubmit=async e=>{
   e.preventDefault()
   if(!intent||el('libraryBody').inert)return
   const {row,kind}=intent
   const name=field.value.trim()
   if(!name&&field.required){message('Введите название варианта.');field.focus();return}
   lock(true)
   try{
     if(kind==='remove')await transaction('variants','readwrite',s=>s('variants').delete(row.id))
     else if(kind==='rename')await put('variants',{...row,name})
     else{
        const data=capture()
        const preview=thumbnail(el('photo'),false)
        await put('variants',{id:row?.id||crypto.randomUUID(),name,time:Date.now(),data,preview})
     }
     lock(false)
     await show('variants')
     if(kind==='new'||kind==='replace')message('Вариант «'+name+'» сохранён')
   }catch(e){
     lock(false)
     message(e.name==='QuotaExceededError'?'В хранилище браузера недостаточно места.':'Не удалось сохранить изменения. Проверьте хранилище браузера.')
   }
 }
 el('openLibrary').onclick=()=>open(false)
 el('newVariant').onclick=()=>open(true)
 el('addVariant').onclick=()=>{message();formMode('new')}
 el('dismissLibrary').onclick=()=>modal.close()
 el('cancelNaming').onclick=()=>show('variants')
 for(const b of el('shelfTabs').children)b.onclick=()=>show(b.dataset.shelf)
 modal.oncancel=e=>{if(el('libraryBody').inert)e.preventDefault()}
 modal.onclick=e=>{
   if(e.target!==modal||el('libraryBody').inert)return
   const r=modal.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
 }
 function describeCopy(copy,confirm){
   pendingCopy=confirm?copy:null
   el('backupPanel').hidden=false
   el('backupTitle').textContent=confirm?'Добавить из копии?':'Резервная копия'
   el('backupCounts').replaceChildren()
   for(const [product,label] of Object.entries(labels)){
     const row=tag('div',null,'line')
     row.append(tag('span',label),tag('b',copy.variants.filter(v=>v.data.product===product).length))
     el('backupCounts').append(row)
   }
   el('backupCounts').append(tag('p','Загрузки — '+copy.uploads.length+' · Автосохранения — '+copy.scenes.length))
   el('backupInfo').textContent=confirm?
     'Текущие работы останутся на месте. Автосохранения из копии появятся как отдельные варианты. Совпадающие записи пропустим.':
     'Один файл содержит варианты, загруженные макеты и настройки всех изделий. Храните его у себя.'
   for(const id of ['backupSave','backupOpen'])el(id).hidden=confirm
   for(const id of ['backupAccept','backupCancel'])el(id).hidden=!confirm
   el('backupLast').hidden=true
 }
 async function backupTask(run){
   lock(true)
   try{await run()}
   catch(e){
     message(e.name==='QuotaExceededError'?'Недостаточно места в браузере.':'Не удалось обработать копию. Проверьте файл и доступ к хранилищу. Библиотека не изменена.')
   }finally{lock(false)}
 }
 el('backupSave').onclick=()=>backupTask(async()=>{
   const file=await pack(await snapshot(db))
   download(file)
 })
 el('backupOpen').onclick=()=>el('backupFile').click()
 el('backupFile').onchange=e=>{
   const file=e.target.files[0]
   e.target.value=''
   if(file)backupTask(async()=>describeCopy(await unpack(file),true))
 }
 el('backupLast').onclick=()=>backupTask(async()=>describeCopy(await unpack(await beforeUpdate()),true))
 el('backupCancel').onclick=()=>show('backup')
 el('backupAccept').onclick=()=>backupTask(async()=>{
   if(!pendingCopy)return
   const added=await merge(db,pendingCopy)
   await show('backup')
   message('Добавлено вариантов — '+added.variants+', загрузок — '+added.uploads+', автосохранений — '+added.scenes+'. Выберите изделие и откройте «Варианты».')
 })
 modal.addEventListener('close',()=>{pendingCopy=null})
 async function backupForUpdate(){
   await beforeUpdate(await pack(await snapshot(db)))
 }
 return {init,read,schedule,flush,checkpoint,backupForUpdate,ready,remember,source,pause(){paused=true}}
}
