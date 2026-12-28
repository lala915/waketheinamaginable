// All positions are in "art pixels": the drawing is 1092 x 1600, y down.
// Layers, back to front: ink pool, eye and mouth interiors, upper teeth, lower teeth, skin.
const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
vec2 vn2(vec2 p){return vec2(vn(p),vn(p+37.7))*2.-1.;}`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const vec2 SZ=vec2(1092.,1600.);
uniform float uT, uBoil;
${NOISE}`;

export const DISPLACE = HEAD + `
uniform mat4 uV; uniform vec4 uPr;            // art->camera; focal x,y and screen cover x,y
uniform sampler2D uField;                     // R relief, G jaw, B peel
uniform float uJaw,uRaise,uTilt,uBreath,uAgit,uTeeth,uChatter;
uniform vec2 uShift,uSmile,uBrowIn,uBrowOut,uCheek;
uniform vec4 uTwitch;                         // x,y,dx,dy
uniform float uLunge,uK,uD; uniform vec2 uSway;
uniform int uLayer;                           // 0 skin/interior, 1 upper teeth, 2 lower teeth
vec3 fld(vec2 p){return texture(uField,p/SZ).rgb;}
float ga(vec2 p,vec2 c,vec2 s){vec2 d=(p-c)/s;return exp(-dot(d,d));}
vec3 place(vec2 p,float pit,out float shade){
  vec3 f=fld(p); vec2 d=p; float z=0.;
  vec2 neg=max(-uSmile,vec2(0.)); float sulk=min(neg.x,neg.y);
  if(uLayer==0){
    d.y+=neg.x*22.*ga(p,vec2(250,1090),vec2(120,130))+neg.y*22.*ga(p,vec2(840,1090),vec2(120,130));
    d.y-=sulk*30.*ga(p,vec2(545,1170),vec2(150,190));
    d+=uSmile.x*vec2(-24.,-46.)*ga(p,vec2(216,985),vec2(105,120));
    d+=uSmile.y*vec2( 24.,-46.)*ga(p,vec2(872,1000),vec2(105,120));
    d+=uBrowIn.x *vec2(-8.,-34.)*ga(p,vec2(446,575),vec2(95,62));
    d+=uBrowIn.y *vec2( 8.,-34.)*ga(p,vec2(655,575),vec2(95,62));
    d+=uBrowOut.x*vec2(0.,-30.)*ga(p,vec2(246,640),vec2(100,60));
    d+=uBrowOut.y*vec2(0.,-30.)*ga(p,vec2(870,650),vec2(100,60));
    d.y-=uCheek.x*24.*ga(p,vec2(206,900),vec2(120,75));
    d.y-=uCheek.y*24.*ga(p,vec2(890,900),vec2(120,75));
    d+=uTwitch.zw*ga(p,uTwitch.xy,vec2(70,60));
    d.y+=uJaw*f.g; d.x-=uJaw*.07*f.g*(p.x-545.)/300.;
    // loose ink around the face crawls when it is angry
    float loose=(1.-smoothstep(.86,1.,f.b))*smoothstep(.0,.22,f.b);
    d+=uAgit*loose*22.*vn2(p*.011+vec2(uBoil*.31,-uT*.35));
  } else if(uLayer==1){ d.y+=uTeeth*10.+sulk*(pow(abs(p.x-545.)/240.,2.)*30.-22.); d.x+=uChatter; }
  else { d.y+=uJaw*.80-uTeeth*8.+sulk*(pow(abs(p.x-545.)/240.,2.)*30.-22.); d.x-=uChatter; d.x-=uJaw*.05*(p.x-545.)/300.; }
  // head: tilt, drift, breath, all pinned at the page edge
  vec2 pv=vec2(566.,1380.), r=d-pv; float a=uTilt*f.b,c=cos(a),s=sin(a);
  d=pv+vec2(c*r.x-s*r.y,s*r.x+c*r.y)+uShift*f.b;
  d+=(d-vec2(566,880))*.007*uBreath*f.b;
  float e=6.; float rx=fld(p+vec2(e,0)).r-fld(p-vec2(e,0)).r, ry=fld(p+vec2(0,e)).r-fld(p-vec2(0,e)).r;
  shade=clamp((-rx*.6-ry)*7.,-1.,1.);
  z=uRaise*(f.r*150.+f.b*22.)-pit;
  vec3 v=(uV*vec4(d,-z,1.)).xyz;
  if(uLunge>0.){
    float w=uLunge*1.25-(1.-f.b)*.25; w=clamp(w,0.,1.); w=w*w*(3.-2.*w)*smoothstep(0.,.95,f.b);
    vec2 c0=vec2(545.,1086.+uJaw*.42), q=(d-c0)*uK;
    vec3 t=vec3(q+uSway*uD,uD-(f.r*170.-pit*1.2)*uK);
    v=mix(v,t,w);
  }
  return v;
}
vec4 toClip(vec3 v){return vec4(uPr.x*uPr.z*v.x,-uPr.y*uPr.w*v.y,0.,v.z);}
`;

