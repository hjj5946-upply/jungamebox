const G=(d)=>`(${d})`;
const shapes=[
 ["bear","float d=ell(p-vec3(0,.55,0),vec3(.62,.58,.5));d=smin(d,ell(p-vec3(0,1.2,0),vec3(.6,.52,.5)),.12);vec3 q=p;q.x=abs(q.x);d=smin(d,sph(q-vec3(.44,1.62,0),.19),.08);d=smin(d,sph(q-vec3(.6,.72,.12),.2),.1);d=smin(d,sph(q-vec3(.36,.18,.2),.24),.1);",1.2,.95],
 ["star","vec3 q=p-vec3(0,.95,0);float d=extr(star2(q.xy,.92,.52),q.z,.34,.2)-.06;",.95,1.05],
 ["heart","vec3 q=p-vec3(0,.08,0);float d=extr(heart2(q.xy/1.45)*1.45,q.z,.4,.24)-.06;",.92,1.1],
 ["cloud","float d=ell(p-vec3(0,.6,0),vec3(.95,.5,.5));d=smin(d,sph(p-vec3(-.3,1.02,0),.48),.12);d=smin(d,sph(p-vec3(.36,.95,0),.4),.12);d=smin(d,sph(p-vec3(-.72,.62,0),.33),.1);d=smin(d,sph(p-vec3(.75,.58,0),.3),.1);",.68,1.1],
 ["flower","vec3 q=p-vec3(0,.98,0);float d=ell(q,vec3(.55,.55,.34));for(int i=0;i<6;i++){float a=float(i)*PI/3.+.52;d=smin(d,ell(q-vec3(cos(a)*.58,sin(a)*.58,-.05),vec3(.36,.36,.26)),.07);}",.98,1.0],
 ["fish","vec3 q=p-vec3(0,.9,0);float d=ell(q-vec3(-.1,0,0),vec3(.8,.6,.42));vec3 t=q-vec3(.72,0,0);t.y=abs(t.y);d=smin(d,ell((t-vec3(.18,.24,0)),vec3(.3,.24,.12)),.15);d=smin(d,ell(q-vec3(-.05,.6,0),vec3(.32,.22,.1)),.12);",.95,.95],
 ["ghost","float y=p.y;float d=cap(p,vec3(0,.6,0),vec3(0,1.1,0),.64);d=smax(d,-(y-.18-.1*cos(atan(p.x,p.z)*7.)),.12);vec3 q=p;q.x=abs(q.x);d=smin(d,ell(q-vec3(.66,.8,.1),vec3(.2,.13,.13)),.08);",1.12,1.1],
 ["moon","vec3 q=p-vec3(0,.98,0);q.xy*=rot(-.3);float d=length(q.xy)-.92;d=smax(d,-(length(q.xy-vec2(.52,.18))-.66),.08);d=extr(d,q.z,.32,.2)-.04;",.82,.62],
 ["duck","float d=ell(p-vec3(0,.5,-.05),vec3(.74,.5,.62));d=smin(d,sph(p-vec3(0,1.18,.05),.52),.12);d=smin(d,ell(p-vec3(0,.75,-.7),vec3(.2,.25,.25)),.12);vec3 q=p;q.x=abs(q.x);d=smin(d,ell(q-vec3(.7,.58,0),vec3(.16,.28,.36)),.06);",1.26,.9],
 ["mushroom","float d=cap(p,vec3(0,.32,0),vec3(0,.75,0),.42);vec3 q=p-vec3(0,1.0,0);float t=smax(ell(q,vec3(.92,.75,.92)),-(q.y+.06),.12);d=min(d,t);",.52,.8],
 ["whale","float d=ell(p-vec3(-.08,.68,0),vec3(.86,.66,.62));vec3 q=p-vec3(.86,1.08,0);q.z=abs(q.z);d=smin(d,cap(p,vec3(.5,.7,0),vec3(.88,1.1,0),.16),.2);d=smin(d,ell(q-vec3(.04,.12,.18),vec3(.16,.1,.24)),.08);vec3 k=p;k.z=abs(k.z);d=smin(d,ell(k-vec3(-.1,.4,.6),vec3(.3,.09,.18)),.06);",.66,1.0],
 ["cactus","float d=cap(p,vec3(0,.4,0),vec3(0,1.3,0),.44);d=smin(d,cap(p,vec3(.5,.7,0),vec3(.82,.75,0),.15),.08);d=smin(d,cap(p,vec3(.82,.75,0),vec3(.84,1.12,0),.15),.06);d=smin(d,cap(p,vec3(-.5,.95,0),vec3(-.8,1.,0),.14),.08);d=smin(d,cap(p,vec3(-.8,1.,0),vec3(-.82,1.32,0),.14),.06);d-=.02*cos(atan(p.x,p.z)*10.);d*=.85;",1.0,.9],
];
const c1=["0xff9f45","0xffd23a","0xff5a7e","0x6ec3ff","0xff86c0","0x2fcfc0","0xb59bff","0xffe07a","0xffcb2e","0xff5a4a","0x4a90ff","0x4fce62"];
const c2=[["0xff5a9a","0xffc83a"],["0x4ae0ff","0xb06bff"],["0xff3a6a","0xff9ae0"],["0xff9ad0","0x8ab8ff"],["0xffe04a","0xff5a6a"],["0xff6a3a","0xffd84a"],["0x5affc8","0x6a8aff"],["0xff8ad0","0x9a6aff"],["0x7af0a0","0x3ac0ff"],["0x9a5aff","0xff6ac8"],["0x3af0d8","0x5a5aff"],["0xff7ab8","0x6ae07a"]];
const epic=[0,1,2,5,6,7,10,4],leg=[0,8,2,1];
const crown=`{vec3 q=p-vec3(TOPX,TOPY,0);float a=atan(q.x,q.z),r=length(q.xz);float w=abs(fract(a*2.5/PI)-.5)*2.;float d=max(abs(r-.27)-.03,max(q.y-(.1+.2*w),-q.y-.04));add(h,d*.7,2,hex(0xff4f86));add(h,tor(q,.28,.04),2,hex(0xfff0c0));}`;
const top={0:[0,1.72],8:[0,1.7],2:[0,1.6],1:[0,1.84]};
const one=(i,name,mat,col,extra="",pre="")=>{const [,s,fy,fs]=shapes[i];const fx=shapes[i][0]==="moon"?"-.42":shapes[i][0]==="fish"||shapes[i][0]==="whale"?"-.2":"0.";
 let ex=extra;if(shapes[i][0]==="duck")ex+=`add(h,ell(p-vec3(0,1.08,.62),vec3(.2,.08,.16)),1,hex(0xff8a2a));`;
 if(shapes[i][0]==="mushroom")ex+="";
 return {name,w:176,view:[0,.92,1.2,0],scene:`{${s}${pre}add(h,d,${mat},${col});face(h,p,vec2(${fx},${fy.toFixed(2)}),${(fs*1.05).toFixed(2)});}${ex}`}};
