// Positions are in "art pixels": the scan's long side is 1600, y down. uS scales face-sized constants.
// Layers, back to front: ink pool, stretched strokes, mouth dark, upper mouth, lower mouth, skin.
const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
vec2 vn2(vec2 p){return vec2(vn(p),vn(p+37.7))*2.-1.;}`;
const PARTS = 6;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uSZ; uniform float uS,uT,uBoil;
uniform int uPn; uniform vec4 uPc[${PARTS}],uPp[${PARTS}]; uniform float uPa[${PARTS}];   // parts: centre+radius; pivot, kind, phase; strength
${NOISE}
float part(int i,vec2 p){return 1.-smoothstep(.5,1.2,length((p-uPc[i].xy)/uPc[i].zw));}`;

export const DISPLACE = HEAD + `
uniform mat4 uV; uniform vec4 uPr;            // art->camera; focal x,y and screen cover x,y
uniform sampler2D uField;                     // R relief, G jaw, B peel
uniform vec2 uAx,uHc,uPv; uniform vec4 uMC,uBL,uBR,uCh;   // face axis, head centre, neck; mouth corners, brows, cheeks
uniform float uWiden,uJaw,uRaise,uTilt,uBreath,uAgit,uTeeth,uChatter,uTempo;
uniform vec2 uShift,uSmile,uBrowIn,uBrowOut,uCheek;
uniform vec4 uTwitch,uF;                      // twitch x,y,dx,dy; strike focus x,y,-,jaw share
uniform float uLunge,uK,uD; uniform vec2 uSway;
uniform int uLayer;                           // 0 skin, 1 upper mouth, 2 lower mouth
vec3 fld(vec2 p){return texture(uField,p/uSZ).rgb;}
float ga(vec2 p,vec2 c,vec2 s){vec2 d=(p-c)/(s*uS);return exp(-dot(d,d));}
vec2 rot(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x-s*v.y,s*v.x+c*v.y);}
vec3 place(vec2 p,float pit,out float shade){
  vec3 f=fld(p); vec2 d=p,dn=uAx,rt=vec2(uAx.y,-uAx.x); float z=0.;
  vec2 neg=max(-uSmile,vec2(0.)); float sulk=min(neg.x,neg.y); vec2 mc=(uMC.xy+uMC.zw)*.5; float mw=max(distance(uMC.xy,uMC.zw)*.5,1.);
  if(uLayer==0){
    d+=uS*uSmile.x*(-24.*rt-46.*dn)*ga(p,uMC.xy,vec2(105,120))+uS*uSmile.y*(24.*rt-46.*dn)*ga(p,uMC.zw,vec2(105,120));
    d-=uS*sulk*26.*dn*ga(p,mc,vec2(150,130));
    d+=uS*uBrowIn.x*(-8.*rt-34.*dn)*ga(p,uBL.xy,vec2(95,62))+uS*uBrowIn.y*(8.*rt-34.*dn)*ga(p,uBR.xy,vec2(95,62));
    d-=uS*30.*dn*(uBrowOut.x*ga(p,uBL.zw,vec2(100,60))+uBrowOut.y*ga(p,uBR.zw,vec2(100,60)));
    d-=uS*24.*dn*(uCheek.x*ga(p,uCh.xy,vec2(120,75))+uCheek.y*ga(p,uCh.zw,vec2(120,75)));
    d+=uTwitch.zw*uS*ga(p,uTwitch.xy,vec2(70,60));
    d+=uJaw*f.g*dn; d-=rt*uJaw*.07*f.g*dot(p-mc,rt)/mw;
  } else { float e=dot(p-mc,rt)/mw,arc=sulk*uS*(e*e*28.-20.);
    if(uLayer==1){d+=dn*(uTeeth*10.*uS+arc);d+=rt*uChatter*uS;} else {d+=dn*(uJaw*.86-uTeeth*8.*uS+arc);d-=rt*(uChatter*uS+uJaw*.05*e);} }
  { vec2 q=p-mc; float g=exp(-dot(q,q)/(mw*mw*3.2)); d+=rt*dot(q,rt)*uWiden*(uLayer==0?g:exp(-pow(dot(q,rt)/mw,2.)/3.2)); }   // a small mouth tears wider
  float loose=(1.-smoothstep(.86,1.,f.b))*smoothstep(.0,.22,f.b);
  if(uLayer==0)d+=uAgit*loose*22.*vn2(p*.011+vec2(uBoil*.31,-uT*.35));
  // moving parts: wings, flames, hair, towers, petals
  for(int i=0;i<uPn;i++){ float w=part(i,p)*smoothstep(0.,.12,f.b),a=uPa[i],k=uPp[i].z,ph=uPp[i].w,tt=uT*uTempo; if(w<=0.||a==0.)continue; vec2 pv=uPp[i].xy,q=d-pv;
    if(k<.5)d+=(rot(q,a*.14*w*sin(tt*1.1+ph))-q);                                             // sway
    else if(k<1.5){float s=.5+.5*sin(tt*3.1+ph);s=s*s*(3.-2.*s);d-=q*vec2(.42,.12)*a*w*s;z+=a*w*s*length(q)*.45;}  // flap
    else if(k<2.5){vec2 r=uPc[i].xy-pv;float l=max(length(r),1.);vec2 u=r/l;float s=dot(q,u);d+=vec2(-u.y,u.x)*a*w*18.*sin(s*.022-tt*2.6+ph)*smoothstep(0.,uPc[i].w,abs(s)+uPc[i].w*.25);}  // ripple
    else if(k<3.5){float s=pow(.5+.5*sin(tt*1.7+ph),3.);d+=(p-uPc[i].xy)*a*w*.13*s;z+=a*w*s*46.;}  // pulse
    else if(k<4.5)d+=rot(d-uPc[i].xy,a*.34*w*w*sin(tt*.8+ph))-(d-uPc[i].xy);                    // twist
  }
  // the whole: tilt, drift, breath, all pinned at the page edge
  vec2 r=d-uPv; d=uPv+rot(r,uTilt*f.b)+uShift*uS*f.b; d+=(d-uHc)*.007*uBreath*f.b;
  float e=6.; float rx=fld(p+vec2(e,0)).r-fld(p-vec2(e,0)).r, ry=fld(p+vec2(0,e)).r-fld(p-vec2(0,e)).r;
  shade=clamp((-rx*.6-ry)*7.,-1.,1.);
  z+=uS*uRaise*(f.r*150.+f.b*22.)-pit;
  vec3 v=(uV*vec4(d,-z,1.)).xyz;
  if(uLunge>0.){
    float w=uLunge*1.25-(1.-f.b)*.25; w=clamp(w,0.,1.); w=w*w*(3.-2.*w)*smoothstep(0.,.95,f.b);
    vec2 c0=uF.xy+dn*uJaw*.42*uF.w, q=(d-c0)*uK;
    vec3 t=vec3(q+uSway*uD,uD-(f.r*170.*uS-pit*1.2)*uK);
    v=mix(v,t,w);
  }
  return v;
}
vec4 toClip(vec3 v){return vec4(uPr.x*uPr.z*v.x,-uPr.y*uPr.w*v.y,0.,v.z);}
`;
export const MESH_VS = DISPLACE + `
layout(location=0) in vec2 aP; uniform float uPit; out vec2 vS; out float vSh;
void main(){vS=aP*uSZ;gl_Position=toClip(place(vS,uPit,vSh));}`;

