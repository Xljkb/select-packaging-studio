// All ray parameters measured in mm. The ground cache is in object space so
// its shadows and coloured interreflection are also available to the liner.
export const transport=`
uniform sampler2D printMap;
uniform sampler2D spotMap;
uniform bool silverPrint;
uniform sampler2D irradiance;
uniform int quality,kind;
uniform vec4 hull;
uniform float board,azimuth,reliefScale;
const float PI=3.14159265359;
const float fieldSize=1580.;
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec3 displayRGB(vec3 c){
  return mix(12.92*c,1.055*pow(max(c,vec3(.000001)),vec3(1./2.4))-.055,step(vec3(.0031308),c));
}
vec3 rightDir(){return world(vec3(cos(azimuth),0.,0.))+cross(world(vec3(1,0,0)),vec3(0,1,0))*sin(azimuth);}
vec3 nearDir(){return cross(rightDir(),vec3(0,1,0));}
float midY(){return kind==0?93.:hull.y;}
float orient(){return kind!=0||eye.y>=93.?1.:-1.;}
vec3 tableSpace(vec3 p){return vec3(p.x,93.+(p.y-93.)*orient(),p.z);}
vec3 lightPoint(int lamp,vec2 xi){
  vec3 r=rightDir(),f=nearDir();
  float sz=1.+softness*.34;
  vec2 q=(xi-.5)*sz;
  // 3 finite softboxes: angled key, upright fill, elevated strip behind.
  if(lamp==0)return r*(-502.+q.x*670.)+f*(263.+q.y*710.)+vec3(0,730.+q.x*396.,0);
  if(lamp==1)return r*602.+f*(330.+q.x*510.)+vec3(0,354.+q.y*510.,0);
  return r*(-205.+q.x*750.)-f*(614.+q.y*120.)+vec3(0,506.+q.y*234.,0);
}
vec3 lampNormal(int k){
  if(k==0)return normalize(rightDir()*.575-vec3(0,1,0));
  if(k==1)return -rightDir();
  return normalize(nearDir()-.513*vec3(0,1,0));
}
vec3 safeInv(vec3 d){
  return mix(vec3(-1.),vec3(1.),step(vec3(0),d))/max(abs(d),vec3(.000001));
}
vec2 interval(vec3 ro,vec3 inv,vec3 center,vec3 halfSize){
  vec3 t=(center-ro)*inv,w=abs(inv)*halfSize;
  vec3 a=t-w,b=t+w;
  return vec2(max(a.x,max(a.y,a.z)),min(b.x,min(b.y,b.z)));
}
// Closest hit on the carton hull. Clip the corners against the score bevels.
float hitBoard(vec3 ro,vec3 d){
  if(kind!=0){
    // Trace an inset volume plus the much thinner sealed panel.
    vec3 inv=safeInv(d);
    vec2 skin=interval(ro,inv,vec3(0.,hull.y,0.),vec3(hull.x,hull.y-.45,1.35));
    float low=hull.z*.29;
    float high=2.*hull.y-hull.w-low;
    vec2 bag=interval(ro,inv,vec3(0.,.5*(low+high),0.),vec3(hull.x-hull.z*.42,.5*(high-low),hull.z*.92));
    float first=skin.y>max(skin.x,0.)?max(.0001,skin.x):-1.;
    if(bag.y>max(bag.x,0.)&&(first<0.||bag.x<first))return max(.0001,bag.x);
    return first;
  }
  vec2 t=interval(ro,safeInv(d),vec3(0.,93.35,0.),vec3(207.62,92.88,170.12));
  if(t.y<=max(0.,t.x))return -1.;
  vec3 q=ro+d*max(t.x,0.);
  if(abs(q.x)+abs(q.z)>375.55){
    vec2 diag=sign(q.xz);
    float v=dot(d.xz,diag);
    if(v>=0.)return -1.;
    t.x=max(t.x,(375.55-dot(ro.xz,diag))/v);
    if(t.x>t.y)return -1.;
  }
  return max(.0001,t.x);
}
vec3 groundField(vec2 p){
  vec2 a=p/fieldSize+.5;
  float edge=smoothstep(.42,.495,max(abs(a.x-.5),abs(a.y-.5)));
  return mix(textureLod(irradiance,clamp(a,0.,1.),0.).rgb,vec3(1.),edge);
}
`
export const groundIntegrator=`
uniform int sampleCount;
uniform float resolution;
vec3 sideInk(vec3 hit){
  if(kind!=0){
    float x=clamp(.5+.5*hit.x/hull.x,.003,.997);
    return lin(textureLod(printMap,vec2(hit.z>0.?x*.5:1.-x*.5,1.-hit.y/(hull.y*2.)),5.).rgb);
  }
  vec2 b=abs(hit.xz);
  bool lateral=b.x/207.62>b.y/170.12;
  float u=lateral?(hit.x>0.?617.5-hit.z:1377.5+hit.z):(hit.z>0.?238.+hit.x:998.-hit.x);
  float v=360.-tableSpace(hit).y;
  vec2 coord=vec2(u,clamp(v,180.,351.))/vec2(1548.,556.);
  vec3 colour=textureLod(printMap,coord,6.).rgb;
  // Metallic pigment returns much less diffuse energy to the ground.
  if(silverPrint)colour*=1.-.52*textureLod(spotMap,coord,6.).r;
  return lin(colour);
}
void main(){
  vec2 xy=(gl_FragCoord.xy/resolution-.5)*fieldSize;
  vec3 p=vec3(xy.x,.01,xy.y);
  vec2 away=abs(xy)-(kind==0?vec2(207.5,170.):vec2(hull.x,1.35));
  float nearEdge=max(away.x,away.y);
  if(nearEdge < -3.){color=vec4(.02,.02,.02,1);return;}
  if(nearEdge>578.){color=vec4(1);return;}
  vec3 ax=rightDir(),az=nearDir();
  float key=0.,secondary=0.,strip=0.,openSky=0.;
  float phase=noise(gl_FragCoord.xy);
  vec3 bounced=vec3(0);
  float count=float(sampleCount);
  // A rank-1 lattice on each emitter, rotated per texel. Light segments
  // are bounded at t=1, hemisphere rays continue to their first surface.
  float stride=sampleCount==256?97.:(sampleCount==128?49.:(sampleCount==64?25.:5.));
  for(int j=0;j<256;j++){
    if(j>=sampleCount)break;
    float i=float(j);
    vec2 uv=fract(vec2((i+phase)/count,i*stride/count+phase));
    vec3 ray=lightPoint(0,uv)-p;
    float t=hitBoard(p,ray);
    key+=float(t<0.||t>1.);
    vec3 ray2=lightPoint(1,vec2(uv.y,1.-uv.x))-p;
    t=hitBoard(p,ray2);
    secondary+=float(t<0.||t>1.);
    t=hitBoard(p,lightPoint(2,uv)-p);
    strip+=float(t<0.||t>1.);
    float phi=2.*PI*uv.y;
    vec3 d=vec3(cos(phi)*sqrt(uv.x),sqrt(1.-uv.x),sin(phi)*sqrt(uv.x));
    t=hitBoard(p,d);
    if(t<0.)openSky+=1.;
    else{
      vec3 hit=p+t*d;
      float falloff=1./(1.+.006*t);
      bounced+=sideInk(hit)*falloff;
    }
  }
  float k=.51-.11*softness,f=.062+.042*softness;
  vec3 incoming=(vec3(k*key+f*secondary+.047*strip+(.953-k-f)*openSky)+.39*bounced)/count;
  color=vec4(clamp(incoming,0.,1.),1.);
}
`
export const tableShader=`
void main(){
  vec2 xy=gl_FragCoord.xy/screen;
  vec3 dir=world(vec3((2.*xy-1.-offset)/scale,-1.));
  dir.y*=orient();
  vec3 origin=tableSpace(eye);
  vec3 q=origin+dir*(-origin.y/min(dir.y,-.00001));
  vec2 r=abs(q.xz)-(kind==0?vec2(204.5,167.):vec2(hull.x-4.,.1));
  float gap=length(max(r,0.))+min(0.,max(r.x,r.y))-3.;
  vec2 p=q.xz;
  vec3 incoming=groundField(p);
  // Footprint reconstruction for grazing camera rays on a matte sweep.
  if(quality>0){
    float size=clamp(1.3+max(0.,gap)*.042,1.3,8.);
    vec2 a=vec2(size,0),b=a.yx;
    incoming=.28*incoming+.11*(groundField(p+a)+groundField(p-a)+groundField(p+b)+groundField(p-b))
         +.07*(groundField(p+a+b)+groundField(p-a-b)+groundField(p+a-b)+groundField(p-a+b));
  }
  if(quality==0)incoming=mix(incoming,vec3(1.),.24);
  float contact=exp(-max(0.,gap)/3.2);
  incoming*=1.-.63*contact;
  incoming*=1.-.20*exp(-max(0.,gap)*.045);
  incoming=mix(vec3(1),incoming,smoothstep(.02,.19,-dir.y)*(kind==0?smoothstep(0.,.26,abs((eye.y-93.)/1370.)):smoothstep(-.02,.105,eye.y/1370.)));
  vec2 a=xy-vec2(.26,.65);
  float vignette=1.-.071*dot(a,a);
  float sweep=.945+.067*xy.y+.014*xy.x;
  vec3 base=lin(backdrop)*vignette*sweep*pow(brightness,.36);
  vec3 lit=base*incoming*vec3(1.,.999,.994);
  vec3 srgb=displayRGB(lit);
  color=vec4(srgb+(noise(gl_FragCoord.xy)-.5)*.005,1);
}`
