import {heroes} from "./heroes.mjs";
export default [{name:"tile",file:"jelly.webp",w:512,q:.9,view:[0.02,1.0,1.18,0],scene:heroes[0].replace("add(h,pudding(p),0,hex(0xff5a78));","{float d=pudding(p);h=H(d,0,hex(0xff5a78));face(h,p,vec2(0,.62),1.15);}")+"{vec3 q=p-vec3(.78,.38,.75);q.yz*=rot(-.2);q.xz*=rot(.35);q/=.42;float d=cyl(q.xzy,.95,.14,.06);d=max(d,-cyl(q.xzy-vec3(0,.14,0),.72,.04,.02));add(h,d*.42,2,hex(0xffb92a));add(h,extr(star2(q.xy,.52,.5),q.z,.15,.03)*.42,2,hex(0xffe08a));}"},
{name:"brick",file:"brick.webp",w:512,q:.9,view:[0,.76,1.24,.42],scene:`
 for(int i=0;i<5;i++){vec3 c=i==0?vec3(-.56,1.42,0):i==1?vec3(.56,1.5,-.05):i==2?vec3(-.62,.78,0):i==3?vec3(.52,.86,0):vec3(0,2.04,0);
  if(i==4)continue;vec3 q=p-c;q.xy*=rot(i==0?.06:i==1?-.12:i==2?-.05:.1);
  int col=i==0?0xff4f9a:i==1?0x8b5cff:i==2?0x2fb8ff:0xffa51f;add(h,box(q,vec3(.48,.27,.3),.1),1,hex(col));}
 vec3 b=p-vec3(.02,.08,.55);add(h,sph(b,.33),0,hex(0x35e0ff));
 add(h,capt(p,vec3(-.28,-.12,.5),vec3(-.62,-.42,.42),.13,.02),4,hex(0x8ff0ff));
 for(int i=0;i<6;i++){float a=float(i)*1.05;vec3 q=p-vec3(cos(a)*.62+.05,.36+sin(a)*.3,.62);q.xy*=rot(a);q.xz*=rot(a*2.);add(h,box(q,vec3(.075,.06,.05),.02),1,hex(i%3==0?0xff4f9a:i%3==1?0xffd23f:0x8b5cff));}`},
{name:"tower",file:"tower.webp",w:512,q:.9,view:[0,1.02,1.3,.6],scene:`
 for(int i=0;i<5;i++){float y=.2+float(i)*.4;vec3 q=p-vec3(i==4?.34:i==3?.05:i==2?-.05:0.,y+(i==4?.1:0.),0);float w=i==4?.5:.62-float(i)*.03;
  int col=i==0?0x4f7bff:i==1?0x8a5cff:i==2?0xe24fd0:i==3?0xff5f86:0xffa02e;
  float d=box(q,vec3(w,.185,w),.035);vec3 k=q;k.x=abs(abs(k.x)-w*.42);k.z=abs(abs(k.z)-w*.42);
  float f=min(box(vec3(k.x,q.y,abs(q.z)-w),vec3(w*.24,.095,.03),.015),box(vec3(abs(q.x)-w,q.y,k.z),vec3(.03,.095,w*.24),.015));
  add(h,d,1,hex(col));if(f<d+.004)add(h,f-.004,4,i==4?hex(0xffe9b0):hex(0xffdf7a));}
 add(h,cyl(p-vec3(0,-.06,0),1.02,.06,.03),3,hex(0x6fd36a));`},
{name:"planet",file:"planet.webp",w:512,q:.9,view:[0,1,1.2,.1],scene:`
 vec3 c=vec3(0,1.02,0);vec3 q=p-c;float band=sin(q.y*11.+sin(q.x*3.)*.4);
 add(h,sph(q,.74),1,band>.25?hex(0xffd98a):band>-.4?hex(0xffb648):hex(0xf08a2e));
 {vec3 e=q-vec3(0,.04,.66);e.x=abs(e.x)-.25;add(h,ell(e,vec3(.085,.12,.09)),1,hex(0x2a1836));add(h,sph(e-vec3(-.02,.045,.075),.035),4,vec3(1));}
 {vec3 m=q-vec3(0,-.17,.7);float d=max(length(vec2(length(m.xy)-.12,m.z))-.028,m.y);add(h,d,1,hex(0x2a1836));}
 {vec3 r=q;r.xy*=rot(.32);r.yz*=rot(-.28);float l=length(r.xz);float d=max(abs(r.y)-.03,max(l-1.28,.92-l));add(h,d*.8,1,l>1.12?hex(0xb77bff):hex(0xff7fc4));}
 add(h,sph(p-vec3(.82,1.82,.1),.2),1,hex(0x4fb7ff));add(h,sph(p-vec3(-.84,.22,.35),.15),1,hex(0xff6a4d));add(h,sph(p-vec3(-.72,1.86,0.),.1),4,hex(0xffe27a));`}];