const SAMPLE = HEAD + `
uniform mat4 uV; uniform vec4 uPr; uniform sampler2D uArt,uVid,uField,uCurve;
uniform float uRef,uWake; uniform vec3 uGain,uBias,uInk,uPaper; out vec4 o;
vec3 artAt(vec2 s){                                   // the real page through the camera if visible, else the scan in the room's light
  vec3 r=texture(uArt,s/uSZ).rgb*uGain+uBias;
  vec4 q=uV*vec4(s,0.,1.); vec2 n=vec2(uPr.x*q.x,-uPr.y*q.y)/max(q.z,1e-3);
  vec2 e=1.-abs(n); float in_=smoothstep(0.,.03,min(e.x,e.y))*(1.-uRef)*step(0.,q.z);
  return mix(r,texture(uVid,n*.5+.5).rgb,in_);
}
vec2 boil(vec2 p,float a){return a*vn2(p*.045+uBoil*7.3);}
float cv(int row,float t){t=clamp(t,0.,1.)*63.;int i=int(t);
  return mix(texelFetch(uCurve,ivec2(i,row),0).r,texelFetch(uCurve,ivec2(min(i+1,63),row),0).r,fract(t));}
uniform vec2 uX[3];                                    // x range of each eye and of the mouth
float along(int i,float x){return (x-uX[i].x)/max(uX[i].y-uX[i].x,1.);}`;

