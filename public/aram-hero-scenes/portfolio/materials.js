'use strict';
// A single measured UV space, in units of the original front photograph.
const sin=Math.sin,cos=Math.cos,PI=Math.PI,TAU=PI*2,abs=Math.abs,
  sat=x=>x<0?0:x>1?1:x, mix=(x,y,t)=>x+(y-x)*t,
  ease=x=>(x=sat(x),x*x*(3-2*x)),step=(a,b,t)=>ease((t-a)/(b-a));
function surface(w,h,read=false){
 const v=document.createElement('canvas');v.width=w;v.height=h;
 return v.getContext('2d',{willReadFrequently:read});
}
function seed(s=741){
 return ()=>((s=(Math.imul(s,1664525)+1013904223)|0)>>>0)/4294967296;
}
function blend(a,b,t){
 const k=256-Math.floor(sat(t)*256);
 return ((((a&0xff00ff)*k+(b&0xff00ff)*(256-k))>>>8)&0xff00ff)
 | ((((a&0xff00)*k+(b&0xff00)*(256-k))>>>8)&0xff00)|0xff000000
}
function rgb(r,g,b){
 return (Math.min(255,Math.max(0,r))|0)|((Math.min(255,Math.max(0,g))|0)<<8)|((Math.min(255,Math.max(0,b))|0)<<16)|0xff000000;
}
function timber(w,h,dark=false){
 let c=surface(w,h), im=c.createImageData(w,h),p=new Uint32Array(im.data.buffer),rnd=seed(9432);
 let f=new Float32Array(w*2),m=0;
 for(let i=0;i<f.length;i++)f[i]=m=.69*m+(rnd()-.5)*18;
 for(let y=0;y<h;y++){
  let a=y*.006, wave=sin(a)*2+3*sin(.37*a);
  for(let x=0;x<w;x++){
   let k=Math.round(x+wave+4*sin(x*.016+a*.34)+9),g=f[k]+(rnd()-.5)*11+3*sin(x*.054+.28*sin(a))+3*sin(x*.21-.1*cos(a));
   if(dark){g=g+sin(.032*x+2*sin(.006*y)) *10 + 3*sin(k*.6);p[y*w+x]=rgb(76+g,35+.59*g,28+.36*g)}
   else {g-=x>w/2?2:0;p[y*w+x]=rgb(231+g,198+g,157+g)}
  }
 }
 c.putImageData(im,0,0);return c.canvas;
}
class PaintedTop{
 constructor(photo){
  const W=988,H=1312,N=W*H,X=80,Y=126;Object.assign(this,{W,H,X,Y,photo});
  const tex=surface(W,H,true),mask=surface(W,H,true),rnd=seed();
  tex.drawImage(photo,-X,-Y);
  let frame=tex.getImageData(0,0,W,H),src=frame.data,original=new Uint32Array(src.buffer);
  // UV seams go underneath the separately modelled vibrating strings.
  for(let y=450;y<1012;y++)for(let s=0;s<4;s++){
   let center=Math.round(519.8+.005*y+s*(28.35+.0024*y));
   let i=(y-Y)*W+center-X;
   for(let j=-2;j<=2;j++)original[i+j]=blend(original[i-4],original[i+4],.5+j*.125)
  }
  mask.translate(-X,-Y);
  mask.fill(new Path2D('M253 739Q306 664 404 709Q467 708 511 740L544 725 506 809 473 857Q455 963 393 975Q311 958 295 855Z M643 700L647 612L713 718Q758 764 799 721L861 608 850 726 890 745 846 810 851 861Q814 942 770 969Q694 957 688 842L643 783 678 785Z'));
  let faces=mask.getImageData(0,0,W,H).data;
  let raw=new Float32Array(N),height=new Float32Array(N),lum=new Uint8Array(N);
  let count=0;
  // Detect fine warm luminous accents and reject the timber, hardware and pale-blue ink.
  for(let y=Y,i=0;y<H+Y;y++)for(let x=X;x<W+X;x++,i++){
   const j=i*4,r=src[j],g=src[j+1],b=src[j+2],l=lum[i]=(r+2*g+b)*.25;
   if(y>1260||g<109||r<150||b>r+6||l<112||
     (y<461&&abs(x-566)<87)||((x-567)**2+(y-573)**2<120**2)||
     (y>1002&&y<1105&&x>326&&x<811))continue;
   raw[i]=sat((r-163)/64)*sat((g-119)/52)*sat((r-b+3)/29)*sat((g-b+22)/24)*sat((l-113)/55)
      *(y>972?.74:1);
  }
  const convolve=(a,b)=>{for(let i=W+1;i<N-W-1;i++)b[i]=(a[i]*4+2*(a[i-1]+a[i+1]+a[i-W]+a[i+W])+a[i-W-1]+a[i-W+1]+a[i+W-1]+a[i+W+1])*.0625};
  convolve(raw,height);convolve(height,raw);convolve(raw,height);
  for(let i=0;i<N;i++){height[i]=step(.045,.76,height[i]);if(height[i]>.02)count++}
  const ridges=new Uint32Array(count),normals=new Uint16Array(count),bands=new Uint16Array(count),times=new Uint16Array(count),amount=new Uint8Array(count);
  let paper=surface(W,H,true);paper.drawImage(timber(W,H),0,0);
  let wood=new Uint32Array(paper.getImageData(0,0,W,H).data.buffer);
  // Four overlapping sweeps on the soundboard. Bristles follow each pass
  // so its feathered edge remains fixed to the wood as the camera moves.
  const primer=new Uint32Array(N),coatTime=new Uint16Array(N),fibre=seed(643);
  const bristle=Float32Array.from({length:1536},()=>fibre()-.5);
  const strokes=[[-8,239],[232,484],[480,734],[726,1010]];
  let pencil=new Uint32Array(N),pigment=new Uint32Array(N),pTime=new Uint16Array(N),cTime=new Uint16Array(N);
  let plus=0;
  for(let i=0,j=0;j<H;j++)for(let k=0;k<W;k++,i++){
   let x=k+X,y=j+Y,edge=abs(lum[i+1]-lum[i-1])+abs(lum[i+W]-lum[i-W]);
   edge=edge||0;
   let h=height[i], dark=sat((edge-18)/105)*(.3+rnd()*.38);
   const u0=k+.052*(j-650)+6*sin(j*.0056)+3*cos(j*.009);
   const hair=Math.round(u0)+186;
   const tip=bristle[hair]+.6*bristle[hair>>1]+.27*bristle[hair>>3];
   const sweep=u0+4*tip+2.6*sin(j*.031+k*.013);
   const pass=sweep<239?0:sweep<484?1:sweep<734?2:3;
   const [lo,hi]=strokes[pass],across=(u0-lo)/(hi-lo)-.5;
   const along=pass%2?H-1-j:j;
   const front=sat((along+110*across*across+24*tip+10*sin(.061*u0)+6*sin(.12*u0))/H);
   coatTime[i]=Math.round(553+pass*86+89*(.68*front+.32*ease(front)));
   const tooth=4*tip+6*(fibre()-.5)+1.55*sin(.08*u0+pass)+.8*cos(.22*u0)-2*across*across;
   primer[i]=rgb(248+tooth,247+tooth,244+tooth);
   pencil[i]=blend(primer[i],0xff353336,dark);
   const shift=3*sin(.045*x+y*.018)+sin(y*1.35+x*.41)*2+2*rnd();
   const q= x<569?x-377:x-766, r=y-836;
   let radial=Math.sqrt(q*q+r*r),u=.5+.5*sin(.051*x-.018*y+sin(y*.01)*1.75);
   const reg=faces[(i+Math.round(shift*1.6)+W*Math.round(shift+4*sin(.058*x)))*4+3]>100;
   // Drawing and pigment have independent stroke order. All times are in hundredths of a second.
   let p=reg?5.9+(x<563?0:.65)+sat((r+205+q*.17+shift*2.8)/405)*.94:
             6.96+sat((abs(y-816)+abs(q)*.68+u*50+shift*3)/830)*2.54;
   let wave=sin(x*.013+y*.021)*23+cos(x*.042-y*.028)*7+shift*2+sin(x*.61)*4;
   let colour;
   if(reg){
    colour=(x<566?9.94:12.95)+2.52*sat((radial+r*.36+sin(q*.073)*8+wave*.47+15)/243)
   }else if(y>944){
    colour=15.48+3.26*sat((abs(x-552)*.53+(y-936)*.81+wave+u*58)/678);
   }else{
    colour=16.48+4.4*sat(((947-y)+abs(q)*.68+wave+u*59+74*(x>568))/1092);
   }
   pTime[i]=400+Math.round(p*100);cTime[i]=400+Math.round(colour*100);
   let col=original[i];
   // Substrate below each bead of gold has the neighbouring pigment.
   let left=height[i-5]||0,right=height[i+5]||0,up=height[i-5*W]||0,down=height[i+5*W]||0;
   const near=Math.min(left,right,up,down);
   const under=original[i+(near===left?-5:near===right?5:near===up?-5*W:5)]||col;
   pigment[i]=h>.01?blend(col,under,Math.min(.94,1.66*h)):col;
   if(h>.02){
    let hX=(height[i-1]-height[i+1])*1.34,hY=(height[i-W]-height[i+W])*1.34;
    ridges[plus]=i;normals[plus]=Math.round(31+30*Math.min(1,Math.max(-1,hX)))+(Math.round(31+30*Math.min(1,Math.max(-1,hY)))<<6);
    bands[plus]=Math.round((x+.38*y+sin(y*.031)*8+4*rnd())*.63);
    times[plus]=400+Math.round(100*(21.1+(.007*abs(q)+.002*abs(y-470)+.0019*x+shift*.009)*.93));
    amount[plus++]=Math.round(h*255);
   }
  }
  // Bucket the stroke schedule so a frame only has to update the moving paint edge.
  let lists=Array.from({length:2600},()=>[]);
  for(let i=0;i<N;i++){lists[coatTime[i]].push(i);lists[pTime[i]].push(i);lists[cTime[i]].push(i)}
  let jobs=lists.map(l=>Uint32Array.from(l));
  const result=tex.createImageData(W,H),out=new Uint32Array(result.data.buffer);
  out.set(wood);
  const gold=surface(W,H,true),gr=gold.createImageData(W,H),goldPixels=new Uint32Array(gr.data.buffer);
  const shineLayer=surface(W,H,true),shineMap=shineLayer.createImageData(W,H),shinePixels=new Uint32Array(shineMap.data.buffer);
  const contact=surface(W,H,true),ink=contact.createImageData(W,H);
  for(let n=0;n<ridges.length;n++)ink.data[4*ridges[n]+3]=Math.min(246,amount[n]*1.7);
  contact.putImageData(ink,0,0);this.contact=contact.canvas;
  Object.assign(this,{pigment,wood,primer,coatTime,pencil,jobs,pTime,cTime,tex,result,out,shineLayer,shineMap,shinePixels,
    ridges,normals,bands,times,amount,gold,gr,goldPixels,cache:-1,reliefCache:'',spec:new Float32Array(4096),glint:new Float32Array(1500)});
  this.rawSurface=surface(W,H);this.rawSurface.putImageData(frame,0,0);
  this.update(44);
 }
 update(t){
  let k=Math.max(540,Math.min(2510,Math.floor(t*100)));
  if(k===this.cache)return;
  const {wood,primer,coatTime,pigment,pencil,jobs,out,pTime,cTime}=this;
  if(k===2510)out.set(pigment);
  else if(k<=552)out.set(wood);
  else if(k>=910&&k<990)out.set(primer);
  else{
   let from=Math.max(0,Math.min(this.cache,k)-23),to=Math.max(this.cache,k);
   for(let n=from;n<=to;n++){
    let list=jobs[n];
    for(let j=0;j<list.length;j++){
     let i=list[j],a=k-pTime[i],b=k-cTime[i];
     if(a<0){
      const age=k-coatTime[i];
      out[i]=age<0?wood[i]:age>=9?primer[i]:blend(wood[i],primer[i],.22+.78*ease(age/9));
     }else{
      out[i]=a<12?blend(primer[i],pencil[i],a/12):b<0?pencil[i]:b<22?blend(pencil[i],pigment[i],b/22):pigment[i];
     }
    }
   }
  }
  this.tex.putImageData(this.result,0,0);this.cache=k;
 }
 relief(c,t,az,el){
  const {spec,glint,ridges,normals,bands,times,amount,goldPixels:dst,gold,gr,X,Y}=this;
  let fade=t<5.4?1-step(4.2,5.4,t):1,pass=t<5.4?1:step(25.3,29.9,t);
  if(pass===0)return;
  let phase=t<5.4?t:t-4;
  let a=az*1.31+sin(phase*.72)*.66-.18,b=el+.33*cos(phase*.62)-.29;
  let key=[Math.round(a*90),Math.round(b*90),Math.round(t*42)].join(',');
  if(key!==this.reliefCache){
   let u=sin(a),v=sin(b),w=Math.sqrt(Math.max(.02,1-u*u-v*v));
   for(let i=0;i<4096;i++){
    let nx=((i&63)-31)/30,ny=((i>>6)-31)/30,n=1/Math.sqrt(1+nx*nx+ny*ny);
    let dot=n*(u*nx+v*ny+w);
    spec[i]=.6+.41*dot+.77*Math.pow(Math.max(0,dot),25)+.38*Math.pow(Math.max(0,n*(.7*ny-.5*nx+.51)),26);
   }
   let beam=475+230*sin(1.34*(phase-24.2)+az*.8);
   for(let i=0;i<1500;i++)glint[i]=.46*Math.exp(-((i-beam)**2)/4600)+.088*cos(i*.043+phase);
   const clock=t<5.4?4400:t*100;
   for(let k=0;k<ridges.length;k++){
    let i=ridges[k],h=amount[k],f=sat((clock-times[k])/23);
    const value=spec[normals[k]]+glint[bands[k]];
    let shine=Math.max(0,value-1.08),al=Math.min(255,h*1.92);
    this.shinePixels[i]=0x00b8edff|((al*f*sat((value-1.14)*1.95))<<24);
    dst[i]=(Math.min(255,241*value+16)|0)|((Math.min(255,182*value+11+shine*59)|0)<<8)
     |((Math.min(255,80*value+12+shine*173)|0)<<16)|((al*f)<<24);
   }
   gold.putImageData(gr,0,0);this.shineLayer.putImageData(this.shineMap,0,0);this.reliefCache=key;
  }
  // The strokes are a raised relief with a contact shadow, an ochre shoulder and a lit crown.
  const dx=Math.max(-7,Math.min(7,Math.tan(az))),dy=Math.tan(el)/Math.max(.26,cos(az));
  c.save();
  c.globalAlpha=.55*pass*fade;c.drawImage(this.contact,X+2.35*sin(a)+.65,Y+1.85);
  c.globalAlpha=.74*fade;c.drawImage(gold.canvas,X+dx*.84,Y+dy*.84);
  c.globalAlpha=fade;c.drawImage(gold.canvas,X+dx*1.9,Y+dy*1.9);c.restore();
 }
 sparkle(c,az,el){
  const u=Math.max(-7,Math.min(7,Math.tan(az))),v=Math.tan(el)/Math.max(.26,cos(az));
  c.save();c.globalAlpha=.78;
  c.drawImage(this.shineLayer.canvas,this.X+u*1.9,this.Y+v*1.9);
  c.restore();
 }
}