const out=[];
for(let i=0;i<12;i++)out.push(one(i,"dex"+i,0,shapes[i][0]==="mushroom"?`(p.y>.93?hex(0xff4a4a):hex(0xfff0d8))`:`hex(${c1[i]})`));
for(let i=0;i<12;i++)out.push(one(i,"dex"+(12+i),0,`(d<.01&&hash(floor(p*8.))>.88&&length(fract(p*8.)-.5)<.2?vec3(1.6,1.5,1.2):mix(hex(${c2[i][0]}),hex(${c2[i][1]}),smoothstep(.3,1.5,p.y+p.x*.3)))`));
epic.forEach((i,k)=>out.push(one(i,"dex"+(24+k),0,`c`,`{vec3 r=p-vec3(0,.5,0);r.xy*=rot(.2);add(h,tor(r,1.05,.022),4,hex(0xffe9a0));add(h,sph(r-vec3(.72,0,.76),.08),4,hex(0x8af0ff));}`,`vec3 g=p*9.,id=floor(g);float n=.5+.5*sin(p.x*4.+p.y*3.+sin(p.y*5.));vec3 c=mix(hex(0x2a1fa8),hex(${["0xd046f0","0x18a0ff","0xff3a9a","0x12c8c0","0x8a5aff","0xff7a3a","0x2a7aff","0xff5ad8"][k]}),n);if(d<.01&&hash(id)>.8&&length(fract(g)-.5)<.1+.16*hash(id+2.))c=hex(0xfff6c0)*1.8;`)));
leg.forEach((i,k)=>out.push(one(i,"dex"+(32+k),2,`hex(0xffb829)`,crown.replace("TOPX",top[i][0].toFixed(2)).replace("TOPY",top[i][1].toFixed(2)))));
export default out;
