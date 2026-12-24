// Everything in the hall is lit by one hand-held light. World unit: metre.
const COMMON = /* glsl */`
precision highp float;
precision highp sampler2DShadow;
uniform vec3 uCam, uLight, uAim, uTint;
uniform float uPower, uCone0, uCone1, uSize, uNear, uFill;
uniform mat4 uShadowM;
uniform vec2 uShadowPx;      // texel size, tan(fov/2)
uniform sampler2DShadow uShadow;
uniform sampler2D uDist;     // distance to the light, metres
uniform int uTaps;

float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 disc(int i,int n,float r){ float k=float((i*7)%n); float a=k*2.39996323+r*6.2831853; return sqrt((k+.5)/float(n))*vec2(cos(a),sin(a)); }

// percentage-closer soft shadow: sharp at the contact, soft further away
float shadow(vec3 p, vec3 n, float dist){
  float slope = 1.-abs(dot(n, (uLight-p)/dist));
  vec3 q = p + n*(dist*uShadowPx.y*uShadowPx.x*(2.+7.*slope));
  vec4 c = uShadowM*vec4(q,1.); vec3 s=c.xyz/c.w;
  if(c.w<=0.||s.x<0.||s.y<0.||s.x>1.||s.y>1.) return 0.;
  float r=ign(gl_FragCoord.xy), recv=distance(q,uLight);
  float persp=1./(2.*uShadowPx.y*c.w);
  float search=uSize*1.6*persp, sum=0., cnt=0.;
  int bt = uTaps>20?16:uTaps>12?10:6;
  for(int i=0;i<bt;i++){
    float b=texture(uDist, s.xy+disc(i,bt,.13)*search).r;
    if(b<recv-.0015-recv*.002){ sum+=b; cnt+=1.; }
  }
  if(cnt<.5) return 1.;
  float blk=sum/cnt, pen=uSize*(recv-blk)/max(blk,.02);
  float rad=clamp(pen*persp, uShadowPx.x*1.25, .06);
  // A fixed ring, the same for every pixel, decides whether we are in a penumbra at all; its edge stays clean.
  float ring=0.;
  for(int i=0;i<6;i++){ float a=float(i)*1.0471976; ring+=texture(uShadow, vec3(s.xy+vec2(cos(a),sin(a))*rad, s.z-.00002)); }
  if(ring<.001||ring>5.999) return ring/6.;
  float acc=0., n1=float(uTaps);
  for(int i=0;i<uTaps;i++){
    acc+=texture(uShadow, vec3(s.xy+disc(i,uTaps,r)*rad, s.z-.00002));
  }
  return acc/n1;
}
float cone(vec3 l){ return smoothstep(uCone1,uCone0,dot(-l,normalize(uAim-uLight))); }
float ggx(float nh,float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(3.14159*d*d); }
float vis(float nl,float nv,float a){ float k=a*.5+.0001; return .25/((nl*(1.-k)+k)*(nv*(1.-k)+k)); }

vec3 film(vec3 x){            // filmic curve with a long, quiet toe
  float l=max(x.r,max(x.g,x.b)); vec3 h=x/max(l,1e-6);      // roll off by brightness so lit stone keeps its colour
  float m=l*1.5; m=m*(m+.004)/(m*(m*.96+.55)+.085);
  vec3 c=mix(h,vec3(1.),smoothstep(.55,1.3,m)*.45)*m;
  return pow(clamp(c,0.,1.),vec3(1./2.2));
}
vec3 finish(vec3 c){          // triangular dither, so black never bands
  float a=ign(gl_FragCoord.xy), b=ign(gl_FragCoord.xy+vec2(47.,17.));
  return film(c)+(a+b-1.)/255.;
}`

export const statueVert = /* glsl */`
in vec4 aPos; in vec4 aNor; in vec4 aCol;
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec3 uMin; uniform float uScale, uMirror;
out vec3 vP, vO; out vec3 vN, vS; out vec2 vB; out vec3 vC;
vec3 unoct(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); float t=max(-n.z,0.); n.xy+=mix(vec2(t),vec2(-t),step(0.,n.xy)); return normalize(n); }
void main(){
  vec3 o=uMin+aPos.xyz*uScale; vO=o;
  vec4 w=modelMatrix*vec4(o,1.); vP=w.xyz;
  mat3 m=mat3(modelMatrix); vN=m*unoct(aNor.xy/32752.); vS=m*unoct(aNor.zw/32736.);
  float hi=floor(aPos.w/256.); vB=vec2(aPos.w-hi*256.,hi)/254.; vC=aCol.rgb;
  w.y=mix(w.y,-w.y,uMirror);
  gl_Position=projectionMatrix*viewMatrix*w;
}`

