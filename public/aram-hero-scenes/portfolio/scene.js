'use strict';
(()=>{
const $=s=>document.querySelector(s),root=$('#guitar'),stage=$('.stage'),canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true}),
 play=$('#play'),slider=$('#time'),nav=[...document.querySelectorAll('nav button')],sound=$('#sound'),fit=$('#fit'),reset=$('#reset'),
 label=$('#caption'),line=$('#line'),bar=$('.scrub');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const endTime=Number(slider.max);
const story=[
 [0,0,'Χρώμα στις χορδές','Ζωγραφική στο χέρι σε κλασική κιθάρα.'],
 [5.15,reduced?9.32:5.48,'Λευκό αστάρι','Το λευκό primer απλώνεται πάνω στο ξύλο.'],
 [9.78,reduced?13.72:9.84,'Το σκίτσο','Στη λευκή βάση, το μολύβι σκιαγραφεί πρόσωπα και άνθη.'],
 [13.9,14.45,'Κόκκινο και μπλε','Τα δύο πρόσωπα παίρνουν μορφή με ακρυλικά χρώματα.'],
 [25,26.1,'Ανάγλυφο χρυσό','Οι χρυσές γραμμές προεξέχουν ελάχιστα και πιάνουν το φως.'],
 [31.2,32.45,'Το βερνίκι','Ένα διάφανο πέρασμα προστατεύει τη ζωγραφική.'],
 [36.5,endTime,'Η κιθάρα','Πέρασε το δάχτυλό σου πάνω από τις χορδές για να τις ακούσεις.']
];
let time=reduced?endTime:0,running=!reduced,now=0,last=0,scene=-1,ready=false,model,dirty=true,displayTime=0;
let W=1,H=1,D=1,fitted=false,wide=0,zoom=1,zGoal=1,dyaw=0,dpitch=0,yt=0,pt=0,drag=null,spin=0;
let audio=null,enabled=false,silenced=false,master,notes=[],lastNote=-1;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function update(){
 let i=story.reduce((z,x,j)=>time>=x[0]?j:z,0);
 if(scene!==i){
  scene=i;label.textContent=story[i][2];root.dataset.stage=i;
  nav.forEach((v,n)=>v.setAttribute('aria-pressed',String(n===i)));
  if(!reduced)label.animate([{opacity:.1,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:420,easing:'ease-out'});
 }
 const locale=document.documentElement.lang==='en'||new URLSearchParams(location.search).get('lang')==='en'?'en':'el';
 let sub=globalThis.aramGuitarInstruction?.(locale,i===story.length-1&&silenced,i===3&&time>19.9,story[i][3]) ?? (i===story.length-1&&silenced?(locale==='en'?'Enable sound and touch the strings.':'Ενεργοποίησε τον ήχο και άγγιξε τις χορδές.'):i===3&&time>19.9?(locale==='en'?'Flowers, trees and a snow-covered mountain appear around them.':'Γύρω τους εμφανίζονται άνθη, δέντρα κι ένα χιονισμένο βουνό.'):i===story.length-1&&locale==='en'?'Move your finger over the strings to hear them.':story[i][3]);
 if(line.textContent!==sub)line.textContent=sub;
 const mode=running?1:time>=endTime?2:0;
 if(play.dataset.mode!=mode){play.dataset.mode=mode;play.setAttribute('aria-label',['Συνέχεια','Παύση','Επανάληψη'][mode])}
 const greekProgress=story[i][2]+' · '+Math.floor(time)+' από '+endTime+' δευτερόλεπτα';
 slider.value=time;slider.setAttribute('aria-valuetext',globalThis.aramSceneProgress?.(locale,'guitar',i,time,endTime,greekProgress)||greekProgress);
 bar.style.setProperty('--pos',(time/endTime*100)+'%');
}
function resize(){
 let r=stage.getBoundingClientRect();
 D=Math.max(1,Math.min(devicePixelRatio||1,2.7,Math.sqrt(2350000/(r.width*r.height))));
 W=Math.round(r.width*D);H=Math.round(r.height*D);
 if(canvas.width!==W||canvas.height!==H){
  canvas.width=W;canvas.height=H;dirty=true;
  if(ready)draw()
 }
}
function toggle(v){
 running=v;
 if(v&&time>=endTime){time=0;home(true)}
 last=performance.now();dirty=true;update()
}
function fitSet(v){fitted=v;fit.setAttribute('aria-pressed',String(v));fit.title=v?'Κοντινό στο σώμα':'Ολόκληρη η κιθάρα';fit.setAttribute('aria-label',fit.title);dirty=true}
function home(snap=false){
 spin=yt=pt=0;zGoal=1;fitSet(false);reset.hidden=true;
 if(snap||reduced){zoom=1;wide=dyaw=dpitch=0}
 dirty=true
}
function jump(t,autoplay){
 home(true);time=t;toggle(autoplay);dirty=true
}
play.onclick=()=>toggle(!running);
reset.onclick=()=>home();
fit.onclick=()=>{let target=!fitted;home();fitSet(target);if(target){toggle(false);reset.hidden=false}if(reduced)wide=+target};
nav.forEach((b,i)=>b.onclick=()=>jump(story[i][1],i!==story.length-1&&!reduced));
slider.oninput=()=>jump(+slider.value,false);
function audioStart(){
 if(!audio){
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  audio=new AC();master=audio.createGain();master.gain.value=.62;
  let filter=audio.createBiquadFilter();filter.type='lowpass';filter.frequency.value=5600;master.connect(filter);filter.connect(audio.destination)
 }
 if(audio.state==='suspended')audio.resume().catch(()=>{});
}
function setSound(v){
 if(v)audioStart();
 enabled=!!(v&&audio);silenced=!enabled;sound.setAttribute('aria-pressed',String(enabled));const label=enabled?'Σίγαση':'Ενεργοποίηση ήχου';sound.setAttribute('aria-label',label);$('#sound-label').textContent=label;
 if(master)master.gain.setTargetAtTime(enabled?.62:0,audio.currentTime,.015);update()
}
function note(i,dt=0,vol=1){
 if(!audio||!enabled)return;
 const rate=audio.sampleRate;
 if(!notes[i]){
  // Excite a short delay line. Fractional delay keeps the six open strings in tune.
  let f=[82.4069,110,146.8324,196,246.9417,329.6276][i],len=rate/f-.5,n=Math.floor(len),q=len-n,
   buf=audio.createBuffer(1,Math.round(rate*3.2),rate),a=buf.getChannelData(0),rand=seed(16+i),k=0;
  let p=TAU*f/rate;
  for(let j=0;j<a.length;j++){
   if(j<n+2)k=.52*k+.48*(rand()-.5);
   else{let b=j-n;k=(mix(a[b],a[b-1],q)+mix(a[b-1],a[b-2],q))*.497}
   a[j]=j<n+2?k+.16*sin(p*j)+.082*sin(p*j*2)+.066*sin(p*j*3):k;
  }
  for(let j=0;j<a.length;j++)a[j]*=Math.min(j/(.002*rate),1)*Math.exp(-1.22*j/rate)*sat((a.length-j)/(.07*rate));
  notes[i]=buf;
 }
 let b=audio.createBufferSource(),g=audio.createGain();g.gain.value=vol;b.buffer=notes[i];b.connect(g);g.connect(master);b.start(audio.currentTime+dt);
}
function pluck(i,power=1,manual=true,delay=0){
 if(!model)return;
 if(manual&&!enabled&&!silenced)setSound(true);
 const instant=manual?performance.now()*.001:now;
 if(manual&&instant-model.hitAt[i]<.063)return;
 lastNote=instant+delay;model.hitAt[i]=instant+delay;model.power[i]=power;dirty=true;note(i,delay,.98*power);
}
sound.onclick=()=>{setSound(!enabled);if(enabled)pluck(1,.75,false)};
function key(e){
 if(e.target===slider)return;
 if(e.code==='Space'&&e.target.closest('button,a'))return;
 if(e.code==='Space'){toggle(!running)}
 else if(/^[1-6]$/.test(e.key)){pluck(+e.key-1)}
 else if(e.key==='0'||e.key==='Escape'){home()}
 else if(e.key.startsWith('Arrow')){
  toggle(false);spin=0;yt+=e.key==='ArrowLeft'?-.21:e.key==='ArrowRight'?.21:0;
  pt=clamp(pt+(e.key==='ArrowDown'?.14:e.key==='ArrowUp'?-.14:0),-.76,.76);
  reset.hidden=false;dirty=true;
 }else return;
 e.preventDefault();
}
canvas.addEventListener('keydown',key);
const fingers=new Map();
function locationOf(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*D,(e.clientY-r.top)*D]}
function stringsAt(loc){
 if(!model?.front||model.v<.16)return null;
 const [x,y]=model.uv(...loc,35);if(y< -760||y>1045)return null;
 const k=(y+768)/1803;
 return (x-mix(515,494,k))/mix(20,31.55,k)
}
let pinch=0,zStart=1;
function distance(){let [[x,y],[a,b]]=[...fingers.values()];return Math.hypot(x-a,y-b)}
canvas.addEventListener('pointerdown',e=>{
 if(!model||e.button>0)return;
 canvas.setPointerCapture(e.pointerId);const pos=locationOf(e);fingers.set(e.pointerId,pos);
 if(fingers.size>1){drag=null;pinch=distance();zStart=zGoal;toggle(false);return}
 let hit=stringsAt(pos);
 const y=model.uv(...pos,35)[1],reach=y>=441&&y<=706?5.8:4.15;
 let onStrings=hit!==null&&abs(hit-2.5)<reach;
 drag={pos,start:pos,onStrings,hit,last:-1,moved:false};spin=0;
 if(onStrings){
  if(running)toggle(false);
  if(!silenced)audioStart();
  if(hit>-.5&&hit<5.5){drag.last=Math.round(hit);pluck(drag.last)}
 }
});
canvas.addEventListener('pointermove',e=>{
 if(!fingers.has(e.pointerId))return;
 let pos=locationOf(e);fingers.set(e.pointerId,pos);
 if(fingers.size>1){zGoal=clamp(zStart*distance()/Math.max(1,pinch),.66,2.75);reset.hidden=false;dirty=true;return}
 if(!drag)return;
 const dx=(pos[0]-drag.pos[0])/W,dy=(pos[1]-drag.pos[1])/H;
 if(!drag.moved&&Math.hypot(pos[0]-drag.start[0],pos[1]-drag.start[1])<3*D)return;
 drag.moved=true;
 if(drag.onStrings){
  let h=stringsAt(pos),k=drag.hit;
  if(h!==null&&k!==null){
   let delay=0;
   for(let j=0;j<6;j++){
    const i=h>k?j:5-j;
    if((k-i)*(h-i)<=0&&drag.last!==i){pluck(i,.95,true,delay);delay+=.017;drag.last=i}
   }
   if(abs(h-drag.last)>1.1)drag.last=-1
  }
  drag.hit=h;
 }else{
  if(running)toggle(false);
  yt+=dx*Math.max(4.9,3.8*W/H);pt=clamp(pt+dy*2.35,-.84,.84);
  spin=clamp(dx*2.35,-.068,.068);reset.hidden=false;dirty=true
 }
 drag.pos=pos;
});
function up(e){
 fingers.delete(e.pointerId);if(drag?.onStrings&&!drag.moved&&drag.last<0)pluck(clamp(Math.round(drag.hit),0,5));
 if(!fingers.size)drag=null;dirty=true
}
canvas.onpointerup=canvas.onpointercancel=up;
canvas.ondblclick=e=>{if(stringsAt(locationOf(e))!==null&&abs(stringsAt(locationOf(e))-2.5)<3.7)return;
 toggle(false);zGoal=zGoal>1?1:1.55;reset.hidden=zGoal===1&&!fitted&&!yt&&!pt;dirty=true};
