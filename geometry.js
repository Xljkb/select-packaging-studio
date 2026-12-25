// Geometry in mm. Each vertex holds position, normal, net coordinates, occlusion, edge wear, exposed board.
const {sin,cos,hypot,PI,abs,pow,min,max}=Math
export const panels=[
  {x:30,w:416,nx:0,nz:1,span:207.5,d:170,id:'A'},
  {x:446,w:343,nx:1,nz:0,span:170,d:207.5,id:'B'},
  {x:789,w:418,nx:0,nz:-1,span:207.5,d:170,id:'C'},
  {x:1207,w:341,nx:-1,nz:0,span:170,d:207.5,id:'D'}
]
const bottom=[
 [[30,360],[82.52,556],[197,556],[212,552],[238,537],[238,531],[275,531],[300,556],[443,556],[443,380],[435.39,370.61],[444,360]],
 [[448,360],[508.5,524.92],[514,531.5],[611,531.5],[618.19,528.57],[787,360]],
 [[791,360],[844.09,556],[957,556],[972,552],[998,537],[998,531],[1036,531],[1061,556],[1204,556],[1204,380],[1196.39,370.61],[1205,360]],
 [[1209,360],[1269.5,524.92],[1275,531.5],[1372,531.5],[1379.43,528.57],[1548,360]]
]
function triangulate(path,vertex,tri){
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  let pts=path.slice()
  while(pts.length>2){
    let idx=pts.findIndex((b,i)=>{
      const a=pts[(i+pts.length-1)%pts.length],c=pts[(i+1)%pts.length]
      if(turn(a,b,c)>=0)return false
      if(pts.some(v=>v!==a&&v!==b&&v!==c&&turn(a,b,v)<0&&turn(b,c,v)<0&&turn(c,a,v)<0))return false
      tri(vertex(a),vertex(b),vertex(c));return true
    })
    if(idx<0)break
    pts.splice(idx,1)
  }
}
export function geometry(t){
 const v=[],idx=[]
 const pt=(...a)=>{v.push(...a);return v.length/11-1}
 const tri=(a,b,c)=>idx.push(a,b,c)
 const quad=(a,b,c,d)=>idx.push(a,b,c,a,c,d)
 function grid(xs,ys,fn){
   let last
   for(const y of ys){
     const row=xs.map(x=>fn(x,y))
     if(last)for(let j=1;j<row.length;j++)quad(last[j-1],last[j],row[j],row[j-1])
     last=row
   }
 }
 const seq=(n,a=0,b=1)=>Array.from({length:n+1},(_,i)=>a+(b-a)*i/n)
 const R=1.31+t*.91,r=t*.94+.86,H=186,rad=seq(12,0,PI/2)
 panels.forEach(({x,w,nx,nz,span,d,id},i)=>{
   const long=!nx,W=span-R,Y=H-(long?0:t+.25),high=Y-r
   const local=(u,h,z,nu,ny,n,tx,ty,ao=1,wear=0,cut=0)=>pt(nz*u+nx*z,h,-nx*u+nz*z,nz*nu+nx*n,ny,-nx*nu+nz*n,tx,ty,ao,wear,cut)
   const xs=[-W,-W+.18,-W+.62,-W+1.32,-W+2.6,-W+4.4,...seq(112,-W+7.5,W-7.5),W-4.4,W-2.6,W-1.32,W-.62,W-.18,W]
   const ys=[r,r+.7,r+1.5,r+2.4,r+4,r+6,...seq(32,9,high-9),high-6,high-4,high-2.65,high-1.8,high-1.1,high-.57,high]
   const mapU=u=>x+w/2+u*(w/2-2.85)/W
   const mapV=h=>357-(h-r)/(high-r)*183
   function wall(u,h){
      const m=(h-r)/(high-r),a=u/W,p=1-a*a
      const bow=(i%2?.7:1.15)*p*4*m*(1-m)
      const dent=Math.exp(-pow((W-abs(u)-2.5)/1.8,2))
      const compression=.145*dent*(.75+.25*sin(h*.162+i))
      const ripple=(.038*sin(u*.139+h*.031)+.062*cos(u*.078-h*.027)+.03*sin(u*.33))*p*sin(m*PI)
      const vSlope=.083*dent*(W-abs(u)-2.5)*Math.sign(u)
      const crease=.14*Math.exp(-pow((high-h-1.8)/1.2,2))*min(1,(W-abs(u))/3)*min(1,(high-h)/.43)
      const glue=id==='D'?.24*Math.exp(-pow((u-W+26)/9,2))*min(1,(high-h)/8,(h-r)/8):0
      return local(u,h,d+bow-crease+glue-compression+ripple,.009*a+vSlope-.006*cos(u*.139+h*.031)*p,.032*(m-.5)*p+crease*1.35*(1.8-high+h),1,mapU(u),mapV(h),.82+.18*min(1,h/16),.14*pow(abs(a),45))
   }
   grid(xs,ys,wall)
   // Vertical score from this wall to the next, unwrapping across the corner.
   const arcs=id==='D'?[rad.slice(0,7),rad.slice(6)]:[rad]
   arcs.forEach((arc,index)=>grid(arc,ys,(a,h)=>{
     let U=x+w-2.85+a/(PI/2)*5.7
     if(index===1)U=30+U-1548
     const y=h+(long?-1:1)*(t+.25)*pow(sin(a),2)*((h-r)/(high-r))
     const pinch=.10*sin(a*2)*sin(y*.17+i)
     return local(W+(R-pinch)*sin(a),y,d-R+(R-pinch)*cos(a),sin(a),.017*cos(y*.17),cos(a),U,mapV(h),.98,.19+.42*sin(2*a))
   }))
   // Top and base bends, with a lightly compressed outer liner.
   for(const top of [true,false]){
     grid(xs,rad,(u,a)=>{
       const f=sin(a),s=cos(a),crush=pow(sin(2*a),2)*(.09+.07*sin(u*.18+i)+.025*cos(u*.416)),h=top?high+(r-crush)*f:r-(r-crush)*f
       return local(u,h,d-r+(r-crush)*s,.007*cos(u*.52)*sin(2*a),top?f:-f,s,mapU(u),top?174-a*6/PI:357+a*6/PI,top?1:.8,.24+.34*sin(2*a))
     })
   }
   // Loft the scored shoulders across the step between inside and outside flaps.
   for(const upper of [true,false])arcs.forEach((arc,index)=>{
     grid(arc,rad,(a,b)=>{
       const U=x+w-2.85+a/(PI/2)*5.7-(index===1?1518:0)
       const h=upper?high+(long?-1:1)*(t+.25)*sin(a)**2:r
       const bend=r-(.09+.07*sin(W*.18+i)+.025*cos(W*.416))*sin(2*b)**2
       const radius=R-r+bend*cos(b)-.10*sin(a*2)*sin(h*.17+i)*cos(b)
       const y=h+(upper?1:-1)*bend*sin(b)-.28*sin(2*a)*sin(b)
       return local(W+radius*sin(a),y,d-R+radius*cos(a),sin(a)*cos(b),(upper?1:-1)*sin(b),cos(a)*cos(b),U,upper?174+.4*sin(b):357,.95,.56)
     })
     grid(arc,[0,1],(a,k)=>local(W+(R-r)*sin(a)*k,upper?high+r-.28*sin(2*a)+(long?-1:1)*(t+.25)*sin(a)**2:0,d-R+(R-r)*cos(a)*k,0,upper?1:-1,0,x+w-1,174,.76,.36,1))
   })
   // Long exterior flaps, two shorter inner flaps. u follows the PDF at all times.
   const end=long?1.03+.19*t:d-171,depth=d-r-end
   const flap=(u,k)=>{
      const a=u/W,ac=abs(a),D=(1-k)*depth
      const s=(1-a*a),T=sin(k*PI/2),def=(id==='A'?1.68:.46)*T
      const lip=long?Math.exp(-D*1.38):0,side=long?Math.exp(-(W-abs(u))*1.74):0
      const curl=pow(ac,9)*k,warp=.44*sin(a*5+i)*k*k
      const wave=(.068*sin(u*.172+i)+.038*sin(u*.583+i)+.076*sin(10*k+a*2))*k
      const lift=long?(s*def+warp+.48*curl-.71*sin(k*PI)*s-.29*lip-.25*side*k+wave-.46*side*sin(9*k)*k):-.24*k
      const U=u-(.32*k+1.33*max(0,1-D/3.3)+.14*sin(15*k+i)*k+.09*sin(46*k)*k)*a
      const jitter=long?(.41*sin(u*.016+i)*k+.19*sin(u*.042)*k+.067*sin(u*.244)*k+.069*cos(u*.728)*k):0
      return [U,Y+lift,d-r-depth*k+jitter,-(-2*a*def+2.2*cos(a*5+i)*k*k)/W+.26*side*a*k-.013*cos(u*.172+i)*k,1,.012*sin(4*k+i)*s-.30*lip+.006*cos(10*k+a*2),
        (x+(i===3?w/2+1.5:w/2)+a*(w/2-(i===3?1.52:3.03))),171*(1-k),
        (long?.96+.04*min(1,D/3):.62),.44*pow(ac,80)+.28*max(0,1-D/1.5),0]
   }
   const ks=[0,.004,.009,.017,.024,...seq(48,.035,.965),.979,.988,.993,.996,.9988,1]
   grid(xs,ks,(u,k)=>local(...flap(u,k)))
   for(const sign of [-1,1]){
     grid(ks,[0,.08,.17,.48,.83,.94,1],(k,b)=>{
       const [u,h,z,,,,U,V]=flap(sign*W,k)
       return local(u-sign*(.065*sin(b*PI)+.14*pow(b,6)),h-t*b,z,sign,(.5-b)*.58,0,U,V,.85-.42*b,.55,3+b)
     })
   }
   grid(xs,[0,.09,.19,.53,.85,.94,1],(u,b)=>{
      const [a,h,z,,,,U,V]=flap(u,1)
      return local(a,h-b*t,z+.09*sin(b*PI),0,(.5-b)*.50,-1,U,V,1-.6*b,.42,3+b)
   })
   // Dark core under the joint. The inner flaps remain separate, with printed UVs.
   grid([-W,W],[d-r,0],(u,z)=>local(u,Y-t-(long?2.45:.32),z,0,1,0,mapU(u),172,.18,0,2))
   // Lock bottom: tuck the diagonally scored portion inside the adjacent flap.
   const floorH=long?0:t+.08
   function lower([u,v],dy=0){
     const xx=(u-x-w/2)*2*span/w,zz=d-r-(v-360)
     const diag=long?max(0,u+v-(i===0?806:1567)):0
     const y=floorH+dy+(diag>0?min(1,diag/18)*(t+.1):0)+(long?.12*(v-360)/196:0)
     return local(xx,y,zz,0,-1,0,u,v,1,0,dy?1:0)
   }
   let shape=bottom[i]
   if(long){
     const l=6, a=shape.slice(0,l+1),b=shape.slice(l,-1)
     a.push(shape.at(-2),shape.at(-1))
     triangulate(a,lower,tri);triangulate(b,lower,tri)
   }else triangulate(shape,lower,tri)
   for(let j=1;j<shape.length;j++){
     let a=shape[j-1],b=shape[j]
     quad(lower(a),lower(b),lower(b,t),lower(a,t))
   }
   grid([-W,W],[0,d-r],(u,z)=>local(u,t*2+.32,z,0,-1,0,mapU(u),362,.4,.25,2))
 })
 return {vertices:new Float32Array(v),indices:new Uint32Array(idx)}
}