export const statueFrag = COMMON + /* glsl */`
in vec3 vP, vO; in vec3 vN, vS; in vec2 vB; in vec3 vC;
uniform sampler2D uStone; uniform float uHasCol, uTile, uGrain, uMirror;
out vec4 o;
void main(){
  vec3 L=uLight-vP; float d=length(L); L/=d;
  vec3 V=normalize(vec3(uCam.x,uMirror>.5?-uCam.y:uCam.y,uCam.z)-vP);
  float fade=uMirror>.5?exp(-vP.y*2.2):1.;
  float att=uPower/(d*d+.004)*cone(L)*fade;
  vec3 N=normalize(vN), S=normalize(vS);
  if(att<.00004){ o=vec4(finish(vec3(uFill*.4*vB.x)*fade),1.); return; }

  // real stone texture, projected from three sides
  vec3 w=pow(abs(S),vec3(4.)); w/=w.x+w.y+w.z; vec3 q=vO*uTile;
  vec3 tx=texture(uStone,q.zy).rgb*w.x+texture(uStone,q.xz+.37).rgb*w.y+texture(uStone,q.xy+.71).rgb*w.z;
  vec3 fine=texture(uStone,(w.z>w.x?q.xy:q.zy)*6.1).rgb;
  float vein=tx.r, grain=(tx.b-.67)+(fine.b-.67)*.6;

  vec3 stone=vec3(.80,.775,.735)*mix(.74,1.03,smoothstep(.72,.97,vein));
  vec3 real=pow(vC,vec3(2.2))*1.22;
  vec3 alb=mix(stone,real*mix(.93,1.02,vein),uHasCol);

  // crystal grain: a tiny tilt of the normal, fading before it can alias
  vec3 dx=dFdx(vP), dy=dFdy(vP); float px=length(dx)+length(dy);
  float h=(fine.b*.6+tx.b)*uGrain*smoothstep(.0011,.0001,px);
  vec3 r1=cross(dy,N), r2=cross(N,dx); float det=dot(dx,r1);
  vec3 Ng=normalize(N-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)/max(abs(det),1e-12));

  float ao=vB.x, thin=vB.y;
  float sh=shadow(vP+(S+L)*uGrain*4.5,N,d);   // clears the coarser mesh that casts the shadow

  // light travels inside marble: red furthest, blue least.
  vec3 nl=vec3(dot(normalize(mix(Ng,S,.82)),L),dot(normalize(mix(Ng,S,.55)),L),dot(normalize(mix(Ng,S,.30)),L));
  vec3 wr=vec3(.15,.085,.05);
  vec3 dif=max((nl+wr)/(1.+wr),0.); dif*=dif/(dif+.05)*1.05;
  float geo=smoothstep(-.12,.12,dot(N,L));
  vec3 shc=pow(vec3(sh),vec3(.78,.96,1.12));
  vec3 lit=dif*shc*mix(.35,1.,geo);

  // thin edges glow when the light is behind them
  float back=pow(clamp(dot(V,-normalize(L+S*.35)),0.,1.),2.5);
  vec3 trans=vec3(1.,.55,.27)*thin*thin*(back*.55+.10*clamp(.5-.5*dot(S,L),0.,1.))*(.35+.65*sh);

  // light returned by the lit stone nearby and by the floor
  float bounce=ao*ao*(.030+.045*clamp(.5+.5*dot(S,L),0.,1.)+.02*clamp(-S.y*.5+.5,0.,1.));

  float rough=clamp(.30+tx.g*.24+(1.-ao)*.18+grain*.12,.24,.8), a=rough*rough;
  vec3 H=normalize(L+V); float nv=max(dot(Ng,V),.05), nld=max(dot(Ng,L),0.), nh=max(dot(Ng,H),0.);
  float F=.042+.958*pow(1.-max(dot(V,H),0.),5.);
  float sp=(ggx(nh,a)*vis(nld,nv,a)*1.25+ggx(nh,min(a*2.8,1.))*vis(nld,nv,a)*.35)*F*nld*sh*mix(.4,1.,ao);

  vec3 c=alb*(lit*mix(.72,1.,ao)+trans+bounce*mix(vec3(1.05,.95,.86),vec3(1.),ao))*.3183+vec3(sp);
  c=c*att*uTint+alb*uFill*ao*vec3(.75,.88,1.)*fade;
  o=vec4(finish(c),1.);
}`

