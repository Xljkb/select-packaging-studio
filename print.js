import {measure} from './flex.js?v=10'
import {panels} from './geometry.js?v=10'
const bundle=globalThis.selectStudioBundle
export const asset=url=>bundle?.images[url]??url
export function image(url){
 const img=new Image()
 img.src=asset(url)
 return img.decode().then(()=>img)
}
export const net=[0,0,1548,556]
export function region(id){
 if(id==='all')return net
 const p=panels.find(p=>p.id===id.slice(-1))
 return id.startsWith('top')?[p.x+3,0,p.w-(p.id==='D'?3:6),171]:[p.x,171,p.w,189]
}
export const initial=(source,target='all',base=null)=>({source,base,target,dx:0,dy:0,scale:1,angle:0,paper:base?base.paper:'#ffffff'})
// A spread is stored once. Each side can then be moved or replaced without
// moving the opposite plate or retaining an unbounded chain of old edits.
export function mailSide(design,side){
 for(let v=design;v;v=v.base){
   if(v.target==='all')return {...v,target:side,panel:side,base:null}
   if(v.target===side)return v.base?{...v,base:null}:v
 }
 return null
}
export function placeSide(design,side,other){
 const base=mailSide(other,side==='back'?'face':'back')
 return {...design,target:side,base}
}
// Analyse a small proof, never the high-resolution print texture. Use the
// dominant ink for the crimped seam, so a line crossing a sample point
// cannot turn the whole margin white. Keep solid label interiors readable.
const finishProbe=document.createElement('canvas')
finishProbe.width=306;finishProbe.height=223
const finishContext=finishProbe.getContext('2d',{willReadFrequently:true})
export function mailFinish(canvas){
 const ctx=finishContext
 ctx.drawImage(canvas,0,0,306,223)
 const {data}=ctx.getImageData(0,0,306,223)
 return [0,153].map(start=>{
    const histogram=new Uint32Array(4096),runs=[]
    let top=0,mode=0
    for(let y=0;y<223;y++){
       let x0=0
       for(let x=0;x<=153;x++){
          const i=4*(306*y+start+x)
          const r=data[i],g=data[i+1],b=data[i+2]
          if(x<153){
             const bucket=(r>>4)*256+(g>>4)*16+(b>>4)
             if(++histogram[bucket]>top){top=histogram[bucket];mode=i}
             if(Math.min(r,g,b)>220)continue
          }
          if(x-x0>18)runs.push([x0,x,y])
          x0=x+1
       }
    }
    const color=[data[mode]/255,data[mode+1]/255,data[mode+2]/255,Math.min(1,top/11000)]
    let patch=[-2,-2,-1,-1],area=0
    for(const [a,b,y] of runs){
       if(b-a<20||b-a>148)continue
       const last=runs.findLast(r=>Math.abs(r[0]-a)<=1&&Math.abs(r[1]-b)<=1)
       const end=last[2],size=(b-a)*(end-y+1)
       if(end-y<15||size<=area)continue
       let solid=0
       for(let row=y;row<=end;row++){
          const l=4*(306*row+start+a+1),r=4*(306*row+start+b-2)
          if(Math.min(data[l],data[l+1],data[l+2],data[r],data[r+1],data[r+2])>205)solid++
       }
       if(solid>.91*(end-y)){area=size;patch=[a,y,b,end+1]}
    }
    return {color,patch}
 })
}
export function mailFit(v){
 if(v.fit)return v.fit
 const ratio=v.source.ratio/(v.panel?2:1)
 const expected=(v.angle%180===0?153/223:223/153)
 return Math.abs(ratio/expected-1)<.012?'cover':'contain'
}
export function mailLabel(v){
 const front=mailSide(v,'face')
 if(!front||front.dx||front.dy||front.angle||front.scale!==1)return false
 const src=front.source
 if(src.variant)return true
 // Detect the white stock label in the standard 22 × 45 mm corner.
 // Cache the result on the source, independently of any later back edits.
 if(src.badge==null){
   const ratio=src.ratio/(front.panel?2:1)
   if(Math.abs(ratio*223/153-1)>.012)return false
   const c=document.createElement('canvas'),pic=src.pic
   c.width=44;c.height=90
   const ctx=c.getContext('2d',{willReadFrequently:true})
   const [x,y,w,h]=mailCrop(front)
   ctx.drawImage(pic,(x+131*w/153)*pic.width,(y+12*h/223)*pic.height,22*w*pic.width/153,45*h*pic.height/223,0,0,44,90)
   const {data}=ctx.getImageData(0,0,44,90)
   let paper=0,ink=0
   for(let i=0;i<data.length;i+=4){
     if(data[i+3]<230)continue
     if(Math.min(data[i],data[i+1],data[i+2])>225)paper++
     if(Math.max(data[i],data[i+1],data[i+2])<100)ink++
   }
   src.badge=paper>1660&&ink>140
 }
 return src.badge
}
// Identify complete, rectangular artboards in a Figma export. Only remove
// gutters outside dense, correctly proportioned panels. Sparse logos and
// intentional white space within the artwork retain their original bounds.
function prepareMail(src){
 const {pic}=src,ratio=src.ratio
 if(src.pair||ratio<.5||ratio>2.7)return src
 const c=document.createElement('canvas'),s=Math.min(1,1530/Math.max(pic.width,pic.height))
 const w=c.width=Math.round(pic.width*s),h=c.height=Math.round(pic.height*s)
 if(h<90||w<60)return src
 const ctx=c.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(pic,0,0,w,h)
 const data=ctx.getImageData(0,0,w,h).data
 const rows=new Uint16Array(h),cols=new Uint16Array(w)
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
   if(data[k+3]>100&&Math.min(data[k],data[k+1],data[k+2])<241){rows[y]++;cols[x]++}
 }
 c.width=c.height=1
 const bounds=(arr,n)=>{
   const threshold=Math.max(2,Math.min(n*.18,Math.max(...arr)*.55))
   return [arr.findIndex(t=>t>=threshold),arr.findLastIndex(t=>t>=threshold)+1]
 }
 const [l,r]=bounds(cols,h),[t,b]=bounds(rows,w)
 if(l<0||t<0||b-t<h*.63||r-l<w*.60)return src
 const height=b-t,total=r-l
 if(rows[t]<total*.55||rows[b-1]<total*.55||cols[l]<height*.55||cols[r-1]<height*.55)return src
 let a=l+total*.5,d=a,gutter=0
 if(total/height>1.18){
   for(let x=Math.floor(l+total*.30);x<r-total*.30;){
     if(cols[x]>height*.02){x++;continue}
     const from=x
     while(x<r&&cols[x]<=height*.02)x++
     if(x-from>gutter&&Math.abs((from-l)-(r-x))<=Math.max(2,total*.007)){
        a=from;d=x;gutter=x-from
     }
   }
 }
 const count=total/height>1.18?2:1
 const width=(total-gutter)/count
 if(Math.abs(width/height*223/153-1)>.012)return src
 if(gutter<1&&l<=1&&t<=1&&w-r<=1&&h-b<=1)return src
 const box=(x,end)=>[x/w,t/h,(end-x)/w,height/h]
 src.artboards=count===2?[box(l,a),box(d,r)]:[box(l,r)]
 src.ratio=width*count/height
 src.pair=count===2
 return src
}
function mailCrop(v){
 const {source, panel}=v,part=panel==='back'?1:0
 if(source.artboards?.length===(panel?2:1))return source.artboards[part]
 return panel?[part*.5,0,.5,1]:[0,0,1,1]
}
export async function readSource(file,stock,state,dual=true){
 let pic
 if(/\.(pdf|ai)$/i.test(file.name)||file.type==='application/pdf'){
   const data=await file.arrayBuffer()
   if(data.byteLength<4000000&&crypto.subtle){
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('')
     if(state.mode==='bag'&&hash==='ffa75a51a8cea0bfa9013a466b909574e7b8b86ce7ee4e011feadd58129ada66')return {...stock,original:true}
     if(state.mode==='mail'&&hash==='a3cfc0b4515d0a31b9c90378caec1587701f56ff9211dc90618b7be0cb4d80c2')return {...stock,original:true}
     if(state.mode==='box'&&hash==='2ab7d8441702ec40a29f5ba187d4a683c69c7743eaa9dda60bc50e619cc3016f')return {...stock,original:true}
   }
   const lib=await import(bundle?.pdfModule??'./pdf/pdf.min.mjs')
   lib.GlobalWorkerOptions.workerSrc=bundle?.pdfWorker??new URL('./pdf/pdf.worker.min.mjs',import.meta.url).href
   const prefix=bundle?null:new URL('./pdf/',import.meta.url).href
   const options=bundle?bundle.pdfOptions:{standardFontDataUrl:prefix+'standard_fonts/',wasmUrl:prefix+'wasm/',iccUrl:prefix+'iccs/'}
   const task=lib.getDocument({data,...options,isEvalSupported:false})
   try{
     const pdf=await task.promise
     if(state.mode!=='box'){
       const bag=state.mode==='bag'
       const pages=[await pdf.getPage(1)]
       const vp=pages[0].getViewport({scale:1})
       const single=p=>Math.abs(p.width/p.height*223/153-1)<.012
       if(bag&&pdf.numPages>1)pages.push(await pdf.getPage(2))
       else if(dual&&pdf.numPages===2&&single(vp)){
         const second=await pdf.getPage(2)
         if(single(second.getViewport({scale:1})))pages.push(second)
       }
       const sizes=pages.map(p=>{
          const vp=p.getViewport({scale:1}),mm=vp.width*25.4/72
          const bleed=bag&&Math.abs(mm-710)<.5&&[510,600,630].some(h=>Math.abs(h-vp.height*25.4/72)<.5)?5*72/25.4:0
          return [vp.width-2*bleed,vp.height-2*bleed,bleed]
       })
       const [sw,sh]=sizes[0]
       const n=pages.length
       const drawPages=async max=>{
          const scale=Math.min(max/(sw*n),max/sh,Math.sqrt(18500000/(n*sw*sh)))
          const c=document.createElement('canvas'),pw=Math.round(scale*sw)
          c.width=pw*n;c.height=Math.round(sh*scale)
          const ctx=c.getContext('2d')
          for(let i=0;i<n;i++){
            const [a,b,margin]=sizes[i],factor=Math.min(pw/a,c.height/b)
            const vp=pages[i].getViewport({scale:factor,offsetX:pw*i+(pw-a*factor)*.5-factor*margin,offsetY:(c.height-b*factor)*.5-factor*margin})
            ctx.save();ctx.beginPath();ctx.rect(pw*i,0,pw,c.height);ctx.clip()
            await pages[i].render({canvasContext:ctx,viewport:vp,background:'rgba(0,0,0,0)'}).promise
            ctx.restore()
          }
          return c
       }
       pic=await drawPages(1536)
       const source={pic,name:file.name,pdf:true,pages:pdf.numPages,pair:n===2,ratio:n*sw/sh,upgrade:async()=>{try{return await drawPages(bag?6700:4400)}finally{await task.destroy()}}}
       return bag?source:prepareMail(source)
     }
     if(pdf.numPages!==1)throw new Error('Выберите одностраничный PDF.')
     const page=await pdf.getPage(1),v=page.getViewport({scale:1})
     const draw=async max=>{
       const viewport=page.getViewport({scale:Math.min(max/v.width,max/v.height,Math.sqrt(23500000/(v.width*v.height)))})
       const c=document.createElement('canvas')
       c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height)
       await page.render({canvasContext:c.getContext('2d'),viewport,background:'rgba(0,0,0,0)'}).promise
       return c
     }
     pic=await draw(1800)
     return {pic,name:file.name,pdf:true,ratio:v.width/v.height,upgrade:async()=>{try{return await draw(7400)}finally{await task.destroy()}}}
   }catch(e){await task.destroy();throw e}
 }
 if(!/\.(svg|png|jpe?g)$/i.test(file.name))throw new Error('Поддерживаются только SVG, PNG, JPG и PDF.')
 // Images are decoded as isolated image documents. Never inject uploaded SVG markup into the DOM.
 let blob=file,inkSource
 if(/\.svg$/i.test(file.name)){
   const doc=new DOMParser().parseFromString(await file.text(),'image/svg+xml')
   const root=doc.documentElement
   if(root.localName!=='svg'||doc.querySelector('parsererror'))throw Error('SVG')
   root.querySelectorAll('[id^="TECHNICAL_GUIDES"]').forEach(el=>el.remove())
   const vb=root.viewBox.baseVal
   // A physical SVG size is rounded to whole CSS pixels by the browser.
   // Preserve the artwork's exact 153/306 × 223 coordinates when decoding.
   const mailSheet=state.mode==='mail'&&[153,306].includes(vb?.width)&&vb.height===223
   if(vb&&vb.width>0&&vb.height>0&&(mailSheet||['width','height'].some(k=>!root.hasAttribute(k)||root.getAttribute(k).endsWith('%')))){
     root.setAttribute('width',String(vb.width))
     root.setAttribute('height',String(vb.height))
   }
   const svg=()=>new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})
   blob=svg()
   if(state.mode==='box'){
     const codes=[...root.querySelectorAll('[id]')].filter(el=>/bar[ _-]?code|штрих[ _-]?код/i.test(el.id))
     if(codes.length){
       for(const el of codes)el.remove()
       inkSource=await plateImage(svg())
     }
   }
 }
 const url=URL.createObjectURL(blob)
 try{pic=await image(url)}finally{URL.revokeObjectURL(url)}
 const source={pic,inkSource,name:file.name,ratio:pic.naturalWidth/pic.naturalHeight}
 return state.mode==='mail'?prepareMail(source):source
}
export function fits(source){return Math.abs(source.ratio/(1548/556)-1)<.003}
export function drawPrint(c,version,w,mask,state,plateOnly=false){
 if(state.mode!=='box')return flatFilm(c,version,w,state)
 c.width=w;c.height=Math.round(w*556/1548)
 const ctx=c.getContext('2d')
 ctx.scale(w/1548,c.height/556)
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'
 if(mask)ctx.clip(mask)
 function layer(v,depth){
    if(depth>32)return
    const [x,y,a,b]=region(v.target)
    if(v.target!=='all'&&v.base)layer(v.base,depth+1)
    ctx.save()
    ctx.beginPath();ctx.rect(x,y,a,b);ctx.clip()
    ctx.fillStyle=plateOnly?'#000':v.paper;ctx.fillRect(x,y,a,b)
    const {ratio}=v.source
    const pic=plateOnly?inkPlate(v.source):v.source.pic
    const rw=v.angle%180===0?a:b,rh=v.angle%180===0?b:a
    const width=Math.min(rw,rh*ratio)*v.scale
    ctx.translate(x+a*.5+v.dx,y+b*.5+v.dy)
    ctx.rotate((v.angle+(v.target==='topC'?180:0))*Math.PI/180)
    ctx.drawImage(pic,-width/2,-width/ratio/2,width,width/ratio)
    ctx.restore()
 }
 layer(version,0)
 return c
}
export function editorPreview(canvas,texture,overlay,version,state){
 if(state.mode!=='box')return flatEditor(canvas,texture,version,state)
 canvas.height=445
 const [x,y,w,h]=region(version.target)
 const padding=version.target==='all'?12:6
 const scale=Math.min(canvas.width/(w+padding*2),canvas.height/(h+padding*2))
 const ctx=canvas.getContext('2d')
 ctx.clearRect(0,0,canvas.width,canvas.height)
 ctx.save();ctx.translate(canvas.width/2,canvas.height/2);ctx.scale(scale,scale);ctx.translate(-x-w/2,-y-h/2)
 ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
 ctx.drawImage(texture,0,0,1548,556)
 ctx.drawImage(overlay,0,0,1548,556)
 ctx.restore()
 return scale
}

