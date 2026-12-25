// Coordinates are print millimetres, measured down from the top left.
// A uniform conversion to the studio scale keeps lighting and cameras comparable.
export function measure(s){
 const mail=s.mode==='mail',w=mail?153:700,h=mail?223:s.sketch?620:590
 const k=mail?1.63:.59,lip=mail?5.7:0,zip=mail?0:s.sketch?125:94.074
 const depth=mail?4.3+12*s.fill:8+83*s.fill
 return {mail,w,h,k,zip,lip,depth}
}
export const flexViews={bag:[[-20,7],[0,0],[180,0],[68,9],[-12,8]],mail:[[-5,4],[0,0],[180,0],[66,8],[18,10]]}
// Cache one active sheet as a set of linear deformation modes. Only a
// weighted sum and the normals need to change while a slider is dragged.
let sheetCache=null
export function flexGeometry(s){
 const {w,h,k,zip,lip,depth,mail}=measure(s)
 const {sin,cos,min,max,sqrt,exp,abs,hypot}=Math
 const cacheId=h+':'+(mail&&!!s.label)
 if(!s.classic&&sheetCache?.id===cacheId)return sheetCache.deform(s,depth)
 const smooth=t=>(t=min(1,max(0,t)),t*t*(3-2*t))
 const bell=x=>exp(-x*x)
 const darts=mail||s.classic?[]:[
    [3,zip+7,.82,.59,152,5.5],[3,zip+8,.51,.86,117,3.8],[36,zip+9,-.08,1,69,2.1],[167,zip+6,-.41,1,94,2.4],
    [621,zip+6,.76,1,112,3.7],[693,zip+6,-.62,.72,157,6.1],[694,zip+26,-.33,1,137,3.9],
    [692,h-12,-.83,-.59,215,5.2],[674,h-9,-.31,-.82,112,3.3],[694,h-35,-1,-.28,115,3.2],
    [7,h-8,.69,-1,205,5.1],[12,h-7,1,-.47,179,3.5],[5,h-33,.8,-1,136,2.5],
    [6,zip+300,1,-.14,108,3.8],[694,zip+175,-1,.37,125,3.3],[435,h-7,-.3,-1,76,2.5]
 ].map(([x,y,a,b,l,m])=>[x,y,a/hypot(a,b),b/hypot(a,b),l,m])
 const wrinkle=s.folds
 function axis(start,end,step,points){
   const a=[start,end,...points]
   // Keep the exact endpoint once, including when a floating-point step
   // lands within a few microns of it (the 620 mm panel at 1.55 mm).
   for(let p=start+step;p<end-.005;p+=step)a.push(p)
   return a.sort((a,b)=>a-b).filter((x,i,r)=>!i||x-r[i-1]>.005||x===end)
 }
 const mirror=(length,arr)=>arr.concat(arr.map(n=>length-n))
 const X=axis(-lip,w+lip,mail?.52:s.classic?2.55:1.55,mail?mirror(w,[-5.5,-5.2,-4.8,-1.2,-.8,-.4,0,.4,.8,1.3]):mirror(w,[.35,1,1.6,2.1,2.5,3.2,3.9,4.7,5.3,6,6.6,7.4,8.2]))
 const Y=axis(0,h,mail?.52:s.classic?2.55:1.55,mail?mirror(h,[.2,.45,.8,1.2,1.8,2.4,3.1]):mirror(h,[.5,1.1,1.8,2.8,3.8,4.6,5.3,5.8,6.5,7.5]).concat(Array.from({length:53},(_,i)=>zip+(i-26)*.34)))
 const cols=X.length,rows=Y.length,total=rows*cols
 const vertices=new Float32Array(2*total*11),indices=new Uint32Array(12*((cols-1)*(rows-1)+(cols-1)+(rows-1)))
 const coeff=s.classic?null:new Float32Array(2*total*13)
 let index=0
 function quad(a,b,c,d){
   indices[index++]=a;indices[index++]=b;indices[index++]=d
   indices[index++]=b;indices[index++]=c;indices[index++]=d
 }
 // Irregular diagonal pinches start at the welds, with individual falloffs.
 const creases=[[.038,.02,.58,1,.21,1],[.22,.018,-.53,1,.16,.53],[.76,.006,.75,1,.21,.76],[.968,.036,-.32,1,.42,.76],[.978,.31,-1,.38,.35,.76],[.97,.91,-.76,-1,.35,1],[.78,1,-.38,-1,.17,.73],[.55,.996,.67,-1,.13,.61],[.085,.99,1,-.91,.46,1.11],[.02,.92,.28,-1,.26,.81],[0,.54,1,-.23,.29,.45],[.012,.73,1,-.68,.17,.65]].map(([x,y,a,b,l,m])=>{
    let n=hypot(a,b)
    return [x*w,zip+y*(h-zip),a/n,b/n,l*w,m]
 })
 for(let face=0;face<2;face++){
   const sign=1-2*face
   for(let j=0;j<rows;j++){
     const y=Y[j],v=y/h,z=y-zip,dy=min(y,h-y)
     for(let i=0;i<cols;i++){
       const x=X[i],u=x/w,dx=min(x,w-x)
       const t=(face*total+j*cols+i)*11
       const edge=smooth((dx+lip)*6/w)*smooth(dy*6/h)
       const a=x*700/w,b=y*590/h
       const waves=sin(a*.017+b*.012)+.67*sin(a*.006-b*.019)+.4*cos(.036*a+.016*b+sin(.019*b))
       const stretch=sin(.064*a+.035*b+2*sin(.016*b))+cos(.048*a-.024*b+1.3*sin(.012*a))
       const micro=sin(.141*a+.055*b+1.4*cos(.045*b))*sin(.035*a-.014*b)+.43*sin(.13*a-.153*b+2*cos(.047*a+.017*b))
       let fold=0
       for(let m=0;m<creases.length;m++){
         const [cx,cy,l,r,len,amp]=creases[m]
         const xx=x-cx,yy=y-cy
         const along=(xx*l+yy*r)/len
         if(along<-.095||along>1.17)continue
         const transverse=(xx*r-yy*l)/(w*(.0068+.018*max(along,0)))+.64*sin(along*6.4+m+face*.62)
         if(abs(transverse)>4)continue
         fold+=amp*(bell(transverse)-.59*bell((transverse-1.42)*.94))*smooth((along+.095)*6)*(1-smooth(along*.89))
       }
       let mid=(mail?.24:1)*(waves*2.35+stretch*.53+micro*.16)*(w/700)*wrinkle
       let thick,surface=0
       let shift=0,rise=0
       let sway=0,amplitude=0,compression=0,tensionX=0,tensionY=0,staticY=0,bulk=0
       if(coeff)mid=(mail?.24:1)*(waves*2.35+stretch*.53+micro*.16)*(w/700)
       if(!s.classic&&mail){
         const centre=sin(Math.PI*u),frame=smooth((dx+1.6)/8)
         const d=h-y
         // Under tension, most of the sheet lies on a slightly twisted plane.
         // Long bends carry the reflections across many staggered impressions.
         const side=1-exp(-max(0,dx)/6.7),ends=1-exp(-max(0,dy-1.6)/10.5)
         const cushion=sqrt(side*ends)
         const m=u-.5,n=v-.5
         const bow=1.42*sin(4.5*u-2.7*v)+.84*sin(6.7*v-4.9*u)+.62*cos(9.7*v+3.1*u)
         const sweep=.44*sin(9.6*u-3.1*v+.94*sin(3.55*v))+.26*sin(9.1*v+3.1*u)+
            .29*cos(13.4*u+2.35*v+.65*sin(7.46*v))
         const shoulder=.96*bell((u-.73-.22*n)/.24)*bell((v-.52+.21*m)/.47)
         const tension=.13*sin(13.7*v-5.8*u+.67*sin(7.7*u))+.079*sin(19.2*u+8.9*v)
         sway=bow+.66*sweep+1.48*m*n
         thick=.34+.61*smooth((dx+1.5)/2.1)
         bulk=cushion*(.79+.237*centre*sin(v*3.14))
         amplitude=cushion*(.77*sweep+shoulder+tension)
         compression=cushion*(.58*fold+.065*waves+.012*stretch)
         // A real rolled bottom edge spans the sealed width. The centre of
         // the roll is higher than its ends, so the lower glint bows upwards.
         const hem=2.55+15.05*centre+1.0*cos(8.7*u)
         const lipCurve=(d-hem)/(5.31+7.86*centre)
         const seam=y-(20.65+.37*sin(.067*x)-.23*cos(.094*x))
         const tuck=y-(5.1+1.71*centre+.36*sin(.076*x))
         const crumple=.093*waves+.094*stretch+.076*micro
         const kink=exp(-dy/12.3)+.58*exp(-abs(dx)/5.8)
         thick+=frame*(1.81*bell(lipCurve)-.18*bell((d-hem-8.)/4.5)+.22*bell((d-3.9)/3.45)
            -.24*bell(seam/.67)+.13*bell((seam-1.46)/1.73)+.59*bell(tuck/4.22))
         compression+=frame*crumple*kink
         thick+=.148*bell((dx+1.15)/.41)+.078*bell((dx+5.25)/.29)+.136*bell((dy-1.37)/.5)
         mid+=kink*(.65*crumple+.048*sin(.83*x+.17*y)+.034*cos(.65*y-.33*x))
         if(face)thick+=.4*smooth((29-y)/.75)*smooth(dx/2)
         // The print, outer edge and die lattice follow the same deformation.
         shift=(1.16*sin(6.7*v+1.31*u)+.96*cos(9.4*v-5.1*u)+.4*sin(8.4*u+2.6*v))*sin(v*Math.PI)
         rise=(1.04*cos(5.1*u+4.4*v)+.83*sin(8.1*v-1.5*u))*sin(v*Math.PI)
         staticY=(d<y?1.27:-1.9)*centre*(1-smooth(dy/35))
         // Inward stamp with a flat floor and a polished rounded shoulder.
         const px=x+.107*sin(.18*y+.071*x)+.057*cos(.22*x-.17*y)
         const py=y+.095*cos(.174*x-.066*y)+.034*sin(.35*x+.144*y)
         const column=Math.round(px/7.12)
         const dist2=c=>{
           const fy=py/8.22-.5*(c&1)
           return (px-c*7.12)**2+((fy-Math.round(fy))*8.22)**2
         }
         const rad=sqrt(min(dist2(column),dist2(column+(px>column*7.12?1:-1))))/3.44
         const die=1-smooth((rad-.756)/.32)
         const pad=!face&&s.label?smooth((x-129)/2)*smooth((y-10)/2)*smooth((59-y)/2):0
         surface=-smooth(dx/3)*smooth((dy-1.6)/3)*(.515*die+.026*max(0,1-rad*rad))*(1-pad)
         thick+=pad*.11
       }else if(!s.classic){
         const d=h-y,wing=smooth((dx-4)/8),base=smooth((dy-3)/12)
         const broad=1-exp(-max(0,dx-5.9)/42),bottom=1-exp(-max(0,d-5.7)/32)
         const top=1-exp(-max(0,z-6.15)/38)
         const cover=sqrt(broad*top*bottom)
         const shoulder=smooth((z+11)/40)
         const vBody=max(0,z)/(h-zip),yd=(vBody-.5)
         // Separate skins and a relaxed central volume beneath a stiff closure.
         bulk=cover*(.862+.124*sin(Math.PI*u)*sin(3.14*vBody)+.025*yd)
         const crown=6.4*sin(4.8*u-1.9*v)+3.35*cos(5.7*v+1.8*u)+1.4*sin(10.3*u+5.44*v)
         const stress=1.29*cos(9.3*v-5.4*u+1.17*sin(4.8*u))+
            1.73*sin(8.6*u+2.63*v+.79*cos(7.3*v))+1.11*sin(12.7*u-6.2*v+1.5*sin(6.1*v))
         const edgeBand=exp(-dx/65)+exp(-d/47)+.84*exp(-abs(z)/47)
         const flow=sin(.028*x-.011*y+.87*cos(.018*y))+.43*sin(.011*x+.027*y+1.04*sin(.021*x))
         const border=.68*stretch+.28*micro+.13*cos(.24*x+.117*y+sin(.07*x))
         sway=.67*crown+.78*stress+.68*flow+.123*stretch+.019*micro
         mid=edgeBand*(.31*border+.29*waves)
         // Two zip rails, carrier tape and fine welded margins.
         const train=z+.49*sin(x*.016)+.22*cos(x*.029)
         const ridge=1.52*bell((train-2.07)/.92)+1.19*bell((train+2.01)/.86)
           +.54*bell(train/4.67)+.33*bell((abs(train)-5.9)/.54)
         thick=.158+wing*base*(.41+ridge+.14*bell((abs(train)-7.56)/.44)+.57*bell((train+35)/27))
         thick+=.15*bell((dx-4.52)/.56)+.19*bell((dy-4.95)/.64)
         const strain=bell((x-(s.sketch?350:343.658))/86)*bell((y-(s.sketch?75:42.5))/28)
         mid+=strain*(.74*cos(.051*x-.095*y)+.17*stretch)
         // Radial pinches have a rounded high side and a narrower valley.
         let pinches=0
         if(edgeBand>.027)for(const [ex,ey,l,r,len,amp] of darts){
            const xx=x-ex,yy=y-ey,A=(xx*l+yy*r)/len
            if(A<-.08||A>1.17)continue
            const width=2.42+3.25*A+.025*len*A
            const kline=(xx*r-yy*l+len*(.092*A*A-.07*A)+.67*sin(A*7.2+ey*.14+face))/width
            if(abs(kline)>5)continue
            const weight=smooth((A+.08)*7)*(1-smooth(A*.94))
            pinches+=weight*amp*(.86*bell((kline+.13)*1.23)-.65*bell((kline-1.44)*.81)+.18*bell((kline+2.42)*.74))
         }
         const corner=smooth((dx-5)/10)*smooth((d-5)/10)*shoulder
         amplitude=cover*(stress+1.03*flow+.39*waves)
         compression=cover*(3.92*fold+edgeBand*(.52*stretch+.121*micro)+.138*stretch+.031*micro)+
             corner*pinches*(1-.79*bell((x-614)/92)*bell((d-30)/56))
         shift=(1.8*sin(7.9*v+2.5*u)-.8*cos(9.7*v-4.1*u))
         tensionX=(1-edge)*(.52*waves+.23*stretch)
         rise=((1.5*sin(6.1*u+.42)+2.7*cos(4.9*u+3.1*v))*smooth(d/110)+
           2.8*sin(Math.PI*u)*smooth((15-y)/20))
         tensionY=.51*border*(1-edge)
       }else if(mail){
         const side=1-exp(-max(0,dx)/6.98),ends=1-exp(-max(0,dy-1.2)/10)
         thick=.38+.61*smooth((dx+1.7)/2.3)+sqrt(side*ends)*(depth*(.8+.255*sin(u*3.14)*sin(v*3.14))+
            wrinkle*(.64*fold+.16*waves+.046*stretch+.016*micro))
         thick+=.18*bell((dx+1.12)/.46)+.11*bell((dx+5.25)/.29)+.15*bell((dy-1.28)/.56)
         mid+=1.1*sin(4*u-2*v)+.53*sin(7*v-4*u)+.48*sin(9*v+2*u)+.23*cos(14*v+4*u)
         // The outside skin is continuous. Each broad flat pocket is PRESSED
         // into this skin. The interstitial web lies above the pocket floor.
         // Odd columns sit half a pitch lower, as on the reference mailer.
         const px=x+.055*sin(.28*y+.051*x),py=y+.047*cos(.17*x-.1*y)
         const column=Math.round(px/7.12)
         const dist2=c=>{
           const fy=py/8.22-.5*(c&1)
           return (px-c*7.12)**2+((fy-Math.round(fy))*8.22)**2
         }
         const d=sqrt(min(dist2(column),dist2(column+(px>column*7.12?1:-1))))/3.36
         const die=1-smooth((d-.78)/.28)
         const fade=smooth(dx/3)*smooth((dy-1.6)/3)
         const pad=!face&&s.label?smooth((x-129)/2)*smooth((y-10)/2)*smooth((59-y)/2):0
         surface=-s.bubble*fade*(.49*die+.037*max(0,1-d*d))*(1-pad)
         thick+=pad*.12
         const baseFold=h-y-10.5-3.1*sin(3.9*u)+.62*cos(6.7*u)
         const atEnd=exp(-dy/12.5)
         thick+=smooth(dx/9)*(.93*bell(baseFold/6.2)+wrinkle*.27*atEnd*(waves+.77*stretch+.49*micro))
         mid+=.36*wrinkle*(1-edge)*(.6*stretch+.29*micro+.13*sin(.96*x-.25*y))
         // A stiff, softly crowned sheet under tension with a crimp near the closure.
         const foldLine=y-20.7+.35*sin(.059*x)
         thick+=(-.22*bell(foldLine/.59)+.12*bell((foldLine-1.3)/1.44))*smooth(dx/4)
         if(face)thick+=.41*smooth((29-y)/.75)*smooth(dx/2)
       }else{
         const wing=smooth((dx-4)/8),base=smooth((dy-3)/12)
         const side=1-exp(-max(0,dx-5.6)/48),ends=(1-exp(-max(0,z-5)/48))*(1-exp(-max(0,h-y-5.6)/39))
         const pillow=sqrt(side*ends)
         const ridge=1.6*bell((z-2.46)/1.03)+1.4*bell((z+2.35)/.97)+.38*bell(z/4.83)+.39*bell((abs(z)-6)/.73)
         thick=.17+wing*base*(.68+ridge+.54*waves*.31+1.1*bell((z+33)/24))
         thick+=.23*bell((dx-4.3)/.79)+.27*bell((dy-4.7)/.81)
         thick+=pillow*(depth*(.91+.1*sin(u*3.14)*sin(v*3.14))+
           wrinkle*(6.65*fold+1.44*waves+.41*stretch+.13*micro))
         mid+=wrinkle*(3.25*sin(5*u-3*v)+1.8*cos(9*u+3*v)+
          (1-edge)*(.61*sin(.134*b+.068*a)+.17*sin(.229*a+.201*b)))
         mid-=4.6*v*(1-v)+1.8*(1-v)
       }
       const curl=(coeff?1:wrinkle)*(1-edge)*(.65*sin(.041*b+.021*a)+.31*cos(.071*b-.038*a)+.16*micro)
       const taper=sin(v*Math.PI)*sin(u*Math.PI)
       const extra=mail?(coeff?1:wrinkle)*(.09*stretch+.042*micro)*(1-edge):0
       const sx=shift+extra+(x-w*.5)*(1-(mail?.005:.024)*taper)+curl*w/700
       const lift=(s.classic?(mail?.59:2.7):(mail?.24:4.7))*(1-smooth(dx/(w*.138)))*(1-smooth(dy/(h*.09)))
       const sy=h-y+lift+rise+extra+(w/700)*(.94+curl+.74*sin(.018*a+.013*b)+1.3*cos(.011*b-.008*a)*sin(Math.PI*v))
       if(coeff){
         const q=t/11*13
         coeff[q]=sx-shift-extra-curl*w/700
         coeff[q+1]=sy-rise-extra-curl*w/700+staticY
         coeff[q+2]=shift;coeff[q+3]=rise
         coeff[q+4]=extra+curl*w/700+tensionX;coeff[q+5]=extra+curl*w/700+tensionY
         coeff[q+6]=mid;coeff[q+7]=sway
         coeff[q+8]=thick;coeff[q+9]=amplitude
         coeff[q+10]=compression;coeff[q+11]=bulk
         coeff[q+12]=surface*sign*k
       }else{
         vertices[t]=sx*k;vertices[t+1]=sy*k;vertices[t+2]=(mid+sign*max(.12,thick))*k
       }
       vertices[t+6]=x;vertices[t+7]=y;vertices[t+8]=sign;vertices[t+9]=surface*sign*k
       if(i&&j){const q=t/11;quad(q-cols-1,q-cols,q,q-1)}
     }
   }
 }
 function deform(params,depth){
   const fold=params.folds,wave=params.wave??1
   if(coeff)for(let q=0,t=0;t<vertices.length;q+=13,t+=11){
     vertices[t]=k*(coeff[q]+coeff[q+2]*wave+coeff[q+4]*fold)
     vertices[t+1]=k*(coeff[q+1]+coeff[q+3]*wave+coeff[q+5]*fold)
     const thick=coeff[q+8]+coeff[q+9]*wave+coeff[q+10]*fold+coeff[q+11]*depth
     vertices[t+2]=k*(coeff[q+6]*fold+coeff[q+7]*wave+vertices[t+8]*max(.12,thick))
     vertices[t+9]=coeff[q+12]*params.bubble
   }
   for(let face=0;face<2;face++){
     const sign=1-face*2
     for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
       const t=(face*total+j*cols+i)*11
       const a=i?t-11:t,b=i<cols-1?t+11:t,c=j?t-11*cols:t,d=j<rows-1?t+11*cols:t
       const ux=vertices[b]-vertices[a],uy=vertices[b+1]-vertices[a+1],uz=vertices[b+2]-vertices[a+2]
       const vx=vertices[c]-vertices[d],vy=vertices[c+1]-vertices[d+1],vz=vertices[c+2]-vertices[d+2]
       const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,inv=sign/sqrt(nx*nx+ny*ny+nz*nz)
       vertices[t+3]=nx*inv;vertices[t+4]=ny*inv;vertices[t+5]=nz*inv
       if(!mail&&coeff){
         // Estimate the sky occluded by the two banks of a compressed crease.
         let blocked=0
         for(let r=2;r<=18;r*=3){
           const x0=t-11*min(i,r),x1=t+11*min(cols-1-i,r)
           const y0=t-11*cols*min(j,r),y1=t+11*cols*min(rows-1-j,r)
           const xSlope=sign*(vertices[x1+2]+vertices[x0+2]-2*vertices[t+2])/max(1.,vertices[x1]-vertices[x0])
           const ySlope=sign*(vertices[y1+2]+vertices[y0+2]-2*vertices[t+2])/max(1.,vertices[y0+1]-vertices[y1+1])
           blocked+=max(0,xSlope)+max(0,ySlope)
         }
         vertices[t+10]=min(.8,blocked*.65)
       }
     }
   }
   for(let q=0;q<total*2;q++)vertices[11*q+2]+=vertices[11*q+9]
   return {vertices,indices}
 }
 for(let j=0;j<rows-1;j++)for(let i of [0,cols-1]){
   const q=j*cols+i;quad(q,q+cols,q+cols+total,q+total)
 }
 for(let i=0;i<cols-1;i++)for(let j of [0,rows-1]){
   const q=j*cols+i;quad(q,q+1,q+1+total,q+total)
 }
 if(coeff)sheetCache={id:cacheId,deform}
 return deform(s,depth)
}