export const blockVert = /* glsl */`
in vec3 position, normal; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uMirror;
out vec3 vP, vN;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=mat3(modelMatrix)*normal; w.y=mix(w.y,-w.y,uMirror); gl_Position=projectionMatrix*viewMatrix*w; }`

export const blockFrag = COMMON + /* glsl */`
in vec3 vP, vN; uniform sampler2D uStone; uniform float uMirror; out vec4 o;
void main(){
  vec3 L=uLight-vP; float d=length(L); L/=d; vec3 V=normalize(uCam-vP), N=normalize(vN);
  float fade=uMirror>.5?exp(-vP.y*2.2):1., att=uPower/(d*d+.004)*cone(L)*fade;
  vec3 w=pow(abs(N),vec3(6.)); w/=w.x+w.y+w.z; vec3 q=vP*1.3;
  vec3 t=texture(uStone,q.zy).rgb*w.x+texture(uStone,q.xz).rgb*w.y+texture(uStone,q.xy).rgb*w.z;
  vec3 alb=vec3(.105,.099,.092)*mix(.55,1.1,smoothstep(.7,1.,t.r));
  float nl=max(dot(N,L),0.), sh=nl>0.?shadow(vP,N,d):0.;
  float a=.12+t.g*.16; vec3 H=normalize(L+V); float nv=max(dot(N,V),.05), nh=max(dot(N,H),0.);
  float F=.04+.96*pow(1.-max(dot(V,H),0.),5.);
  float occ=mix(.35,1.,smoothstep(0.,.25,vP.y));
  vec3 c=(alb*(nl*sh+.05*occ)*.3183+ggx(nh,a)*vis(nl,nv,a)*F*nl*sh)*att*uTint;
  o=vec4(finish(c),1.);
}`

export const floorFrag = COMMON + /* glsl */`
in vec3 vP, vN; uniform sampler2D uFloor; out vec4 o;
void main(){
  vec3 L=uLight-vP; float d=length(L); L/=d; vec3 V=normalize(uCam-vP);
  vec4 t=texture(uFloor,vP.xz*.42);
  vec3 N=normalize(vec3((t.r-.5)*.9,1.,-(t.g-.5)*.9));
  float att=uPower/(d*d+.004)*cone(L);
  float nl=max(dot(N,L),0.), sh=shadow(vP,vec3(0.,1.,0.),d);
  float a=mix(.40,.14,smoothstep(.1,.4,t.b)); vec3 H=normalize(L+V); float nv=max(dot(N,V),.03), nh=max(dot(N,H),0.);
  float F=.04+.96*pow(1.-max(dot(V,H),0.),5.);
  vec3 alb=vec3(.92,.96,1.)*t.b*t.b*.62;
  vec3 c=(alb*(nl*sh+.03)*.3183+ggx(nh,a)*vis(nl,nv,a)*F*nl*sh)*att*uTint;
  // the mirrored hall was drawn first; the floor lets a little of it through
  float fr=.05+.62*pow(1.-max(V.y,0.),4.);
  float refl=fr*mix(.6,1.,smoothstep(.12,.3,t.b));
  vec3 f=film(c)+(ign(gl_FragCoord.xy)+ign(gl_FragCoord.xy+vec2(47.,17.))-1.)/255.;
  o=vec4(f,refl);
}`

export const casterVert = /* glsl */`
in vec4 aPos; in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 uMin; uniform float uScale, uPacked; out vec3 vP;
void main(){ vec3 p=uPacked>.5?uMin+aPos.xyz*uScale:position; vec4 w=modelMatrix*vec4(p,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`
export const casterFrag = /* glsl */`
precision highp float; in vec3 vP; uniform vec3 uLight; out vec4 o; void main(){ o=vec4(distance(vP,uLight),0.,0.,1.); }`