canvas.addEventListener('wheel',e=>{if(!e.shiftKey||e.ctrlKey||e.metaKey)return;e.preventDefault();toggle(false);zGoal=clamp(zGoal*Math.exp(-e.deltaY*.0011),.6,2.7);reset.hidden=false;dirty=true},{passive:false});
// Time, target point on the top, magnification, yaw, pitch and roll.
const moves=[
 [0,563,737,1.02,-.40,-.075,.23],[3.95,575,772,1.09,.135,.09,.115],
 [5.48,570,781,.997,-.105,.043,.052],[7.25,551,789,1.075,-.087,.015,-.03],
 [9.5,570,777,1.005,.045,-.025,.025],[13.67,540,799,1.25,-.28,.08,-.09],
 [15.53,395,829,2.55,-.29,.21,-.135],[16.35,389,832,2.58,-.16,.19,-.12],
 [18.2,765,787,2.46,.17,.13,.115],[19.4,771,794,2.4,.285,.18,.13],
 [21.36,583,989,1.52,.04,.085,.062],[24.87,561,726,1.02,-.21,.025,.115],
 [26.42,367,424,2.77,-.50,.29,-.18],[28.46,352,345,3.72,-.825,.285,-.185],
 [30.83,775,437,2.85,.63,.24,.14],[31.58,750,459,2.11,.47,.18,.135],
 [33.77,566,689,1.69,-.04,.18,-.094],[35.73,585,917,1.46,-.33,.16,-.16],
 [38.43,571,748,1,.42,.045,.147],[41.51,566,755,1.04,-.24,-.07,.062],[44,568,750,1.02,-.07,.01,.062]
];
function camera(t){
 t=clamp(t,0,endTime);
 let i=moves.findIndex(m=>m[0]>t);if(i<0)i=moves.length-1;
 const a=moves[i-1],b=moves[i],k=step(a[0],b[0],t);return a.map((n,j)=>mix(n,b[j],k))
}
const rand=seed(27),particles=Array.from({length:115},()=>[rand(),rand(),rand(),rand()*TAU]);
function draw(){
 if(!ready)return;
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
 const t=time,narrow=W/H<.93;
 let [,x,y,z,az,el,r]=camera(t);
 let k=wide;
 const expanse=W/H;
 let scale=Math.min(W*.864/961,H*.675/1300);
 let tilt=step(.73,1.76,expanse);
 let base=(1-k)*scale*z+k*Math.min(W*.86/1550,H*.683/2610);
 const roll=mix(r*(1+.61*tilt),.13+tilt*.32,k);
 let mag=base*zoom;
 let mx= W*.5+(narrow?0:Math.min(.035*W,.05*H)*sin(r*2));
 // Center the ornament itself during a macro shot, not the rim behind it.
 if(z>1.3)mx-=sin(az)*mag*109*step(1.3,2.75,z)*(1-k)*(1-cos(az)**4);
 const idle=(t===endTime&&!reduced&&!fitted&&reset.hidden&&now-lastNote>3)?.023*sin(now*.83):0;
 let my= H*mix(narrow?.482:.48,.497,k);
 model.setup(mx,my,mag,mix(x,566,k),mix(y,134,k),mix(az,-.16,k)+dyaw+idle,clamp(mix(el,.035,k)+dpitch,-1.02,1.02),roll);
 for(let [x0,y0,p,u] of particles){
  let f=reduced?0:displayTime;
  ctx.fillStyle='rgba(255,215,179,'+(p*.32*(.68+.31*sin(u+f*.79)))+')';
  let radius=(.39+p*.96)*D;
  ctx.beginPath();ctx.arc((x0+.018*sin(f*.14+u))*W,((1+y0-(f*p*.006)%1)%1)*H,radius,0,TAU);ctx.fill()
 }
 model.render(t,now);
}
let tick=0,inView=true;
function frame(stamp){
 requestAnimationFrame(frame);
 if(!ready||document.hidden||!inView){last=stamp;return}
 let delta=clamp((stamp-last)/1000,0,1.05);now=stamp*.001;
 const ringing=model.hitAt.some(a=>now-a<1.53);
 const drifting=abs(dyaw-yt)+abs(dpitch-pt)+abs(spin)+abs(zoom-zGoal)+abs(wide-Number(fitted))>.0005;
 const rest=!running&&!dirty&&!drifting&&!ringing&&!drag;
 if(rest){last=stamp;return}
 if((!drifting&&!drag&&!ringing&&!dirty&&stamp-tick<27))return;
 tick=last=stamp;
 let f=reduced?1:1-Math.exp(-delta*(drag?28:11));
 if(!drag&&abs(spin)>.0001){const loss=Math.exp(-delta*10);yt+=spin*(1-loss)*5;spin*=loss}else if(!drag)spin=0;
 dyaw=mix(dyaw,yt,f);dpitch=mix(dpitch,pt,f);zoom=mix(zoom,zGoal,f);wide=mix(wide,+fitted,f);
 if(running){
  let old=time;time=Math.min(endTime,time+delta);displayTime+=delta;
  if(time>=endTime)running=false;
  for(let i=0;i<6;i++)if(old<39.18+.108*i&&time>=39.18+.108*i)pluck(i,.78,false);
  update()
 }
 dirty=false;draw()
}
const photo=$('.poster');
function init(){
 if(ready)return;
 resize();model=new Instrument(canvas,photo);ready=true;now=performance.now()*.001;update();draw();last=performance.now();
 root.classList.add('ready');requestAnimationFrame(frame);
}
if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
 inView=entry.isIntersecting;last=performance.now();dirty=true;
}).observe(stage);
new ResizeObserver(resize).observe(stage);
document.addEventListener('visibilitychange',()=>{last=performance.now();dirty=true});
function start(){
 try{if(!ctx)throw new Error('Canvas unavailable');init();}
 catch{root.dataset.sceneError='canvas';}
}
photo.onerror=()=>{root.dataset.sceneError='photo';};
if(photo.complete){if(photo.naturalWidth)start();else photo.onerror();}else photo.onload=start;
window.addEventListener('pagehide',event=>{if(!event.persisted&&audio)void audio.close().catch(()=>{});});
})();