export function targetFor(ratio,state,pair=false){
 const {w,h,mail}=measure(state)
 const match=x=>Math.abs(ratio/x-1)<.012
 if(pair||match(w*2/h)||(!mail&&[590,620].some(H=>match(1400/H))))return 'all'
 if(!mail&&match(700/500))return 'faceBody'
 return 'face'
}
function area(v,s){
 const {w,h}=measure(s)
 const back=v.target.startsWith('back'),body=v.target.endsWith('Body')
 return [back?w:0,body?h-500:0,v.target==='all'?w*2:w,body?500:h]
}
function flexGuides(ctx,s,clip){
 const {w,h,zip,mail}=measure(s)
 ctx.save()
 ctx.lineWidth=w*.003
 ctx.strokeStyle='#ff6c91'
 ctx.setLineDash([])
 for(let i=0;i<2;i++){
   ctx.strokeRect(i*w+.5,.5,w-1,h-1)
   if(mail)continue
   const x=s.sketch?290:i?311.342:298.658
   ctx.beginPath()
   ctx.roundRect(i*w+x,s.sketch?50:32.5,s.sketch?120:90,s.sketch?50:20,s.sketch?15:4.85)
   if(s.sketch){ctx.moveTo(i*w+(i?648:62),578);ctx.arc(i*w+(i?643:57),578,5,0,2*Math.PI)}
   ctx.fillStyle='#f5f5f6';ctx.fill()
   if(!clip)ctx.stroke()
   ctx.save();ctx.strokeStyle='#f3b84e';ctx.setLineDash([6,5])
   ctx.beginPath();ctx.moveTo(i*w,zip);ctx.lineTo(w*(i+1),zip);ctx.stroke();ctx.restore()
 }
 ctx.restore()
}
// Some Illustrator exports keep a white cutter mark at the front coordinates
// on both pages. Detect only the isolated white slot on dark two-page art,
// then hide the part that would otherwise peek out beside the mirrored cut.
function alignSlot(ctx,c,w,h){
 const scale=c.width/(w*2)
 const x=Math.round((w+295)*scale),y=Math.round(29*scale)
 const width=Math.round(112*scale),height=Math.round(28*scale)
 const block=ctx.getImageData(x,y,width,height)
 const value=(X,Y)=>{const a=4*(Math.floor(Y*scale)*width+Math.floor(X*scale))
   return Math.min(block.data[a],block.data[a+1],block.data[a+2])}
 if([6,20,46,89].some(t=>value(t,13)<247)||[1,96,106].some(t=>value(t,13)>155)||[6,22,47,89].some(t=>value(t,1)>155||value(t,26)>155))return
 ctx.save();ctx.resetTransform()
 const from=Math.floor(2.4*scale),to=Math.ceil(24*scale)
 ctx.drawImage(c,x,y,from,height,x+from,y,to-from,height)
 ctx.restore()
}
function flatFilm(c,v,pixels,s){
 const {w,h,mail}=measure(s),thumb=pixels===620
 const width=w*2
 c.width=mail?Math.min(4500,pixels):Math.min(7500,pixels)
 c.height=Math.round(c.width*h/width)
 const ctx=c.getContext('2d')
 ctx.scale(c.width/width,c.height/h)
 ctx.imageSmoothingQuality='high'
 ctx.fillStyle=v.paper;ctx.fillRect(0,0,w*2,h)
 function render(layer,level){
    if(level>32)return
    if(mail&&layer.target==='all'){
       render(mailSide(layer,'face'),level+1)
       render(mailSide(layer,'back'),level+1)
       return
    }
    if(layer.base&&layer.target!=='all')render(layer.base,level+1)
    const [x,y,a,b]=area(layer,s)
    ctx.save();ctx.beginPath();ctx.rect(x,y,a,b);ctx.clip()
    ctx.fillStyle=layer.paper;ctx.fillRect(x,y,a,b)
    const {pic}=layer.source
    const ratio=layer.source.ratio/(layer.panel?2:1)
    const baseH=!mail&&b>500?[590,620].find(n=>Math.abs(a/ratio-n)<2):null
    // Keep the 500 mm print fixed when swapping between the two handle specifications.
    const wrap=baseH&&baseH!==h&&layer.angle===0&&layer.scale===1&&!layer.dx&&!layer.dy
    if(wrap){
       const cut=(baseH-500)*pic.height/baseH
       ctx.drawImage(pic,0,0,pic.width,cut,x,0,a,h-500)
       ctx.drawImage(pic,0,cut,pic.width,pic.height-cut,x,h-500,a,500)
    }else{
       const rw=layer.angle%180===0?a:b,rh=layer.angle%180===0?b:a
       // Only a uniform zoom is allowed. Near-matching boards may overfill
       // the cut by a fraction of a millimetre, never stretch one axis.
       const cover=mail&&mailFit(layer)==='cover'
       const size=(cover?Math.max(rw,rh*ratio):Math.min(rw,rh*ratio))*layer.scale
       const height=size/ratio
       ctx.translate(x+a*.5+layer.dx,y+b*.5+layer.dy)
       ctx.rotate(layer.angle*Math.PI/180)
       if(mail&&(layer.panel||layer.source.artboards)){
         const [u,v,w,h]=mailCrop(layer)
         ctx.drawImage(pic,u*pic.width,v*pic.height,w*pic.width,h*pic.height,-size/2,-height/2,size,height)
       }else ctx.drawImage(pic,-size/2,-height/2,size,height)
    }
    ctx.restore()
    if(!mail&&h===590&&layer.source.pair&&layer.target==='all'&&!layer.angle&&layer.scale===1&&!layer.dx&&!layer.dy)alignSlot(ctx,c,w,h)
 }
 render(v,0)
 if(thumb&&!mail){
     ctx.fillStyle='#f5f5f6'
     for(let i=0;i<2;i++){
       ctx.beginPath()
       ctx.roundRect(i*w+(s.sketch?290:i?311.342:298.658),s.sketch?50:32.5,s.sketch?120:90,s.sketch?50:20,s.sketch?15:4.85)
       ctx.fill()
     }
     ctx.clearRect(w-w*.012,0,w*.024,h)
 }
 return c
}
function flatEditor(c,texture,v,s){
 const [x,y,a,b]=area(v,s),{w,h}=measure(s)
 c.height=s.mode==='mail'&&v.target!=='all'?1250:790
 const scale=Math.min(c.width/(a+w*.08),c.height/(b+w*.08))
 const ctx=c.getContext('2d')
 ctx.translate(c.width/2,c.height/2);ctx.scale(scale,scale);ctx.translate(-x-a/2,-y-b/2)
 ctx.beginPath();ctx.rect(x,y,a,b);ctx.clip();ctx.drawImage(texture,0,0,w*2,h)
 flexGuides(ctx,s,false)
 if(s.mode==='mail'){
   ctx.beginPath()
   ctx.moveTo(x+a/2,y);ctx.lineTo(x+a/2,y+b)
   ctx.moveTo(x,y+b/2);ctx.lineTo(x+a,y+b/2)
   ctx.setLineDash([2,1.4]);ctx.lineWidth=.42
   ctx.strokeStyle='#17171aba';ctx.stroke()
   ctx.lineDashOffset=1.7;ctx.strokeStyle='#ffffffd9';ctx.stroke()
 }
 return scale
}

