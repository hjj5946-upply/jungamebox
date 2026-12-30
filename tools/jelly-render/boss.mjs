// 벽돌깨기 보스. 2×2칸 큰 벽돌이라 몸이 정사각형 그림을 거의 꽉 채운다
const angry = (tilt) => `{vec3 q=p-vec3(0,1.12,.5);q.x=abs(q.x)-.4;add(h,ell(q,vec3(.2,.22,.1)),1,vec3(1));add(h,sph(q-vec3(-.03,-.02,.08),.095),1,hex(0x1c1230));
 vec3 b=q-vec3(0,.23,.06);b.xy*=rot(${tilt});add(h,box(b,vec3(.27,.06,.09),.04),1,hex(0x2a1236));}`;
const teeth = `{vec3 q=p-vec3(0,.52,.5);add(h,box(q,vec3(.5,.13,.07),.09),1,hex(0x2a1030));vec3 t=q;t.x=abs(abs(t.x)-.24)-.11;add(h,box(t-vec3(0,.05,.06),vec3(.075,.075,.04),.03),1,vec3(1));}`;
const body = (color, dark) => `add(h,box(p-vec3(0,.88,-.02),vec3(.97,.9,.46),.2),1,hex(${color}));add(h,box(p-vec3(0,.12,.0),vec3(.98,.16,.5),.12),1,hex(${dark}));`;
const view = [0, 0.94, 1.04, 0];
export default [
{name:"ember",file:"brick/ember.webp",w:360,h:360,q:.9,view,scene:`${body("0xf0364a","0xa3142e")}${angry("-.35")}${teeth}
 {vec3 q=p;q.x=abs(q.x)-.62;for(int i=0;i<5;i++){float a=float(i);add(h,sph(q-vec3(.05*a,1.5+a*.085,.3),.17-.027*a),1,hex(0xffc13b));}}
 {vec3 q=p;q.x=abs(q.x)-.72;add(h,box(q-vec3(0,.34,.46),vec3(.1,.1,.05),.05),4,hex(0xff9a2b));}`},
{name:"cyclops",file:"brick/cyclops.webp",w:360,h:360,q:.9,view,scene:`${body("0x8a4bf0","0x4f1fa6")}${teeth}
 {vec3 q=p-vec3(0,1.12,.46);add(h,ell(q,vec3(.42,.38,.16)),1,vec3(1));add(h,ell(q-vec3(0,-.02,.13),vec3(.19,.21,.06)),4,hex(0xff4f9a));add(h,ell(q-vec3(0,-.02,.18),vec3(.09,.13,.04)),1,hex(0x1c1230));vec3 b=q-vec3(0,.36,.1);add(h,box(b,vec3(.46,.075,.1),.05),1,hex(0x2f0f6b));}
 {vec3 q=p;q.x=abs(q.x)-.78;add(h,sph(q-vec3(0,1.62,.3),.12),1,hex(0x4fe3c1));add(h,sph(q-vec3(0,.72,.42),.09),1,hex(0x6a2fd0));}`},
{name:"king",file:"brick/king.webp",w:360,h:360,q:.9,view,scene:`${body("0xffa51f","0xc05c00")}${angry("-.3")}${teeth}
 {vec3 q=p-vec3(0,1.6,.32);float c=.13+.1*abs(sin(q.x*7.));add(h,max(box(q,vec3(.6,c,.1),.02),-10.)*.7,2,hex(0xffdf4a));add(h,sph(q-vec3(0,0,.12),.08),4,hex(0xff3d6e));vec3 e=q;e.x=abs(e.x)-.38;add(h,sph(e-vec3(0,0,.12),.06),4,hex(0x3fd6ff));}`},
{name:"frost",file:"brick/frost.webp",w:360,h:360,q:.9,view,scene:`${body("0x2f9bff","0x1257b8")}${angry("-.2")}${teeth}
 for(int i=0;i<5;i++){float a=float(i)-2.;vec3 q=p-vec3(a*.36,1.62,.3);q.xy*=rot(a*.12);add(h,box(q,vec3(.1,.24-.05*abs(a),.1),.05),0,hex(0xbfeaff));}
 {vec3 q=p;q.x=abs(q.x)-.8;add(h,box(q-vec3(0,.36,.46),vec3(.1,.1,.05),.04),0,hex(0xbfeaff));}`},
];
