#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec2 uOff; uniform vec4 uView; // cx, cy, 반폭, 회전
out vec4 outc;
// 재질: 0 젤리 1 플라스틱 2 금속 3 크림/점토 4 빛
struct H{float d;int m;vec3 c;};
#define PI 3.14159265
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float smax(float a,float b,float k){return -smin(-a,-b,k);}
float sph(vec3 p,float r){return length(p)-r;}
float ell(vec3 p,vec3 r){float k=length(p/r),k2=length(p/(r*r));return k*(k-1.)/max(k2,1e-4);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float cyl(vec3 p,float r,float h,float e){vec2 q=vec2(length(p.xz)-r+e,abs(p.y)-h+e);return min(max(q.x,q.y),0.)+length(max(q,0.))-e;}
float cap(vec3 p,vec3 a,vec3 b,float r){vec3 q=p-a,s=b-a;return length(q-s*clamp(dot(q,s)/dot(s,s),0.,1.))-r;}
float capt(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 q=p-a,s=b-a;float h=clamp(dot(q,s)/dot(s,s),0.,1.);return length(q-s*h)-mix(r1,r2,h);}
float tor(vec3 p,float R,float r){return length(vec2(length(p.xz)-R,p.y))-r;}
float cone(vec3 p,float h,float r1,float r2){vec2 q=vec2(length(p.xz),p.y);vec2 k1=vec2(r2,h),k2=vec2(r2-r1,2.*h);vec2 ca=vec2(q.x-min(q.x,q.y<0.?r1:r2),abs(q.y)-h);vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);float s=(cb.x<0.&&ca.y<0.)?-1.:1.;return s*sqrt(min(dot(ca,ca),dot(cb,cb)));}
float star2(vec2 p,float r,float rf){const vec2 k1=vec2(.809016994,-.587785252),k2=vec2(-.809016994,-.587785252);p.x=abs(p.x);p-=2.*max(dot(k1,p),0.)*k1;p-=2.*max(dot(k2,p),0.)*k2;p.x=abs(p.x);p.y-=r;vec2 ba=rf*vec2(-k1.y,k1.x)-vec2(0,1);float h=clamp(dot(p,ba)/dot(ba,ba),0.,r);return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y);}
float heart2(vec2 p){p.x=abs(p.x);if(p.y+p.x>1.)return sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-sqrt(2.)/4.;vec2 a=p-vec2(0,1),b=p-.5*max(p.x+p.y,0.);return sqrt(min(dot(a,a),dot(b,b)))*sign(p.x-p.y);}
float extr(float d,float z,float h,float r){vec2 w=vec2(d+r,abs(z)-h+r);return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void add(inout H h,float d,int m,vec3 c){if(d<h.d)h=H(d,m,c);}
vec3 hex(int c){vec3 v=vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.;return v*v;}
// 푸딩 몸통. 바닥 y=0, 높이 약 1.45
float pudding(vec3 p){float a=atan(p.x,p.z);float y=clamp(p.y/1.4,0.,1.);
 float fl=.028*cos(a*12.)*smoothstep(1.,.2,y)*smoothstep(.25,.6,length(p.xz));
 return (cone(p-vec3(0,.72,0),.52,.72,.4)-.2-fl)*.9;}
// 표면에 얼굴을 그려 넣는다
void face(inout H h,vec3 p,vec2 c,float s){if(p.z<0.||h.d>.03)return;vec2 q=(p.xy-c)/s;vec2 e=vec2(abs(q.x)-.3,q.y);
 if(length((e-vec2(.17,-.17))/vec2(.1,.06))<1.){h.m=3;h.c=mix(h.c,hex(0xff7a9a),.75);}
 if(length(e/vec2(.085,.115))<1.){h.m=1;h.c=hex(0x2a1020);if(length((vec2(q.x-sign(q.x)*.3,q.y)-vec2(.025,.045))/vec2(.034,.04))<1.){h.m=4;h.c=vec3(1);}}
 vec2 m=q-vec2(0,-.09);if(m.y<0.&&length(m/vec2(.085,.1))<1.){h.m=3;h.c=hex(m.y<-.045?0xff6b81:0x4a1022);}}
float body0(vec3 p){return pudding(p);}
//SCENE
H map(vec3 p){H h=H(1e9,0,vec3(0));scene(p,h);return h;}
vec3 nrm(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy).d+e.yyx*map(p+e.yyx).d+e.yxy*map(p+e.yxy).d+e.xxx*map(p+e.xxx).d);}
float softbox(vec3 r,vec3 d,vec2 s,float e){vec3 u=normalize(cross(vec3(0,1,0),d)),v=cross(d,u);float k=dot(r,d);if(k<=0.)return 0.;vec2 q=abs(vec2(dot(r,u),dot(r,v))/k)-s;return smoothstep(e,-e,max(q.x,q.y));}
vec3 env(vec3 r){vec3 c=mix(vec3(.42,.36,.42),vec3(.95,.97,1.05),smoothstep(-.5,.9,r.y));
 c+=vec3(1.,.97,.92)*4.*softbox(r,normalize(vec3(-.62,.75,.62)),vec2(.34,.42),.05);
 c+=vec3(.85,.92,1.)*1.6*softbox(r,normalize(vec3(.95,.35,.45)),vec2(.12,.6),.05);
 c+=vec3(1.,.8,.9)*1.2*softbox(r,normalize(vec3(.3,.5,-1.)),vec2(.7,.3),.1);return c;}