export const MESH_VS = DISPLACE + `
layout(location=0) in vec2 aP; uniform float uPit; out vec2 vS; out float vSh;
void main(){vS=aP;gl_Position=toClip(place(aP,uPit*smoothstep(870.,1000.,aP.y),vSh));}`;

const SAMPLE = HEAD + `
uniform mat4 uV; uniform vec4 uPr; uniform sampler2D uArt,uVid,uMA,uMB,uField,uCurve;
uniform float uRef,uWake; uniform vec3 uGain,uBias,uInk;
out vec4 o;
// the drawing at art position s: the real paper through the camera if visible, else the scan matched to the room's light
vec3 artAt(vec2 s){
  vec3 r=texture(uArt,s/SZ).rgb*uGain+uBias;
  vec4 q=uV*vec4(s,0.,1.); vec2 n=vec2(uPr.x*q.x,-uPr.y*q.y)/max(q.z,1e-3);
  vec2 e=1.-abs(n); float in_=smoothstep(0.,.03,min(e.x,e.y))*(1.-uRef)*step(0.,q.z);
  return mix(r,texture(uVid,n*.5+.5).rgb,in_);
}
vec2 boil(vec2 p,float a){return a*vn2(p*.045+uBoil*7.3);}
float cv(int row,float t){t=clamp(t,0.,1.)*63.;int i=int(t);
  return mix(texelFetch(uCurve,ivec2(i,row),0).r,texelFetch(uCurve,ivec2(min(i+1,63),row),0).r,fract(t));}
`;

export const HOLE_FS = SAMPLE + `
in vec2 vS; uniform vec4 uPupil; uniform vec2 uPupilS; uniform float uOpen;
uniform vec2 uX[3]; uniform vec2 uRest[2];
void main(){
  vec2 p=vS; float reg=0.;
  for(int i=0;i<3;i++){float t=(p.x-uX[i].x)/(uX[i].y-uX[i].x);float m=i==2?46.:34.;
    if(t>-.12&&t<1.12&&p.y>cv(i*2,t)-m&&p.y<cv(i*2+1,t)+m)reg=1.;}
  if(reg<.5)discard;
  vec4 a=texture(uMA,p/SZ),b=texture(uMB,p/SZ); float hole=smoothstep(.5,1.,max(a.r,a.g));
  float away=clamp(4.*max(textureLod(uMA,p/SZ,3.).b,max(textureLod(uMB,p/SZ,3.).r,textureLod(uMB,p/SZ,3.).g)),0.,1.);
  vec3 c=mix(artAt(p),uInk*(.92+.16*vn(p*.35)),max(away,1.-hole));
  c=min(c,uInk*1.9);
  if(p.y>930.) c*=mix(1.,.06,clamp(uOpen,0.,1.)*smoothstep(-20.,50.,p.y-cv(4,(p.x-uX[2].x)/(uX[2].y-uX[2].x))));
  for(int i=0;i<2;i++){
    vec2 off=i==0?uPupil.xy:uPupil.zw, q=(p-uRest[i]-off)/uPupilS+uRest[i];
    if(abs(q.x-uRest[i].x)<30.&&abs(q.y-uRest[i].y)<36.) c=mix(c,artAt(q),texture(uMA,q/SZ).b);
  }
  o=vec4(c,1.)*uWake;
}`;

export const TEETH_FS = SAMPLE + `
in vec2 vS; uniform int uRow; uniform float uOpen;
void main(){vec4 m=texture(uMB,vS/SZ);float a=uRow==0?m.r:m.g;if(a<.01)discard;
  vec3 c=artAt(vS+boil(vS,.9)); c=mix(c,c*c*1.15,uRef*.6); o=vec4(c,1.)*a*uWake;}`;

