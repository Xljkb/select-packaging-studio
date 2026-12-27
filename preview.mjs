// Local static server and launcher. Uses Node.js built-ins only.
import http from 'node:http'
import {readFile,realpath,writeFile,unlink,rename} from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {fork,spawn} from 'node:child_process'
import {createHash,randomBytes} from 'node:crypto'

const script=fileURLToPath(import.meta.url)
const dir=path.dirname(script)
const webFiles = new Set(["Select-Rose.svg", "VPP-black.svg", "VPP-pair.svg", "VPP-red-pair.svg", "VPP-red.svg", "VPP-teal.svg", "VPP-template.svg", "XL-artwork.svg", "XL-guides.svg", "ZIP-artwork.svg", "ZIP-sketch.svg", "ZIP-template.svg", "ZIP-wine.svg", "app.js", "boot.js", "updates.js", "coating.js", "edits.js", "film.js", "flex.js", "geometry.js", "index.html", "library.js", "liner.js", "print.js", "select.svg", "studio.css", "studio.js", "transport.js", "trio.js"])
const host='127.0.0.1'
const args=new Set(process.argv.slice(2))
const port=Number(process.env.STUDIO_PORT ?? 46783)
const keyFile=path.join(dir,'.studio-key-'+port)
const address=host+':'+port
const url='http://'+address+'/'
const id='select-studio-'+createHash('sha256').update(script).digest('hex').slice(0,20)
const types={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.wasm':'application/wasm','.zip':'application/zip','.ttf':'font/ttf','.icc':'application/vnd.iccprofile'}
const digest=data=>createHash('sha256').update(data).digest('hex')

async function check(){
  const files=JSON.parse(await readFile(path.join(dir,'files.json'),'utf8'))
  for(const [name,hash] of Object.entries(files)){
    if(name.includes('..')||!/^[-a-zA-Z0-9_./]+$/.test(name))throw Error('Некорректное имя в files.json')
    const data=await readFile(path.join(dir,name))
    if(!data.length || (hash && digest(Buffer.from(data.toString("utf8").replace(/\r\n/g,"\n")))!==hash))throw Error('Повреждён файл '+name+'. Заново распакуйте ZIP.')
  }
  console.log('Комплект проверен. Файлов — '+Object.keys(files).length+'.')
}

function openBrowser(){
  const [cmd,...params]=process.platform==='darwin'?['open',url]:process.platform==='win32'?['rundll32.exe','url.dll,FileProtocolHandler',url]:['xdg-open',url]
  const child=spawn(cmd,params,{stdio:'ignore',detached:true})
  const manual=()=>console.log('Откройте в браузере '+url)
  child.once('error',manual)
  child.once('exit',code=>{if(code)manual()})
  child.unref()
}

function query(stopKey){
  return new Promise((resolve,reject)=>{
    const req=http.request({host,port,path:'/__studio',method:stopKey?'POST':'GET',headers:stopKey?{'X-Studio-Stop':stopKey}:{},agent:false},res=>{
      res.resume()
      if(res.headers['x-select-studio']!==id)return reject(Error('Порт '+port+' занят другой программой или копией студии.'))
      if(res.statusCode!==200)return reject(Error('Управляйте этим запуском из исходного окна терминала.'))
      resolve(true)
    })
    req.setTimeout(3000,()=>req.destroy(Error('Нет ответа от '+url)))
    req.on('error',e=>e.code==='ECONNREFUSED'?resolve(false):reject(e))
    req.end()
  })
}

async function serve(){
  const token=process.send?randomBytes(32).toString('hex'):null
  const base=await realpath(dir)
  const pdfAssets=JSON.parse(await readFile(path.join(base,'pdf-assets.json'),'utf8'))
  const server=http.createServer(async(req,res)=>{
    const end=(code,body='')=>{res.writeHead(code);res.end(body)}
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    if(req.headers.host!==address)return end(403)
    if(req.url==='/__studio'){
      res.setHeader('X-Select-Studio',id)
      if(req.method==='GET')return end(200,'Ozon Select Studio')
      if(req.method==='POST' && token && !req.headers.origin && req.headers['x-studio-stop']===token){
        end(200,'OK')
        shutdown()
        return
      }
      return end(403)
    }
    if(!['GET','HEAD'].includes(req.method))return end(405)
    try{
      const route=decodeURIComponent(req.url.split('?')[0])
      if(!route.startsWith('/')||route.includes('\\')||route.split('/').some(s=>s.startsWith('.')))return end(404)
      const name=route==='/'?'index.html':route.slice(1)
      let data
      if(name.startsWith('pdf/') && Object.hasOwn(pdfAssets,name)){
        data=Buffer.from(pdfAssets[name],'base64')
      }else{
        if(!webFiles.has(name))return end(404)
        const file=await realpath(path.join(base,name))
        if(!file.startsWith(base+path.sep))return end(404)
        data=await readFile(file)
      }
      res.setHeader('Content-Type',types[path.extname(name)]||'application/octet-stream')
      res.setHeader('Content-Length',data.length)
      end(200,req.method==='HEAD'?'':data)
    }catch{end(404)}
  })
  async function shutdown(){
    if(token)await unlink(keyFile).catch(()=>{})
    server.close()
  }
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(port,host,resolve)
  })
  if(token){
    // Replace a stale key after a restart only once this copy owns the port.
    const temporary=keyFile+'.'+process.pid
    try {
      await writeFile(temporary,token,{mode:0o600,flag:'wx'})
      await rename(temporary,keyFile)
    }catch{
      server.close()
      throw Error('Для фонового режима нужна доступная для записи папка. Используйте node preview.mjs в терминале.')
    }
    process.send('ready')
    process.disconnect()
  } else console.log('Local: '+url+'\nДля остановки нажмите Ctrl+C.')
  process.once('SIGINT',shutdown)
  process.once('SIGTERM',shutdown)
}