float ao(vec3 p,vec3 n){float o=0.,s=1.;for(int i=1;i<6;i++){float h=.045*float(i);o+=(h-map(p+n*h).d)*s;s*=.75;}return clamp(1.-1.7*o,0.,1.);}
float shadow(vec3 p,vec3 l){float r=1.,t=.03;for(int i=0;i<28;i++){float d=map(p+l*t).d;r=min(r,7.*d/t);t+=clamp(d,.02,.2);if(r<.005||t>3.)break;}return smoothstep(0.,1.,clamp(r,0.,1.));}
float thick(vec3 p,vec3 d){float t=.04;for(int i=0;i<26;i++){H h=map(p+d*t);if(h.d>0.&&t>.08)break;t+=max(.03,-h.d*.9);if(t>2.6)break;}return t;}
vec3 shade(vec3 p,vec3 rd,H h){
 vec3 n=nrm(p),L=normalize(vec3(-.55,.85,.6)),r=reflect(rd,n);float nv=clamp(-dot(n,rd),0.,1.),fr=pow(1.-nv,5.);
 float a=ao(p,n),sh=shadow(p+n*.012,L);vec3 base=h.c;
 float nl=clamp(dot(n,L),0.,1.);vec3 sky=mix(vec3(.55,.45,.5),vec3(1.,1.02,1.08),n.y*.5+.5);
 if(h.m==4)return base*(1.15+.5*nv);
 if(h.m==2){vec3 f=mix(base*vec3(1.05,.86,1.)+vec3(.05,.0,.05),vec3(1),fr);return env(r)*f*vec3(1.12,.95,.88)*(.4+.6*a)+base*vec3(1.,.8,1.)*.3;}
 if(h.m==0){ // 젤리: 두께만큼 짙어지고, 빛이 뚫고 나온 아래쪽이 밝다
  vec3 rf=refract(rd,n,1./1.33);float th=thick(p-n*.03,rf),tl=thick(p-n*.03,L);
  vec3 ab=-log(clamp(base,.012,.985));
  vec3 inner=exp(-ab*(.92+th*.6));
  vec3 back=env(rf*vec3(1,.6,1)).rgb*.28;
  vec3 trans=exp(-ab*(.62+tl*.55))*(.6+.4*sh);
  float glow=pow(clamp(dot(rf,-L)*.5+.5,0.,1.),2.);
  vec3 c=inner*(.45+back)+trans*(.3+.55*glow)+base*nl*sh*.42;
  c+=exp(-ab*.45)*pow(1.-nv,2.2)*.3;
  c*=mix(.72,1.,a);
  // 안쪽 기포
  vec3 q=p+rf*.0;float bub=0.;for(int i=0;i<9;i++){q+=rf*.085;vec3 g=q*6.5,id=floor(g);float k=hash(id);if(k>.86){vec3 o=fract(g)-.5-(vec3(hash(id+3.),hash(id+7.),hash(id+11.))-.5)*.5;float s=.07+.13*hash(id+5.);float l=length(o);bub+=smoothstep(s,s*.8,l)*(.16+.7*smoothstep(s*.55,s,l))*.55;}}
  c+=bub*exp(-ab*.1)*.35;
  return c+env(r)*(.045+.75*fr)*mix(.5,1.,a);}
 vec3 c=base*(sky*.62*a+vec3(1.12,1.05,.96)*nl*sh*.72);
 c+=base*base*pow(1.-nv,2.)*.25*a;
 if(h.m==1)c+=env(r)*(.035+.5*fr)*a;else c+=base*.12*a+env(r)*.12*fr*a;
 return c;}
vec4 px(vec2 f){vec2 uv=(f/uRes*2.-1.)*uView.z+uView.xy;float a=.2;
 vec3 fw=vec3(0,-sin(a),-cos(a)),up=vec3(0,cos(a),-sin(a));vec3 ro=vec3(uv.x,0,0)+up*uv.y-fw*6.;
 fw.xz*=rot(uView.w);ro.xz*=rot(uView.w);
 float t=2.;for(int i=0;i<150;i++){vec3 p=ro+fw*t;H h=map(p);if(h.d<.0012){vec3 c=shade(p,fw,h);c=1.-exp(-c*1.55);float lu=dot(c,vec3(.3,.59,.11));c=mix(vec3(lu),c,1.12);return vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1);}t+=h.d*.8;if(t>11.)break;}
 return vec4(0);}
void main(){vec2 f=gl_FragCoord.xy+uOff;vec4 s=vec4(0);for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec4 c=px(f+(vec2(i,j)-1.)/3.);s+=vec4(c.rgb*c.a,c.a);}s/=9.;outc=s;}
