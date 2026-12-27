const repo='Xljkb/select-packaging-studio'
const file='Select-Studio.html'
const latest='https://api.github.com/repos/'+repo+'/releases/latest'
const interval=6*60*60*1000
const retry=15*60*1000
const byId=id=>document.getElementById(id)

// Neither repository, download origin nor filename is taken from the response.
// GitHub exposes the release digest via the API. Fetch its identical, tagged
// HTML from the CORS-enabled raw origin, including when opened from file://.
async function request(url,signal,timeout,binary=false){
  const controller=new AbortController()
  const abort=()=>controller.abort()
  const timer=setTimeout(abort,timeout)
  signal?.addEventListener('abort',abort)
  try{
    const response=await fetch(url,{
      signal:controller.signal,credentials:'omit',cache:'no-store',
      redirect:'error',referrerPolicy:'no-referrer'
    })
    if(response.status===403||response.status===429)throw Error('limit')
    if(!response.ok)throw Error(binary?'package':'network')
    return await (binary?response.arrayBuffer():response.json())
  }finally{
    signal?.removeEventListener('abort',abort)
    clearTimeout(timer)
  }
}
async function release(api,current,signal){
  const data=await request(latest,signal,12000)
  const tag=data.tag_name
  if(data.draft!==false||data.prerelease!==false||typeof tag!=='string'||!tag.startsWith('v'))throw Error('release')
  const version=tag.slice(1)
  if(version===current||api.newer(current,version))return null
  if(!api.newer(version,current))throw Error('release')
  const asset=data.assets?.find(asset=>asset.name===file&&asset.state==='uploaded')
  if(!asset||!Number.isSafeInteger(asset.size)||asset.size<=0||asset.size>24*1024*1024||
    !/^sha256:[0-9a-f]{64}$/.test(asset.digest)||
    asset.browser_download_url!=='https://github.com/'+repo+'/releases/download/'+tag+'/'+file)throw Error('release')
  return {version,size:asset.size,digest:asset.digest}
}