export const HOLE_FS = SAMPLE + `
in vec2 vS; uniform float uOpen,uGap;
void main(){float t=along(2,vS.x);if(uGap<=0.||t<-.1||t>1.1||vS.y<cv(4,t)-34.*uS||vS.y>cv(5,t)+34.*uS)discard;
  o=vec4(uInk*mix(.8,.05,clamp(uOpen*1.4,0.,1.)),1.)*uWake*uGap;}`;

// The drawn mouth splits along the bite. Where no teeth were drawn, some are scratched in, paper-white, as it opens.
export const TEETH_FS = SAMPLE + `
in vec2 vS; uniform int uRow; uniform float uOpen,uGap,uGrow,uDrawn,uBite,uTooth,uCount;
void main(){
  vec2 p=vS; float t=along(2,p.x); if(t<0.||t>1.)discard; float T=cv(4,t),B=cv(5,t),y0=cv(6,t); vec4 c=vec4(0.);
  if(uDrawn>.5){float in_=smoothstep(0.,2.,p.y-T)*smoothstep(0.,2.,B-p.y),half_=uRow==0?smoothstep(1.,-1.,p.y-y0):smoothstep(-1.,1.,p.y-y0);
    c=vec4(artAt(p+boil(p,.9)),1.)*in_*half_;}
  if(uGrow>.01){
    float n=t*uCount,i=floor(n),x=fract(n)*2.-1.,rn=h1(vec2(i,float(uRow)+3.)),mid=1.-pow(abs(t*2.-1.),2.4);
    float len=max(uS*.62,(uX[2].y-uX[2].x)*.0021)*uGrow*(uTooth<.5?95.+85.*rn:uTooth<1.5?60.+20.*rn:46.+130.*step(.72,rn))*mid*(uRow==0?1.:.82);
    float s=uRow==0?p.y-T+6.*uS:B+6.*uS-p.y,u=s/max(len,1.),wd=uTooth<.5?1.-u:uTooth<1.5?sqrt(max(0.,1.-u*u*u*u))*.95:1.-u*u*.9;
    wd*=.93; float wob=.10*(vn(vec2(s*.09,i+uBoil*.2))-.5),edge=(wd-abs(x+wob)),a=smoothstep(0.,.06,edge)*step(0.,s)*step(u,1.);
    float line=smoothstep(.22,.05,edge)+smoothstep(.55,.0,u)*.55*smoothstep(.45,.62,vn(vec2(x*7.+i*3.,s*.035/uS)))+smoothstep(.6,.75,vn(vec2(x*16.+i,s*.02/uS)))*.35;
    vec3 k=mix(uPaper*.96,uInk,clamp(line,0.,1.)); c=mix(c,vec4(k,1.),a);
  }
  if(c.a<.01)discard; o=c*uWake;}`;