// Separate the finish before applying a layer's transform. This keeps the
// barcode, including its white label, out of the metallic plate at any angle.
async function plateImage(blob){
 const url=URL.createObjectURL(blob)
 try{return await image(url)}finally{URL.revokeObjectURL(url)}
}
export async function stockPlate(pic,rose=false){
 const svg=await fetch(pic.src).then(r=>r.text())
 const root=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement
 if(rose){
   root.querySelector('rect').remove()
   for(const node of root.querySelectorAll('[stroke]'))node.setAttribute('stroke','#fff')
   for(const node of root.querySelectorAll('[fill]:not([fill="none"])'))node.setAttribute('fill','#fff')
 }else{
   root.querySelector('#board').remove()
   root.querySelector('#B-barcode').remove()
   for(const node of root.querySelectorAll('[fill]:not([fill="#FFFFFF"])'))node.setAttribute('fill','#000')
 }
 return plateImage(new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'}))
}

const separations=new WeakMap()
function inkPlate(src){
 if(src.plate)return src.plate
 const pic=src.inkSource||src.pic
 if(separations.has(pic))return separations.get(pic)
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
 const side=Math.min(5120,Math.max(2048,pic.width,pic.height))
 const w=c.width=Math.max(1,Math.round(side*Math.min(1,src.ratio)))
 const h=c.height=Math.max(1,Math.round(side*Math.min(1,1/src.ratio)))
 ctx.drawImage(pic,0,0,w,h)
 const frame=ctx.getImageData(0,0,w,h),pixels=frame.data
 // Untagged uploads use the neutral highlights as the white-ink separation.
 // Work before mip filtering so even thin lettering keeps its true coverage.
 for(let i=0;i<pixels.length;i+=4){
   const lo=Math.min(pixels[i],pixels[i+1],pixels[i+2])
   const hi=Math.max(pixels[i],pixels[i+1],pixels[i+2])
   const coverage=Math.min(1,Math.max(0,(lo-36)/210))*Math.min(1,Math.max(0,(58-hi+lo)/45))
   pixels[i]=pixels[i+1]=pixels[i+2]=coverage*pixels[i+3]
   pixels[i+3]=255
 }
 ctx.putImageData(frame,0,0)
 if(!src.inkSource)protectLinearCode(ctx,w,h)
 separations.set(pic,c)
 return c
}

// For flattened XL artwork, identify parallel bars in the standard label
// area of flap B. A plain logo or a QR symbol must not suppress the plate.
function protectLinearCode(ctx,w,h){
 if(Math.abs(w/h-1548/556)>.03)return
 const x=Math.floor(w*560/1548),y=Math.floor(h*28/556)
 const width=Math.ceil(w*119/1548),height=Math.ceil(h*59/556)
 const data=ctx.getImageData(x,y,width,height).data
 let rows=0
 for(let j=0;j<height;j++){
    let changes=0,prev=false
    for(let i=0;i<width;i++){
       const on=data[4*(j*width+i)]>128
       if(on!==prev)changes++
       prev=on
    }
    if(changes>=24)rows++
 }
 if(rows>height*.18){ctx.fillStyle='#000';ctx.fillRect(x,y,width,height)}
}
export function drawPlate(canvas,v,w,flat){
 drawPrint(canvas,v,w,null,{mode:'box'},true)
 if(!flat)return
 // The unfolded thumbnail shows the separated areas. The 3D view and PNG
 // use the actual normals, lighting and camera, never this thumbnail ramp.
 const ctx=flat.getContext('2d'),h=flat.height
 const ink=canvas.getContext('2d').getImageData(0,0,w,h).data
 const frame=ctx.getImageData(0,0,w,h),pixels=frame.data
 for(let i=0;i<pixels.length;i+=4){
   const a=ink[i]/255
   if(a===0)continue
   const x=(i/4)%w,y=Math.floor(i/4/w)
   const level=154+62*Math.sin(x*.056+y*.032)
   for(let j=0;j<3;j++)pixels[i+j]+=a*(level-255+j*1.6)
 }
 ctx.putImageData(frame,0,0)
}
