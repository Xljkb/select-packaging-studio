// A stamped LDPE pouch and the embossed, metalized bubble laminate.
// The surface reflects a studio of offset rectangular softboxes and flags.
export const filmBase=`
in vec3 pos,N,attrs;
in vec2 uv;
uniform vec4 stockSize;  // width, height, zip centre, relief
uniform float wrinkles;
uniform bool hasLabel,printRelief;
uniform float distanceToCenter;
uniform vec4 filmFront,filmBack,labelFront,labelBack;
// Register the print once against the physical face, independently of the
// camera. Keep the two pressed margins and rolled ends attached to the film.
vec2 printPoint(vec2 p,float f){
 vec2 size=stockSize.xy;
 vec2 center=vec2(pos.x,hull.y-pos.y)*(.5*size.y/hull.y);
 vec2 plate=.5*size+center*(distanceToCenter/(distanceToCenter-f*pos.z));
 return mix(p,plate,smoothstep(vec2(0.),vec2(9.,11.),min(p,size-p)));
}
vec2 plateUV(vec2 p,bool front){
 vec2 t=p/stockSize.xy;
 float x=clamp(front?t.x:1.-t.x,.0004,.9996);
 return vec2((front?0.:.5)+.5*x,t.y);
}
float printCoverage(vec2 q,bool front,float white,float side,out bool badge,out bool shadeInk){
 // The sticker and its filtered seam have their own fixed finish. Keep
 // the original shaded transition into the foil beyond the sticker edge.
 bool sticker=hasLabel&&front&&q.x>130.&&q.y>11.&&q.y<58.;
 badge=sticker&&q.x>=130.96&&side>=0.&&q.y>11.98&&q.y<57.02;
 shadeInk=printRelief||sticker;
 if(kind!=2||badge||(side<0.&&!sticker))return 0.;
 vec4 labelArea=front?labelFront:labelBack;
 vec2 xy=vec2(front?q.x:stockSize.x-q.x,q.y);
 vec2 inside=min(xy-labelArea.xy,labelArea.zw-xy);
 float d=min(inside.x,inside.y);
 // With relief off, keep the flat underprint of the original artwork.
 if(!shadeInk)return smoothstep(-.4,.4,d);
 // Follow fine white strokes directly in the high-resolution artwork.
 // Include all ink inside a solid panel, even if it matches the foil.
 if(!sticker&&d<-.35)return white;
 return mix(smoothstep(.35,1.05,d),smoothstep(-1.05,-.35,d),white);
}
float inkCoverage(float printed,vec3 ink,vec4 foil,float mark){
 // Opaque colours on top of the foil scatter light, including dark glyphs
 // surrounded by white ink. Full-colour images retain a soft glossy finish.
 float delta=length(ink-foil.rgb);
 float pigment=mix(.76,.97*smoothstep(.04,.31,delta),foil.a);
 return max(mark,max(printed,pigment));
}
// Opaque ink follows the stamped surface. Use only neutral illumination
// from its normal and cavity, never the dyed foil's reflected colour.
vec3 printedInk(vec3 base,float diffuse,vec3 reflection,float cavity){
 float white=smoothstep(.18,.86,dot(base,vec3(.213,.715,.072)));
 float satin=dot(reflection,vec3(.333333));
 float light=(.91+.49*(diffuse-.93))*mix(1.,cavity,.22);
 light+=.075*satin/(1.+satin);
 // Saturated type catches less light than the white underprint.
 return base*mix(1.,clamp(light,.62,1.14),mix(.32,1.,white));
}
float speck(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 vec4 h=fract(52.982*fract(dot(a,vec2(.06711056,.00583715))+vec4(0.,.06711056,.00583715,.07294771)));
 return mix(mix(h.x,h.y,b.x),mix(h.z,h.w,b.x),b.y)-.5;
}
float fall(float a){return exp(-a*a);}
float cutDistance(vec2 p,vec2 wh,float r){
 vec2 a=abs(p)-wh+r;
 return length(max(a,0.))+min(max(a.x,a.y),0.)-r;
}
float panel(vec3 ray,vec3 centre,vec2 halfSize,float blur){
 vec3 d=normalize(centre);
 vec3 ax=normalize(cross(vec3(0,1,0),d));
 float c=dot(ray,d);
 vec2 p=vec2(dot(ray,ax),dot(ray,cross(d,ax)))/max(.001,c);
 vec2 m=smoothstep(-vec2(blur),vec2(blur),halfSize-abs(p));
 return m.x*m.y*smoothstep(.04,.26,c);
}
`
export const film=filmBase+`vec3 environment(vec3 r,float blur,bool foil){
 float b=(.06+blur)*(1.+softness*.26);
 vec3 q=vec3(dot(r,rightDir()),r.y,dot(r,nearDir()));
 if(foil){
   // Ray directions vary across the curved reflector, especially near
   // the edge of a stripbox. Distant lamps and black cards break up the sheen.
   vec3 intercept=vec3(dot(pos,rightDir()),pos.y-hull.y,dot(pos,nearDir()));
   vec3 v=normalize(q+intercept/520.);
   float soft=.22+.8*b;
   float stripL=panel(v,vec3(-.84,.5,.75),vec2(.115,.99),b*.8);
   float right=panel(v,vec3(.92,.56,.81),vec2(.143,.77),b);
   float sky=panel(v,vec3(-.28,1.,.51),vec2(1.63,.19),b);
   float below=panel(v,vec3(-.19,-1.,.31),vec2(.71,.115),b);
   float bg=panel(v,vec3(.72,.02,-.64),vec2(.14,.68),b*.66);
   float wall=panel(v,vec3(-.74,-.08,-.35),vec2(.082,1.08),b*.7);
   float flag=panel(v,vec3(-.11,.72,1.),vec2(.74,.32),soft);
   float pin=panel(v,vec3(.21,.56,1.),vec2(.67,.048),b*.73);
   float low=panel(v,vec3(-.29,-.61,1.),vec2(.81,.125),b*1.35);
   float hue=pow(max(0.,dot(v,normalize(vec3(.71,.25,1.)))),12.);
   return vec3(.025+.62*flag+.24*hue+.28*low+.08*softness)+(1.-softness*.24)*
     (vec3(.97,.995,1.)*(stripL*1.78+right*1.27+bg*3.1+pin*1.48)+
     vec3(1.,.98,.96)*(sky*3.75+below*2.83+wall*2.3));
 }
 float key=panel(q,vec3(-.72,.38,1.),vec2(.34,.85),b);
 float left=panel(q,vec3(-1.,.04,-.42),vec2(.21,1.3),b*.75);
 float silver=panel(q,vec3(.78,.28,1.),vec2(.31,.77),b*1.38);
 float rim=panel(q,vec3(1.,.04,-.26),vec2(.16,1.3),b*.73);
 float top=panel(q,vec3(-.06,1.,.27),vec2(1.34,.34),b);
 float strip=panel(q,vec3(.28,-.43,1.),vec2(.72,.066),b*.63);
 float bright=panel(q,vec3(-.15,.28,1.),vec2(.73,.095),b*.62);
 float sweep=smoothstep(-.23,.8,-q.y);
 float glass=.43;
 vec3 lights=vec3(1.,.965,.93)*(key*2.85+left*4.3+top*3.2)
       +vec3(.935,.97,1.)*(silver*1.34+rim*3.3+bright*glass*2.1+strip*glass);
 return lights*(1.-blur*.86)*(1.-softness*.14)+vec3(.055+softness*.031)+lin(backdrop)*sweep*.64;
}
void main(){
 bool foil=kind==2;
 bool front=attrs.x>=0.;
 float W=stockSize.x,H=stockSize.y;
 vec2 p=uv;
 float side=min(p.x,W-p.x),end=min(p.y,H-p.y);
 float f=front?1.:-1.;
 float sx=p.x<W*.5?1.:-1.;
 vec2 slope=vec2(0.);
 vec3 relief=vec3(0.);
 float ao=1.,seal=0.,rim=0.,pressed=0.;
 vec3 norm=normalize(N);
 vec3 view=normalize(eye-pos);

 vec2 grain=texture(paper,uv/(foil?28.:83.)).rg-.5;
 float wave=texture(paper,p*.00094).b-.5;
 float blur=roughness;
 vec2 eps=vec2(.06,0.);
 if(foil){
   seal=1.-smoothstep(-.36,.53,side);
   float band=1.-smoothstep(1.1,2.4,end);
   // Concave stamping, with an almost flat floor, a rolled inner wall,
   // a shallow trough of occlusion, and a continuous polished upper web.
   vec2 point=p+vec2(.055*sin(.28*p.y+.051*p.x),.047*cos(.17*p.x-.1*p.y));
   float col=floor(point.x/7.12+.5);
   float row=floor(point.y/8.22-.5*mod(col,2.)+.5);
   vec2 cell=point-vec2(col*7.12,(row+.5*mod(col,2.))*8.22);
   float col2=col+sign(cell.x);
   float row2=floor(point.y/8.22-.5*mod(col2,2.)+.5);
   vec2 other=point-vec2(col2*7.12,(row2+.5*mod(col2,2.))*8.22);
   if(dot(other,other)<dot(cell,cell)){row=row2;col=col2;cell=other;}
   float delta=fract(52.982*fract(dot(vec2(col,row),vec2(.6171,.1853))))-.5;
   float rad=length(cell)/(3.36+delta*.072);
   float ramp=smoothstep(0.,3.,side)*smoothstep(1.6,4.6,end);
   float amount=ramp*stockSize.w;
   float ring=fall((rad-.907)*8.55);
   float web=fall((rad-1.062)*9.);
   float well=1.-smoothstep(.765,1.05,rad);
   vec2 dir=cell/max(.0001,length(cell));
   float tilt=-.029*rad*well-.555*ring+.142*web;
   slope+=dir*amount*tilt*(.94+.08*delta);
   float cavity=fall((rad-.797)*7.);
   vec3 tangentX=normalize(vec3(f*norm.z,0.,-f*norm.x));
   vec3 tangentY=cross(norm,tangentX)*f;
   vec3 toKey=normalize(lightPoint(0,vec2(.5))-pos);
   float sun=dot(dir,vec2(dot(tangentX,toKey),-dot(tangentY,toKey)));
   float shadow=clamp(.24+.78*sun,0.,1.);
   ao*=1.-min(.82,amount*(.115*well+(.095+.72*shadow)*cavity));
   ao*=1.+delta*.078*well+.065*web;
   vec2 rind=vec2(speck(p*2.83),speck(p.yx*2.91+8.));
   vec2 ripple=vec2(speck(p*1.14),speck(p.yx*1.12+29.));
   slope+=amount*(rind*(.027+.069*ring)+ripple*(.058+.141*ring));
   slope+=wrinkles*(.035+.05*well)*vec2(speck(p*.36),speck(p.yx*.37));
   slope+=.043*amount*delta*vec2(1.,-.66);
   relief=vec3(well,ring,web)*amount;
   float rib=p.y*3.94+sin(p.x*1.1)*.25;
   slope.y+=.145*sin(rib)*seal+.19*cos(p.y*6.)*band;
   slope.x+=sx*(.32*fall((side+.3)*2.6)-.12*fall((side+1.7)*2.4));
   ao*=1.-.14*seal-.16*fall((side+.63)*2.6);
   if(!front){
     float seam=p.y-28.68;
     slope.y+=.64*fall(seam*3.6)-.18*fall((seam-.43)*2.7);
     ao*=1.-.56*fall((seam-.22)*4.);
     pressed=1.-smoothstep(28.,29.,p.y);
   }
   blur*=.61;
 }else{
   bool sketch=H>600.;
   vec2 centre=sketch?vec2(350.,75.):vec2(343.658,42.499);
   vec2 wh=sketch?vec2(60.,25.):vec2(45.,10.);
   float radius=sketch?15.:4.847;
   vec2 delta=p-centre;
   float sd=cutDistance(delta,wh,radius);
   if(sd<0.)discard;
   if(sketch&&length(p-vec2(57.,578.))<5.)discard;
   if(sd<6.){
     vec2 gradient=vec2(cutDistance(delta+eps,wh,radius)-sd,cutDistance(delta+eps.yx,wh,radius)-sd)/eps.x;
     slope+=gradient*(.47*fall((sd-.5)*1.44)-.19*fall((sd-1.6)*1.58)+.11*fall((sd-2.8)*1.8));
     ao*=1.-.45*fall(sd*1.59);
     rim=fall((sd-.47)*2.);
   }
   float z=p.y-stockSize.z;
   if(side<max(0.,4.6-2.5*abs(z)))discard;
   float weld=1.-smoothstep(4.5,6.1,min(end,side));
   slope.x+=sx*(.145*fall((side-5.)*1.47)+.035*sin(side*6.1)*weld);
   slope.y+=.091*sin(p.y*4.16)*weld+.048*cos(p.y*4.3)*(1.-smoothstep(2.,6.,abs(z)));
   ao*=1.-.21*fall((abs(z)-4.)*1.35)-.16*fall((side-5.)*1.7);
   seal=max(weld,1.-smoothstep(4.,6.,abs(z)));
   blur*=.58-.15*seal;
 }
 vec2 q=foil?printPoint(p,f):p;
 vec3 ink=texture(printMap,plateUV(q,front)).rgb;
 vec4 laminate=front?filmFront:filmBack;
 float mark=smoothstep(.75,.96,min(ink.r,min(ink.g,ink.b)));
 bool badge,shadeInk;
 float printed=printCoverage(q,front,mark,side,badge,shadeInk);
 if(foil)mark=inkCoverage(printed,ink,laminate,mark);
 if(badge)mark=1.;
 if(foil&&side<0.){
   // Continue the laminate into the heat-sealed margins without repeating the logo.
   ink=laminate.rgb;
   mark=0.;
 }
 float scatter=shadeInk?mark*(1.-printed):mark;
 if(foil)ao=mix(ao,1.,scatter*.97);
 slope*=1.-(foil?.978*scatter+.23*pressed:0.);
 slope+=(foil?.033:.036)*grain;
 slope+=wrinkles*(foil?.004:.006)*vec2(sin(.64*p.x+.31*p.y+sin(.52*p.y)),cos(.53*p.y-.27*p.x));
 vec3 tangent=normalize(vec3(f*norm.z,0.,-f*norm.x));
 vec3 up=cross(norm,tangent)*f;
 norm=normalize(norm+tangent*slope.x-up*slope.y);
 if(dot(norm,view)<0.)norm=normalize(norm+view*(.03-dot(norm,view)));
 vec3 macroRay=reflect(-view,normalize(N));
 vec3 ray=reflect(-view,norm);
 vec3 env=environment(ray,blur,foil);
 vec3 base=lin(ink);
 vec3 l=normalize(lightPoint(0,vec2(.5))-pos);
 vec3 lf=normalize(lightPoint(1,vec2(.5))-pos);
 vec3 lr=normalize(lightPoint(2,vec2(.5))-pos);
 float key=max(0.,dot(norm,l)),fill=max(0.,dot(norm,lf));
 float edge=max(0.,dot(norm,lr));
 float diffuse=.52+.12*softness+(.71-.11*softness)*key+.24*fill+.24*edge;
 diffuse*=1.-.12*exp(-pos.y/18.);
 float fres=pow(max(0.,1.-dot(norm,view)),5.);
 float polish=1.-roughness*.58;
 vec3 lit;
 if(foil){
   // Dense dyed foil underneath a clear skin. The cavity shadow on the
   // near wall and the lower bright bevel stay tied to the rotating key.
   float dark=1.-smoothstep(.1,.27,max(max(ink.r,ink.g),ink.b));
   vec3 tint=mix(base,vec3(.0026),dark);
   tint.b*=mix(.695-.31*smoothstep(.15,.83,ink.r-ink.g),1.,dark);
   tint.r*=.61+.39*dark;
   // Long lateral diffusion panels. The central flag remains visible in
   // the flat faces of the small impressions, even as the lips roll away.
   vec3 aim=normalize(macroRay+pos/610.-vec3(0.,hull.y/610.,0.));
   vec2 xy=vec2(dot(aim,rightDir()),aim.y);
   float pennant=1.-smoothstep(.024,.158,abs(xy.x-.16+.13*xy.y));
   float broad=fall((xy.x-.12)/.77)*smoothstep(-.76,.49,xy.y);
   float cardL=fall((xy.x+.063)/.14)*fall((xy.y+.087)/.44);
   float cardR=fall((xy.x-.453)/.15)*fall((xy.y-.088)/.44);
   float btm=fall((xy.y+.54)/.135)*fall((xy.x+.02)/.65);
   float strength=.62+.38*smoothstep(-.35,.06,xy.y);
   float bounce=(.65*broad*(1.-pennant)+.61*cardL+1.04*cardR+1.18*btm)*strength;
   float ring=relief.y;
   float ridge=relief.z;
   vec3 r=mix(env,environment(macroRay,blur*1.16,true),.075);
   r=mix(r,vec3(.32),.072*roughness);
   vec3 sheen=r*(.69+.19*polish)+bounce*(1.-.74*ring);
   sheen*=1.+.085*speck(p*.89)+.095*speck(p*1.24);
   float shininess=clamp(1.05-.45*roughness,.53,1.);
   sheen+=ridge*.18*shininess+.049*relief.x;
   vec3 metal=tint*(.094*diffuse+sheen)+sheen*(.0034-.0018*dark+.15*fres);
   metal+=pow(max(r-.55,vec3(0)),vec3(1.37))*(.071+.023*polish);
   metal+=vec3(.011,.013,.012)*ridge*max(.08,bounce);
   metal*=1.+.041*speck(p*7.81)+.059*speck(p*2.56);
   if(seal>0.)metal=mix(metal,metal*.75+tint*.4,seal*.94);
   lit=mix(metal,base*(.71+.38*diffuse)+env*.002,mark);
   if(badge)lit=base*(.91+.095*diffuse);
   lit=mix(lit,shadeInk?printedInk(base,diffuse,env,ao):base,printed);
   ao=mix(ao,1.,printed);
 }else{
   lit=base*diffuse+env*((.021+.025*polish+.014*seal+.027*rim)+.31*fres)*(.57+.65*polish);
 }
 lit*=ao*brightness*(.997+.038*wave);
 // Soft highlight shoulder above the ink white point.
 vec3 highlight=max(vec3(0),lit-.79);
 lit=min(lit,vec3(.79))+.21*highlight/(.21+highlight);
 color=vec4(displayRGB(lit)+.006*(noise(gl_FragCoord.xy)-.5),1.);
}`
