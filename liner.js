export const liner=`
in vec3 pos,N,attrs;
uniform float silverGloss;
in vec2 uv;
// Visibility through the thin gaps between the lips and over the side liners.
// Local boxes follow the warped height of each flap at the hit location.
float flapHeight(float side,float x){
 float u=side*x/204.4;
 return 186.+(1.-u*u)*(side>0.?1.68:.46)+.44*sin(u*5.+(side>0.?0.:2.))+.48*pow(min(1.,abs(u)),9.);
}
float visibility(vec3 p,vec3 ray){
 if(p.y<179.||abs(p.x)>205.7||abs(p.z)>167.9)return 1.;
 float side=p.z<0.?-1.:1.;
 float end=1.03+.19*board;
 vec3 inv=safeInv(ray);
 if(abs(p.z)<4.4){
   float opposite=flapHeight(-side,p.x);
   vec2 range=interval(p,inv,vec3(0.,opposite-board*.5,-side*(end+83.)),vec3(204.,board*.5,83.));
   if(range.y>max(.001,range.x))return 0.;
 }
 if(abs(p.x)>202.7&&p.y<185.4){
    vec2 range=interval(p,inv,vec3(0,186.-board*.5,side*(end+83.)),vec3(203.6,board*.5,83.));
    if(range.y>max(.001,range.x))return 0.;
 }
 return 1.;
}
vec3 direct(vec3 at,vec3 n,vec3 v,vec3 colorant,float rough,float spec,int lamp,vec2 xi,bool seam){
 vec3 l=lightPoint(lamp,xi)-at;
 float distSq=max(dot(l,l),1.);
 l*=inversesqrt(distSq);
 float nl=max(0.,dot(n,l));
 if(nl<=0.)return vec3(0);
 float nv=max(.028,dot(n,v));
 vec3 h=normalize(l+v);
 float nh=max(0.,dot(n,h)),vh=max(0.,dot(v,h));
 float r2=rough*rough,r4=r2*r2;
 float q=(r4-1.)*nh*nh+1.;
 float D=r4/(q*q);
 float g1=nl*sqrt(nv*nv*(1.-r4)+r4);
 float g2=nv*sqrt(nl*nl*(1.-r4)+r4);
 float vis=.5/max(.0001,g1+g2);
 float F=spec+(.88-spec)*pow(1.-vh,5.);
 float scatter=.5+2.*rough*vh*vh;
 float diffuse=(1.+(scatter-1.)*pow(1.-nl,5.))*(1.+(scatter-1.)*pow(1.-nv,5.));
 float irradiance=max(0.,-dot(lampNormal(lamp),l))/distSq;
 float strength=lamp==0?665000.:(lamp==1?102000.+softness*54000.:126000.);
 float shadow=seam?visibility(at+N*.04,l):1.;
 float coat=1.+.65*(lamp==0?1.:0.);
 return (colorant*diffuse+F*vis*D*coat)*nl*irradiance*strength*shadow;
}
// Intersect the reflected viewing ray with the rear strip. Integrate the
// narrow satin lobe over its projected, roughness-broadened footprint.
float glancing(vec3 at,vec3 n,vec3 view,float r){
 vec3 d=reflect(-view,n);
 vec3 plane=lampNormal(2),center=lightPoint(2,vec2(.5));
 float cosine=dot(d,plane);
 if(cosine>-.05)return 0.;
 float t=dot(center-at,plane)/cosine;
 vec3 q=at+t*d-center;
 vec3 axis=rightDir();
 float spread=(1.+softness*.34);
 vec2 halfExtent=vec2(375.,131.5)*spread;
 vec2 p=vec2(dot(q,axis),dot(q,cross(axis,plane)));
 float blur=max(43.,t*r*r*.48);
 vec2 rad=sqrt(halfExtent*halfExtent+blur*blur);
 vec2 norm=p/rad;
 float fraction=halfExtent.x*halfExtent.y/(rad.x*rad.y);
 float fresnel=.021+.28*pow(1.-clamp(dot(n,view),0.,1.),5.);
 return fresnel*fraction*exp(-1.3*dot(norm,norm))*1.76;
}
// Cosine-weighted gather at the current surface. Secondary rays that meet
// the tabletop sample the actual illumination arriving at that point.
vec3 gather(vec3 at,vec3 n,vec3 v,vec3 albedo,float r,float f,bool seam){
 if(n.y>.96&&!seam)return .145*albedo+vec3(.00165);
 vec3 up=abs(n.y)<.99?vec3(0,1,0):vec3(1,0,0);
 vec3 a=normalize(cross(n,up)),b=cross(n,a);
 vec3 energy=vec3(0.);
 int count=quality>1?24:(quality==1?12:4);
 vec2 turn=vec2(.7071068);
 for(int j=0;j<24;j++){
    if(j>=count)break;
    float u=(.5+float(j))/float(count);
    vec3 d=normalize(n*sqrt(1.-u)+(turn.x*a+turn.y*b)*sqrt(u));
    turn=mat2(-.737368879,.675490294,-.675490294,-.737368879)*turn;
    if(seam&&visibility(at+n*.04,d)<.5)continue;
    if(d.y<-.001){
      float t=-max(at.y,.04)/d.y;
      vec3 hit=at+t*d;
      vec3 L=lin(backdrop)*groundField(hit.xz);
      float falloff=1./(1.+.00135*t);
      float spec=pow(max(0.,dot(d,reflect(-v,n))),mix(28.,2.,r));
      energy+=L*falloff*(albedo*.46+vec3(f*(.16+.68*spec)));
    }else{
      energy+=albedo*(.112+.034*softness)+vec3(.00102);
    }
 }
 return energy/float(count);
}
float segmentDistance(vec2 p,vec2 a,vec2 b){
 vec2 v=b-a;
 return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));
}
float lockOutline(vec2 xz,float side,float halfWidth){
 // Distance to the free edge of the wide flap in the folded bottom.
 float radius=board*.94+.86;
 vec2 p=vec2(xz.x*side*(halfWidth/207.5),170.-radius-side*xz.y);
 float x=side>0.?37.:38.;
 float dist=segmentDistance(p,vec2(-halfWidth+1.,0.),vec2(-154.5,196.));
 dist=min(dist,segmentDistance(p,vec2(-154.5,196.),vec2(-41.,196.)));
 dist=min(dist,segmentDistance(p,vec2(-41.,196.),vec2(-26.,192.)));
 dist=min(dist,segmentDistance(p,vec2(-26.,192.),vec2(0.,177.)));
 dist=min(dist,segmentDistance(p,vec2(0.,177.),vec2(0.,171.)));
 dist=min(dist,segmentDistance(p,vec2(0.,171.),vec2(x,171.)));
 dist=min(dist,segmentDistance(p,vec2(x,171.),vec2(x+25.,196.)));
 dist=min(dist,segmentDistance(p,vec2(x+25.,196.),vec2(halfWidth-3.,196.)));
 return dist;
}
// A thin layer of metallic printing ink on the liner. Reflected rays sample
// the finite studio lights and diffusing cards. The silver pigment follows
// the broad undulations of the carton but fills some of its finest pores.
float softbox(vec3 at,vec3 ray,int lamp,float spread){
 vec3 center=lightPoint(lamp,vec2(.5));
 vec3 normal=lampNormal(lamp);
 float angle=-dot(ray,normal);
 if(angle<=.035)return 0.;
 float t=dot(at-center,normal)/angle;
 if(t<=0.)return 0.;
 vec3 right=normalize(lightPoint(lamp,vec2(1.,.5))-center);
 vec3 up=cross(normal,right);
 vec3 hit=at+t*ray-center;
 vec2 p=abs(vec2(dot(hit,right),dot(hit,up)));
 vec2 size=lamp==0?vec2(389.,355.):lamp==1?vec2(255.):vec2(375.,131.5);
 size*=1.+softness*.34;
 float blur=24.+t*spread;
 vec2 weight=1.-smoothstep(size-blur,size+blur,p);
 return weight.x*weight.y*min(1.,size.x/blur)*min(1.,size.y/blur);
}
float sheenBand(float offset,float width){
 float t=offset/width;
 return exp(-t*t);
}
vec3 silverInk(vec3 at,vec3 geom,vec3 n,vec3 v,float grain,float sheet,float fleck,float edge,vec3 bevel){
 // 25% reproduces the previous satin stock. Polish tightens the pigment's
 // reflection lobe, while the binder still follows the surface of the board.
 float polish=clamp((silverGloss-.25)/.75,0.,1.);
 vec3 normal=normalize(mix(geom,n,.32-.135*polish)-bevel*polish);
 vec3 ray=reflect(-v,normal);
 float nv=clamp(dot(normal,v),0.,1.);
 float spread=clamp(.17+.064*(roughness-.7)+.035*grain-.045*edge,.085,.24);
 spread*=1.-.62*polish;
 float key=softbox(at,ray,0,spread);
 float fill=softbox(at,ray,1,spread);
 float strip=softbox(at,ray,2,spread);
 // Perspective and parallax across the curved corners and flap joins.
 vec3 r=normalize(ray+(at-vec3(0.,93.,0.))/465.);
 vec3 q=vec3(dot(r,rightDir()),r.y,dot(r,nearDir()));
 float diffusion=1.+.26*softness+.22*(roughness-.7);
 float u=q.x+.21*q.y+.13*q.z;
 float silk=exp(-pow(abs(u+.094)/(.126*diffusion),2.));
 float line=exp(-pow(abs(u+.064)/(.049*diffusion),2.));
 float wing=exp(-pow(abs(u-.348)/(.124*diffusion),2.));
 float shade=1.-.47*smoothstep(-.02,.105,u)*(1.-smoothstep(.105,.32,u));
 float bounce=smoothstep(.36,.60,-q.y-.038*q.x);
 vec3 room=vec3(.063+.013*softness+.038*max(0.,normal.y));
 room+=vec3(.98,.99,1.)*(.54*silk+.44*line+.73*wing)*shade;
 room+=vec3(1.,.99,.98)*(.46+.47*lin(backdrop))*bounce;
 room+=vec3(1.,.992,.975)*(.76*key+.155*strip)+vec3(.95,.98,1.)*.61*fill;
 float pigment=clamp(1.+(.275*grain+.17*sheet+.21*fleck)*reliefScale,.64,1.35);
 float fresnel=.72+.23*pow(1.-nv,5.);
 float facing=max(0.,dot(normal,normalize(lightPoint(0,vec2(.5))-at)));
 vec3 diffuse=vec3(.024+.042*facing);
 vec3 satin=diffuse+room*(fresnel*pigment*(1.-.13*softness));
 if(silverGloss<=.25){
    vec3 matte=vec3(.17+.16*facing+.025*softness)*(.9+.1*pigment);
    return mix(matte,satin,4.*silverGloss);
 }

 // Reflections of the two angled diffusion screens and their narrower
 // exposed edges. They share the light rig's azimuth and have different tilts.
 float blur=diffusion*mix(1.49,.65,polish);
 float left=q.x+.16*q.y+.15*q.z+.205;
 float right=q.x-.11*q.y+.045*q.z-.056;
 float top=q.x+.26*q.z+.17*(1.-q.y)-.063;
 float ceiling=smoothstep(.70,.95,q.y);
 float soft=sheenBand(left,.065*blur)+.87*sheenBand(right,.052*blur)
           +.92*ceiling*sheenBand(top,.056*blur);
 float glint=sheenBand(left-.016,.021*blur)
            +.85*sheenBand(right+.004,.018*blur)
            +.87*ceiling*sheenBand(top-.006,.019*blur);
 float returnLight=sheenBand(q.x-.70+.25*q.z,.13*blur)
                  +.72*sheenBand(q.x+.68-.19*q.y,.12*blur);
 // A low bounce card gives a moving sweep to the vertical print. Only
 // the broad bounce is tinted by the table. The light edge stays neutral.
 float height=-q.y-.068*q.x+.048*q.z;
 float low=smoothstep(.51-.072*blur,.532+.055*blur,height);
 float lowerStrip=sheenBand(height-.523,.020*blur);
 float gain=.80+polish*(.26+.94*polish*polish);
 vec3 reflected=vec3(.057,.062,.073)*(.93+.22*softness);
 reflected+=vec3(.955,.981,1.025)*(.62*soft+.37*returnLight);
 reflected+=vec3(1.,.992,.98)*(1.04*key+.26*strip)+vec3(.94,.985,1.03)*.92*fill;
 reflected+=(.23+.24*lin(backdrop))*low;
 reflected+=vec3(1.,.995,.988)*(glint*1.23+lowerStrip*.87)*gain;
 float metal=.87+.11*pow(1.-nv,5.);
 float flakes=clamp(pigment+.18*fleck*reliefScale,.64,1.46);
 vec3 polished=diffuse*.66+reflected*(metal*flakes*gain*(1.-.16*softness));
 return mix(satin,polished,polish*(1.60-.60*polish));
}
void main(){
 vec3 geom=normalize(N);
 vec3 view=normalize(eye-pos);
 vec2 p=uv;
 vec4 ink=texture(printMap,p/vec2(1548.,556.));
 float silver=silverPrint?texture(spotMap,p/vec2(1548.,556.)).r:0.;
 // Unmix white coverage before shading the substrate at antialiased edges.
 vec3 base=ink.rgb;
 if(silver>0.)base=clamp((base-silver)/max(1.-silver,.001),0.,1.);
 vec3 a=lin(mix(vec3(.96),base,ink.a));
 float whiteness=dot(a,vec3(.2126,.7152,.0722));
 bool sliced=attrs.z>2.9;
 bool core=attrs.z>1.5&&attrs.z<2.5;
 bool cut=attrs.z>.5;
 float wear=attrs.y;
 bool seam=pos.y>179.&&(abs(pos.z)<5.||abs(pos.x)>202.);
 vec4 pore=texture(paper,mat2(.81,.586,-.586,.81)*p/57.8);
 vec4 strand=texture(paper,p/154.7);
 vec4 pulp=texture(paper,mat2(.976,-.218,.218,.976)*p/398.5);
 vec4 stock=texture(paper,mat2(.852,.523,-.523,.852)*p/887.8);
 vec4 cloud=texture(paper,p/8124.);
 float f=pore.b-.5,m=strand.b-.5,b=pulp.b-.5;
 float flecks=(pore.a-.5)+.62*(strand.a-.5)+.18*(pulp.a-.5);
 float grain=.8*f+.62*m+.38*b+.23*(stock.b-.5)+.23*flecks;
 float fibre=1.1*(strand.a-.5)+.59*(pulp.a-.5)+.24*(stock.a-.5);
 float sheet=.6*(stock.b-.5)+.55*b+.7*m+.4*f+.16*(cloud.b-.5);
 // Very shallow, irregular flute read-through, mostly visible in raking light.
 float phase=p.x*1.133+.34*sin(p.y*.026+p.x*.018)+.12*sin(.167*p.x)+.22*cloud.b;
 float frequency=1.-smoothstep(1.4,4.,fwidth(p.x));
 float flute=sin(phase)*frequency;
 float ribs=flute*(.74+.27*sin(p.y*.043+p.x*.015)+.25*cloud.b);
 float rim=exp(-abs(uv.y-170.2)*.77);
 float crease=exp(-pow(abs(uv.y-176.)/1.26,2.));
 float lip=exp(-max(uv.y,0.)*1.6);
 float joint=exp(-max(uv.y,0.)*.29);
 float score=exp(-abs(p.y-358.2)*.79);
 float bottom=step(360.,p.y);
 float diag=bottom*min(1.,exp(-abs(p.x+p.y-806.)*.9)*step(275.,p.x)+exp(-abs(p.x+p.y-1567.)*.9)*step(1036.,p.x));
 float lockShade=1.;
 if(bottom>.5&&!cut){
    bool broad=(p.x<446.||(p.x>789.&&p.x<1207.));
    float off=pos.y>.4?1.:0.;
    float cutDist=broad?(p.x<446.?lockOutline(pos.xz,1.,208.):lockOutline(pos.xz,-1.,209.)):300.;
    float beneath=min(lockOutline(pos.xz,1.,208.),lockOutline(pos.xz,-1.,209.));
    lockShade=(1.-.78*exp(-cutDist*1.72))*(1.-off*.72*exp(-beneath*.43));
    lockShade*=1.-diag*.62;
    if(!broad)lockShade*=.86;
    wear+=.71*exp(-abs(cutDist-1.08)*1.3)+.45*diag;
 }
 float broken=clamp(.54+flecks*.67+sheet*.41+.19*sin(p.x*3.2+p.y*.27),.06,1.);
 float burnish=clamp(.94*wear+.34*rim+.31*score+.66*lip+.13*diag,0.,1.);
 vec3 du=dFdx(pos),dv=dFdy(pos);
 vec2 slope=vec2(dFdx(silver),dFdy(silver));
 vec2 a1=dFdx(p),a2=dFdy(p);
 float handed=sign(a1.x*a2.y-a1.y*a2.x);
 vec3 tangent=(du*a2.y-dv*a1.y)*handed;
 vec3 bitangent=(dv*a1.x-du*a2.x)*handed;
 vec3 n=geom;
 if(!cut&&dot(tangent,tangent)>.000001&&dot(bitangent,bitangent)>.000001){
    vec2 relief=(pore.rg-.5)*.49+(strand.rg-.5)*.20+(pulp.rg-.5)*.098+(stock.rg-.5)*.048;
    relief*=1.+.66*burnish-.12*whiteness;
    relief+=vec2(.022*ribs,.007*cos(p.y*.39+cloud.b));
    relief*=reliefScale;
    relief.y+=.045*(2.*broken-1.)*rim+.035*crease-.045*lip;
    n=normalize(geom+relief.x*normalize(tangent)+relief.y*normalize(bitangent));
 }
 // Coating and ink share fibre-scale relief. Compressed creases scatter
 // differently and tiny points of unprinted paper show through at bends.
 float rough=clamp(roughness+.118*grain+.044*(cloud.a-.5)-.056*whiteness-.102*burnish,.32,.99);
 float spec=.024+.007*whiteness+.014*burnish;
 a*=max(.72,1.+.185*grain+.073*sheet+.009*ribs);
 a+=vec3(.0026,.00256,.00265)*max(.0,1.+.71*grain+.39*sheet);
 a+=vec3(.031,.024,.016)*burnish*(.24*broken+1.35*max(0.,broken-.87));
 if(cut){
   float u=abs(geom.x)>.58?pos.z:pos.x;
   float level=sliced?clamp(attrs.z-3.,0.,1.):.54;
   float ridge=.50+(.296+.036*sin(.405*u))*sin(u*1.27+.22*sin(u*.624)+.32*sin(u*.133));
   float liner=1.-smoothstep(.096,.19,min(level,1.-level));
   float arch=1.-smoothstep(.06,.14,abs(level-ridge));
   float strength=.19+.58*arch+.94*liner;
   float fine=textureLod(paper,vec2(u*.013,level*.037),.8).b;
   float chip=textureLod(paper,vec2(u*.009,level*.023),1.2).a;
   strength*=.79+.41*chip;
   a=vec3(.161,.105,.065)*strength*(.41+fine*.81);
   if(!sliced)a*=.37;
   rough=.88;
   spec=.012;
 }
 if(core){a=vec3(.00017);spec=0.;}
 vec3 at=tableSpace(pos);
 n.y*=orient();view.y*=orient();
 vec3 key=vec3(0),fill=vec3(0),rimLight=vec3(0);
 int count=quality>1?16:(quality==1?8:2);
 for(int i=0;i<16;i++){
   if(i>=count)break;
   vec2 xi=vec2((float(i)+.5)/float(count),fract((float(i)+.5)*(count==16?.4375:count==8?.375:.5)));
   key+=direct(at,n,view,a,rough,spec,0,xi,seam);
   fill+=direct(at,n,view,a,rough,spec,1,vec2(1.-xi.y,xi.x),seam);
   rimLight+=direct(at,n,view,a,rough,spec,2,xi,seam);
 }
 vec3 radiance=(key*vec3(1.016,1.,.98)+fill*vec3(.947,.973,1.04)+rimLight*vec3(.98,.995,1.026))/float(count);
 radiance+=gather(at,n,view,a,rough,spec,seam);
 if(!cut)radiance+=vec3(.986,.993,1.)*glancing(at,n,view,rough);
 if(!cut)radiance+=.0019*max(0.,dot(n,-rightDir()))*vec3(1.,.989,.974);
 radiance+=vec3(.00066+.0035*pow(1.-max(0.,dot(n,view)),3.));
 float ao=attrs.x*(1.-.40*exp(-max(0.,at.y)*.147));
 ao*=1.-.13*crease-.20*diag;
 if(core)ao*=.12;
 if(seam&&!cut&&attrs.x<.7&&abs(pos.z)<5.)ao*=.018;
 ao*=lockShade;
 radiance*=ao*brightness;
 // Smooth photographic shoulder and a gentle black-point curve.
 vec3 over=max(radiance-.665,0.);
 radiance=min(radiance,vec3(.665))+over/(1.+over*2.88);
 vec3 rgb=displayRGB(max(vec3(.00014),radiance));
 if(!cut){
    float tooth=(.030*sheet+.027*fibre+.022*grain+.0032*ribs)*reliefScale;
    float hair=pow(max(0.,2.*pulp.a-1.),3.);
    float lipFuzz=.069*burnish*broken+.024*lip+.12*hair*(.21+burnish);
    rgb+=vec3(tooth*(.83-.38*whiteness))+vec3(1.,.96,.89)*lipFuzz*(1.-.83*whiteness);
 }
 if(!cut&&silver>0.){
    vec3 g=geom;g.y*=orient();
    // A very thin raised ink edge catches grazing light. Use the filtered
    // plate gradient in mm, not a screen-space outline around the letters.
    vec3 tx=cross(dv,geom),ty=cross(geom,du);
    float det=dot(tx,du);
    vec3 bevel=(slope.x*tx+slope.y*ty)*(.024*sign(det)/max(1.e-7,abs(det)));
    bevel*=min(1.,.07/max(.0001,length(bevel)));
    bevel.y*=orient();
    vec3 metal=silverInk(at,g,n,view,grain,sheet,flecks,burnish,bevel)*ao*brightness;
    vec3 shoulder=max(metal-.665,0.);
    metal=min(metal,vec3(.665))+shoulder/(1.+shoulder*2.88);
    vec3 foil=displayRGB(max(vec3(.00014),metal));
    rgb=mix(rgb,foil,silver);
 }
 color=vec4(rgb+(noise(gl_FragCoord.xy)-.5)*.0025,1);
}`