export const SKIN_FS = SAMPLE + `
in vec2 vS; in float vSh; uniform vec2 uX[3]; uniform vec4 uLid; uniform vec2 uSlant,uLip; uniform float uRaise,uLunge,uAgit;
// Folds skin over an opening. Lips wrinkle (the band beside them mirrors into the gap);
// upper eyelids unroll a patch of the drawing's own hatched forehead.
float tri(float x,float b){return b-abs(mod(x,2.*b)-b);}
float lid(inout vec2 p,int i,float cu,float cl,float meet,float band,inout float line,inout vec3 patch_){
  float w=uX[i].y-uX[i].x,t=(p.x-uX[i].x)/w; if(t<-.12||t>1.12)return -1.;
  float edge=smoothstep(-.12,.0,t)*(1.-smoothstep(1.,1.12,t));
  float T=cv(i*2,t),B=cv(i*2+1,t),h=B-T;
  float du=h*meet*cu*edge,dl=h*(1.-meet)*cl*edge,L=T+du,l=B-dl,y=p.y;
  if(y<=L&&y>T-60.){
    if(du<0.)p.y=y-du*smoothstep(T-60.,L,y)*.8;
    else if(y>T){ p.y=T-tri(y-T,band);
      if(i<2){float v=1.-(L-y)/max(h,60.),x=t*225.; patch_=vec3(i==0?vec2(211.+x,488.-(x-15.)*.31+v*78.):vec2(696.+x,450.+(x-20.)*.42+v*78.),smoothstep(0.,9.,y-T));} }
    line=max(line,smoothstep(8.,1.,L-y)*smoothstep(.08,.4,abs(cu))*edge);return 0.;}
  if(y>=l&&y<B+60.){
    if(dl<0.)p.y=y+dl*(1.-smoothstep(l,B+60.,y))*.8; else if(y<B)p.y=B+tri(B-y,band);
    line=max(line,smoothstep(5.,0.,y-l)*smoothstep(.1,.5,abs(cl))*edge*.7);return 0.;}
  return (t>0.&&t<1.&&y>L&&y<l)?smoothstep(0.,2.5,min(y-L,l-y)):-1.;
}
void main(){
  vec2 p=vS; vec3 pt=vec3(0.); float line=0.,h=-1.,use=0.,r,tx;
  tx=(p.x-uX[0].x)/(uX[0].y-uX[0].x);
  r=lid(p,0,uLid.x+uSlant.x*tx,uLid.y,.82,30.,line,pt); if(r>=0.){h=r;use=smoothstep(.03,.12,abs(uLid.x)+abs(uLid.y)+abs(uSlant.x));}
  else{tx=1.-(p.x-uX[1].x)/(uX[1].y-uX[1].x);
  r=lid(p,1,uLid.z+uSlant.y*tx,uLid.w,.82,30.,line,pt); if(r>=0.){h=r;use=smoothstep(.03,.12,abs(uLid.z)+abs(uLid.w)+abs(uSlant.y));}
  else{r=lid(p,2,uLip.x,uLip.y,.5,38.,line,pt); if(r>=0.){h=r;use=smoothstep(.03,.12,abs(uLip.x)+abs(uLip.y));}}}
  vec4 m=texture(uMA,p/SZ); float hole=mix(max(m.r,m.g),max(h,0.),use);
  vec3 f=texture(uField,vS/SZ).rgb; float face=smoothstep(.8,1.,f.b);
  vec3 c=artAt(p+boil(p,1.1+2.2*uAgit*(1.-face)));
  if(pt.z>0.)c=mix(c,artAt(pt.xy+boil(p,1.)),pt.z*use);
  c=mix(c,uInk,line*.9);
  c=mix(c,min(c,uInk*1.3),use*smoothstep(.35,.0,abs(hole-.5))*.5);
  c*=1.+uRaise*.34*vSh;                                                   // relief catches the light
  float sh=texture(uField,(vS-vec2(16.,26.)*uRaise)/SZ).b;
  c*=1.-uRaise*.42*smoothstep(.7,1.,sh)*(1.-face);                        // shadow it casts on its own page
  float lum=dot((c-uBias)/max(uGain,.05),vec3(.33));
  float ink=1.-smoothstep(.25,.6,lum);
  float a=(1.-hole)*smoothstep(0.,14.,min(min(vS.x,SZ.x-vS.x),min(vS.y,SZ.y-vS.y)));
  a*=mix(1.,ink,smoothstep(.12,.55,uLunge)*(1.-face));                    // paper stays behind, only ink stretches
  o=vec4(c,1.)*a*uWake;
}`;

