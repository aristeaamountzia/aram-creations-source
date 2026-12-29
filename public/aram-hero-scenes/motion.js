(() => {
  'use strict';
  const root=document.getElementById('orchid'),q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const canvas=q('canvas'),screen=q('.stage'),zoom=q('#zoom'),reset=q('#reset'),play=q('#play'),slider=q('#time'),phaseEl=q('#caption'),subEl=q('#line'),tabs=all('[data-step]'),hint=q('#hint'),movie=q('#film');
  const stages=[
    ['Το φυσικό άνθος','Άγγιξε ένα πέταλο για να το δεις να λυγίζει.'],
    ['Η αποξήρανση','Οι κόκκοι του silica gel στηρίζουν τα εύθραυστα πέταλα.'],
    ['Υγρό γυαλί','Η διάφανη ρητίνη απλώνεται πάνω στις νευρώσεις.'],
    ['Στο φως UV','Η ρητίνη σκληραίνει και το άνθος κρατά το σχήμα του.'],
    ['Σταγόνες και πέρλες','Σταγόνες ρητίνης στερεώνονται σε λεπτές πετονιές.'],
    ['Η ορχιδέα','Ένα αληθινό άνθος γίνεται κολιέ.']
  ];
  const ranges=[0,4.4,9.6,23,26,30,38],stops=[0,6.6,14.95,24.48,29.44,38];
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t,smooth=x=>(x=clamp(x),x*x*(3-2*x)),pi=Math.PI;
  let time=0,playing=!reduce,last=null,phase=-1,ready=false,needsDraw=true,W=1,H=1,dpr=1;
  let yaw=.05,pitch=-.04,goalYaw=.05,goalPitch=-.04,drag=false,px=0,py=0;
  let touchX=0,touchY=0,tap=0,speed=0,pressed=false,pressGoal=0,startX=0,startY=0,closeup=false,fb=false;
  let renderScene=()=>{},previous=-1,frameTime=0;
  const modes=['Συνέχεια','Παύση','Επανάληψη'];
  // Discrete views from the identical 3D model keep rotation available without WebGL.
  const turn=q('#turn'),frames=new Map();
  let viewIndex=0,spinPhase=0,spinDrag=false,spinStart=0,spinX=0,initialIndex=0;
  let turning=false,held=false,holdSide=0,restartOnRelease=false,rotationVersion=0,spinFrame=-1;
  function getImage(n){
    const cached=frames.get(n);
    if(cached){
      frames.delete(n);
      frames.set(n,cached);
      return cached;
    }
    // Keep the current angle and its neighbours decoded. Older angles can be
    // reused from the browser's HTTP cache without retaining every Image.
    if(frames.size>=12)frames.delete(frames.keys().next().value);
    const im=new Image();
    frames.set(n,im);
    im.onerror=()=>{if(frames.get(n)===im)frames.delete(n);};
    im.src='views/'+n+'.webp';
    return im;
  }
  function showView(n){
    if(spinFrame===n)return;
    const im=getImage(n),ver=++rotationVersion;spinFrame=n;
    const reveal=()=>{if(ver!==rotationVersion)return;turn.src=im.src;turn.hidden=false;movie.style.visibility='hidden';};
    if(im.complete&&im.naturalWidth)reveal();else im.onload=reveal;
  }
  function clearView(){
    rotationVersion++;spinFrame=-1;turn.hidden=true;movie.style.visibility='visible';turning=held=spinDrag=false;viewIndex=0;
    restartOnRelease=false;
  }
  function discrete(idx){
    viewIndex=(idx%36+36)%36;
    const stageID=(closeup?6:spinPhase)*100;
    showView(stageID+viewIndex);
    for(let n of [-2,-1,1,2])getImage(stageID+(viewIndex+n+36)%36);
    reset.hidden=viewIndex===0;hint.hidden=!reset.hidden;
  }
  function spinDown(e){
    if(!fb||!e.isPrimary)return;
    spinDrag=true;restartOnRelease=playing;playing=false;movie.pause();
    spinX=spinStart=e.clientX;initialIndex=viewIndex;spinPhase=getPhase()[0];
    try{screen.setPointerCapture(e.pointerId)}catch{}
    if(!turning&&spinPhase===0){
      const xy=screen.getBoundingClientRect();
      holdSide=e.clientX<xy.left+xy.width/2?700:800;
      for(let j=1;j<=6;j++)getImage(holdSide+j);
      held=true;tap=0;speed=7.6;pressGoal=1;pressed=true;
    }
    repaint();
  }
  function spinMove(e){
    if(!fb||!spinDrag||!e.isPrimary)return;
    if(Math.abs(e.clientX-spinStart)>5){
      turning=true;held=false;pressed=false;pressGoal=speed=tap=0;
      const idx=initialIndex+Math.round((e.clientX-spinStart)/Math.max(9,Math.min(W,780)*.036));
      time=stops[spinPhase];discrete(idx);labels(spinPhase);
    }
  }
  function spinUp(e){
    if(!fb||!spinDrag)return;
    spinDrag=false;pressed=false;pressGoal=0;
    try{screen.releasePointerCapture(e.pointerId)}catch{}
    if(!turning&&!held&&restartOnRelease){playing=true;forward();}
    needsDraw=true;
  }
  screen.addEventListener('pointerdown',spinDown);screen.addEventListener('pointermove',spinMove);
  screen.addEventListener('pointerup',spinUp);screen.addEventListener('pointercancel',spinUp);
  function movieView(){
    if(!held)return;
    let j=clamp(Math.round(tap*5),0,6);
    if(!pressed&&Math.abs(speed)<.45&&Math.abs(tap)<.04){
      const resume=restartOnRelease;clearView();
      if(resume){playing=true;forward();}
      else if(time<4.4){time=0;movie.currentTime=0;}
      return;
    }
    showView(j===0?0:holdSide+j);
  }

  function getPhase(){let i=0;while(i<5&&time>=ranges[i+1])i++;return [i,clamp((time-ranges[i])/(ranges[i+1]-ranges[i]))];}
  function labels(i){
    if(i!==phase){
      phase=i;
      phaseEl.textContent=stages[i][0];
      subEl.textContent=stages[i][1];
      if(!reduce&&phaseEl.animate)q('.caption').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0px)'}],{duration:420,easing:'ease-out'});
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
      zoom.hidden=i!==5;root.dataset.stage=i;
    }
    const mode=playing?1:time>=37.99?2:0;
    if(previous!==mode){previous=mode;play.dataset.mode=mode;play.setAttribute('aria-label',modes[mode]);play.title=modes[mode];}
    const greekProgress=stages[i][0]+', '+Math.floor(time)+' δευτερόλεπτα';
    const locale=document.documentElement.lang==='en'||new URLSearchParams(location.search).get('lang')==='en'?'en':'el';
    slider.value=time;slider.setAttribute('aria-valuetext',globalThis.aramSceneProgress?.(locale,'orchid',i,time,38,greekProgress)||greekProgress);
    q('.scrub').style.setProperty('--pos',(time/38*100)+'%');
    const changed=Math.abs(goalYaw-.05)>.025||Math.abs(goalPitch+.04)>.025;
    reset.hidden=fb?viewIndex===0:!changed;hint.hidden=!reset.hidden;
    zoom.textContent=closeup?'Ολόκληρο':'Κοντινό';zoom.setAttribute('aria-pressed',String(closeup));
  }
  function repaint(){needsDraw=true;if(ready){const [i,p]=getPhase();labels(i);renderScene(i,p);needsDraw=false;root.classList.add('ready');}}
  function resize(){
    const b=screen.getBoundingClientRect();W=Math.max(2,b.width);H=Math.max(2,b.height);
    dpr=Math.min(devicePixelRatio||1,W<700?2.15:1.75,Math.sqrt(2350000/(W*H)));
    const width=Math.round(W*dpr),height=Math.round(H*dpr);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    repaint();
  }
  let inView=true;
  function forward(){
    if(fb){
      if(playing&&inView&&!document.hidden) movie.play().catch(()=>{playing=false;repaint();});
      else movie.pause();
    }
  }
  function home(){goalYaw=.05+Math.round((yaw-.05)/(pi*2))*pi*2;goalPitch=-.04;if(reduce){yaw=goalYaw;pitch=goalPitch;}if(Math.abs(yaw-.05)<.002)yaw=goalYaw=.05;needsDraw=true;}
  function jump(t,run=false){
    if(fb)clearView();time=clamp(t,0,38);playing=run;closeup=false;tap=speed=pressGoal=0;pressed=false;
    if(fb&&movie.readyState>0)movie.currentTime=Math.min(37.96,time);
    forward();repaint();
  }
  function toggle(){if(fb&&turning){clearView();movie.currentTime=Math.min(37.96,time);closeup=false;}if(time>=37.99){home();jump(0,true);}else{playing=!playing;forward();repaint();}}
  play.addEventListener('click',toggle);
  slider.addEventListener('input',()=>jump(Number(slider.value)));
  reset.addEventListener('click',()=>{if(fb){discrete(0);}else home();repaint();});
  zoom.addEventListener('click',()=>{playing=false;time=38;closeup=!closeup;if(fb){movie.pause();spinPhase=5;turning=true;discrete(viewIndex);}repaint();});
  tabs.forEach((b,i)=>b.addEventListener('click',()=>{home();if(i===2&&!reduce)jump(11.45,true);else jump(stops[i],false);}));
  function push(x,y){
    touchX=x;touchY=y;
    if(time<7.5){speed=8.1;pressGoal=.85;pressed=true;needsDraw=true;}
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||fb)return;
    const rect=canvas.getBoundingClientRect();drag=true;startX=px=e.clientX;startY=py=e.clientY;
    const k=4.91/(H*Math.min(1.09,W/H*1.376));
    let x=(px-rect.left-W*.5)*k,y=-(py-rect.top-H*.46)*k;
    if(Math.hypot(x,y)<1.70)push(x*(Math.cos(yaw)<0?-1:1),y);
    try{canvas.setPointerCapture(e.pointerId)}catch{}
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||!e.isPrimary)return;
    if(Math.hypot(e.clientX-startX,e.clientY-startY)>6){pressed=false;pressGoal=0;}
    goalYaw+=(e.clientX-px)*pi/Math.max(238,Math.min(500,W*.78));
    goalPitch=clamp(goalPitch+(e.clientY-py)*.006,-1.15,1.15);px=e.clientX;py=e.clientY;needsDraw=true;
  });
  function end(e){drag=false;pressed=false;pressGoal=0;needsDraw=true;try{canvas.releasePointerCapture(e.pointerId)}catch{}}
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',()=>{pressed=false;drag=false;pressGoal=0;});
  canvas.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight')goalYaw+=pi/8;else if(e.key==='ArrowLeft')goalYaw-=pi/8;
    else if(e.key==='ArrowUp')goalPitch=clamp(goalPitch-.17,-1,1);else if(e.key==='ArrowDown')goalPitch=clamp(goalPitch+.17,-1,1);
    else if(e.key==='Home')home();else if(e.key==='Enter'){push(-1,.03);setTimeout(()=>{pressGoal=0;pressed=false;},160);}
    else if(e.key===' ')toggle();else return;
    needsDraw=true;e.preventDefault();
  });
  function tick(stamp){
    if(last===null)last=stamp;
    const elapsed=Math.max(0,(stamp-last)/1000);
    const dt=Math.min(.09,elapsed);last=stamp;
    if(ready&&inView&&!document.hidden){
      const moving=Math.abs(goalYaw-yaw)>.0005||Math.abs(goalPitch-pitch)>.0005;
      const active=playing||needsDraw||moving||Math.abs(tap)>.0002||Math.abs(speed)>.0002||pressed;
      if(playing&&(!fb||movie.readyState>1)){
        // Preserve user rotation while inspecting. When automatic playback enters the shot,
        // frame the illuminated face of the petal before the droplet arrives.
        if(!fb && !drag && time<9.60 && time+elapsed>=9.60)home();
        time=fb?movie.currentTime:Math.min(38,time+elapsed);
        if(time>=38||fb&&movie.ended){time=38;playing=false;}
      }
      const a=1-Math.exp(-dt*13);
      yaw+=(goalYaw-yaw)*a;pitch+=(goalPitch-pitch)*a;
      if(Math.abs(yaw-goalYaw)<.001&&Math.abs(goalYaw)>.1&&Math.abs((goalYaw-.05)/(pi*2)-Math.round((goalYaw-.05)/(pi*2)))<.0001)yaw=goalYaw=.05;
      let rest=dt;
      while(rest>.0000001){
        const h=Math.min(rest,.008);speed+=((pressGoal-tap)*192-8.5*speed)*h;tap+=speed*h;rest-=h;
      }
      if(!pressed&&Math.abs(tap)<.0002&&Math.abs(speed)<.0002)speed=tap=0;
      if(active)repaint();
    }
    requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange',()=>{last=null;if(fb){if(document.hidden)movie.pause();else forward();}});
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
    inView=entry.isIntersecting;last=null;forward();
  }).observe(screen);
  new ResizeObserver(resize).observe(screen);
  resize();labels(0);requestAnimationFrame(tick);
  function no3D(){
    if(fb)return;
    fb=true;ready=false;phase=-1;canvas.hidden=true;movie.hidden=false;movie.muted=true;
    root.classList.remove('ready');
    movie.preload='auto';
    movie.onloadeddata=()=>{ready=true;repaint();};
    movie.onloadedmetadata=()=>{movie.currentTime=Math.min(37.96,time);forward();};
    movie.addEventListener('error',()=>{playing=false;ready=false;root.classList.remove('ready');root.dataset.sceneError='video';},{once:true});
    movie.src='studio.mp4';movie.load();root.classList.add('rendered');
    movie.onended=()=>{time=38;playing=false;repaint();};
    renderScene=movieView;
  }
  try{
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:false,failIfMajorPerformanceCaveat:true});
    if(!gl){no3D();return;}
    let unloading=false;
    window.addEventListener('pagehide',event=>{
      if(event.persisted)return;
      unloading=true;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    });
    const flex=`    uniform vec3 uTouch;
    // Petioles stay fixed. Distributed bending increases toward the margin,
    // with an independent natural frequency and phase for each lobe.
    vec3 warp(vec3 p,float sec){
      if(sec>=9.6)return p;
      float left=1.-smoothstep(-.4,.4,p.x);
      float side=smoothstep(.15,.83,abs(p.x));
      float upper=smoothstep(.02,.85,p.y);
      float lower=smoothstep(.27,1.08,-p.y);
      float r=smoothstep(.06,1.52,length((p.xy-vec2(0.,-.13))*vec2(.96,1.02)));
      float rigidity=1.-smoothstep(4.5,7.48,sec);
      float wind=sin(sec*2.35-1.10*r+1.23*left+.85*upper)+.27*sin(sec*3.84-2.1*r+2.6*left);
      float bend=rigidity*wind*r;
      float softRipple=rigidity*sin(4.9*sec-4.1*r+p.y*2.+3.28*left)*r*r;
      float grains=smoothstep(4.12,6.00,sec-.41*left+.21*p.y)*(1.-smoothstep(7.36,8.52,sec));
      float release=max(0.,sec-7.45);
      float rebound=sin(release*17.+left*.38)*exp(-2.95*release)*smoothstep(7.45,7.57,sec)*(1.-smoothstep(8.65,9.40,sec));
      float flex=bend+.20*softRipple;
      float rotate=flex*(.204+.058*upper)-.17*grains*r+.066*rebound*r;
      float localSide=1.-.73*upper;
      vec2 rel=p.xy-uTouch.xy;
      float tap=exp(-dot(rel,rel)*1.75)*uTouch.z*rigidity*r;
      p.z+=rotate-.386*tap;
      p.y-=.107*tap;
      p.x-=.081*tap*p.x;
      p.x-=p.x*flex*.061*localSide;
      p.y+=.078*bend*(.68+side*.44)+.028*softRipple-.134*grains*r+.033*rebound*r;
      p.y-=.036*upper*flex;
      p.x+=left*.032*bend*lower;
      return p;
    }
`;
    const filmField=`      // Elliptical run along the veins, biased downward and toward the throat.
      float travel(vec3 r){
        float dist=length(r*vec3(.94,1.10,.83))+.234*r.y-.057*r.x;
        float w=.039*sin(9.*r.y+3.1*r.x)+.026*sin(11.6*r.x-4.1*r.y)+.015*sin(17.8*r.y+13.*r.x);
        return max(.0,dist+smoothstep(.07,.55,dist)*w);
      }
`;
    const vs=`
      ${filmField}
      uniform float uWet;uniform vec3 uOrigin;
      ${flex}
      uniform float uKind, uT;
      attribute vec3 aPos; attribute vec3 aNormal; attribute vec2 aUV; attribute float aGrow;
      uniform mat4 uModel,uVP; uniform mat3 uNormal;
      varying vec3 vWorld,vN,vLocal; varying vec2 vUV; varying float vGrow;
      void main(){
        vec3 p=aPos,n=aNormal;
        if(uT<9.60&&(uKind<.5||uKind>3.5)){
          vec3 a=normalize(cross(n,abs(n.x)<.8?vec3(1.,0.,0.):vec3(0.,1.,0.)));
          vec3 b=cross(n,a);
          p=warp(aPos,uT);
          n=normalize(cross(warp(aPos+a*.005,uT)-p,warp(aPos+b*.005,uT)-p));
        }
        if(uKind<.5 && uWet>0. && aGrow>-.5 && uT<23.0){
          float rad=uWet*2.85;
          float d=travel(aPos-uOrigin);
          float mass=smoothstep(.028,.137,rad);
          float h=mass*mix(.079,.009,smoothstep(.025,.55,rad))*smoothstep(-.003, min(.105,rad*.95),rad-d);
          h+=.007*mass*exp(-abs(rad-d)*35.);
          p+=n*h*(1.-smoothstep(.76,1.,uWet));
        }
        // Gravity initially stretches the drop, then surface tension pulls it round.
        if(uKind>2.12 && uKind<2.5){
          float f=.34*(1.-smoothstep(11.85,12.98,uT));
          float r=1.-f*(aPos.y+.08);
          p.xz*=r;
          n=normalize(vec3(aNormal.x/r,aNormal.y+f*(1.-aPos.y*aPos.y)/r,aNormal.z/r));
        }
        vec4 w=uModel*vec4(p,1.0);
        vWorld=w.xyz;vLocal=aPos;vN=normalize(uNormal*n);vUV=aUV;vGrow=aGrow;gl_Position=uVP*w;
      }
    `;
    const fs=`
      precision highp float;
      varying vec3 vWorld,vN,vLocal; varying vec2 vUV; varying float vGrow;
      uniform sampler2D uFresh,uDryTex,uFinalTex,uBackTex,uSceneTex;uniform vec2 uViewSize;
      uniform float uKind,uDry,uWet,uFinal,uUVLight,uAlpha,uGrow,uT;uniform vec3 uCamera,uOrigin;
      uniform mat3 uNormal;
      float sq(float x){return x*x;}
      float sat(float x){return clamp(x,0.,1.);}
      vec3 vivid(vec3 c,float s){return mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,s);}
      float softbox(vec3 r,vec3 center,vec2 size){
        vec3 rr=normalize(cross(vec3(0.,1.,0.),center));vec3 up=normalize(cross(center,rr));
        vec2 d=vec2(dot(r,rr),dot(r,up))/size;return exp(-dot(d,d)*2.65)*smoothstep(.0,.45,dot(r,center));
      }
      float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 env(vec3 r){
        float drift=sin(.55*uT)*.12;
        float a=softbox(r,normalize(vec3(-.72+drift,.73,1.)),vec2(.21,.56));
        float b=softbox(r,normalize(vec3(.71,.18+drift,1.)),vec2(.095,.58));
        float c=softbox(r,normalize(vec3(.07,-.63,1.)),vec2(.34,.078));
        float d=softbox(r,normalize(vec3(-.85,-.13,-.25)),vec2(.055,.65));
        float e=softbox(r,normalize(vec3(.95,.18,-.34)),vec2(.13,.88));
        return vec3(1.,.905,.818)*(a+.57*d)+vec3(.71,.90,1.)*(b*.93+e*.72)+vec3(1.,.82,.91)*c*.89;
      }
      vec3 scene(vec2 off){return texture2D(uSceneTex,clamp(gl_FragCoord.xy/uViewSize+off,vec2(.001),vec2(.999))).rgb;}
      ${filmField}
      void main(){
        if(vGrow>uGrow)discard;
        vec3 N=normalize(vN),V=normalize(uCamera-vWorld);
        if(dot(N,V)<0.)N=-N;
        vec3 K=normalize(vec3(-.66,.82,1.)),F=normalize(vec3(.82,.05,.80));
        float ndv=sat(dot(N,V)),nl=max(dot(N,K),0.),nf=max(dot(N,F),0.),rim=pow(1.-ndv,2.);
        vec3 H=normalize(K+V);
        if(uKind<.5||uKind>3.5){
          vec3 q=vLocal-uOrigin;
          float d=travel(q),front=uWet*2.85;
          float sd=front-d,wet=smoothstep(-.003,.009,sd)*smoothstep(.04,.119,front);
          float mass=smoothstep(.056,.136,front);
          float bead=exp(-sq(sd/.015))*mass;
          float meniscus=exp(-sq((sd-.018)/.023))*mass;
          float crease=exp(-sq((sd-.064)/.046))*mass;
          float gloss=1.-smoothstep(.12,1.0,front);
          vec3 grad=vec3(travel(q+vec3(.002,0,0))-d,travel(q+vec3(0,.002,0))-d,travel(q+vec3(0,0,.002))-d);
          vec3 slope=uNormal*grad;
          slope=normalize(slope-N*dot(slope,N)+vec3(.0000001));
          vec3 rip=vec3(sin(19.*vLocal.y+3.*vLocal.x-uT*.47),cos(17.*vLocal.x+vLocal.y+uT*.53),0.);
          float dome=gloss*wet*mass*exp(-sq(d/(front+.04)))*min(1.,d*6.)*.53;
          vec3 coat=normalize(N+slope*((1.12+.40*gloss)*meniscus-.125*crease+dome)+rip*(.013*wet+.04*bead));
          vec2 offset=coat.xy*.0032*wet-q.xy/(d+.03)*(.023*meniscus+.008*crease+.028*dome);

          vec2 uv=clamp(vUV+offset,.002,.998);
          vec3 a=texture2D(uFresh,uv).rgb,b=texture2D(uDryTex,uv).rgb;
          float back=1.-smoothstep(-.78,-.22,vGrow);
          vec4 fin=mix(texture2D(uFinalTex,uv),texture2D(uBackTex,uv),back);
          vec3 c=mix(vivid(a,1.22)*1.05,vivid(b,1.08)*vec3(.955,.93,.97),uDry);
          vec3 dyed=vivid(fin.rgb,1.43)*vec3(1.075,1.065,1.14);
          dyed=mix(dyed,vivid(b,1.24),.22);
          c=mix(c,dyed,wet);
          float side=abs(vLocal.x),center=length((vLocal.xy-vec2(0.,-.18))*vec2(.94,1.));
          if(uKind<.5){
            if(vLocal.y<-.31 && vLocal.z<.095){
              // A lateral sample fills the underlapping part of the lower sepals.
              vec2 tc=vec2(.5+vLocal.x*.28,.40+(-vLocal.y-.62)*.29+vLocal.x*.05);
              vec3 under=mix(texture2D(uFresh,tc).rgb,texture2D(uDryTex,tc).rgb,uDry);
              under=mix(under,texture2D(uFinalTex,tc).rgb,wet);
              c=mix(c,under,.23*(1.-smoothstep(.70,1.13,-vLocal.y)));
            }
            float cloneMask=(1.-smoothstep(.42,.67,side))*(1.-smoothstep(-.40,-.28,vLocal.y));
            if(cloneMask>.0){
              vec2 tc=vec2(.5+sign(vLocal.x)*(.248-.055*side),clamp(.65-.16*vLocal.y,.70,.866));
              vec3 lower=mix(texture2D(uFresh,tc).rgb,texture2D(uDryTex,tc).rgb,uDry);
              lower=mix(lower,texture2D(uFinalTex,tc).rgb,wet);
              c=mix(c,lower,cloneMask*(.45+.55*smoothstep(-.08,.04,c.r-c.b)));
            }
            float tint=.187*exp(-sq((center-.52)/.48));
            c=mix(c,c*vec3(1.16,.71,1.07)+vec3(.07,.004,.02),tint*1.35);
            c*=vec3(1.01,1.,1.025);
            c*=.77+.23*smoothstep(.02,.47,center);
            if(vLocal.z<-.018&&vLocal.y<-.32)c*=.90+.10*smoothstep(.34,1.26,abs(vLocal.y));
            // Fine vascular fibres vary across the natural surface.
            float angle=atan(vLocal.y+.16,vLocal.x);
            float fibres=sin(158.*angle+5.*center+1.6*sin(13.*angle+center*3.));
            c+=vec3(.013,.009,.012)*fibres*smoothstep(.16,.7,center)*(1.-wet*.57);
            c+=(hash(floor(uv*vec2(1176.,1024.)))-.5)*.021;
          }else if(uKind<5.5){
            float w=abs(vLocal.x),h=-vLocal.y;
            float shade=smoothstep(.003,.22,w);
            float gold=smoothstep(.09,.30,w)*exp(-sq((h-.565)/.14));
            vec3 fresh=mix(vec3(.32,.107,.194),vec3(.565,.345,.57),shade);
            fresh=mix(fresh,vec3(.50,.72,.865),shade*smoothstep(.25,.51,h));
            fresh=mix(fresh,vec3(1.,.742,.135),gold);
            fresh=mix(fresh,vec3(.69,.86,.97),smoothstep(.63,.87,h));
            vec3 glass=mix(vec3(.28,.11,.34),vec3(.26,.65,.814),smoothstep(.44,.9,h));
            glass=mix(glass,vec3(.456,.774,.416),gold*.95);
            if(uKind>4.5){
              fresh=mix(vec3(.38,.28,.53),vec3(.985,.861,.893),1.-smoothstep(.23,.52,h));
              glass=mix(vec3(.315,.199,.507),vec3(.41,.84,.829),smoothstep(.17,.30,w));
            }
            float veins=sin(37.*atan(w,h-.32)+10.*h);
            c=mix(mix(fresh,glass,max(uDry*.74,wet)),c,.30)+.019*veins;
            c*=1.-.19*smoothstep(.35,.52,h)*(1.-smoothstep(.49,.65,h))*(1.-smoothstep(.03,.16,w));
          }else if(uKind<6.5){
            c=mix(vec3(.70,.38,.53),vec3(1.,.906,.84),smoothstep(.10,.27,vLocal.z));
            c=mix(c,mix(vec3(.42,.149,.335),vec3(.116,.50,.454),smoothstep(.19,.328,vLocal.z)),uDry*.93);
            c*=.74+.26*smoothstep(-.25,-.11,vLocal.y);
            // The closed underside of the column is continuous with the surrounding tissue.
            c=mix(vec3(.74,.53,.66),c,smoothstep(-.025,.057,vLocal.z));
          }else if(uKind<7.5){
            c=mix(vec3(.75,.48,.085),vec3(.46,.20,.352),uDry);
            c*=.84+.16*cos(vUV.y*27.);
          }else c=mix(vec3(.39,.75,.81),vec3(.17,.60,.685),uDry);
          float coverage=clamp(.17+.16*uDry+.35*wet,0.,1.);
          float tau=coverage*fin.a*(uKind<.5?.92:.27);
          vec3 transmitted=scene(coat.xy*(.008+.015*wet));
          c=c*(1.-tau*.68)+transmitted*tau;
          float light=.69+.315*nl+.128*nf;
          vec3 color=c*light+vec3(.042,.026,.067)*rim;
          vec3 r=reflect(-V,coat);
          float fres=.042+.958*pow(1.-sat(dot(coat,V)),4.);
          vec3 spec=env(r);
          color+=.045*pow(max(dot(N,H),0.),23.)*(1.-wet);
          vec3 gleam=spec;
          vec3 strip=vec3(1.,.945,.84)*softbox(r,normalize(vec3(-.25,.78,.26)),vec2(.068,.58));
          strip+=vec3(.81,.94,1.)*softbox(r,normalize(vec3(.48,.85,-.54)),vec2(.21,.045));
          color+=wet*(spec*(.395+.28*fres+.37*gloss)+(strip*.53+gleam*.08)*gloss+fres*vec3(.25,.245,.31));
          float glint=pow(1.-sat(dot(coat,V)),2.);
          float lens=exp(-sq((sd-.037)/.009))*mass;
          color+=bead*(.036+.08*nf)+meniscus*(.003+.38*spec+.19*glint)-crease*(.09+.085*gloss);
          color+=lens*vec3(.87,.875,1.)*(.055+.25*glint);
          color-=vec3(.21,.22,.20)*exp(-sq((sd+.004)/.009))*mass;
          // Contact shadow tightens onto the petal as the drop approaches.
          if(uT>11.1 && uT<13.75){
            float near=smoothstep(11.1,12.95,uT);
            float shade=exp(-sq(d/(.25-.12*near)))*near*(1.-smoothstep(12.95,13.75,uT));
            color*=1.-.31*shade;
            color+=vec3(1.,.89,.83)*.24*shade*exp(-sq((d-.079)/.015));
          }

          color+=uUVLight*vec3(.087,.012,.247)*(.43+.62*nf+.49*rim);
          vec3 hi=max(color-.80,0.);
          color=min(color,.80)+.20*(1.-exp(-hi*5.2));
          gl_FragColor=vec4(clamp(color,0.,1.),uAlpha);
        }else if(uKind<1.5){
          vec3 r=reflect(-V,N);
          float s=pow(sat(dot(N,H)),53.);
          vec3 pearl=mix(vec3(.51,.35,.416),vec3(1.,.968,.923),.18+.59*nl+.195*nf);
          pearl+=vec3(.13,.09,.16)*rim+env(r)*.22+s*vec3(.68,.66,.72);
          pearl+=vec3(.012,.026,.051)*sin(11.*ndv);
          gl_FragColor=vec4(pearl,uAlpha);
        }else if(uKind<2.5){
          vec3 R=reflect(-V,N);
          float f=.038+.962*pow(1.-ndv,3.8);
          vec3 ref=env(R);
          vec2 shift=N.xy*(.005+.016*(1.-ndv));
          vec3 refr=scene(shift);
          if(uKind>2.12){

            vec2 refocus=-N.xy*vec2(uViewSize.y/uViewSize.x,1.)*.095;
            refr=vec3(scene(refocus*1.011).r,scene(refocus).g,scene(refocus*.979).b);
            float horizon=exp(-sq((R.y+.30)/.18));
            float arc=exp(-sq((ndv-.33)/.038))+.6*exp(-sq((ndv-.49)/.061));
            vec3 c=mix(refr*vec3(.88,.85,.951),vec3(.88,.91,1.),.06+.55*f);
            c+=ref*1.62+vec3(.94,.935,1.)*(.25*arc+.11*horizon+.018);
            c+=vec3(.81,.8,.93)*pow(sat(dot(normalize(vec3(-.32,.42,1.)),N)),86.);
            c+=vec3(.81,.66,.85)*pow(sat(dot(normalize(vec3(.39,-.74,.44)),N)),14.)*.63;
            c+=.23*vec3(.72,.81,.82)*exp(-sq((R.y+.85)/.145));
            c=min(c,.81)+.19*(1.-exp(-5.1*max(vec3(.0),c-.81)));
            gl_FragColor=vec4(c,uAlpha);return;
          }
          float caustic=.42*exp(-sq((ndv-.29)/.058))+.11*exp(-sq((ndv-.62)/.13));
          vec3 c=mix(refr*vec3(1.02,1.02,1.055),vec3(.81,.825,.91),.018+f*.79);
          c+=ref*.96+caustic*vec3(.76,.83,.94)+.22*pow(max(dot(N,H),0.),85.);
          gl_FragColor=vec4(c,uAlpha*(.93+.07*f));
        }else{
          vec3 r=reflect(-V,N);
          vec3 c=vec3(.54,.485,.553)+env(r)*.77+vec3(.23,.245,.26)*rim+.073*nl;
          gl_FragColor=vec4(clamp(c,.0,1.),uAlpha);
        }
      }
    `;

    const pvs=`
      ${flex}
      uniform float uT;
      attribute vec3 aTarget;attribute vec4 aSeed;
      uniform mat4 uModel,uVP;uniform float uP,uPixels;varying vec4 vSeed;varying float vFade;
      void main(){
        float gather=smoothstep(0.,.53,uP),release=smoothstep(.64,1.,uP);
        float a=clamp((gather-aSeed.x*.73)/.27,0.,1.),r=clamp((release-aSeed.y*.49)/.51,0.,1.);
        vec3 p=warp(aTarget,uT);float ang=aSeed.z*6.2831853;
        p.x=mix((aSeed.z-.5)*3.95,p.x,a)+cos(ang)*r*(.8+aSeed.w*1.9);
        p.y+= (1.-a)*(3.+aSeed.y*2.7)-r*(2.+aSeed.w*2.7)+sin(ang)*r*.24;
        p.z+= (1.-a)*(aSeed.w-.25)*1.6+r*.52;
        vec4 pos=uVP*uModel*vec4(p,1.0);gl_Position=pos;gl_PointSize=clamp(uPixels*(.019+aSeed.w*.026)/max(1.,pos.w),1.,16.);
        vFade=smoothstep(0.,.16,a)*(1.-r);vSeed=aSeed;
      }
    `;
    const pfs=`
      precision mediump float;varying vec4 vSeed;varying float vFade;
      void main(){vec2 q=gl_PointCoord*2.-1.;float rr=dot(q,q);if(rr>.98||vFade<.01)discard;
        float nz=sqrt(max(0.,1.-rr));float lit=max(0.,dot(vec3(q.x,-q.y,nz),normalize(vec3(-.5,.7,1.))));
        vec3 sand=mix(vec3(.59,.51,.51),vec3(1.,.945,.84),vSeed.z)*(.65+.48*lit);
        gl_FragColor=vec4(sand,vFade*(1.-smoothstep(.72,1.,rr)));
      }
    `;
    function program(vsSrc,fsSrc){
      function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
      const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,vsSrc));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fsSrc));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;
    }
    const prog=program(vs,fs),particleProg=program(pvs,pfs);
    const bgProg=program(`attribute vec2 aXY;varying vec2 vXY;void main(){vXY=aXY;gl_Position=vec4(aXY,0.,1.);}`,`
      precision highp float;varying vec2 vXY;uniform float uGlow;uniform float uClock;uniform float uAspect;
      float rnd(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
      float haze(vec2 a){return exp(-dot(a,a));}
      float grains(vec2 p,float size,float speed){
        vec2 q=p*size+uClock*speed*vec2(.07,-.19);
        vec2 cell=floor(q);float k=rnd(cell);vec2 r=fract(q)-.1-.8*vec2(rnd(cell+2.),rnd(cell+5.));
        float rad=.020+.053*rnd(cell+7.);
        return exp(-dot(r,r)/(rad*rad))*smoothstep(.72,1.,k)*(.55+.45*sin(uClock*.55+27.*k));
      }
      void main(){
       vec2 p=vec2(vXY.x*clamp(uAspect,.68,2.1),vXY.y-.075);
       float r=length(vec2(p.x*.87,p.y*1.04));
       vec3 c=vec3(.040,.024,.056);
       c+=vec3(.132,.076,.133)*exp(-r*r*2.88);
       c+=vec3(.074,.05,.099)*haze((p-vec2(-.18,.19))*vec2(1.7,1.8));
       c+=vec3(.034,.064,.071)*haze((p-vec2(.55,.28))*vec2(2.45,3.8));
       c+=vec3(.066,.031,.047)*haze((p-vec2(-.56,-.075))*vec2(2.34,2.7));
       float beam=p.x-p.y*.68+.41+.08*sin(.17*uClock);
       c+=vec3(.046,.032,.052)*exp(-beam*beam*21.)*smoothstep(-.5,1.5,p.y);
       c+=vec3(.021,.013,.028)*exp(-pow(abs(beam+.19)*16.,2.))*smoothstep(-.1,1.4,p.y);
       c+=vec3(.69,.52,.52)*(.37*grains(p,8.5,.57)+.27*grains(p,15.,.41))*(.32+.68*smoothstep(.04,.57,r));
       c+=uGlow*vec3(.195,.058,.49)*exp(-r*r*3.35);
       c+=.014*(rnd(gl_FragCoord.xy)-.5);
       gl_FragColor=vec4(c,1.);
      }`);

    const bgClock=gl.getUniformLocation(bgProg,'uClock'),bgAspect=gl.getUniformLocation(bgProg,'uAspect'),bgPos=gl.getAttribLocation(bgProg,'aXY'),bgGlow=gl.getUniformLocation(bgProg,'uGlow'),bgBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,bgBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const sceneTex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(gl.TEXTURE_2D,sceneTex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    let texWidth=0,texHeight=0;
    function captureScene(){
      gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(gl.TEXTURE_2D,sceneTex);
      if(texWidth!==canvas.width||texHeight!==canvas.height){texWidth=canvas.width;texHeight=canvas.height;gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,texWidth,texHeight,0,gl.RGBA,gl.UNSIGNED_BYTE,null);}
      gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,texWidth,texHeight);
    }
    const loc={},pl={};
    for(const n of ['aPos','aNormal','aUV','aGrow'])loc[n]=gl.getAttribLocation(prog,n);
    for(const n of ['uModel','uVP','uNormal','uFresh','uDryTex','uFinalTex','uBackTex','uSceneTex','uViewSize','uKind','uDry','uWet','uFinal','uUVLight','uAlpha','uGrow','uT','uCamera','uOrigin','uTouch'])loc[n]=gl.getUniformLocation(prog,n);
    for(const n of ['aTarget','aSeed'])pl[n]=gl.getAttribLocation(particleProg,n);
    for(const n of ['uModel','uVP','uP','uPixels','uT','uTouch'])pl[n]=gl.getUniformLocation(particleProg,n);
    const V=(x=0,y=0,z=0)=>[x,y,z],add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>scale(a,1/(Math.sqrt(dot(a,a))||1));
    const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    function mul(a,b){const c=new Array(16).fill(0);for(let r=0;r<4;r++)for(let k=0;k<4;k++)for(let j=0;j<4;j++)c[r+j*4]+=a[r+k*4]*b[k+j*4];return c;}
    function T(x,y,z){const m=identity();m[12]=x;m[13]=y;m[14]=z;return m;}
    function S(x,y=x,z=x){const m=identity();m[0]=x;m[5]=y;m[10]=z;return m;}
    function RX(a){const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1];}
    function RZ(a){const c=Math.cos(a),s=Math.sin(a);return [c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1];}
    function RY(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1];}
    function transformPoint(m,p){return [m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]];}
    function normalMat(m){let o=[];for(let j=0;j<3;j++){let v=[m[j*4],m[j*4+1],m[j*4+2]];o.push(...scale(v,1/(dot(v,v)||1)));}return o;}
    function perspective(fov,a,n,f){const t=1/Math.tan(fov/2);return [t/a,0,0,0,0,t,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0];}
    const allPetalTargets=[];let totalArea=0;const faceSamples=[];
    function upload(verts,indices,usage=gl.STATIC_DRAW){
      let vb=gl.createBuffer(),ib=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),usage);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),usage);
      return {vb,ib,count:indices.length,verts,indices};
    }
    function meshFrom(points,uvs,indices,grows=null){
      let nx=points.map(()=>[0,0,0]);for(let k=0;k<indices.length;k+=3){let i=indices[k],j=indices[k+1],l=indices[k+2],n=cross(sub(points[j],points[i]),sub(points[l],points[i]));nx[i]=add(nx[i],n);nx[j]=add(nx[j],n);nx[l]=add(nx[l],n);}
      let v=[];for(let i=0;i<points.length;i++){v.push(...points[i],...norm(nx[i]),...(uvs[i]||[.5,.5]),grows?grows[i]:0);}
      return upload(v,indices);
    }
    function catmull(arr,t){
      let pos=clamp(t)*(arr.length-1),i=Math.min(arr.length-2,Math.floor(pos)),f=pos-i;
      let a=arr[Math.max(0,i-1)],b=arr[i],c=arr[i+1],d=arr[Math.min(arr.length-1,i+2)];
      return b.map((_,j)=>.5*((2*b[j])+(-a[j]+c[j])*f+(2*a[j]-5*b[j]+4*c[j]-d[j])*f*f+(-a[j]+3*b[j]-3*c[j]+d[j])*f*f*f));
    }
    // Centre-line sections in the coordinate system of the original necklace.
    // Each spans the whole petal. The section rolls around the sides, never around a single vertex.
    const shells=[],core=[];
    function gridShell(fn,nu,nv,thick,kind=0){
      const ps=[],uvs=[],gn=[],idx=[],N=(nu+1)*(nv+1),at=(i,j)=>j*(nu+1)+i;
      for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
        const [p,tc]=fn(i/nu,j/nv);
        ps.push(p);uvs.push(tc);gn.push(0);
      }
      const tangents=(i,j)=>[sub(ps[at(Math.min(nu,i+1),j)],ps[at(Math.max(i-1,0),j)]),sub(ps[at(i,Math.min(nv,j+1))],ps[at(i,Math.max(j-1,0))])];
      let rev=cross(...tangents(nu>>1,nv>>1))[2]<0;
      for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
        let k=at(i,j),n=norm(cross(...tangents(i,j)));if(rev)n=scale(n,-1);
        let edge=Math.min(i/nu,1-i/nu,j/nv,1-j/nv);
        let thickness=thick*(.48+.52*smooth(edge*16));
        ps.push(sub(ps[k],scale(n,thickness)));uvs.push(uvs[k]);gn.push(-1);
      }
      for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
        let a=at(i,j),b=a+1,c=at(i,j+1),d=c+1;
        idx.push(...(rev?[a,c,b,c,d,b]:[a,b,c,c,b,d]));
      }
      const surfaceCount=idx.length;
      for(let i=0;i<surfaceCount;i+=3){
        let ia=idx[i],ib=idx[i+1],ic=idx[i+2],a=ps[ia],b=ps[ib],c=ps[ic],area=cross(sub(b,a),sub(c,a));totalArea+=Math.sqrt(dot(area,area))*.5;
        faceSamples.push({a,b,c,area:totalArea});idx.push(ia+N,ic+N,ib+N);
      }
      const order=[];for(let i=0;i<nu;i++)order.push(at(i,0));for(let j=0;j<nv;j++)order.push(at(nu,j));for(let i=nu;i>0;i--)order.push(at(i,nv));for(let j=nv;j>0;j--)order.push(at(0,j));
      if(rev)order.reverse();
      for(let k=0;k<order.length;k++){
        let a=order[k],b=order[(k+1)%order.length];idx.push(a,a+N,b,b,a+N,b+N);
      }
      const mesh=meshFrom(ps,uvs,idx,gn);mesh.kind=kind;return mesh;
    }
    const orchidUV=(x,y)=>[clamp((x-173)/565,.003,.997),clamp((y-445)/498,.003,.997)];
    const xyz=(x,y,z)=>[(x-455.5)/188.333,(694-y)/188.333,z];
    // Each cross section gives two edges, axial depth and rolled margins.
    const sections=[
      [[435,729,477,728,-.05,.00],[414,688,514,692,-.075,.03],[398,647,545,651,-.06,.049],[391,593,562,599,-.055,.066],[396,552,563,550,-.073,.052],[412,513,551,510,-.13,.052],[437,480,527,478,-.208,.04],[462,457,504,457,-.265,.018],[477,450,488,450,-.288,0]],
      [[442,709,467,734,-.07,0],[397,741,462,783,-.078,.045],[342,791,456,837,-.08,.054],[290,820,439,880,-.115,.067],[264,854,407,911,-.146,.089],[260,900,362,931,-.20,.062],[275,928,327,938,-.254,.025],[298,939,312,939,-.279,0]],
      [[448,730,472,710,-.06,0],[451,780,509,744,-.085,.03],[465,828,567,792,-.09,.042],[490,875,611,816,-.108,.066],[526,902,650,847,-.14,.067],[565,916,669,876,-.18,.047],[600,920,655,902,-.21,.029],[623,916,637,913,-.214,0]],
      [[462,699,458,731,.015,.006],[433,657,422,775,.075,.05],[404,594,388,822,.125,.095],[377,562,347,851,.172,.12],[335,557,300,854,.204,.124],[287,569,252,842,.211,.079],[244,591,214,812,.185,.05],[209,626,188,777,.137,.037],[186,675,178,750,.073,.018],[178,706,177.8,726,.005,0]],
      [[451,701,456,732,.03,.004],[481,653,486,772,.063,.052],[499,593,523,812,.124,.095],[516,551,565,835,.183,.118],[547,539,606,845,.206,.114],[596,538,647,844,.19,.085],[637,559,689,827,.17,.052],[681,602,718,801,.123,.048],[715,658,731,767,.072,.022],[731,708,733,739,.002,0]]
    ];
    function petalPoint(id,u,t){
      const [x0,y0,x1,y1,h,b]=catmull(sections[id],t),w=2*u-1;
      const x=mix(x0,x1,u),y=mix(y0,y1,u);
      let z=h+b*Math.pow(Math.abs(w),2.3)+Math.sin(pi*t)*(.014*Math.sin(5.1*w+t*2+id)+.007*Math.cos(9*w+id+t));
      z+=Math.sin(t*pi)*(.018*Math.sin((t*3+id)*pi+u*5)*w*w+.009*Math.sin(11*w+t+id));
      if(id===3||id===4)z+=Math.sin(pi*t)*(.045*w*(id===3?-1:1)+.027*Math.exp(-w*w*9));
      let tx=x,ty=y;
      // Occluded parts of each sepal borrow tissue from their own exposed edge.
      if(id===0){
        tx=mix(465+48*w,x,smooth((552-y)/82));ty=mix(673,463,t);
        z+=.115*Math.sin(pi*t)+.024*t;
      }
      if(id===1||id===2){
        // Preserve the branching veins through the hidden overlap near the stem.
        // Parameterize the taper separately for the two sepals.
        const s0=id===1?1:-1;
        const k=smooth((t-.05)/.72),r0=smooth((t-.45)/.55);
        tx=mix(453-s0*(58+122*t)+s0*w*(22+72*t),x,r0);
        ty=mix(683+117*t+78*t*t+30*w*t,y,r0);
        let fade=smooth((t-.19)/.27)*(1-smooth((t-.57)/.25));
        tx=mix(tx,(id===1?320:586)+(id===1?1:-1)*60*w,fade*.56);
        ty=mix(ty,875+12*w,fade*.56);
        // Do not clone the photograph of the lip onto the hidden lower sepals.
        const margin=smooth((ty-711)/34);
        const limit=id===1?Math.min(tx,351-9*Math.sin(t*7)):Math.max(tx,552+8*Math.sin(t*7));
        tx=mix(tx,limit,margin*(1-smooth((ty-873)/32)));
        z+=.106*Math.sin(pi*t)+.023*t;
      }
      if(id>2){
        let dist=Math.abs(x-456),low=smooth((y-716)/50);
        tx+=low*(id===3?-1:1)*Math.max(0,100-dist)*.92;
        ty=Math.min(ty,id===3?844:838);
        z-=.045*Math.sin(pi*t)+.053*Math.pow(Math.abs(w),1.2)*Math.sin(pi*t);
      }
      return [xyz(x,y,z),orchidUV(tx,ty)];
    }
    for(let i=0;i<5;i++)shells.push(gridShell((u,v)=>petalPoint(i,u,v),i===3?110:44,i===3?140:56,.020));
    // The lip is one folded surface, continuous from the throat to the turned-under tip.
    // x, height, depth, half-width, lift at sides, cupping in z, texture row
    const lip=[
      [0,-.116,-.024,.055,.021,0,.54],
      [0,-.19,.102,.076,.064,.022,.58],
      [-.003,-.275,.202,.123,.122,.043,.625],
      [-.007,-.398,.308,.21,.138,.055,.669],
      [-.01,-.505,.385,.292,.155,.055,.718],
      [-.015,-.572,.449,.376,.132,.038,.749],
      [-.018,-.63,.515,.349,.058,.018,.78],
      [-.017,-.696,.572,.211,.017,.007,.81],
      [-.019,-.766,.613,.153,.008,.027,.852],
      [-.021,-.846,.635,.10,.045,.045,.887],
      [-.025,-.881,.648,.050,.022,.023,.898],
      [-.026,-.883,.649,.008,.003,.002,.90]
    ];
    function lipPoint(u,t){
      const [x0,y0,z0,width,lift,cup,ty]=catmull(lip,t),s=u*2-1,w=Math.abs(s);
      let bend=smooth((w-.65)/.35)*Math.sin(pi*t)**2;
      let x=x0+width*s-.055*bend*Math.sign(s)*Math.exp(-((t-.36)**2)/.027);
      let y=y0+lift*w**2.25+.009*s*Math.sin(pi*t);
      let z=z0+cup*w*w+.068*bend+.016*Math.sin(pi*t)*Math.cos(5.6*s);
      return [[x,y,z*.90],[.496+width*.319*s,ty-lift*w*w*.30]];
    }
    core.push(gridShell(lipPoint,48,54,.034,4));
    // Two upturned hoods wrap back toward the column, sharing the petal's boundary.
    for(const side of [-1,1]){
      const wing=(u,v)=>{
        let t=.178+.383*v,base=lipPoint(side<0?.075:.925,t)[0],k=Math.sin(pi*v)**.78,roll=pi*u*.76;
        let x=base[0]+side*(.139*Math.sin(roll)-.124*u*u)*k;
        let y=base[1]+(.14*u+.026*Math.sin(roll))*k;
        let z=base[2]+(.138*u+.025*Math.sin(roll))*k;
        return [[x,y,z],[.494+side*(.037+.082*k-.025*u),.69+.086*v-.065*u]];
      };
      core.push(gridShell(wing,22,32,.024,5));
    }
    function sectionVolume(curve,material){
      let pts=[],uv=[],ix=[],N=28,M=32;
      for(let i=0;i<=N;i++){
        const t=i/N,[x,y,z,w,h]=catmull(curve,t);
        for(let j=0;j<=M;j++){
          let a=j/M*2*pi;
          pts.push([x+w*Math.cos(a),y+h*Math.sin(a),z]);
          uv.push([j/M,t]);
        }
      }
      for(let i=0;i<N;i++)for(let j=0;j<M;j++){
        let a=i*(M+1)+j,b=a+1,c=a+M+1,d=c+1;ix.push(a,b,c,b,d,c);
      }
      let g=meshFrom(pts,uv,ix);g.kind=material;core.push(g);
    }
    sectionVolume([[.0,-.128,-.072,.001,.001],[0,-.13,-.069,.052,.045],[.0,-.134,-.052,.095,.082],[0,-.135,-.025,.126,.108],
[.0,-.134,.002,.136,.111],[0,-.126,.085,.116,.087],[.0,-.124,.164,.081,.075],[.0,-.148,.235,.066,.070],[.0,-.177,.295,.050,.056],[0,-.20,.316,.025,.032],[0,-.205,.320,.001,.001]],6);
    for(const s of [-1,1]){
      sectionVolume([[.018*s,-.424,.305,.001,.001],[s*.037,-.465,.347,.025,.048],[s*.036,-.468,.372,.031,.047],[s*.047,-.448,.390,.016,.018],[s*.045,-.444,.394,.001,.001]],7);
      const curl=[[-.023+.065*s,-.84,.646],[-.021+.102*s,-.863,.690],[-.02+.136*s,-.819,.714],[-.025+.132*s,-.756,.709],[-.021+.095*s,-.733,.691],[-.02+.069*s,-.758,.679]];
      let g=makeTube(t=>{let p=catmull(curl,t);p[2]*=.90;return p;},t=>.014*(1-.79*t),26,9);g.kind=8;core.push(g);
    }
    const petals=shells.concat(core);

    function sphere(N=18,M=26){
      let p=[],u=[],ix=[];
      for(let y=0;y<=N;y++){let theta=y/N*pi;for(let x=0;x<=M;x++){let phi=x/M*pi*2;p.push([Math.sin(theta)*Math.cos(phi),Math.cos(theta),Math.sin(theta)*Math.sin(phi)]);u.push([x/M,y/N]);}}
      for(let y=0;y<N;y++)for(let x=0;x<M;x++){let a=y*(M+1)+x,b=a+1,c=a+M+1,d=c+1;ix.push(a,b,c,b,d,c);}
      // Explicit radial normals are stable at the poles.
      let v=[];for(let i=0;i<p.length;i++)v.push(...p[i],...p[i],...u[i],0);
      return upload(v,ix);
    }
    const ball=sphere(),liquid=sphere(56,76);
    function tubeData(path,rad,steps=64,sides=8){
      let v=[],ix=[];
      for(let i=0;i<=steps;i++){
        let t=i/steps,p=path(t),dir=norm(sub(path(Math.min(1,t+.002)),path(Math.max(0,t-.002))));
        let n=norm(cross(dir,Math.abs(dir[2])>.94?[0,1,0]:[0,0,1])),b=norm(cross(dir,n));
        for(let j=0;j<=sides;j++){let a=j/sides*pi*2,r=typeof rad==='function'?rad(t):rad,nn=add(scale(n,Math.cos(a)),scale(b,Math.sin(a)));v.push(...add(p,scale(nn,r)),...nn,t,j/sides,t);}
      }
      for(let i=0;i<steps;i++)for(let j=0;j<sides;j++){let a=i*(sides+1)+j,b=a+1,c=a+sides+1,d=c+1;ix.push(a,b,c,b,d,c);}
      return [v,ix];
    }
    function makeTube(path,rad,steps=64,sides=8){const [v,ix]=tubeData(path,rad,steps,sides);return upload(v,ix);}
    const bez=(a,b,c,d,t)=>{let u=1-t;return u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;};
    const photoPaths=[[[333,594],[284,566],[240,529],[211,490],[193,457],[176,425],[168,386],[166,345],[172,301],[176,247],[197,194],[226,153],[266,111],[308,87],[356,69],[405,58],[447,62],[473,69],[518,89],[554,107],[592,142],[623,181],[643,224],[652,268],[659,312],[657,362],[650,400],[640,440],[626,483],[605,524],[579,555],[539,591]],[[168,330],[143,340],[113,365],[102,390],[112,410],[139,421],[169,425]],[[179,425],[204,425],[225,441],[225,454],[213,475],[210,483]],[[210,483],[191,506],[171,537],[180,558],[210,579],[239,588],[266,570],[274,556]],[[266,552],[286,537],[307,538],[331,549],[340,568],[343,589]],[[657,275],[681,288],[704,307],[718,333],[736,351],[706,376],[682,384],[653,382]],[[653,382],[629,391],[617,412],[615,431],[628,452],[641,445]],[[640,440],[665,451],[677,467],[696,484],[689,505],[672,518],[642,525],[617,511]],[[614,520],[584,516],[559,509],[539,521],[526,543],[533,562],[548,586],[539,591]],[[327,797],[329,854],[331,906],[335,950],[333,1001],[334,1047],[344,1112],[345,1169],[351,1231],[344,1294],[331,1321],[318,1360],[304,1394]],[[413,792],[416,831],[418,881],[418,924],[417,972],[416,984]],[[440,792],[431,837],[431,894],[425,915],[414,933]],[[490,794],[491,853],[493,886],[493,941],[492,996],[495,1054],[492,1089],[499,1191],[504,1240],[514,1295]]];
    const pearlPositions=[[266,103,13],[556,108,13],[629,186,12],[667,280,13],[652,360,14],[145,337,11],[174,361,6],[204,432,12],[221,520,11],[336,562,13],[344,586,10],[672,461,15],[651,524,13],[532,550,6],[331,907,15],[334,1047,5],[344,1169,5],[331,1323,11],[318,1360,10],[414,831,11],[415,973,13],[431,895,13],[429,837,6],[418,915,5],[493,886,6],[492,996,6],[492,1089,6],[497,1191,13],[514,1295,6]];
    const photoPoint=(x,y)=>[(x-423)*3/320,(674-y)*3/320];
    // Anchor the strands inside the sepal shell instead of stopping short of its margins.
    photoPaths[0].unshift([349,624]);photoPaths[0].push([520,618]);
    photoPaths[4].push([352,616]);photoPaths[8].push([523,622]);
    for(let i=9;i<=12;i++)photoPaths[i].unshift([photoPaths[i][0][0],762]);
    // Pin branch ends to the hoop and pass each suspension point into a real petal vertex.
    function loosePath(i,t){let [x,y]=catmull(photoPaths[i],t),p=photoPoint(x,y);return [p[0]+Math.sin(t*56+i)*.010,p[1]+Math.cos(t*49+i)*.010,-.11+.045*Math.sin(t*8+i*1.7)+.018*Math.sin(t*34+i)];}
    function blossomPin(i,end,ids){
      let tip=loosePath(i,end),best=1e6,target;
      for(const id of ids)for(let a=1;a<44;a++)for(let b=1;b<56;b++){
        let pt=petalPoint(id,a/44,b/56)[0],r=(pt[0]-tip[0])**2+(pt[1]-tip[1])**2;
        if(r<best){best=r;target=pt;}
      }
      return target;
    }
    const pins=photoPaths.map(()=>[null,null]);
    function chainPath(i,t){
      let pt=loosePath(i,t),segs=photoPaths[i].length-1;
      for(let j=0;j<=1;j++){
        const pin=pins[i][j];if(!pin)continue;
        let s=clamp(1-Math.abs(j-t)*segs/1.26);
        if(s>0)pt=add(pt,scale(sub(pin,loosePath(i,j)),smooth(s)));
      }
      return pt;
    }
    function hoopPin(i,j){
      const a=loosePath(i,j);let pos=0,dist=100;
      for(let k=0;k<=1200;k++){
        let off=sub(chainPath(0,k/1200),a),d=dot(off,off);if(d<dist){dist=d;pos=k/1200;}
      }
      return chainPath(0,pos);
    }
    pins[0]=[blossomPin(0,0,[3]),blossomPin(0,1,[4])];
    for(let i=1;i<=8;i++){pins[i][0]=hoopPin(i,0);pins[i][1]=i===4||i===8?blossomPin(i,1,[i===4?3:4]):hoopPin(i,1);}
    for(let i=9;i<=12;i++)pins[i][0]=blossomPin(i,0,i===9?[1]:i===12?[2]:[1,2]);

    const chains=photoPaths.map((l,i)=>{
      let path=t=>chainPath(i,t),len=l.reduce((a,p,j)=>j?a+Math.hypot(p[0]-l[j-1][0],p[1]-l[j-1][1]):0,0);
      let steps=Math.max(42,Math.round(len/2.5)),rad=i===0?.023:.014;
      let mesh=makeTube(path,rad,steps,8),twisted=i===0?makeTube(t=>{let p=path(t),dir=norm(sub(path(Math.min(1,t+.001)),path(Math.max(0,t-.001)))),n=norm(cross(dir,[0,0,1]));return add(p,add(scale(n,.022*Math.cos(t*190*pi)),[0,0,.022*Math.sin(t*190*pi)]));},.0095,660,6):null;
      return {path,mesh,twisted,n:Math.ceil(len/13.5),pearls:[]};
    });
    for(const [x,y,r] of pearlPositions){
      let [xx,yy]=photoPoint(x,y),best=1e9,at=null;
      chains.forEach((c,i)=>{for(let j=0;j<=260;j++){let t=j/260,p=c.path(t),d=(xx-p[0])**2+(yy-p[1])**2;if(d<best){best=d;at=[i,t];}}});
      chains[at[0]].pearls.push([at[1],r*3/320]);
    }
    const strandPath=(i,t)=>[(t-.5)*6.67,(i-2)*.276+.53*(t-.5)+.19*Math.sin(t*pi*1.62+i*.32)+.37*Math.pow(t-.56,2),.08*Math.sin(t*pi+i)];
    const strands=Array.from({length:5},(_,i)=>({path:t=>strandPath(i,t),mesh:makeTube(t=>strandPath(i,t),.012,80,7)}));

    let rng=42345;function random(){rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;}
    const particleCount=17500,particleData=[];
    for(let i=0;i<particleCount;i++){
      let f=random()*totalArea,lo=0,hi=faceSamples.length-1;while(lo<hi){const md=(lo+hi)>>1;if(faceSamples[md].area<f)lo=md+1;else hi=md;}let {a,b,c}=faceSamples[lo],u=random(),v=random();if(u+v>1){u=1-u;v=1-v;}let p=add(a,add(scale(sub(b,a),u),scale(sub(c,a),v)));particleData.push(p[0],p[1],p[2]+.025+random()*.075,random(),random(),random(),random());
    }
    const particleBuffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(particleData),gl.STATIC_DRAW);
    const textureURLs=['fresh-uv.webp','dry-uv.webp','finish-uv.webp','back-uv.webp'];
    const textures=textureURLs.map((url,i)=>{
      const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([195,158,180,255]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      const im=new Image();im.onload=()=>{if(fb||unloading)return;gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);loaded++;if(loaded===textureURLs.length){ready=true;repaint();}};im.onerror=()=>{if(!unloading)no3D();};im.src=url;return tex;
    });
    let loaded=0; // Image load handlers run after initialization.
    let vp=identity(),camZ=6.6,dry=0,wet=0,final=0,uvLight=0;
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    function attributes(g){gl.bindBuffer(gl.ARRAY_BUFFER,g.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,g.ib);for(const [n,k,o] of [['aPos',3,0],['aNormal',3,12],['aUV',2,24],['aGrow',1,32]]){let a=loc[n];if(a<0)continue;gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,k,gl.FLOAT,false,36,o);}}
    function useMain(){
      gl.useProgram(prog);gl.uniformMatrix4fv(loc.uVP,false,vp);gl.uniform3f(loc.uCamera,0,0,camZ);gl.uniform3f(loc.uOrigin,...contact);gl.uniform3f(loc.uTouch,touchX,touchY,tap);gl.uniform1f(loc.uDry,dry);gl.uniform1f(loc.uWet,wet);gl.uniform1f(loc.uFinal,final);gl.uniform1f(loc.uUVLight,uvLight);gl.uniform1f(loc.uT,time);
      textures.forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);});gl.uniform1i(loc.uFresh,0);gl.uniform1i(loc.uDryTex,1);gl.uniform1i(loc.uFinalTex,2);gl.uniform1i(loc.uBackTex,3);gl.uniform1i(loc.uSceneTex,4);gl.uniform2f(loc.uViewSize,canvas.width,canvas.height);
    }
    function draw(g,m,kind=0,alpha=1,grow=1){
      if(grow<.001||alpha<.004)return;attributes(g);
      gl.uniformMatrix4fv(loc.uModel,false,m);gl.uniformMatrix3fv(loc.uNormal,false,normalMat(m));gl.uniform1f(loc.uKind,kind);gl.uniform1f(loc.uAlpha,alpha);gl.uniform1f(loc.uGrow,grow);
      if((kind>=2&&kind<2.5)||alpha<.999){gl.enable(gl.BLEND);gl.depthMask(false);if(kind>=2&&kind<2.5)gl.enable(gl.CULL_FACE);}else{gl.disable(gl.BLEND);gl.depthMask(true);}
      gl.drawElements(gl.TRIANGLES,g.count,gl.UNSIGNED_SHORT,0);
      gl.depthMask(true);if(kind>=2&&kind<2.5)gl.disable(gl.CULL_FACE);
    }
    function bead(m,p,r,kind=1,opacity=1,elong=1){draw(ball,mul(m,mul(T(...p),S(r,r*elong,r))),kind,opacity);}
    function silica(m,p){
      for(const n of ['aPos','aNormal','aUV','aGrow'])if(loc[n]>=0)gl.disableVertexAttribArray(loc[n]);
      gl.useProgram(particleProg);gl.bindBuffer(gl.ARRAY_BUFFER,particleBuffer);
      gl.enableVertexAttribArray(pl.aTarget);gl.vertexAttribPointer(pl.aTarget,3,gl.FLOAT,false,28,0);
      gl.enableVertexAttribArray(pl.aSeed);gl.vertexAttribPointer(pl.aSeed,4,gl.FLOAT,false,28,12);
      gl.uniformMatrix4fv(pl.uModel,false,m);gl.uniformMatrix4fv(pl.uVP,false,vp);gl.uniform1f(pl.uP,p);gl.uniform1f(pl.uT,time);gl.uniform3f(pl.uTouch,touchX,touchY,tap);gl.uniform1f(pl.uPixels,canvas.height);gl.enable(gl.BLEND);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,particleCount);gl.depthMask(true);gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(pl.aTarget);gl.disableVertexAttribArray(pl.aSeed);useMain();
    }
    // Parameter-space anchor shared by the camera, drop and propagating coating.
    const contact=petalPoint(3,34/110,84/140)[0];
    const axis1=sub(petalPoint(3,34/110,85/140)[0],contact);
    const axis2=sub(petalPoint(3,35/110,84/140)[0],contact);
    let tissueNormal=norm(cross(axis1,axis2));
    if(tissueNormal[2]<0)tissueNormal=scale(tissueNormal,-1);
    const impact=3.35;
    function pour(m,s){
      if(s<1.38||s>impact+.98)return;
      const hit=transformPoint(m,contact),scale0=Math.hypot(m[0],m[1],m[2]);
      const n=norm(sub(transformPoint(m,add(contact,tissueNormal)),hit));
      const fall=clamp((s-1.42)/(impact-1.42)),after=Math.max(s-impact,0);
      const flatten=smooth(after/.59);
      // A constantly diminishing air gap and tangential contact with the curved tissue.
      const rise=2.57*(1-fall*fall);
      let rad=.133*scale0,stretch=1.44-.40*smooth((s-2.42)/.92);
      const center=add(hit,scale(n,rad*(1.005-1.28*flatten-.31*Math.sin(flatten*pi))));
      center[1]+=rise;
      let h=rad*stretch*(1-.64*flatten),w=rad*(1+.21*flatten);
      const orient=mul(RZ(-Math.atan2(n[0],n[1])),RX(Math.asin(clamp(n[2],-1,1))));
      const droplet=after<=0?S(w,h,w):mul(orient,S(w,h,w));
      draw(liquid,mul(T(...center),droplet),2.25,1-smooth((after-.28)/.31));
    }

    function chain(m,p){
      chains.forEach((c,i)=>{
        let g=smooth((p-i*.013)/.79);
        draw(c.mesh,m,3,i===0?1:.94,g);if(c.twisted)draw(c.twisted,m,3,.94,g);
        c.pearls.forEach(([t,r],j)=>{if(g<t)return;let a=smooth((g-t+.011)/.068),pt=c.path(t);bead(m,pt,r*a,1,1,.86+.22*Math.sin(i+j*3.1)**2);});
      });
      // Irregular resin droplets cured onto the fine transparent fishing line.
      chains.forEach((c,i)=>{let g=smooth((p-i*.013)/.79);for(let j=1;j<c.n;j++){
        let t=(j+.21*Math.sin(j*21.31+i))/c.n;if(t>g)continue;
        let r=.020+.024*(.5+.5*Math.sin(j*12.23+i)),pt=c.path(t),ahead=c.path(Math.min(1,t+.014)),d=sub(ahead,pt);
        let m2=mul(m,mul(T(...pt),mul(RZ(Math.atan2(d[1],d[0])-pi/2),S(r,r*(1.3+.95*Math.sin(j*8.14)**2),r*.79))));
        draw(ball,m2,2,.97);
      }});
    }
    function strandScene(m,p,k=0){
      let opacity=1-k;if(opacity<.002)return;
      strands.forEach((l,i)=>{
        let g=smooth((p-i*.039)/.62);draw(l.mesh,m,3,.78*opacity,g);
        for(let j=1;j<25;j++){
          let t=(j+.21*Math.sin(i+3.455*j))/25,r=smooth((g-t)/.12);if(r<.005)continue;
          let pearl=(j+3*i)%9===4;
          if(pearl)bead(m,l.path(t),(.076+.017*Math.sin(j+3*i))*r,1,opacity,.96);
          else {
            const pos=l.path(t),a=.028+.028*Math.sin(i*12+j*4.9)**2;
            draw(ball,mul(m,mul(T(...pos),mul(RZ(.09+.2*Math.cos(t*5+i*.32)),S(a*r*1.79,a*r,a*r)))),2,opacity);
          }
        }
      });
    }

    renderScene=(i,p)=>{
      gl.viewport(0,0,canvas.width,canvas.height);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const aspect=W/H,adapt=Math.min(1.09,aspect*1.36),autoYaw=Math.sin(time*.49)*.13+.31*Math.sin(p*pi)*(i===0?1:0);
      camZ=6.75;vp=mul(perspective(40*pi/180,aspect,.1,50),T(0,0,-camZ));
      dry=i===0?0:i===1?smooth((p-.38)/.30):1;
      const seconds=time-9.60,dt=Math.max(0,seconds-impact);
      // Initial bead, capillary creep, final wetting of the rest of the flower.
      const distance=.141*(1-Math.exp(-dt*2.35))+.081*dt+2.0*smooth((dt-3.93)/5.78);
      wet=i<2?0:i===2?clamp(distance/2.85):1;final=i===5?1:0;uvLight=i===3?Math.sin(p*pi):0;
      const tilt=i===1?smooth((p-.75)/.25):i===2?1:i===3?1-smooth(p/.6):0;
      const dolly=i===2?smooth(seconds/2.05)*(1-smooth((seconds-5.7)/6.7)):0;
      const drift=smooth((seconds-2.6)/5.25);
      const rx=mix(pitch+Math.sin(time*.64)*.057,-.47+clamp(pitch*.25,-.16,.11),tilt)-dolly*(.50-.28*drift);
      const rot=mul(RY(yaw+autoYaw*(i===5&&!closeup?.35:1)+dolly*(.21-.48*drift)),RX(rx));
      let sz=adapt,y=.205+.024*Math.sin(time*.85);
      if(i===2){sz*=1+dolly*(2.44-.59*drift);}
      if(i===4){let a=smooth(p/.46);sz*=mix(1,.72,a);y=mix(.22,.71,a);}
      if(i===5){let t=smooth((p-.12)/.65);sz=closeup?adapt*1.005:mix(.72*adapt,Math.min(.251,aspect*.545),t);y=closeup?.205:mix(.71,.275,t);}
      const basis=mul(rot,S(sz)),anchor=transformPoint(basis,contact);
      const cx=-dolly*(anchor[0]+adapt*(.07+.15*drift));
      const cy=mix(y,-.175+.48*drift-anchor[1],dolly);
      const m=mul(T(cx,cy,-anchor[2]*dolly),basis);

      for(const n of ['aPos','aNormal','aUV','aGrow'])if(loc[n]>=0)gl.disableVertexAttribArray(loc[n]);
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER,bgBuffer);gl.enableVertexAttribArray(bgPos);gl.vertexAttribPointer(bgPos,2,gl.FLOAT,false,0,0);gl.uniform1f(bgGlow,uvLight);gl.uniform1f(bgClock,time);gl.uniform1f(bgAspect,aspect);gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(bgPos);gl.enable(gl.DEPTH_TEST);
      captureScene();useMain();
      if(i===5){chain(m,smooth(p/.73));captureScene();}
      for(const g of petals)draw(g,m,g.kind,1,1);
      if(i===1)silica(m,p);
      if(i===2 && seconds<4.4){captureScene();pour(m,seconds);}
      if(i===4&&p>.15){const sm=mul(T(0,-.86,0),mul(RY(yaw*.30),S(adapt*.73)));strandScene(sm,clamp((p-.15)/.85));}
      if(i===5&&p<.21){let k=smooth(p/.21);const sm=mul(T(0,-.86-.65*k,0),mul(RY(yaw*.30),S(adapt*.73)));strandScene(sm,1,k);}
    };

    // Reset gracefully if the device revokes its WebGL context.
    canvas.addEventListener('webglcontextlost',e=>{if(!unloading){e.preventDefault();no3D();}});
    resize();
  }catch(error){console.error('ARAM 3D:',error);no3D();}
})();
