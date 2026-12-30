const J=(c)=>`add(h,pudding(p),0,hex(${c}));`;
const leaf=(a,x,y,z,c)=>`{vec3 q=p-vec3(${x},${y},${z});q.xy*=rot(${a});add(h,ell(q-vec3(.17,0,0),vec3(.2,.045,.11)),1,hex(${c}));}`;
export const heroes=[
 // 딸기: 생크림과 딸기
 `${J("0xff5a78")} {float d=1e9;for(int i=0;i<8;i++){float a=float(i)*PI/4.;d=smin(d,sph(p-vec3(cos(a)*.27,1.5,sin(a)*.27),.125),.06);}d=smin(d,ell(p-vec3(0,1.53,0),vec3(.27,.16,.27)),.08);add(h,d,3,hex(0xfff6ea));
  vec3 q=p-vec3(0,1.83,0);float s=ell(q-vec3(0,.02,0),vec3(.2,.24,.2));s=smin(s,sph(q-vec3(0,-.02,0),.2),.05);float a=atan(q.x,q.z),v=q.y*13.;vec2 g=vec2(fract(a*5./PI+floor(v)*.5)-.5,fract(v)-.5);s+=.012*smoothstep(.28,.1,length(g*vec2(.9,.7)));add(h,s*.85,1,hex(length(g*vec2(1.,.7))<.17?0xffd65a:0xf0203c));
  for(int i=0;i<5;i++){float b=float(i)*PI*.4+.3;vec3 k=q-vec3(0,.23,0);k.xz*=rot(b);k.xy*=rot(.35);add(h,ell(k-vec3(.12,0,0),vec3(.14,.025,.055)),1,hex(0x4fae3c));}}`,
 // 새싹 포도
 `${J("0xa47bff")} add(h,cap(p,vec3(0,1.35,0),vec3(.03,1.78,0),.035),1,hex(0x5f9e2f)); ${leaf("-.5",".02","1.76","0","0x8ed63f")} {vec3 q=p-vec3(.02,1.76,0);q.x=-q.x;q.xy*=rot(-.75);add(h,ell(q-vec3(.21,0,0),vec3(.25,.05,.13)),1,hex(0x6cc036));}`,
 // 고양이
 `{float d=pudding(p);vec3 q=p;q.x=abs(q.x);vec3 e=q-vec3(.36,1.42,0);e.xy*=rot(.28);float ear=cone(e-vec3(0,.12,0),.2,.17,.02)-.05;d=smin(d,ear,.12);add(h,d,0,hex(0xff9a3c));vec3 k=e-vec3(0,.12,.13);add(h,cone(k,.12,.1,.01)-.02,3,hex(0xffc4c4));
  float t=cap(p,vec3(.6,.2,-.45),vec3(.98,.32,-.45),.1);t=smin(t,cap(p,vec3(.98,.32,-.45),vec3(1.06,.72,-.4),.1),.1);add(h,t,0,hex(0xff9a3c));}`,
 // 토끼
 `{float d=pudding(p);vec3 q=p;q.x=abs(q.x);vec3 e=q-vec3(.25,1.85,-.02);e.xy*=rot(.2);d=smin(d,ell(e,vec3(.16,.52,.12)),.1);add(h,d,0,hex(0xffb3d9));add(h,ell(e-vec3(0,.02,.075),vec3(.085,.37,.07)),3,hex(0xff8fb8));add(h,sph(p-vec3(.72,.35,-.5),.24),3,hex(0xfff4fa));}`,
 // 꼬마 악마
 `${J("0xf2283c")} {vec3 q=p;q.x=abs(q.x);float t=capt(q,vec3(.3,1.38,.05),vec3(.47,1.68,.05),.115,.07);t=smin(t,capt(q,vec3(.47,1.68,.05),vec3(.41,1.95,.08),.07,.015),.05);add(h,t,1,hex(0xffd9a0));
  vec3 w=q-vec3(.56,.72,-.42);w.xy*=rot(-.05);float d=max(max(dot(w.xy-vec2(0,.12),vec2(-.6,.8)),dot(w.xy-vec2(.74,.66),vec2(.98,.2))),-(w.y+.34));d=smax(d,-(length(w.xy-vec2(.16,-.44))-.2),.03);d=smax(d,-(length(w.xy-vec2(.47,-.42))-.18),.03);d=smax(d,-(length(w.xy-vec2(.76,-.34))-.17),.03);add(h,extr(d,w.z,.05,.03),1,hex(0x8a1838));add(h,capt(w,vec3(0,.12,0),vec3(.74,.67,0),.06,.035),1,hex(0x4a0a20));
  float l=cap(p,vec3(-.5,.25,-.5),vec3(-1.,.15,-.4),.045);l=smin(l,cap(p,vec3(-1.,.15,-.4),vec3(-1.12,.5,-.35),.04),.06);add(h,l,1,hex(0x7a1230));vec3 k=p-vec3(-1.13,.62,-.35);add(h,cone(k,.11,.12,.01)-.02,1,hex(0x7a1230));}`,
 // 마법사
 `${J("0x4aa3ff")} {vec3 q=p-vec3(0,1.42,0);q.xy*=rot(-.1);add(h,cyl(q,.66,.05,.05),1,hex(0x5a2bb8));float d=cone(q-vec3(0,.3,0),.3,.4,.2)-.03;vec3 k=q-vec3(.0,.6,0);k.xy*=rot(-.45);d=smin(d,cone(k-vec3(0,.2,0),.24,.19,.03)-.03,.1);add(h,d,1,hex(0x6a35d6));add(h,cyl(q-vec3(0,.11,0),.425,.065,.03),2,hex(0xffc23c));
  vec3 s=q-vec3(0,.36,.37);s.yz*=rot(.3);add(h,extr(star2(s.xy,.13,.5),s.z,.035,.015),4,hex(0xffe25a));vec3 b=k-vec3(0,.5,0);add(h,sph(b,.085),4,hex(0xffe25a));}`,
 // 임금님
 `${J("0x27c98a")} {vec3 q=p-vec3(0,1.44,0);float a=atan(q.x,q.z),r=length(q.xz);float w=abs(fract(a*3./PI)-.5)*2.;float top=.14+.27*w;float d=max(abs(r-.4-.05*q.y)-.035,max(q.y-top,-q.y-.05));add(h,d*.7,2,hex(0xffbf3a));add(h,tor(q-vec3(0,-.03,0),.42,.055),2,hex(0xffbf3a));add(h,ell(q-vec3(0,.03,0),vec3(.37,.26,.37)),3,hex(0xc4224a));
  for(int i=0;i<6;i++){float b=(float(i)+.5)*PI/3.;vec3 o=vec3(sin(b),0,cos(b));vec3 o2=vec3(sin(b+PI/6.),0,cos(b+PI/6.));add(h,sph(q-o*.45-vec3(0,.43,0),.06),1,hex(0xfff3da));add(h,sph(q-o2*.43-vec3(0,.05,0),.06),0,hex(i%2==0?0xff2e55:0x3aa0ff));}
  vec3 c=p-vec3(0,.62,-.42);float cp=ell(c,vec3(1.02-.28*p.y,.95,.3));cp=max(cp,-p.y+.02);cp=max(cp,-(pudding(p)-.02));cp+=.02*sin(p.x*14.);add(h,cp*.7,3,hex(0xd8234f));vec3 f=p;f.x=abs(f.x);add(h,cap(f,vec3(.93,.08,-.38),vec3(.55,1.12,-.1),.085),3,hex(0xfff8ee));}`,
 // 우주
 `{float d=pudding(p);vec3 c=hex(0x4a3df0);c=mix(hex(0x8a3ff0),hex(0x2436c8),smoothstep(.2,1.3,p.y));vec3 g=p*9.,id=floor(g);float k=hash(id);if(k>.8&&length(fract(g)-.5)<.12+.16*hash(id+2.)){if(d<.01)c=hex(0xfff3b0)*1.6;}add(h,d,0,c);
  vec3 q=p-vec3(0,.36,0);q.xy*=rot(.16);q.yz*=rot(.12);float r=length(q.xz);add(h,max(abs(q.y)-.022,abs(r-1.2)-.12)-.012,2,hex(0xffc85a));add(h,tor(q,1.07,.018),4,hex(0xfff2c0));add(h,sph(p-vec3(.55,1.72,.1),.13),0,hex(0xff8ad8));vec3 s=p-vec3(-.4,1.82,0);s.xy*=rot(.3);add(h,extr(star2(s.xy,.17,.5),s.z,.06,.03),4,hex(0xffe25a));}`,
 // 꼬마 용
 `{float d=pudding(p);add(h,d,0,hex(0x16b8a6));vec3 q=p;q.x=abs(q.x);float t=capt(q,vec3(.24,1.4,0),vec3(.4,1.72,-.05),.1,.06);t=smin(t,capt(q,vec3(.4,1.72,-.05),vec3(.66,1.86,-.1),.06,.015),.05);add(h,t,2,hex(0xffc64a));add(h,capt(q,vec3(.4,1.7,-.05),vec3(.38,1.98,-.05),.05,.015),2,hex(0xffc64a));
  vec3 w=q-vec3(.56,.72,-.42);w.xy*=rot(-.05);float k=max(max(dot(w.xy-vec2(0,.12),vec2(-.6,.8)),dot(w.xy-vec2(.74,.66),vec2(.98,.2))),-(w.y+.34));k=smax(k,-(length(w.xy-vec2(.16,-.44))-.2),.03);k=smax(k,-(length(w.xy-vec2(.47,-.42))-.18),.03);k=smax(k,-(length(w.xy-vec2(.76,-.34))-.17),.03);add(h,extr(k,w.z,.05,.03),0,hex(0xff8a3c));add(h,capt(w,vec3(0,.12,0),vec3(.74,.67,0),.06,.035),1,hex(0xffc64a));
  for(int i=0;i<3;i++){vec3 s=p-vec3(0,1.52+.02*float(i==1),.18-.2*float(i));add(h,cone(s,.12,.1,.01)-.02,1,hex(0xff8a3c));}}`,
 // 천사
 `{add(h,pudding(p),0,hex(0xffd98a));vec3 q=p-vec3(0,1.98,0);q.yz*=rot(.18);add(h,tor(q,.36,.05),2,hex(0xffcf5a));vec3 w=p;w.x=abs(w.x);float d=1e9;for(int i=0;i<4;i++){float f=float(i);vec3 k=w-vec3(.68,.95,-.42);k.xy*=rot(-.75+f*.36);d=smin(d,ell(k-vec3(.36-.03*f,0,.02*f),vec3(.42-.05*f,.12,.08)),.05);}add(h,d,3,hex(0xffffff));}`,
 // 무지개 유니콘
 `{float y=clamp(p.y/1.45,0.,1.);vec3 c=.5+.5*cos(6.283*(y*.85+vec3(.0,.35,.67)));c=mix(c,vec3(1.,.35,.6),.15);add(h,pudding(p),0,c*c*.9+.03);vec3 q=p-vec3(0,1.44,.12);q.yz*=rot(-.12);float a=atan(q.x,q.z);add(h,(cone(q-vec3(0,.33,0),.36,.135,.01)-.02-.014*sin(a*2.+q.y*26.))*.8,2,hex(0xffd26a));vec3 e=p;e.x=abs(e.x);vec3 k=e-vec3(.36,1.5,-.02);k.xy*=rot(.3);add(h,cone(k,.15,.11,.01)-.03,3,hex(0xfff0fa));
  float m=1e9;for(int i=0;i<6;i++){float f=float(i);float d=sph(p-vec3(.12*sin(f*2.),1.5-.21*f+.08,-.42-.1*f),.21);if(d<m)m=d;vec3 cc=.55+.45*cos(6.283*(f*.17+vec3(0,.35,.67)));add(h,d,3,cc);}vec3 t=p-vec3(.95,.55,-.45);for(int i=0;i<4;i++){float f=float(i);vec3 cc=.55+.45*cos(6.283*(f*.22+vec3(0,.35,.67)));add(h,sph(t-vec3(.05*sin(f*1.7),.17*f-.2,0),.17-.02*f),3,cc);}}`,
 // 태양의 신
 `{add(h,pudding(p),0,mix(hex(0xff7a1a),hex(0xffd23c),smoothstep(.1,1.3,p.y)));vec3 q=p-vec3(0,1.02,-.55);float a=atan(q.x,q.y),r=length(q.xy);float w=abs(fract(a*8./PI)-.5)*2.;float d=max(r-(.98+.3*w*w),-(r-.86));add(h,extr(d*.6,q.z,.05,.02),2,hex(0xffb92e));add(h,extr(abs(r-.84)-.05,q.z,.08,.03),2,hex(0xffd977));
  vec3 c=p-vec3(0,1.46,0);add(h,tor(c,.42,.07),2,hex(0xffc13a));vec3 g=c-vec3(0,.14,.4);add(h,extr(star2(g.xy,.19,.5),g.z,.06,.03),2,hex(0xffe9a0));add(h,sph(g-vec3(0,0,.05),.075),0,hex(0xff2e6a));for(int i=0;i<5;i++){float b=1.1+float(i)*1.02;add(h,sph(c-vec3(sin(b)*.42,.11,cos(b)*.42),.065),0,hex(i%2==0?0x3ac8ff:0xff4a7a));}}`,
];