export const SKIN_FS = SAMPLE + `
in vec2 vS; in float vSh; uniform vec4 uLid,uEyes[2],uGz; uniform vec2 uSlant,uLip,uKind,uAper; uniform float uRaise,uLunge,uAgit,uGap,uDrawn,uGlint,uTear;
float tri(float x,float b){return b-abs(mod(x,2.*b)-b);}
// Folds skin over an opening: the band beside it mirrors into the gap, like a crease.
float lid(inout vec2 p,int i,float cu,float cl,float meet,float band,inout float line){
  float t=along(i,p.x); if(t<-.12||t>1.12)return -1.;
  float edge=smoothstep(-.12,.0,t)*(1.-smoothstep(1.,1.12,t)),T=cv(i*2,t),B=cv(i*2+1,t),h=B-T,R=max(60.*uS,h*.4);
  float du=h*meet*cu*edge,dl=h*(1.-meet)*cl*edge,L=T+du,l=B-dl,y=p.y;
  if(y<=L&&y>T-R){ if(du<0.)p.y=y-du*smoothstep(T-R,L,y)*.8; else if(y>T)p.y=T-tri(y-T,band);
    line=max(line,smoothstep(8.*uS,uS,L-y)*smoothstep(.08,.4,abs(cu))*edge);return 0.;}
  if(y>=l&&y<B+R){ if(dl<0.)p.y=y+dl*(1.-smoothstep(l,B+R,y))*.8; else if(y<B)p.y=B+tri(B-y,band);
    line=max(line,smoothstep(5.*uS,0.,y-l)*smoothstep(.1,.5,abs(cl))*edge*.7);return 0.;}
  return (t>0.&&t<1.&&y>L&&y<l)?smoothstep(0.,2.5,min(y-L,l-y)):-1.;
}
void main(){
  vec2 p=vS; float line=0.,hole=0.,dark=0.,glint=0.,tear=0.;
  for(int i=0;i<2;i++){ float k=i==0?uKind.x:uKind.y; if(k<.5)continue;
    vec4 E=uEyes[i]; float tx=along(i,p.x); if(i==1)tx=1.-tx; vec2 g=i==0?uGz.xy:uGz.zw; float inn=-1.;
    float lu=i==0?uLid.x:uLid.z,ll=i==0?uLid.y:uLid.w; if(lu>0.)lu=max(0.,(lu-.12)/.88); if(k>1.5&&k<2.5){lu=0.;ll=0.;} // an empty socket has no lid: its light goes out instead
    if(k<2.5)inn=lid(p,i,lu+(i==0?uSlant.x:uSlant.y)*tx,ll,.82,max(9.*uS,E.w*.42),line);
    vec2 q=(p-E.xy)/E.zw; float rr=dot(q,q);
    if(k<1.5){ if(inn>0.&&rr<1.){float w=1.-rr;p-=g*w*w;} }
    else { float ap=k<2.5?step(0.,inn-.01):0.;
      if(k>2.5){float a=(i==0?uAper.x:uAper.y)*(1.-clamp(i==0?uLid.x:uLid.z,0.,1.)); if(abs(q.x)<1.&&a>.01){float hh=a*sqrt(1.-q.x*q.x)*(1.+.14*(vn(vec2(p.x*.06,uBoil))-.5)); ap=smoothstep(0.,.12,hh-abs(q.y)); dark=max(dark,ap);}}
      vec2 z=(p-E.xy-g)/(max(E.z*.13,7.*uS)*vec2(1.,1.35)); glint=max(glint,ap*smoothstep(1.,.75,abs(z.x)+abs(z.y)+.25*(vn(p*.2)-.5))*uGlint*(k<2.5?1.-smoothstep(.2,.8,i==0?uLid.x:uLid.z):1.)); }
    if(uTear>0.)for(int j=0;j<3;j++){float fj=float(j),x0=E.x+(fj-1.)*.5*E.z+(vn(vec2(vS.y*.018/uS,fj+float(i)*7.))-.5)*16.*uS,len=uS*(230.+260.*h1(vec2(fj,float(i)+2.)))*smoothstep(fj*.18,1.,uTear),y=vS.y-E.y-E.w*.7;
      float w=uS*(2.2+2.6*h1(vec2(fj+5.,float(i))))*(1.+1.4*smoothstep(len-26.*uS,len,y)); tear=max(tear,step(0.,y)*step(y,len)*smoothstep(w+1.5,w-1.,abs(vS.x-x0)+vn(vS*.12)*2.*uS));}
  }
  if(uGap>0.||uDrawn>.5){ float h=lid(p,2,uDrawn>.5?uLip.x:0.,uDrawn>.5?uLip.y:0.,.5,38.*uS,line); hole=max(h,0.)*(uDrawn>.5?1.:uGap); }
  vec3 f=texture(uField,vS/uSZ).rgb; float face=smoothstep(.8,1.,f.b);
  vec3 c=artAt(p+boil(p,1.1+2.2*uAgit*(1.-face)));
  for(int i=0;i<uPn;i++){ float k=uPp[i].z; if(k<4.5)continue; float w=part(i,vS)*uPa[i]; if(w<=0.)continue;
    if(k<5.5){float col=vn(vec2(vS.x*.05,float(i)*9.)); for(int j=1;j<6;j++)c=min(c,artAt(p-vec2(0.,float(j)*w*22.*uS*col*col*(.8+.3*sin(uT*.6+col*9.))))+.05*float(j)*uPaper);}  // drip
    else {float l=dot((c-uBias)/max(uGain,.05),vec3(.33)),n=vn(vec2(uT*6.,uPp[i].w))*.7+.3*vn(vec2(uT*17.,uPp[i].w));c*=1.+w*smoothstep(.35,.8,l)*(n-.62)*.8;} }  // flicker
  c=mix(c,uInk*.8,max(line*.9,dark)); c=mix(c,uPaper,glint); c=mix(c,uInk,tear*.92);
  c*=1.+uRaise*.34*vSh;
  float sh=texture(uField,(vS-vec2(16.,26.)*uRaise)/uSZ).b; c*=1.-uRaise*.3*smoothstep(.45,1.,sh)*(1.-face);
  float lum=dot((c-uBias)/max(uGain,.05),vec3(.33)),ink=1.-smoothstep(.25,.6,lum);
  float a=(1.-hole)*smoothstep(0.,14.,min(min(vS.x,uSZ.x-vS.x),min(vS.y,uSZ.y-vS.y)));
  a*=mix(1.,ink,smoothstep(.12,.55,uLunge)*(1.-face));
  o=vec4(c,1.)*a*uWake;
}`;