const issues={
  limit:'GitHub временно ограничил запросы. Повторите проверку позже.',
  network:'Не удалось связаться с GitHub. Проверьте подключение к интернету.',
  release:'Выпуск ещё не готов к установке. Повторите проверку позже.',
  package:'Не удалось скачать выпуск. Повторите проверку позже.',
  invalid:'Файл не совпадает с выпуском на GitHub. Обновление отменено.',
  storage:'Браузер не смог сохранить версию. Проверьте свободное место и доступ к хранилищу.',
  conflict:'В другой вкладке сохранена новая композиция. Обновите студию из той вкладки.',
  save:'Не удалось сохранить текущую работу. Проверьте доступ к хранилищу браузера.',
  busy:'Дождитесь завершения текущей операции и повторите попытку.'
}
export function initUpdates(api,checkpoint,backupForUpdate){
  const current=document.querySelector('meta[name="studio-version"]').content
  const badge=byId('version'),dialog=byId('updates'),offer=byId('updateOffer')
  const auto=byId('autoUpdates'),action=byId('updateAction'),restore=byId('restoreBuiltin')
  let available=null,checking=false,installing=null,later=false,lastCheck=0
  badge.querySelector('b').textContent=current
  badge.setAttribute('aria-label','Версия '+current+'. Обновления студии')
  badge.hidden=false
  byId('installedVersion').textContent='Установлена версия '+current
  if(api.previous){
    restore.textContent='Вернуться к исходной версии '+api.previous
    restore.hidden=false
  }
  function status(title,hint='',button='Проверить обновления'){
    byId('updateStatus').textContent=title
    byId('updateHint').textContent=hint
    action.textContent=button
    byId('install').disabled=action.disabled=restore.disabled=checking||!!installing
    auto.disabled=!!installing
  }
  function display(info){
    available=info
    badge.classList.toggle('hasUpdate',!!info)
    offer.hidden=!info||later||!auto.checked
    if(!info){
      const time=new Date(lastCheck).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
      return status('Обновлений нет','Последняя проверка в '+time)
    }
    const title='Доступна версия '+info.version
    byId('releaseTitle').textContent=title
    status(title,'Студия сохранит работу и откроется заново в этой вкладке.','Обновить')
  }
  function report(error,fallback='network'){
    const message=issues[error.message]||issues[fallback]
    status('Версия '+current+' продолжает работать',message,available?'Повторить обновление':'Проверить ещё раз')
  }
  function loadPreferences(){
    try{
      auto.checked=api.read('auto')!==false
      const cached=api.read('checked')
      if(cached?.current===current&&Date.now()-cached.at>=0&&Date.now()-cached.at<interval){
        lastCheck=cached.at
        if(cached.info&&api.newer(cached.info.version,current))later=api.read('dismissed')===cached.info.version
        display(cached.info&&api.newer(cached.info.version,current)?cached.info:null)
        return
      }
    }catch{}
    status(auto.checked?'Проверка ещё не выполнялась':'Автопроверка отключена')
  }
  async function check(manual=false){
    if(checking||installing)return
    if(!manual&&(!auto.checked||document.hidden||Date.now()-lastCheck<interval))return
    checking=true
    status('Проверяем GitHub…')
    try{
      const info=await release(api,current)
      lastCheck=Date.now()
      try{
        api.write('checked',{current,at:lastCheck,info})
        if(info?.version!==available?.version)later=api.read('dismissed')===info?.version
      }catch{}
      checking=false
      display(info)
    }catch(error){
      lastCheck=Date.now()-interval+retry
      checking=false
      report(error)
    }
  }
  function restart(next){
    const reason=checkpoint()
    if(reason)throw Error(reason)
    api.restart(next)
  }
  async function install(){
    if(installing||checking)return
    if(!dialog.open)dialog.showModal()
    const task=new AbortController()
    installing=task
    let fallback='network'
    try{
      const reason=checkpoint()
      if(reason)throw Error(reason)
      status('Проверяем выпуск…','Можно закрыть окно, чтобы отменить загрузку.','Подготовка…')
      // Reconfirm the digest and tag even when the offer came from local storage.
      const info=await release(api,current,task.signal)
      if(task.signal.aborted)return
      if(!info||info.version!==available.version){
        lastCheck=Date.now()
        try{api.write('checked',{current,at:lastCheck,info})}catch{}
        installing=null
        display(info)
        return
      }
      status('Загружаем версию '+info.version,'Можно закрыть окно, чтобы отменить загрузку.','Загрузка…')
      const url='https://raw.githubusercontent.com/'+repo+'/refs/tags/v'+info.version+'/'+file
      const bytes=await request(url,task.signal,90000,true)
      if(task.signal.aborted)return
      fallback='storage'
      status('Проверяем файл…','После проверки студия откроется заново.','Установка…')
      const next=await api.stage(info,bytes)
      if(task.signal.aborted)return
      const currentIssue=checkpoint()
      if(currentIssue)throw Error(currentIssue)
      status('Сохраняем резервную копию…','После обновления она будет доступна в «Мои варианты» → «Копия».','Сохранение…')
      await backupForUpdate()
      if(!task.signal.aborted)restart(next)
    }catch(error){
      if(task.signal.aborted)return
      installing=null
      report(error,fallback)
    }
  }
  badge.onclick=()=>dialog.showModal()
  byId('closeUpdates').onclick=()=>dialog.close()
  dialog.onclose=()=>{
    if(!installing)return
    installing.abort()
    installing=null
    display(available)
  }
  byId('later').onclick=()=>{later=offer.hidden=true}
  byId('install').onclick=install
  action.onclick=()=>available?install():check(true)
  restore.onclick=()=>{
    try{restart(null)}catch(error){report(error,'storage')}
  }
  auto.onchange=()=>{
    try{api.write('auto',auto.checked)}catch{auto.checked=!auto.checked;report(Error('storage'));return}
    offer.hidden=!auto.checked||!available||later
    if(auto.checked)check()
  }
  loadPreferences()
  check()
  setInterval(()=>check(),retry)
  document.addEventListener('visibilitychange',()=>check())
  window.addEventListener('online',()=>{if(!available)lastCheck=0;check()})
}