// where the face has left the page
export const POOL_VS = DISPLACE + `
layout(location=0) in vec2 aP; out vec2 vS;
void main(){vS=aP;gl_Position=toClip((uV*vec4(aP,0.,1.)).xyz);}`;
export const POOL_FS = SAMPLE + `
in vec2 vS; uniform float uLunge;
void main(){float b=texture(uField,(vS+14.*vn2(vS*.012+uBoil*.2))/SZ).b;
  float a=smoothstep(0.,.3,uLunge)*smoothstep(.25,.75,b+.25*(vn(vS*vec2(.09,.018))-.5));
  o=vec4(uInk*.55,1.)*a*uWake;}`;

// brush strokes: stretched between page and face in a lunge, or crawling across the paper in anger
export const STROKE_VS = DISPLACE + `
layout(location=0) in vec2 aT; layout(location=1) in vec4 aA; layout(location=2) in vec2 aB;
uniform int uFlat; out vec2 vQ; out float vSeed;
void main(){
  float t=aT.x,sd=aB.x,w=aB.y,sh; vQ=vec2(t,aT.y); vSeed=sd; vec3 v,n; vec2 sc=1./(uPr.xy*uPr.zw);
  if(uFlat==1){
    vec2 dir=normalize(aA.xy-aA.zw),nn=vec2(-dir.y,dir.x); float len=smoothstep(330.,480.,aA.w)*uAgit*(110.+190.*fract(sd*7.1))*(.75+.25*sin(uT*(1.5+sd)+sd*9.));
    vec2 c=mix(aA.zw,aA.xy,.3)+dir*(t*len-18.)+nn*(vn(vec2(t*2.6+sd*31.,uT*.9+sd*5.))-.5)*120.*t;
    c+=nn*aT.y*w*.42*(1.-t)*min(uAgit*3.,1.);
    v=(uV*vec4(c,-1.,1.)).xyz; gl_Position=toClip(v); return;
  }
  vec3 a=(uV*vec4(aA.xy,0.,1.)).xyz,b=place(aA.zw,0.,sh); float sag=sin(t*3.14159);
  v=mix(a,b,t); vec4 ca=toClip(a),cb=toClip(b); vec2 d=cb.xy/cb.w-ca.xy/ca.w; d=normalize(d/sc+1e-5);
  vec2 nn=vec2(-d.y,d.x); float wig=(vn(vec2(t*3.+sd*17.,uT*2.2+sd))-.5);
  vec4 c=toClip(v); float px=w*.0024*(1.25-.85*sag);
  c.xy+=nn*sc*c.w*(wig*sag*.09+aT.y*px)*min(1.,uLunge*4.)*uPr.y*.8; gl_Position=c;
}`;
export const STROKE_FS = SAMPLE + `
in vec2 vQ; in float vSeed; uniform float uLunge,uAgit; uniform int uFlat;
void main(){float dry=vn(vec2(vQ.x*5.+vSeed*40.,vQ.y*4.+vSeed*9.+uBoil*.6));
  float e=1.-smoothstep(.55,1.,abs(vQ.y)+dry*.35);
  float a=e*smoothstep(.12,.34,dry+.25*(1.-vQ.x));
  a*=uFlat==1?smoothstep(1.,.75,vQ.x)*min(1.,uAgit*2.):smoothstep(.02,.2,uLunge);
  o=vec4(uInk,1.)*a*uWake;}`;

export const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vU; uniform vec2 uCover;
void main(){vU=aP/uCover*.5+.5;gl_Position=vec4(aP,0.,1.);}`;
export const COPY_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uVid; out vec4 o; void main(){o=vec4(texture(uVid,vU).rgb,1.);}`;
export const POST_FS = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uVid; uniform float uT,uWarp,uVig,uBlack; uniform float uAsp; out vec4 o;
${NOISE}
void main(){vec2 u=vU; float k=uWarp;
  if(k>0.){u+=k*.02*vec2(sin(u.y*23.+uT*31.)+.6*sin(u.y*61.-uT*47.),sin(u.x*19.-uT*27.));u=mix(u,vec2(.5),k*.02);}
  vec3 c=texture(uVid,u).rgb; vec2 d=(vU-.5)*vec2(min(uAsp,1.)*1.1+.2,1.2); float r=length(d);
  float edge=.46+.10*(vn(vec2(atan(d.y,d.x)*5.,uT*.5))-.5);
  c*=1.-uVig*smoothstep(edge-.24,edge+.30,r); c*=1.-uBlack; o=vec4(c,1.);}`;