export const POOL_VS = DISPLACE + `
layout(location=0) in vec2 aP; out vec2 vS; void main(){vS=aP*uSZ;gl_Position=toClip((uV*vec4(vS,0.,1.)).xyz);}`;
export const POOL_FS = SAMPLE + `
in vec2 vS; uniform float uLunge;
void main(){float b=texture(uField,(vS+14.*vn2(vS*.012+uBoil*.2))/uSZ).b;
  float a=smoothstep(0.,.3,uLunge)*smoothstep(.25,.75,b+.25*(vn(vS*vec2(.09,.018))-.5)); o=vec4(uInk*.55,1.)*a*uWake;}`;

export const STROKE_VS = DISPLACE + `
layout(location=0) in vec2 aT; layout(location=1) in vec4 aA; layout(location=2) in vec2 aB;
uniform int uFlat; out vec2 vQ; out float vSeed;
void main(){
  float t=aT.x,sd=aB.x,w=aB.y,sh; vQ=vec2(t,aT.y); vSeed=sd; vec2 sc=1./(uPr.xy*uPr.zw);
  if(uFlat==1){
    vec2 dir=normalize(aA.xy-aA.zw+1e-4),nn=vec2(-dir.y,dir.x); float len=uAgit*(110.+190.*fract(sd*7.1))*(.75+.25*sin(uT*(1.5+sd)+sd*9.));
    vec2 c=mix(aA.zw,aA.xy,.3)+dir*(t*len-18.)+nn*(vn(vec2(t*2.6+sd*31.,uT*.9+sd*5.))-.5)*120.*t; c+=nn*aT.y*w*.42*(1.-t)*min(uAgit*3.,1.);
    gl_Position=toClip((uV*vec4(c,-1.,1.)).xyz); return;
  }
  vec3 a=(uV*vec4(aA.xy,0.,1.)).xyz,b=place(aA.zw,0.,sh),v=mix(a,b,t); float sag=sin(t*3.14159);
  vec4 ca=toClip(a),cb=toClip(b); vec2 d=normalize((cb.xy/cb.w-ca.xy/ca.w)/sc+1e-5),nn=vec2(-d.y,d.x); float wig=(vn(vec2(t*3.+sd*17.,uT*2.2+sd))-.5);
  vec4 c=toClip(v); c.xy+=nn*sc*c.w*(wig*sag*.09+aT.y*w*.0024*(1.25-.85*sag))*min(1.,uLunge*4.)*uPr.y*.8; gl_Position=c;
}`;
export const STROKE_FS = SAMPLE + `
in vec2 vQ; in float vSeed; uniform float uLunge,uAgit; uniform int uFlat;
void main(){float dry=vn(vec2(vQ.x*5.+vSeed*40.,vQ.y*4.+vSeed*9.+uBoil*.6)),e=1.-smoothstep(.55,1.,abs(vQ.y)+dry*.35),a=e*smoothstep(.12,.34,dry+.25*(1.-vQ.x));
  a*=uFlat==1?smoothstep(1.,.75,vQ.x)*min(1.,uAgit*2.):smoothstep(.02,.2,uLunge); o=vec4(uInk,1.)*a*uWake;}`;

