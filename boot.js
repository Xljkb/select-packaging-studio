// Both launchers keep their original URL. Only the application bundle changes.
// Use a separate database, never the originals/variants database, for code.
const versionOf = doc => doc.querySelector('meta[name="studio-version"]')?.content
const builtin = versionOf(document)
const local = location.protocol === 'file:' || ['127.0.0.1','localhost'].includes(location.hostname)
const prefix = 'select.updates.' + (location.protocol === 'file:' ? location.pathname : 'web') + '.'
const valid = v => typeof v === 'string' && /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(v)
function newer(a,b){
  if(!valid(a) || !valid(b))return false
  const parts=b.split('.')
  for(const [i,n] of a.split('.').entries()){
    const diff=Number(n)-Number(parts[i])
    if(diff)return diff>0
  }
  return false
}
function read(key,store=localStorage){
  return JSON.parse(store.getItem(prefix+key) || 'null')
}
function write(key,value,store=localStorage){
  if(value==null)store.removeItem(prefix+key)
  else store.setItem(prefix+key,JSON.stringify(value))
}

async function cache(work,mode='readonly'){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('SelectStudioUpdates',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('bundles')
    req.onerror=req.onblocked=()=>reject(Error('storage'))
    req.onsuccess=()=>resolve(req.result)
  })
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('bundles',mode)
      const req=work(tx.objectStore('bundles'))
      tx.oncomplete=()=>resolve(req.result)
      tx.onabort=()=>reject(tx.error)
    })
  }finally{db.close()}
}

async function verify(info,bytes){
  if(!valid(info.version) || !(bytes instanceof ArrayBuffer) || bytes.byteLength!==info.size ||
     info.size>24*1024*1024)throw Error('invalid')
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
  if('sha256:'+hex!==info.digest)throw Error('invalid')
  const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  const doc=new DOMParser().parseFromString(html,'text/html')
  if(versionOf(doc)!==info.version || !doc.querySelector('#studio-package[type="text/plain"]') ||
     !doc.getElementById('photo'))throw Error('invalid')
  return doc
}

async function stage(info,bytes){
  if(!newer(info.version,versionOf(document)))throw Error('invalid')
  await verify(info,bytes)
  // Two slots per launcher. Never overwrite the currently running bundle.
  const slot=read('installed')?.slot===1 ? 0 : 1
  await cache(store=>store.put(bytes,prefix+slot),'readwrite')
  return {...info,slot}
}

function launch(){
  const packaged=document.getElementById('studio-package')
  if(!packaged)return import('./app.js?v=20')
  const module=document.createElement('script')
  module.type='module'
  module.textContent=packaged.textContent
  packaged.replaceWith(module)
}

async function boot(){
  if(!local)return launch()
  let installed,trial,notice,timer
  try{
    notice=read('notice',sessionStorage)
    write('notice',null,sessionStorage)
    installed=read('installed')
    trial=read('trial',sessionStorage)
    // Consume this once, before running any code from the new version.
    write('trial',null,sessionStorage)
  }catch{installed=trial=null}
  const active=newer(installed?.version,builtin) ? installed : null
  const candidate=newer(trial?.version,active?.version||builtin) ? trial : null
  let running=null
  for(const info of [candidate,active]){
    if(!info)continue
    try{
      const data=await cache(store=>store.get(prefix+info.slot))
      const doc=await verify(info,data)
      // Only the verified application module is run. Keep the launcher on disk.
      doc.querySelectorAll('script:not(#studio-package)').forEach(script=>script.remove())
      document.head.replaceChildren(...doc.head.childNodes)
      document.body.replaceChildren(...doc.body.childNodes)
      running=info
      break
    }catch{
      notice='Не удалось проверить обновление. Запущена сохранённая версия.'
    }
  }
  const testing=!!candidate && running===candidate
  function fail(){
    if(!testing)return
    clearTimeout(timer)
    try{write('notice','Новая версия не запустилась. Возвращена предыдущая версия.',sessionStorage)}catch{}
    location.reload()
  }
  if(testing)timer=setTimeout(fail,60000)
  globalThis.studioUpdates={
    read,write,newer,stage,fail,testing,
    previous:running&&!testing ? builtin : null,
    ready(){
      if(testing){
        try{
          write('installed',running)
          this.previous=builtin
          this.testing=false
          clearTimeout(timer)
          notice='Студия обновлена до '+running.version
        }catch{fail();return}
      }
      return notice
    },
    restart(next){
      if(next)write('trial',next,sessionStorage)
      else{
        write('dismissed',running.version)
        write('installed',null)
      }
      location.reload()
    }
  }
  return launch()
}

boot().catch(error=>{
  globalThis.studioUpdates?.fail()
  document.getElementById('loading').textContent='Не удалось запустить студию. Откройте её заново.'
  console.error(error)
})
