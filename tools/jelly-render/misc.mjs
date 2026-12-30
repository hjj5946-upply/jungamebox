const kid=c=>`{float d=pudding(p);h=H(d,0,hex(${c}));face(h,p,vec2(0,.62),1.15);}`;
const out=[];
["0xff7a45","0x4aa3ff","0xb07bff","0xffc93a","0xff6fae"].forEach((c,i)=>out.push({name:"kid"+(i+1),scene:kid(c),w:144,view:[0,.75,1.1,0]}));
out.push({name:"golden",w:256,view:[0,.95,1.3,0],scene:`{float d=pudding(p);h=H(d,2,hex(0xffc02e));face(h,p,vec2(0,.62),1.25);add(h,sph(p-vec3(0,1.58,0),.13),0,hex(0xff3a6a));vec3 w=p;w.x=abs(w.x);float k=1e9;for(int i=0;i<3;i++){vec3 e=w-vec3(.66,.95,-.3);e.xy*=rot(-.7+float(i)*.42);k=smin(k,ell(e-vec3(.28,0,0),vec3(.32-.04*float(i),.09,.06)),.04);}add(h,k,3,hex(0xffffff));}`});
for(let i=0;i<6;i++)out.push({name:"coin"+i,w:96,view:[0,0,1.08,0],scene:`{p.yz*=rot(-.2);p.xz*=rot(${(i*Math.PI/6).toFixed(3)});vec3 q=p.xzy;float d=cyl(q,.95,.14,.06);d=max(d,-cyl(q-vec3(0,.14,0),.72,.04,.02));d=max(d,-cyl(q+vec3(0,.14,0),.72,.04,.02));add(h,d,2,hex(0xffb92a));add(h,extr(star2(p.xy,.52,.5),p.z,.15,.03),2,hex(0xffe08a));}`});
out.push({name:"candy",w:128,view:[0,0,1.1,0],scene:`{p.yz*=rot(-.2);p.xz*=rot(.35);p.xy*=rot(.5);float a=atan(p.y,p.z);add(h,ell(p,vec3(.6,.52,.52)),0,sin(a*3.+p.x*7.)>0.?hex(0xff3f8e):hex(0xffc2dc));vec3 q=p;q.x=abs(q.x);float b=atan(q.y,q.z);add(h,(cone((q-vec3(.76,0,0)).yxz,.2,.07,.4+.05*cos(b*8.))-.025)*.7,1,hex(0xff7ab4));}`});
out.push({name:"star",w:128,view:[0,0,1.12,0],scene:`{p.yz*=rot(-.2);p.xz*=rot(.3);add(h,extr(star2(p.xy,.98,.5),p.z,.26,.15)-.04,2,hex(0xffbe2e));}`});
["0x5fb4ff","0x58d66e","0xb06bff","0xffb52a"].forEach((c,i)=>out.push({name:"capsule"+i,w:224,view:[0,0,1.12,0],scene:`{p.yz*=rot(.1);p.xy*=rot(-.18);float d=sph(p,.95);add(h,max(d,p.y-.0),1,hex(${c}));add(h,max(d,-p.y),1,hex(0xfffaf4));add(h,cyl(p,.99,.075,.04),2,hex(${i===3?"0xffd35a":"0xe8ecf6"}));add(h,extr(star2((p-vec3(0,.02,0)).xy,.26,.5),p.z-.95,.1,.04),${i===3?2:1},hex(${i===3?"0xffe9a0":"0xffd84a"}));}`}));
["0xff6f9a","0x5ab8ff","0xffd24a","0x6fe08a"].forEach((c,i)=>out.push({name:"drop"+i,w:48,view:[0,0,1.05,0],scene:`h=H(sph(p,.9),0,hex(${c}));`}));
// 케이크 섬: [시트, 크림(잼), 아이싱]
[["0xf0b878","0xff5a80","0xffa9c6","0xfff3f6"],["0x7a4a30","0xfff0dc","0x86e8cc","0x5a3424"],["0xf6cf80","0xffffff","0xffdf5a","0xff9a3a"],["0xd8ecff","0x6ab8ff","0x9adcff","0xffffff"],["0x3a2a7a","0xff7ae0","0x7a55f0","0xffe27a"]].forEach(([a,b,c,e],i)=>out.push({name:"island"+i,w:896,h:416,q:.86,view:[0,-.43,2.95,0],scene:`{
 float r=length(p.xz),a=atan(p.x,p.z);vec3 q=p+vec3(0,.62,0);float ly=q.y;vec3 col=abs(ly+.02)<.075||abs(ly+.36)<.055?hex(${b}):hex(${a})*(.86+.2*hash(floor(p*24.)));
 add(h,cyl(q,2.62,.6,.1),3,col);
 float dr=-.30-(.17*sin(a*9.+1.)+.1*sin(a*17.))*smoothstep(1.9,2.4,r);float s=cyl(p+vec3(0,.38,0),2.72,.38,.13);s=smax(s,-(p.y-dr),.1);add(h,s*.75,${i===4?0:1},hex(${c}));
 float n=36.;float k=(floor(a/(2.*PI)*n)+.5)/n*2.*PI;vec3 o=vec3(sin(k)*2.52,.05,cos(k)*2.52);add(h,ell(p-o,vec3(.17,.13,.17)),3,hex(${e}));
 float m=12.;float g=(floor(a/(2.*PI)*m)+.5)/m*2.*PI;add(h,sph(p-vec3(sin(g)*2.52,.2,cos(g)*2.52),.11),0,hex(${b==="0xffffff"?"0xff7a3a":b==="0xfff0dc"?"0xff4a6a":b}));
 if(h.d<.02&&p.y<-.06&&p.y>-.6&&h.m==${i===4?0:1}){vec2 u=vec2(a*2.7*3.4,p.y*3.4);vec2 id=floor(u);vec2 f=fract(u)-.5;float z=hash(vec3(id,1.));f*=rot(z*6.);if(z>.35&&length(vec2(max(abs(f.x)-.17,0.),f.y))<.075){h.c=.55+.45*cos(6.283*(z*3.+vec3(0,.33,.67)));}}}`}));
export default out;