export const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vU; uniform vec2 uCover;
void main(){vU=aP/uCover*.5+.5;gl_Position=vec4(aP,0.,1.);}`;
export const COPY_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uVid; out vec4 o; void main(){o=vec4(texture(uVid,vU).rgb,1.);}`;
export const POST_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uVid; uniform float uT,uWarp,uVig,uBlack,uAsp,uFlood,uStare; uniform vec2 uAt; uniform vec3 uPaper; out vec4 o;
${NOISE}
float eye(vec2 q,float open,vec2 look,out float g){float h=open*.52*sqrt(max(0.,1.-q.x*q.x))*(1.+.18*(vn(vec2(q.x*6.,floor(uT*7.)))-.5));
  float rim=smoothstep(.10,.0,abs(abs(q.y)-h))*step(abs(q.x),1.)*step(.02,open)*(.55+.45*vn(q*9.+floor(uT*7.)));vec2 z=(q-look)/vec2(.13,.2);g=smoothstep(1.,.7,abs(z.x)+abs(z.y))*step(abs(q.y),h);return rim;}
void main(){vec2 u=vU; float k=uWarp;
  if(k>0.){u+=k*.02*vec2(sin(u.y*23.+uT*31.)+.6*sin(u.y*61.-uT*47.),sin(u.x*19.-uT*27.));u=mix(u,vec2(.5),k*.02);}
  vec3 c=texture(uVid,u).rgb; vec2 a1=vec2(min(uAsp,1.)*1.1+.2,1.2),d=(vU-.5)*a1; float r=length(d);
  float edge=.46+.10*(vn(vec2(atan(d.y,d.x)*5.,uT*.5))-.5); c*=1.-uVig*smoothstep(edge-.24,edge+.30,r);
  if(uFlood>0.){vec2 w=(vU-uAt)*vec2(uAsp,1.);float l=length(w),an=atan(w.y,w.x),n=vn(vec2(an*3.5+3.,l*4.-uT*.4))*.34+vn(vec2(an*13.,l*11.))*.13+vn(w*42.)*.04;
    float R=uFlood*(max(uAsp,1.)+.75);c=mix(c,vec3(.018,.015,.013),smoothstep(0.,.05,R-l-n*min(1.,uFlood*3.)));
    if(uStare>0.){float s=min(uAsp,1.),g1,g2;vec2 m=(vU-.5)*vec2(uAsp,1.)/s,lk=.12*vec2(sin(uT*1.3),sin(uT*.9)*.5);float e1=eye((m-vec2(-.21,.02))/.15,uStare,lk,g1),e2=eye((m-vec2(.21,.02))/.15,uStare,lk,g2);c=mix(c,uPaper,clamp(max(max(e1,e2),max(g1,g2)),0.,1.));} }
  c*=1.-uBlack; o=vec4(c,1.);}`;
