import {transport,groundIntegrator,tableShader} from './transport.js?v=10'
import {liner} from './liner.js?v=10'
import {flexGeometry,measure} from './flex.js?v=10'
import {coating} from './coating.js?v=13'
import {film} from './film.js?v=13'
import {geometry} from './geometry.js?v=10'

const vertex=`#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 artwork;
layout(location=3) in vec3 details;
uniform mat3 toEye;
uniform vec2 scale, offset;
uniform float distanceToCenter,midHeight;
uniform vec2 aperture;
out vec3 pos,N,attrs;
out vec2 uv;
void main(){
 vec3 p=toEye*(position-vec3(0,midHeight,0));
 p.xy-=aperture;
 float d=distanceToCenter-p.z;
 gl_Position=vec4(p.xy*scale+offset*d, d*1.04-390.,d);
 pos=position; N=normal; uv=artwork; attrs=details;
}`
const ground=`#version 300 es
void main(){
 vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
 gl_Position=vec4(a,0.,1.);
}`
const common=`#version 300 es
precision highp float;
uniform vec3 eye;
uniform mat3 toEye;
uniform vec2 screen,scale,offset;
uniform vec3 backdrop;
uniform float brightness,softness,roughness;
uniform sampler2D paper;
out vec4 color;
float noise(vec2 p) {return fract(52.982*.0001+52.982*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 world(vec3 v){return transpose(toEye)*v;}
`
const floorShader=common+transport+tableShader
const boxShader=common+transport+liner
// Normal and reflectance map of pressed, randomly oriented short fibres.
function paperTexture(){
 const size=1024,mask=size-1,n=size*size,buf=new Uint8Array(n*4),field=new Float32Array(n),grain=new Float32Array(n)
 let seed=81432
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const at=(x,y)=>(x&mask)+((y&mask)*size)
 for(let i=0;i<n;i++)field[i]=(rand()+rand()-1)*.52
 for(let i=0;i<163000;i++){
   const x=rand()*size,y=rand()*size,theta=rand()*Math.PI,dx=Math.cos(theta),dy=Math.sin(theta)
   const len=2+rand()**3*23,amp=(rand()-.47)*.76
   const curve=rand()*3-1.5
   for(let j=0;j<len;j++){
     const warp=curve*Math.sin(Math.PI*j/len),X=x+dx*j-dy*warp,Y=y+dy*j+dx*warp
     const ix=Math.floor(X),iy=Math.floor(Y),u=X-ix,v=Y-iy
     const value=amp*(.3+.7*Math.sin(Math.PI*j/len))
     for(let k=0;k<4;k++){
       const index=at(ix+(k&1),iy+(k>>1))
       const w=(k&1?u:1-u)*(k>>1?v:1-v)*value
       field[index]+=w;grain[index]+=w
     }
   }
 }
 const byte=x=>Math.round(Math.max(0,Math.min(255,127.5+x*255)))
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=at(x,y)
   buf[4*i]=byte((field[at(x-1,y)]-field[at(x+1,y)])*.51)
   buf[4*i+1]=byte((field[at(x,y-1)]-field[at(x,y+1)])*.51)
   buf[4*i+2]=byte(field[i]*.72)
   buf[4*i+3]=byte(grain[i]*.85)
 }
 return buf
}
export const views=[[-41,30],[0,89.98],[-177,11],[-90,9],[-52,27]]
export function studio(){
 const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true})
 if(!gl)throw new Error('Включите аппаратное ускорение и WebGL 2 в браузере.')
 const ext=gl.getExtension('EXT_texture_filter_anisotropic')
 function program(vs,fs){
   const pr=gl.createProgram()
   for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
     const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh)
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh))
     gl.attachShader(pr,sh)
   }
   gl.linkProgram(pr)
   if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(pr))
   const locs={}
   for(let i=0;i<gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i++){
     const u=gl.getActiveUniform(pr,i)
     locs[u.name]=gl.getUniformLocation(pr,u.name)
   }
   return {pr,u:locs}
 }
 const carton=program(vertex,boxShader),plastic=program(vertex,common+transport+film),floor=program(ground,floorShader)
 const gloss=program(vertex,common+transport+coating)
 const tracer=program(ground,common+transport+groundIntegrator)
 const cache=gl.createFramebuffer(),field=gl.createTexture()
 gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,field)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
 let fieldKey='',fieldWidth=0,edition=0
 // Independent GPU buffers keep the three prints and their fold settings
 // available while changing the angle of just one envelope.
 const models=[],prints=[]
 function model(slot,key,state,kind){
   const buffer=models[slot]??={mesh:gl.createVertexArray(),vb:gl.createBuffer(),ib:gl.createBuffer()}
   if(buffer.key===key)return buffer
   const {mesh,vb,ib}=buffer
   const {vertices,indices}=kind?flexGeometry(state):geometry(state.t)
   // flexGeometry reuses its vertex buffer across envelopes. Keep only the
   // positions for each uploaded mesh so exports can measure the exact pose.
   const length=vertices.length/11*3
   if(buffer.xyz?.length!==length)buffer.xyz=new Float32Array(length)
   for(let i=0,j=0;i<vertices.length;i+=11,j+=3){
     buffer.xyz[j]=vertices[i];buffer.xyz[j+1]=vertices[i+1];buffer.xyz[j+2]=vertices[i+2]
   }
   buffer.key=key;buffer.indexCount=indices.length
   gl.bindVertexArray(mesh)
   gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW)
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW)
   let off=0
   ;[3,3,2,3].forEach((size,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,off);off+=size*4})
   gl.bindVertexArray(null)
   return buffer
 }
 function release(){
   for(const p of prints)if(p)gl.deleteTexture(p)
   for(const entry of models)if(entry){
      gl.deleteBuffer(entry.vb);gl.deleteBuffer(entry.ib);gl.deleteVertexArray(entry.mesh)
   }
   prints.length=0;models.length=0;fieldKey=''
 }
 function texture(unit,wrap){
   gl.activeTexture(gl.TEXTURE0+unit)
   const map=gl.createTexture()
   gl.bindTexture(gl.TEXTURE_2D,map)
   for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,wrap)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
   if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))
   return map
 }
 texture(1,gl.REPEAT)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1024,1024,0,gl.RGBA,gl.UNSIGNED_BYTE,paperTexture())
 gl.generateMipmap(gl.TEXTURE_2D)
 // Coverage, independent of the colour plate, with its own mip chain.
 const spot=texture(3,gl.CLAMP_TO_EDGE)
 gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,1,1,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(1))
 function uploadPlate(img){
   gl.activeTexture(gl.TEXTURE3)
   gl.bindTexture(gl.TEXTURE_2D,spot)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,gl.RED,gl.UNSIGNED_BYTE,img)
   gl.generateMipmap(gl.TEXTURE_2D)
 }
 function upload(img,slot=0){
   edition++
   gl.activeTexture(gl.TEXTURE0)
   prints[slot]??=texture(0,gl.CLAMP_TO_EDGE)
   gl.bindTexture(gl.TEXTURE_2D,prints[slot])
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
   gl.generateMipmap(gl.TEXTURE_2D)
 }
 function projection(w,h,state,thumb=false,jx=0,jy=0){
   const {yaw,elev,zoom,panX,panY,t}=state
   const kind=state.mode==='bag'?1:state.mode==='mail'?2:0
   const shape=measure(state),{w:mw,h:mh,k,lip}=shape
   const mid=kind?k*mh/2:93
   const key=kind?[kind,mh,state.fill,state.bubble,state.folds,state.label,!!state.classic,state.wave].join('-'):t
   const placement=state.placement
   const channel=placement?.slot??0
   const buffer=model(channel,key,state,kind)
   const a=yaw*Math.PI/180,b=elev*Math.PI/180,c=Math.cos(a),s=Math.sin(a),C=Math.cos(b),S=Math.sin(b)
   const mat=[c,-S*s,s*C,0,C,S,-s,-S*c,c*C]
   if(placement?.roll){
     const roll=placement.roll*Math.PI/180,cc=Math.cos(roll),ss=Math.sin(roll)
     for(let i=0;i<9;i+=3){
       const x=mat[i],y=mat[i+1]
       mat[i]=x*cc+y*ss;mat[i+1]=y*cc-x*ss
     }
   }
   const dist=1370
   const eye=[dist*s*C,mid+dist*S,dist*c*C]
   // Extend the studio behind the floating inspector without moving the
   // centre of the composition or adding the extra space to the export.
   const fw=state.frameWidth??w,ratio=fw/h
   const size=kind?Math.min(fw*(thumb?.88:ratio<1?.85:.78)/((mw+lip*2)*k),h*(thumb?.83:ratio<.87?.61:.65)/(mh*k)):thumb?Math.min(fw*.90/539,h*.86/447):Math.min(fw*(ratio<1?.855:.774)/539,h*.652/447)
   const focal=(placement?placement.height/(k*mh):size*zoom)*dist
   const offset=[(panX*2*fw+fw-w+2*jx)/w,(thumb?.06:kind===2?0.:kind?.088:.147)+panY*2+2*jy/h]
   if(placement){
     offset[0]=2*(placement.x+jx)/w-1
     offset[1]=1-2*(placement.y+jy)/h
   }
   if(state.detail){
     const [x,y,z]=kind===1?[-4,mid-k*(state.sketch?96:62),0]:kind===2?[24,-11,shape.depth*k]:[-174,86,69]
     const depth=dist-(s*C*x+S*y+c*C*z)
     offset[0]-=state.detail*(c*x-s*z)*2*focal/(w*depth)
     offset[1]-=state.detail*(-S*s*x+C*y-S*c*z)*2*focal/(h*depth)
   }
   return {buffer,key,kind,shape,mat,eye,dist,mid,focal,offset,c,s,C,S}
 }
 // Measure the silhouette before clipping, without shadows or the backdrop.
 // A single translation per export preserves gaps, rotations and lens jitter.
 function centerExport(w,h,shots){
   let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
   for(const shot of shots){
     const {buffer:{xyz},mat:m,dist,mid,focal,offset}=projection(w,h,shot)
     const dx=offset[0]*w/2,dy=offset[1]*h/2
     for(let i=0;i<xyz.length;i+=3){
       const x=xyz[i],y=xyz[i+1]-mid,z=xyz[i+2]
       const k=focal/(dist-m[2]*x-m[5]*y-m[8]*z)
       const u=(m[0]*x+m[3]*y+m[6]*z)*k+dx
       const v=(m[1]*x+m[4]*y+m[7]*z)*k+dy
       left=Math.min(left,u);right=Math.max(right,u)
       bottom=Math.min(bottom,v);top=Math.max(top,v)
     }
   }
   const shift=[-(left+right)/w,-(bottom+top)/h]
   for(const shot of shots)shot.exportShift=shift
 }
 function render(w,h,state,thumb=false,jx=0,jy=0,quality=0,lensIndex=0,lensCount=1){
   const {yaw,elev,t,rough,light,exposure,bg,placement,exportShift}=state
   if(thumb)quality=0
   const {buffer:{mesh,indexCount},key,kind,shape,mat,eye,dist,mid,focal,offset,c,s,C,S}=projection(w,h,state,thumb,jx,jy)
   const {w:mw,h:mh,k,lip,zip,depth}=shape
   if(exportShift){offset[0]+=exportShift[0];offset[1]+=exportShift[1]}
   gl.activeTexture(gl.TEXTURE0)
   gl.bindTexture(gl.TEXTURE_2D,prints[placement?.slot??0])
   const surface=kind?(state.classic?plastic:gloss):carton
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h)
   // Off-axis thin lens. Aim each sub-aperture through the same focal plane
   // along the exposed cut so the defocus grows continuously with distance.
   let ax=0,ay=0
   if(state.detail&&lensCount>1){
     const theta=lensIndex*2.39996323
     const radius=5.8*Math.sqrt((lensIndex+.5)/lensCount)*state.detail
     ax=radius*Math.cos(theta);ay=radius*Math.sin(theta)
     const focus=dist-(kind===1?S*(mid-k*62):kind===2?24*s*C-11*S+depth*k*c*C:-202*s*C+89*S+76*c*C)
     offset[0]+=2*focal*ax/(w*focus)
     offset[1]+=2*focal*ay/(h*focus)
     eye[0]+=c*ax-S*s*ay;eye[1]+=C*ay;eye[2]+=-s*ax-S*c*ay
   }
   function set({pr,u}){
     gl.useProgram(pr)
     gl.uniformMatrix3fv(u.toEye,false,mat)
     gl.uniform3fv(u.eye,eye)
     gl.uniform2f(u.scale,2*focal/w,2*focal/h)
     gl.uniform2fv(u.offset,offset)
     gl.uniform1f(u.softness,light)
     if(u.kind)gl.uniform1i(u.kind,kind)
     if(u.hull)gl.uniform4f(u.hull,(mw/2+lip)*k,mid,depth*k,zip*k)
     if(u.midHeight)gl.uniform1f(u.midHeight,mid)
     if(u.stockSize)gl.uniform4f(u.stockSize,mw,mh,zip,state.bubble)
     if(u.hasLabel)gl.uniform1i(u.hasLabel,state.label?1:0)
     if(u.printRelief)gl.uniform1i(u.printRelief,kind===2&&state.printRelief?1:0)
     if(kind===2&&u.filmFront){
       const [face,back]=state.mailFinish
       gl.uniform4fv(u.filmFront,face.color);gl.uniform4fv(u.filmBack,back.color)
       gl.uniform4fv(u.labelFront,face.patch);gl.uniform4fv(u.labelBack,back.patch)
     }
     if(u.filmWaves)gl.uniform1f(u.filmWaves,state.wave??1)
     if(u.wrinkles)gl.uniform1f(u.wrinkles,state.folds)
     if(u.board)gl.uniform1f(u.board,t)
     if(u.spotMap)gl.uniform1i(u.spotMap,3)
     if(u.silverPrint)gl.uniform1i(u.silverPrint,!kind&&state.silver?1:0)
     if(u.silverGloss)gl.uniform1f(u.silverGloss,state.silverGloss*.01)
     if(u.azimuth)gl.uniform1f(u.azimuth,(state.direction||0)*Math.PI/180)
     if(u.reliefScale)gl.uniform1f(u.reliefScale,state.grain??1)
     if(u.quality)gl.uniform1i(u.quality,quality)
     if(u.irradiance)gl.uniform1i(u.irradiance,2)
     if(u.backdrop)gl.uniform3fv(u.backdrop,bg.map(v=>v/255))
     gl.uniform1f(u.brightness,Math.pow(2,exposure))
   }
   gl.disable(gl.DEPTH_TEST)
   gl.bindVertexArray(null)
   if(placement){
     if(placement.first){
       gl.clearColor(bg[0]/255,bg[1]/255,bg[2]/255,1)
       gl.clear(gl.COLOR_BUFFER_BIT)
     }
     gl.clear(gl.DEPTH_BUFFER_BIT)
   }else{
     const sizePx=kind?(quality===2?1024:quality?640:thumb?128:256):quality===2?1536:quality?896:thumb?160:312
     const id=[edition,yaw,elev<0,light,state.direction,key,sizePx,!kind&&state.silver].join('/')
     if(id!==fieldKey){
       gl.activeTexture(gl.TEXTURE2)
       if(fieldWidth!==sizePx){
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,sizePx,sizePx,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
          fieldWidth=sizePx
       }
       gl.bindFramebuffer(gl.FRAMEBUFFER,cache)
       gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,field,0)
       gl.viewport(0,0,sizePx,sizePx)
       set(tracer)
       gl.uniform1i(tracer.u.printMap,0)
       gl.uniform1f(tracer.u.resolution,sizePx)
       gl.uniform1i(tracer.u.sampleCount,quality===2?256:quality?128:thumb?64:16)
       gl.drawArrays(gl.TRIANGLES,0,3)
       gl.bindFramebuffer(gl.FRAMEBUFFER,null)
       gl.viewport(0,0,w,h)
       fieldKey=id
     }
     gl.clear(gl.DEPTH_BUFFER_BIT)
     set(floor)
     gl.uniform2f(floor.u.screen,w,h)
     gl.uniform3fv(floor.u.backdrop,bg.map(v=>v/255))
     gl.drawArrays(gl.TRIANGLES,0,3)
   }
   gl.enable(gl.DEPTH_TEST)
   gl.bindVertexArray(mesh)
   set(surface)
   gl.uniform1i(surface.u.printMap,0)
   gl.uniform1i(surface.u.paper,1)
   gl.uniform2f(surface.u.aperture,ax,ay)
   gl.uniform1f(surface.u.distanceToCenter,dist)
   gl.uniform1f(surface.u.roughness,rough)
   gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_INT,0)
   return canvas
 }
 return {upload,uploadPlate,render,centerExport,release,maxWidth:Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),8192)}
}
