import {filmBase} from './film.js?v=13'
// A second physical finish. Preserve the earlier BRDF for direct A/B comparison.
export const coating=filmBase+`
uniform float filmWaves;
// Continuous, nonperiodic variation of the coating and the press tool.
float mottling(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  uvec4 x=uvec4(ivec4(i.x))+uvec4(0,1,0,1);
  uvec4 y=uvec4(ivec4(i.y))+uvec4(0,0,1,1);
  uvec4 z=x*1597334677u+y*3812015801u;
  z=(z^(z>>16u))*2246822519u;
  vec4 values=vec4((z>>8u)&65535u)*(1./65535.);
  return mix(mix(values.x,values.y,u.x),mix(values.z,values.w,u.x),u.y)-.5;
}
// Intersect the reflected ray with the studio's front diffusion screen.
// The finite distance gives parallax along the sheet when the camera moves.
vec3 lightSpace(vec3 d){
  return vec3(dot(d,rightDir()),d.y,dot(d,nearDir()));
}
vec3 screens(vec3 ray, float alpha, bool mail) {
  vec3 o=lightSpace(pos-vec3(0.,hull.y,0.));
  vec3 q=lightSpace(ray);
  float distanceToWall=mail?476.:654.;
  float t=max(0.,distanceToWall-o.z)/max(q.z,.065);
  vec2 spot=(o.xy+q.xy*t)/distanceToWall;
  float x=spot.x,y=spot.y;
  float f=smoothstep(.04,.27,q.z);
  float diffusion=1.+softness*.26;
  float blur=(.052+alpha*.64)*diffusion;
  vec3 v=normalize(q+o/(mail?615.:815.));

  float overhead=panel(v,vec3(-.25,1.,.47),vec2(1.34,.235),blur);
  float kicker=panel(v,vec3(.98,.37,-.29),vec2(.13,.96),blur*.81);
  float rim=panel(v,vec3(-1.,.25,-.6),vec2(.26,1.12),blur);
  float bottom=panel(v,vec3(.04,-1.,.48),vec2(.94,.16),blur);
  float side=panel(v,vec3(-1.,.38,.68),vec2(.19,.97),blur);
  float line=panel(v,vec3(.92,.14,.56),vec2(.083,.88),blur*.77);
  float strong=1.-.18*softness;
  float environment=.018+softness*.009+.024*smoothstep(-.26,.87,v.y);
  vec3 studio=vec3(1.,.99,.96)*(3.96*overhead+2.25*rim+1.57*side)
    +vec3(.94,.98,1.)*(2.15*kicker+1.68*bottom+2.42*line);
  if(mail){
    // Wide soft sources, a dark vertical flag and two low, tilted strips.
    float ax=x-.07*y;
    float flag=smoothstep(.035,.191+alpha*.22,abs(x-.169+.22*y));
    float l=fall((ax+.138)/(.345+alpha*.3))*fall((y+.015)/.73);
    float r=fall((x+.145*y-.537)/(.264+.12*alpha))*fall((y-.14)/.65);
    float soft=flag*(.60*l+.79*r+.23*fall((x-.10)/.82)*smoothstep(-.62,.35,y));
    float rightPanel=fall((x+.154*y-.60)/(.137+alpha*.17))*fall((y-.135)/.32);
    float crown=fall((y+.026*x-.375)/(.096+alpha*.11))*fall((x-.129)/.66);
    float lid=fall((y-.028*x-.945)/(.316+alpha*.15))*fall((x-.19)/.69);
    float band=fall((y+.07*x+1.134)/(.309+alpha*.11))*fall((x-.097)/.67);
    float hot=fall((y+.02*x+1.52)/(.36+alpha*.29))*fall((x-.11)/.78);
    float window=fall((x+.80)/(.21+alpha*.15))*fall((y-.08)/.51);
    return vec3(environment)+strong*(studio+f*vec3(soft+.92*rightPanel+1.04*crown+2.51*lid+2.29*band+2.47*hot+1.29*window));
  }
  // Heat-sealed black LDPE reflects a tall, feathered card. The central flag
  // recovers shadow detail between the direct reflections and the broad key.
  float diag=x+.146*y;
  float flag=1.-.89*fall((diag-.79)/.31);
  float l=fall((diag-.238)/(.222+alpha*.34))*fall((y-.21)/.89);
  float r=fall((x-.15*y-1.42)/(.194+alpha*.54))*fall((y-.21)/1.01);
  float top=fall((y-.112*x-.394)/(.081+alpha*.28))*fall((x-.55)/.76);
  float strip=fall((y+.071*x+.65)/(.059+alpha*.23))*fall((x-.71)/.74);
  float strip2=fall((x+.24*y+.24)/(.136+.27*alpha))*fall((y+.07)/.83);
  float edgeA=1.-smoothstep(.043,.061+blur,abs(diag-.031));
  float edgeB=1.-smoothstep(.055,.078+blur,abs(x-.092*y-1.135));
  float keys=(.68*l+.84*r+.58*top+.71*strip+.54*strip2)*flag;
  float sharp=(edgeA*1.17+edgeB*.77)*fall((y-.06)/.83);
  float blade=fall((diag-.19)/(.048+.058*alpha))*fall((y-.156)/.511);
  sharp+=.73*blade+.31*fall((x-.19*y-.962)/(.048+alpha*.12))*fall((y-.06)/.52);
  vec3 fill=lin(backdrop)*(.17*max(0.,-q.y)+.032);
  return fill+vec3(environment)+strong*(studio+vec3(f*(keys+sharp)));
}
void main(){
  bool mail=kind==2;
  bool front=attrs.x>=0.;
  float W=stockSize.x,H=stockSize.y,f=front?1.:-1.;
  vec2 p=uv;
  float side=min(p.x,W-p.x),end=min(p.y,H-p.y);
  float sx=p.x<W*.5?1.:-1.;
  float sy=p.y<H*.5?1.:-1.;
  vec3 n=normalize(N),V=normalize(eye-pos);
  vec3 tangent=normalize(vec3(f*n.z,0.,-f*n.x));
  vec3 up=cross(n,tangent)*f;
  vec2 slope=vec2(0.);
  float ao=1.,seal=0.,rim=0.,pressed=0.;
  float ring=0.,web=0.,well=0.;
  float rough=roughness;
  vec2 q=mail?printPoint(p,f):p;
  vec3 ink=texture(printMap,plateUV(q,front)).rgb;
  vec4 laminate=front?filmFront:filmBack;
  float mark=smoothstep(.72,.966,min(ink.r,min(ink.g,ink.b)));
  bool badge,shadeInk;
  float printed=printCoverage(q,front,mark,side,badge,shadeInk);
  if(mail)mark=inkCoverage(printed,ink,laminate,mark);
  if(badge)mark=1.;
  vec2 wav=vec2(mottling(p*.32),mottling(p.yx*.323+17.));
  vec2 rind=vec2(mottling(p*2.83),mottling(p.yx*2.91+8.));
  vec2 ripple=vec2(mottling(p*1.14),mottling(p.yx*1.12+29.));
  vec2 fine=texture(paper,uv/(mail?39.:104.)).rg-.5;
  float pitch=length(fwidth(p));
  float filterWidth=1.-smoothstep(.5,2.1,pitch);
  if(mail){
    if(side<0.){
      ink=laminate.rgb;
      mark=0.;
    }
    seal=1.-smoothstep(-.32,.53,side);
    float band=1.-smoothstep(1.1,2.4,end);
    vec2 point=p+vec2(.107*sin(.18*p.y+.071*p.x)+.057*cos(.22*p.x-.17*p.y),
        .095*cos(.174*p.x-.066*p.y)+.034*sin(.35*p.x+.144*p.y));
    float col=floor(point.x/7.12+.5);
    float row=floor(point.y/8.22-.5*mod(col,2.)+.5);
    vec2 cell=point-vec2(col*7.12,(row+.5*mod(col,2.))*8.22);
    float alt=col+sign(cell.x);
    float row2=floor(point.y/8.22-.5*mod(alt,2.)+.5);
    vec2 other=point-vec2(alt*7.12,(row2+.5*mod(alt,2.))*8.22);
    if(dot(other,other)<dot(cell,cell)){row=row2;col=alt;cell=other;}
    float delta=fract(52.982*fract(dot(vec2(col,row),vec2(.6171,.1853))))-.5;
    float rad=length(cell)/(3.44+delta*.14+.079*wav.x+.046*ripple.x);
    float amount=stockSize.w*smoothstep(0.,3.,side)*smoothstep(1.6,4.6,end);
    ring=fall((rad-.899)*7.64);
    web=fall((rad-1.048)*8.86);
    well=1.-smoothstep(.708,1.041,rad);
    vec2 dir=cell/max(.0001,length(cell));
    // The recessed floor is almost planar. A turned lip blends the wall into
    // the raised heat-formed web. Negative slope is essential on the inner wall.
    slope+=dir*amount*(-.028*rad*well-.535*ring+.127*web)*(.98+.14*delta);
    vec3 toKey=normalize(lightPoint(0,vec2(.5))-pos);
    float sun=dot(dir,vec2(dot(tangent,toKey),-dot(up,toKey)));
    float shadow=clamp(.24+.78*sun,0.,1.);
    ao*=1.-min(.82,amount*(.127*well+(.14+.68*shadow)*fall((rad-.768)*6.85)));
    ao*=1.+delta*.075*well+.065*web;
    slope+=amount*(rind*(.017+.054*ring)+ripple*(.026+.077*ring))*filterWidth;
    slope+=filmWaves*(.039+.032*well)*wav+.033*amount*delta*vec2(1.,-.66);
    ring*=amount;web*=amount;well*=amount;
    float rib=p.y*3.1+sin(p.x*1.1)*.25+.13*sin(.72*p.y);
    slope.y+=.263*sin(rib)*seal+.19*cos(p.y*6.)*band;
    slope.x+=sx*(.32*fall((side+.3)*2.6)-.12*fall((side+1.7)*2.4));
    ao*=1.-.135*seal-.168*fall((side+.63)*2.6);
    if(!front){
      float seam=p.y-28.68;
      slope.y+=.64*fall(seam*3.6)-.18*fall((seam-.43)*2.7);
      ao*=1.-.56*fall((seam-.22)*4.);
      pressed=1.-smoothstep(28.,29.,p.y);
    }
    float scatter=shadeInk?mark*(1.-printed):mark;
    ao=mix(ao,1.,scatter*.965);
    slope*=1.-.945*scatter-.2*pressed;
    rough*=.67-.08*ring;
  }else{
    bool sketch=H>600.;
    vec2 centre=sketch?vec2(350.,75.):vec2(343.658,42.499);
    vec2 wh=sketch?vec2(60.,25.):vec2(45.,10.);
    float radius=sketch?15.:4.847;
    vec2 delta=p-centre;
    float sd=cutDistance(delta,wh,radius);
    if(sd<0.)discard;
    if(sketch&&length(p-vec2(57.,578.))<5.)discard;
    if(sd<7.){
      vec2 eps=vec2(.055,0.);
      vec2 gradient=vec2(cutDistance(delta+eps,wh,radius)-sd,cutDistance(delta+eps.yx,wh,radius)-sd)/eps.x;
      slope+=gradient*(.62*fall((sd-.36)*2.1)-.282*fall((sd-1.42)*1.57)+.138*fall((sd-2.85)*1.97));
      ao*=1.-.57*fall(sd*1.72)-.11*fall((sd-2.15)*2.);
      rim=fall((sd-.44)*2.9);
    }
    float z=p.y-stockSize.z-(.49*sin(.016*p.x)+.22*cos(.029*p.x));
    if(side<max(0.,4.6-2.5*abs(z)))discard;
    float weld=1.-smoothstep(4.5,6.1,min(end,side));
    float cuff=1.-smoothstep(5.5,7.26,abs(z));
    float steel=1.-smoothstep(.41,2.95,pitch);
    vec2 weldSlope=vec2(.17*fall((side-5.)*1.86)*sx,.18*fall((end-5.3)*1.86)*sy);
    float roll=sin(5.45*p.y+.24*cos(1.34*p.x))*sin(4.4*p.x-.21*cos(1.16*p.y));
    slope+=weldSlope+steel*vec2(.076*sin(6.7*side),.103*roll)*weld;
    slope.y+=.135*sin(z*5.91)*cuff*steel+.046*cos(.83*p.x)*fall((abs(z)-4.)*2.);
    ao*=1.-.36*fall((abs(z)-3.36)*1.2)-.18*fall((side-5.)*1.7)-.14*fall((end-5.)*1.7);
    seal=max(weld,cuff);
    vec2 draw=vec2(mottling(p*vec2(.023,.055)),mottling(p.yx*vec2(.026,.043)+19.));
    float stress=fall((side-12.)/23.)+fall((end-11.)/27.)+.67*fall((z-13.)/26.);
    slope+=wrinkles*(.012+.058*stress)*draw+wrinkles*(.006+.021*stress)*wav;
    vec2 flows=vec2(mottling(p*vec2(.045,.012)),mottling(p.yx*vec2(.031,.01)+1.));
    float pull=1.-smoothstep(3.,65.,sd);
    vec2 ends=vec2(abs(delta.x)-wh.x,delta.y);
    float strain=fall(length(ends)/26.);
    float curl=sin(.59*length(ends)+4.*atan(ends.y,ends.x+.0002));
    slope+=filmWaves*(flows*(.018+.026*stress)+.013*draw);
    slope+=wrinkles*(.027*strain*vec2(.26*curl,curl)+.009*pull*wav);
    slope+=.007*ripple*filterWidth+.009*filterWidth*rind;
    float extrusion=sin(.022*p.y+.054*p.x+1.63*sin(.019*p.y));
    slope+=vec2(.006,.002)*extrusion*filmWaves;
    rough*=.77-.24*seal-.16*rim;
  }
  slope+=(mail?.041:.05)*fine;
  vec3 micro=normalize(n+tangent*slope.x-up*slope.y);
  if(dot(micro,V)<.018)micro=normalize(micro+V*(.025-dot(micro,V)));
  vec3 ray=reflect(-V,micro),wideRay=reflect(-V,n);
  vec3 direct=screens(ray,rough,mail);
  vec3 wide=screens(wideRay,rough+.095,mail);
  float sm=smoothstep(.04,.77,roughness);
  vec3 spec=mix(direct,wide,(mail?.071:.20)*sm);
  spec=mix(spec,vec3(mail?.39:.49),sm*sm*.61);
  vec3 base=lin(ink);
  float key=max(0.,dot(micro,normalize(lightPoint(0,vec2(.5))-pos)));
  float fill=max(0.,dot(micro,normalize(lightPoint(1,vec2(.5))-pos)));
  float edge=max(0.,dot(micro,normalize(lightPoint(2,vec2(.5))-pos)));
  float diffuse=(.51+.1*softness+(.70-.08*softness)*key+.24*fill+.24*edge)*(1.-.18*exp(-pos.y/18.));
  float fres=pow(max(0.,1.-dot(micro,V)),5.);
  vec3 lit;
  if(mail){
    // Colour comes from reflection in the coated foil. A second, neutral
    // reflection belongs to the thin clear outer film and survives over black.
    float dark=1.-smoothstep(.102,.25,max(max(ink.r,ink.g),ink.b));
    vec3 dyed=mix(base,vec3(.0026),dark);
    dyed.b*=mix(.68-.31*smoothstep(.15,.83,ink.r-ink.g),1.,dark);
    dyed.r*=.61+.39*dark;
    float turns=clamp(.107+.198*ring+.08*web,0.,.77);
    vec3 plate=mix(spec,wide,turns);
    vec3 under=plate+.093*web+.008*well;
    vec3 clear=pow(max(mix(plate,wide,.39*ring)-.8,vec3(0)),vec3(1.58))*(.09-.04*sm);
    vec3 metal=dyed*(.077*diffuse+under)+under*(.0035-.0016*dark+.24*fres);
    // A grazing strip travels across adjacent rolled edges. Its lobe
    // stays narrow even over the softer tinted substrate.
    vec3 incoming=lightSpace(ray);
    float ribbon=panel(incoming,vec3(-.2,.98,.46),vec2(1.33,.18),.082+rough*.36);
    float lateral=panel(incoming,vec3(.87,.41,.42),vec2(.165,.99),.075+rough*.36);
    float rimFlash=(ribbon+.62*lateral)*(.44*ring+.66*web);
    float coat=mix(.89,.18,sm);
    metal+=clear+vec3(.006,.009,.009)*web;
    metal+=coat*(dyed*.81+vec3(.079))*rimFlash;
    metal+=coat*pow(max(direct-1.23,vec3(0)),vec3(1.32))*.023;
    metal*=1.+.037*mottling(p*7.81)+.054*mottling(p*2.56);
    metal=mix(metal,metal*.44+dyed*(.62+.206*sin(p.y*3.1)),seal);
    lit=mix(metal,base*(.79+.313*diffuse)+spec*.009,mark);
    if(badge)lit=base*(.91+.095*diffuse);
    lit=mix(lit,shadeInk?printedInk(base,diffuse,spec,ao):base,printed);
    ao=mix(ao,1.,printed);
  }else{
    float polymer=.041+.022*seal+.021*rim;
    float fresnel=polymer+(.54-polymer)*fres;
    float occlusion=clamp(1.-attrs.z*.78,.47,1.);
    vec3 glow=spec*fresnel*(1.12-.49*sm)+.0045*wide;
    glow*=1.+.08*filterWidth*rind.y+.052*wav.x+.037*noise(gl_FragCoord.xy);
    lit=base*diffuse+glow*(1.-.34*mark);
    lit*=occlusion;
  }
  lit*=ao*brightness;
  vec3 over=max(lit-.776,vec3(0.));
  lit=min(lit,vec3(.776))+.224*over/(.224+over);
  color=vec4(displayRGB(lit)+.006*(noise(gl_FragCoord.xy)-.5),1.);
}`
