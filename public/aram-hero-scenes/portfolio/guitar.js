'use strict';
// Orthographic camera. X, Y follow the artwork; positive Z points out of the soundboard.
// Each planar face is drawn in its local frame. Curved shells are lofted into ribbons.
const points=(start,curves,n=14)=>{
 const arr=[start];let [x,y]=start;
 for(let [a,b,c,d,e,f] of curves){
  for(let i=1;i<=n;i++){let t=i/n,s=1-t;arr.push([x*s**3+3*a*t*s*s+3*c*t*t*s+e*t**3,y*s**3+3*b*t*s*s+3*d*t*t*s+f*t**3])}
  x=e;y=f;
 }
 arr.pop();return arr;
};
const outline=points([565,134],[
 [734,133,824,157,887,235],[947,312,953,398,932,470],[912,541,885,600,887,656],
 [890,742,956,808,997,887],[1033,945,1050,1003,1049,1077],[1049,1209,999,1309,885,1367],
 [817,1407,711,1422,574,1423],[403,1423,284,1382,211,1328],
 [126,1255,99,1176,100,1060],[98,982,121,918,164,846],
 [211,771,246,713,246,654],[245,579,197,494,194,419],
 [193,340,221,262,282,212],[354,155,442,134,565,134]
],14);
const board=[[502,-766],[628,-766],[654,479],[650,484],[624,468],[592,458],[563,455],[526,461],[484,482],[480,477]];
const pegHead=[[501,-765],[487,-1127],[496,-1146],[529,-1149],[542,-1160],[587,-1160],[600,-1149],[636,-1147],[644,-1131],[629,-765]];
const heel=points([505,218],[[493,127,503,18,564,15],[629,18,631,123,620,218],[620,268,511,276,505,218]],10);
const rect=(x,y,w,h,r=0)=>r?points([x+r,y],[
 [x+r,y,x+w-r,y,x+w-r,y],[x+w,y,x+w,y,x+w,y+r],[x+w,y+r,x+w,y+h-r,x+w,y+h-r],[x+w,y+h,x+w,y+h,x+w-r,y+h],
 [x+w-r,y+h,x+r,y+h,x+r,y+h],[x,y+h,x,y+h,x,y+h-r],[x,y+h-r,x,y+r,x,y+r],[x,y,x,y,x+r,y]],4):[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
const bridgeShape=rect(331,1008,481,80,5),block=rect(465,1012,216,85,4);
function shape(a){
 let p=new Path2D();for(let [x,y] of a)p.lineTo(x,y);p.closePath();return p;
}
const bodyPath=shape(outline),boardPath=shape(board),hole=new Path2D();
hole.ellipse(566,573,115.5,118.5,0,0,TAU);
const cut=new Path2D(bodyPath);cut.addPath(hole);
function colour(g,stops){stops.forEach((v,i)=>Array.isArray(v)?g.addColorStop(v[0],v[1]):g.addColorStop(i/(stops.length-1),v));return g}
function grad(c,x,y,u,v,...col){return colour(c.createLinearGradient(x,y,u,v),col)}
function stroke(c,x,y,u,v,w,color){
 c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function oval(c,x,y,rx,ry,col){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);c.fillStyle=col;c.fill()}
const rgbStyle=(r,g,b)=>'rgb('+Math.round(r)+','+Math.round(g)+','+Math.round(b)+')';
const metal=['#362326','#9c7250','#fff3c8','#956337','#402421'];
// Bake side grain and binding at 128 light levels. The projected side
// strips sample this atlas at the brightness of their own surface normal.
function rimTexture(){
 const c=surface(256,226,true),d=c.createImageData(256,226),a=new Uint32Array(d.data.buffer),rnd=seed(32);
 const levels=[[0,.35],[4,.66],[18,1],[101,.73],[156,.88],[210,.71],[225,.33]];
 let k=1,g=0;
 for(let y=0;y<226;y++){
  if(y>levels[k][0])k++;
  let [y0,v0]=levels[k-1],[y1,v1]=levels[k],light=mix(v0,v1,(y-y0)/(y1-y0));
  g=g*.65+(rnd()-.5)*.11;
  const edge=y===3||y===4||y===221||y===222;
  for(let i=0;i<256;i++){
   let f=(i%128)/127,cold=i>=128?1:0;
   let u=edge?1.36:(y<8||y>217)?.34:light+g+.025*sin(.52*y);
   let add=edge?42:0;
   a[y*256+i]=rgb((29+185*f-18*cold)*u+add,(9+119*f+10*cold)*u+add,(10+85*f+42*cold)*u+add);
  }
 }
 c.putImageData(d,0,0);return c.canvas;
}
class Instrument {
 constructor(canvas,img) {
  this.canvas=canvas;this.c=canvas.getContext('2d',{alpha:true});
  this.top=new PaintedTop(img);this.rose=timber(990,1350,true);this.rims=rimTexture();
  this.strings=[];this.hitAt=Array(6).fill(-20);this.power=Array(6).fill(1);
 }
 setup(x,y,scale,focusX,focusY,az,el,rot){
  const u=sin(az),v=cos(az),s=sin(el),h=cos(el),k=cos(rot),l=sin(rot);
  const A=k*v+l*s*u,B=l*v-k*s*u,C=-l*h,D=k*h,E=k*u-l*v*s,F=l*u+k*v*s;
  const z=-119*(1-Math.pow(Math.max(0,v),4));
  const X=x/scale-focusX*A-focusY*C-z*E,Y=y/scale-focusX*B-focusY*D-z*F;
  Object.assign(this,{A,B,C,D,E,F,X,Y,S:scale,az,el,rot,u,v,h,s,front:v>0});
 }
 plane(z=0){
  const {c,S,A,B,C,D,E,F,X,Y}=this;
  c.setTransform(A*S,B*S,C*S,D*S,(X+z*E)*S,(Y+z*F)*S);
 }
 uv(x,y,z=0){
  const {S,A,B,C,D,E,F,X,Y}=this;x=x/S-X-z*E;y=y/S-Y-z*F;
  return [(x*D-y*C)/(A*D-B*C),(y*A-x*B)/(A*D-B*C)]
 }
 screen(x,y,z){
  const {S,A,B,C,D,E,F,X,Y}=this;return [S*(X+A*x+C*y+E*z),S*(Y+B*x+D*y+F*z)]
 }
 shell(verts,z0,z1,material='wood'){
  const {c,S,A,B,C,D,E,F,u,v,s,h,X,Y}=this;
  const items=[];
  for(let i=0;i<verts.length;i++){
   const [x,y]=verts[i],[a,b]=verts[(i+1)%verts.length],dx=a-x,dy=b-y,len=Math.hypot(dx,dy);
   if(len<.01)continue;
   const face=(-u*h*dy+s*dx)/len;if(face<.00005)continue;
   items.push([-(x+a)*u*h-(y+b)*s,x,y,dx,dy,len,face]);
  }
  items.sort((a,b)=>a[0]-b[0]);
  c.setTransform(S,0,0,S,X*S,Y*S);
  const depth=z1-z0,L=(.4+.3*sin(this.clock*.52)-.64*u),M=-.66+.28*s;
  const rich=material==='body',bodyLight=material==='ebony'?0:1;
  for(let [,x,y,dx,dy,len,face] of items){
   const a=A*x+C*y+z0*E,b=B*x+D*y+z0*F,d=A*dx+C*dy,e=B*dx+D*dy;
   const lambert=(dy*L-dx*M)/len,sh=(.66+.31*lambert+.13*face);
   const dot=abs((dy/len)*(u*.71-.18)+dx/len*.68);
   const spec=Math.pow(sat(1-abs(lambert-.12)*.97),12)*.65+Math.pow(1-face,4)*.69+.22*dot;
   const warm=(dy<0?1:0);
   let r=bodyLight?83*sh+117*spec:32*sh+66*spec,g=bodyLight?35*sh+88*spec:23*sh+58*spec,bl=bodyLight?24*sh+68*spec:24*sh+61*spec;
   c.save();c.transform(d/len,e/len,E,F,a,b);
   const span=len+1.6/S;
   if(rich){
    const column=Math.round(127*sat((r+warm*20*face-20)/196))+(warm?0:128);
    c.drawImage(this.rims,column,0,1,226,-.8/S,0,span,depth)
   }else{
    c.fillStyle=rgbStyle(r,g,bl);c.fillRect(-.8/S,0,span,depth)
   }
   c.restore()
  }
 }
 box(vertices,z0,z1,shade,tag='ebony'){
  const c=this.c;
  this.shell(vertices,z0,z1,tag);this.plane(this.front?z1:z0);
  c.fillStyle=shade;c.fill(shape(vertices));
 }
 head(){
  let c=this.c;
  this.plane(-48);
  const wood=grad(c,482,0,648,0,'#1c0c0c','#863923','#411813','#713324','#30160e');
  this.shell(pegHead,-74,-19);
  this.plane(this.front?-19:-74);
  const p=shape(pegHead);
  for(let dx of [529,601]){let h=new Path2D();h.roundRect(dx-14,-1105,28,272,13);p.addPath(h)}
  c.fillStyle=wood;c.fill(p,'evenodd');c.lineWidth=2;c.strokeStyle='#e3b27e9c';c.stroke(p);
  for(let sign of [-1,1]){
   let x=565+sign*36;
   c.fillStyle='#180b08aa';c.fillRect(x-13,-1099,26,260);
   for(let j=0;j<3;j++){
    const y=-876-93*j,ix=565+sign*(70+4*j);
    let shine=grad(c,0,y-9,0,y+9,...metal);
    c.fillStyle=shine;c.fillRect(x-15,y-10,30,20);
    for(let n=-2;n<=2;n++)stroke(c,x+3*n,y-9,x+3*n,y+9,1.75,'#726252');
    c.fillStyle=shine;c.fillRect(ix-16,y-5,32,10);
    oval(c,ix+sign*22,y,11,21,grad(c,ix-11+sign*22,0,ix+12+sign*22,0,'#967a54','#fff4d1','#bf976b'));
    oval(c,ix-sign*7,y,9,10,shine);
   }
  }
  c.save();c.translate(565,-1110);c.rotate(Math.PI/4);c.fillStyle='#f6d79e';c.fillRect(-8,-8,16,16);c.restore();
  if(!this.front)return;
  this.plane(8);
  for(let j=0;j<6;j++)stroke(c,515+j*20,-765,529+(j>2?72:0),-876-93*Math.min(j,5-j),2,'#efe0c8');
 }
 neck(){
  const c=this.c;
  this.plane(-39);
  let dark=grad(c,492,0,639,0,'#281416','#873e2b','#bf7455','#723c2c','#371212');
  this.shell([[503,-766],[627,-766],[639,159],[491,159]],-54,0);
  this.plane(-54);c.fillStyle=dark;c.fill(shape([[503,-766],[627,-766],[639,159],[491,159]]));
  if(!this.front)this.box(heel,-211,-28,dark,'wood');
  this.shell(board,0,23,'ebony');
  this.plane(23);
  if(!this.front)return;
  c.save();c.clip(boardPath);
  c.fillStyle=grad(c,482,0,655,0,'#110f14','#36292a','#251e25','#161419','#29232a');c.fillRect(475,-775,182,1290);
  for(let i=0;i<79;i++){let x=i*2.2+478;stroke(c,x,-770,x+sin(i)*3,495,.96,i%2?'#ca947211':'#09050a20')}
  c.fillStyle=grad(c,0,-700,0,444,'#06050800','#72505518','#674d311e','#0002');
  c.fillRect(475,-775,182,1290);
  for(let i=1;i<=19;i++){
   let y=-766+1802*(1-Math.pow(2,-i/12));
   c.fillStyle='#050306c9';c.fillRect(476,y,180,7.5);c.fillStyle=grad(c,0,y-2.7,0,y+3,...metal);c.fillRect(476,y-2.7,180,5.7);
  }
  c.restore();c.lineWidth=1.65;c.strokeStyle='#94694ca0';c.stroke(boardPath);
  this.box(rect(501,-774,128,12),20,34,'#e1cda8');
 }
 cavity(){
  const {c,u,v,s,h}=this;
  this.plane();c.save();c.clip(hole);
  c.fillStyle=grad(c,451,448,683,675,'#180b09','#341b13','#67412c','#261311');
  c.fillRect(445,450,243,250);
  this.plane(-219);
  const well=colour(c.createRadialGradient(550,636,10,555,606,156),['#a05f36','#754328','#422616','#150b09']);
  c.fillStyle=well;c.fillRect(40,40,1070,1410);
  for(let i=0;i<39;i++)stroke(c,430+i*7,389,432+i*7,784,.8+(i%3)*.65,'#1c0d0a22');
  this.plane(-8);
  c.lineWidth=9;c.strokeStyle='#120806a6';c.stroke(hole);
  this.plane();
  c.fillStyle=grad(c,553,452,570,693,'#080504ed','#110a0773','#170b0433','#00000000');c.fillRect(443,450,243,251);
  c.restore();
  c.lineWidth=5;c.strokeStyle='#250c0c';c.stroke(hole);c.lineWidth=2;c.strokeStyle=grad(c,490,470,644,670,'#fae3c07d','#4325229e','#f2c98b');c.stroke(hole);
 }
 bridge(){
  let {c,top}=this;
  this.plane(0);c.save();c.shadowColor='#08040afe';c.shadowBlur=6*this.S;c.shadowOffsetY=6*this.S;c.fillStyle='#190913';c.fill(shape(bridgeShape));c.restore();
  this.box(bridgeShape,0,17,grad(c,0,1008,0,1089,'#56454b','#1c1720','#130e14','#0e090f','#302326'));
  this.box(block,16,24,grad(c,0,1007,0,1094,'#4e4448','#201c1c','#0a080c','#2d2325'));
  for(let x of [454,692]) oval(c,x,1065,7.5,7.5,'#c9b9ae');
  this.box(rect(461,1030,224,10,3),23,35,grad(c,0,1030,0,1041,'#968879','#fffefa','#f4e3cd','#a79283'));
  this.plane(25);
  for(let j=0;j<6;j++){
   let x=494+31.55*j;
   c.lineWidth=2;c.strokeStyle='#eee2d5';c.beginPath();c.moveTo(x,1036);c.lineTo(x,1064);c.bezierCurveTo(x-15,1053,x+6,1085,x+3,1094);c.stroke()
  }
 }
 film(t,light){
  const c=this.c,finished=t<5.4||t>35.85;
  if(!finished&&t<31)return;
  const p=step(31,35.9,t),fr= -465+2500*p;
  c.save();
  if(!finished){
   let path=new Path2D();path.moveTo(0,-1200);
   for(let x=0;x<=1180;x+=3)path.lineTo(x,fr-.34*x+sin(.034*x)*7+cos(.12*x)*3+sin(x*1.21)*3);
   path.lineTo(1200,-1300);path.closePath();c.clip(path);
   c.fillStyle=grad(c,0,fr,.34*56,fr+56,[0,'#fff5ce80'],[.11,'#ebefeab0'],[.16,'#fff5ed2b'],[1,'#ffffff00']);c.fillRect(0,0,1190,1500);
  }
  let cx=544+790*sin(light),cy=618+425*cos(light-.2);
  if(!finished){cx=860-564*p;cy=fr-.34*cx-112}
  c.fillStyle='rgba(4,4,22,.067)';c.fillRect(0,0,1200,1540);
  c.translate(cx,cy);c.rotate(-.43);
  c.globalCompositeOperation='screen';
  c.scale(.44,1);
  let glow=colour(c.createRadialGradient(0,0,0,0,0,502),['#fff3df8a',[.11,'#ffe9c764'],[.29,'#ffeae22e'],[.77,'#d7eaff0c'],'#fff0']);
  c.fillStyle=glow;c.fillRect(-520,-520,1040,1040);
  c.fillStyle=grad(c,-60,0,70,0,'#fff0','#ffefd137','#fff1d730','#fff0');
  c.fillRect(-60,-362,130,670);c.restore();
 }
 soundboard(t){
  const {top,c,az,el}=this;
  let time=t<4.2?44:t;
  const phase=t-Math.min(4,Math.max(0,t-5.4));
  top.update(time);this.plane();c.save();c.clip(cut,'evenodd');
  c.fillStyle='#281411';c.fillRect(0,0,1155,1536);
  c.drawImage(top.tex.canvas,top.X,top.Y);
  if(t>=4.2&&t<5.4){c.globalAlpha=1-step(4.2,5.4,t);c.drawImage(top.rawSurface.canvas,top.X,top.Y);c.globalAlpha=1}
  if(t<5.4||t>=25)top.relief(c,t,az,el);
  let shadow=sat(.34*(1-this.v)+.22*abs(el));
  let ray=731+529*sin(.42*phase-az*1.8);
  c.fillStyle=grad(c,ray-812,118,ray+520,950,'#00052080','#fee3c10d','#fff3fb02','#05021f5e');
  c.fillRect(0,0,1200,1540);
  c.fillStyle='rgba(10,4,12,'+shadow+')';c.fillRect(0,0,1170,1500);
  this.film(t,phase*.47+az*2.5+.45+step(40,44,t)*.92);
  this.plane(0);c.fillStyle=grad(c,459,0,678,0,'#0000','#0803118a','#05020936','#09040f76','#0000');c.fillRect(456,122,225,346);
  // Only a narrow specular crest catches the raking studio light.
  if(t>25.3||t<4.2)top.sparkle(c,az,el);
  c.lineWidth=18;c.strokeStyle='#0c060c4b';c.stroke(bodyPath);
  c.restore();
  let border=grad(c,180,325,1014,1249,'#ffded3bf','#754838','#e2a99c','#875453','#d7ecffdd');
  c.lineWidth=3.6;c.strokeStyle=border;c.stroke(bodyPath);c.lineWidth=1.8;c.strokeStyle='#160b20aa';c.stroke(bodyPath);
  this.cavity();
 }
 back(){
  this.plane(-226);
  const c=this.c;c.save();c.clip(bodyPath);
  c.drawImage(this.rose,79,118);
  c.fillStyle=grad(c,86,0,1073,0,'#14080ec9','#b763421f','#1306108f','#cf6f4540','#110410bd');c.fillRect(58,91,1100,1450);
  stroke(c,564,113,573,1440,3.8,'#180e0f');stroke(c,566,113,575,1440,1.65,'#ebc090ab');
  this.film(44,this.az*1.8-.18);
  c.lineWidth=11;c.strokeStyle='#1f0c0d';c.stroke(bodyPath);c.lineWidth=4;c.strokeStyle='#dcaa7a';c.stroke(bodyPath);
  c.restore();
 }
 wires(clock){
  const {c}=this;
  this.strings=[];
  for(let i=0;i<6;i++){
   const x0=515+20*i,x1=494+i*31.55,dt=Math.max(0,clock-this.hitAt[i]);
   const amplitude=clock<this.hitAt[i]?0:19*this.power[i]*Math.exp(-dt*3.9);
   this.strings.push([this.screen(x0,-768,34),this.screen(x1,1035,35)]);
   const path=new Path2D();
   for(let j=0;j<=56;j++){
    let p=j/56;
    let x=mix(x0,x1,p)+amplitude*(sin(p*PI)*sin(dt*(89+i*7))+.22*sin(p*TAU)*sin(dt*131));
    path.lineTo(x,-768+p*1803);
   }
   let w=[3.9,3.54,3.13,2.94,2.64,2.38][i];
   this.plane(1);c.save();c.translate(5,2);c.strokeStyle='#07031177';c.lineWidth=w*1.4;c.stroke(path);c.restore();
   this.plane(35);
   c.strokeStyle='#23171cbb';c.lineWidth=w+1.5;c.stroke(path);
   c.strokeStyle=grad(c,0,-759,86,1078,'#ffeab4','#a2856b','#f1e4d8','#fff3e2','#897669','#d7c3b0','#ffefe0');c.lineWidth=w;c.stroke(path);
   if(amplitude>.5){c.strokeStyle='rgba(255,221,171,'+sat(amplitude*.043)+')';c.lineWidth=w+5;c.stroke(path)}
   c.save();c.translate(-w*.26,0);c.lineWidth=.85;c.strokeStyle='#ffffe8e0';c.stroke(path);c.restore();
  }
 }
 render(t,clock){
  this.clock=t-Math.min(4,Math.max(0,t-5.4));
  const c=this.c;c.save();c.lineJoin='round';
  if(!this.front){this.head();this.neck()}
  if(this.front){
   this.plane(-226);c.fillStyle='#361a1a';c.fill(bodyPath);
   this.shell(outline,-226,0,'body');this.soundboard(t);this.head();this.neck();this.bridge();this.wires(clock)
  }else{
   this.strings=[];
   this.plane(0);c.fillStyle='#2d1312';c.fill(bodyPath);
   this.shell(outline,-226,0,'body');this.back()
  }
  c.restore();
 }
}