async function main(){
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('STUDIO_PORT должен быть от 1024 до 65535.')
  if(args.has('--help')){
    console.log('node preview.mjs [--open] [--check | --start | --status | --stop]\nБез параметров сервер работает до Ctrl+C. Команда --start запускает его в фоне.')
    return
  }
  if([...args].some(x=>!['--start','--open','--status','--stop','--check'].includes(x)))throw Error('Список команд доступен через node preview.mjs --help')
  if(args.has('--check'))return check()
  if(process.send)return serve()
  const running=await query()
  if(args.has('--status')){
    console.log(running?'Студия работает. '+url:'Студия не запущена.')
    if(!running)process.exitCode=1
    return
  }
  if(args.has('--stop')){
    if(!running)return console.log('Студия уже остановлена.')
    const key=await readFile(keyFile,'utf8').catch(()=>null)
    if(!key)throw Error('Остановите студию сочетанием Ctrl+C в терминале запуска.')
    await query(key)
    console.log('Студия остановлена.')
    return
  }
  if(running)console.log('Студия уже работает. '+url)
  else {
    await check()
    if(args.has('--start')){
      const child=fork(script,[],{detached:true,stdio:['ignore','ignore','ignore','ipc']})
      await new Promise((resolve,reject)=>{
        child.once('error',reject)
        child.once('exit',()=>reject(Error('Не удалось запустить сервер.')))
        child.once('message',message=>message==='ready'?resolve():reject(Error(message)))
      })
      child.unref()
      console.log('Local: '+url+'\nОстановка — node preview.mjs --stop')
    }else await serve()
  }
  if(args.has('--open'))openBrowser()
}
main().catch(e=>{
  const message=e.code==='EADDRINUSE'?'Порт '+port+' уже занят.':e.message
  if(process.send)process.send(message)
  console.error(message)
  process.exitCode=1
})
