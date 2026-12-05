(function(){
'use strict';

/* ============ UTILS ============ */
function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function lerp(a,b,t){ return a+(b-a)*t; }
function roundRect(c,x,y,w,h,r){
  if(r>w/2) r=w/2; if(r>h/2) r=h/2;
  c.beginPath();
  c.moveTo(x+r,y);
  c.arcTo(x+w,y,x+w,y+h,r);
  c.arcTo(x+w,y+h,x,y+h,r);
  c.arcTo(x,y+h,x,y,r);
  c.arcTo(x,y,x+w,y,r);
  c.closePath();
}
function formatTime(sec){
  if(sec<0) sec=0;
  var m=Math.floor(sec/60), s=Math.floor(sec%60), ms=Math.floor((sec%1)*100);
  return (m<10?'0':'')+m+':'+(s<10?'0':'')+s+'.'+(ms<10?'0':'')+ms;
}

/* ============ TRACK GEOMETRY ============ */
var CONTROL_POINTS = [
  {x: 110, y: 90},
  {x: 250, y: 85},
  {x: 340, y: 130},
  {x: 355, y: 220},
  {x: 300, y: 270},
  {x: 295, y: 340},
  {x: 355, y: 400},
  {x: 340, y: 500},
  {x: 250, y: 545},
  {x: 145, y: 520},
  {x: 100, y: 440},
  {x: 130, y: 360},
  {x: 185, y: 330},
  {x: 185, y: 250},
  {x: 130, y: 200},
  {x: 90, y: 145}
];

function catmull(p0,p1,p2,p3,t){
  var t2=t*t, t3=t2*t;
  return {
    x:0.5*((2*p1.x)+(-p0.x+p2.x)*t+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
    y:0.5*((2*p1.y)+(-p0.y+p2.y)*t+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3)
  };
}

function buildTrack(width, samplesPerSeg){
  var pts=CONTROL_POINTS, n=pts.length, cl=[];
  for(var i=0;i<n;i++){
    var p0=pts[(i-1+n)%n], p1=pts[i], p2=pts[(i+1)%n], p3=pts[(i+2)%n];
    for(var s=0;s<samplesPerSeg;s++){
      var t=s/samplesPerSeg;
      var p=catmull(p0,p1,p2,p3,t);
      cl.push({x:p.x, y:p.y});
    }
  }
  var total=0;
  for(var i=0;i<cl.length;i++){
    var next=cl[(i+1)%cl.length];
    var prev=cl[(i-1+cl.length)%cl.length];
    var tx=next.x-prev.x, ty=next.y-prev.y;
    var tl=Math.hypot(tx,ty)||1;
    cl[i].tx=tx/tl; cl[i].ty=ty/tl;
    cl[i].nx=-cl[i].ty; cl[i].ny=cl[i].tx;
    cl[i].distFromStart=total;
    if(i>0) total+=Math.hypot(cl[i].x-cl[i-1].x, cl[i].y-cl[i-1].y);
  }
  total+=Math.hypot(cl[0].x-cl[cl.length-1].x, cl[0].y-cl[cl.length-1].y);
  var minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
  for(var i=0;i<cl.length;i++){
    if(cl[i].x<minX) minX=cl[i].x;
    if(cl[i].x>maxX) maxX=cl[i].x;
    if(cl[i].y<minY) minY=cl[i].y;
    if(cl[i].y>maxY) maxY=cl[i].y;
  }
  var halfW=width/2;
  var bounds={ minX:minX-halfW, minY:minY-halfW, maxX:maxX+halfW, maxY:maxY+halfW,
               w:(maxX-minX)+width, h:(maxY-minY)+width };
  return { centerline:cl, width:width, totalLength:total, bounds:bounds, numSegments:32, segmentLength:total/32 };
}

function nearestOnTrack(track, x, y){
  var cl=track.centerline, best=0, bestD=Infinity;
  for(var i=0;i<cl.length;i++){
    var d=(cl[i].x-x)*(cl[i].x-x)+(cl[i].y-y)*(cl[i].y-y);
    if(d<bestD){ bestD=d; best=i; }
  }
  var p=cl[best];
  var perp=(x-p.x)*p.nx+(y-p.y)*p.ny;
  var along=(x-p.x)*p.tx+(y-p.y)*p.ty;
  return {
    idx:best, x:p.x, y:p.y, tx:p.tx, ty:p.ty, nx:p.nx, ny:p.ny,
    perp:perp, dist:p.distFromStart+along
  };
}

function pointAtDist(track, d){
  var cl=track.centerline;
  d=((d%track.totalLength)+track.totalLength)%track.totalLength;
  var lo=0, hi=cl.length-1;
  while(lo<hi-1){
    var mid=(lo+hi)>>1;
    if(cl[mid].distFromStart<=d) lo=mid; else hi=mid;
  }
  var p1=cl[lo], p2=cl[(lo+1)%cl.length];
  var sd=p2.distFromStart-p1.distFromStart;
  if(sd<0.0001) sd=0.0001;
  var t=clamp((d-p1.distFromStart)/sd, 0, 1);
  return { x:lerp(p1.x,p2.x,t), y:lerp(p1.y,p2.y,t), tx:p1.tx, ty:p1.ty, nx:p1.nx, ny:p1.ny };
}

/* ============ CAR ============ */
var CAR_COLORS = { red:'#dc2626', blue:'#2563eb', green:'#16a34a', yellow:'#eab308' };
var CAR_DARK   = { red:'#7f1d1d', blue:'#1e3a8a', green:'#14532d', yellow:'#713f12' };
var CAR_LIGHT  = { red:'#fca5a5', blue:'#93c5fd', green:'#86efac', yellow:'#fde68a' };
var CAR_NAMES  = { red:'Красный', blue:'Синий', green:'Зелёный', yellow:'Жёлтый' };
var CAR_IDS = ['red','blue','green','yellow'];

function makeCar(id, track){
  var p = track.centerline[0];
  return {
    id:id, color:CAR_COLORS[id], colorDark:CAR_DARK[id], colorLight:CAR_LIGHT[id],
    x:p.x, y:p.y, angle:Math.atan2(p.ty,p.tx),
    vx:0, vy:0, speed:0, drift:0,
    maxSpeed:230, accel:320, turnRate:2.4, grip:6.5,
    width:30, height:18, radius:13,
    isPlayer:false,
    input:{ steer:0, brake:0 },
    lap:0, prevSeg:0, checkpoints:0, lapTime:0, totalTime:0, bestLap:0,
    finished:false, finishTime:0, position:1,
    aiMistakeTimer:2+Math.random()*4
  };
}

/* ============ START ============ */
function startRacing(api){
  var container=(api&&api.domContainer)||document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML='';

  if(!document.getElementById('racing-styles')){
    var st=document.createElement('style');
    st.id='racing-styles';
    st.textContent=''
      +'.rc-wrap{position:absolute;inset:0;touch-action:none;overflow:hidden;background:#1a3a1a;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}'
      +'.rc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
      +'.rc-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.65);backdrop-filter:blur(10px);padding:20px;z-index:20;touch-action:none;overflow-y:auto}'
      +'.rc-card{background:#fff;border-radius:24px;padding:24px 18px;max-width:380px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(14,165,233,0.25),inset 0 2px 0 #fff;margin:auto}'
      +'.rc-card h2{font-size:22px;font-weight:900;color:#0f172a;margin-bottom:6px}'
      +'.rc-card p{font-size:12px;color:#64748b;margin-bottom:16px;line-height:1.4}'
      +'.rc-btn{width:100%;border:none;border-radius:14px;padding:14px 16px;font-size:14px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;letter-spacing:0.2px;margin-bottom:10px;text-shadow:0 1px 2px rgba(0,0,0,0.15);transition:transform 0.07s ease,border-bottom-width 0.07s ease;display:block}'
      +'.rc-btn:active{transform:translateY(3px);border-bottom-width:1px !important}'
      +'.rc-btn small{display:block;font-size:11px;font-weight:600;opacity:0.85;margin-top:3px;text-shadow:none}'
      +'.rc-btn.blue{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,0.4),0 6px 14px rgba(14,165,233,0.3)}'
      +'.rc-btn.red{background:linear-gradient(180deg,#fb7185,#f43f5e);border-bottom:5px solid #9f1239;box-shadow:inset 0 2px 0 rgba(255,255,255,0.4),0 6px 14px rgba(244,63,94,0.3)}'
      +'.rc-btn.gold{background:linear-gradient(180deg,#fcd34d,#f59e0b);border-bottom:5px solid #b45309;box-shadow:inset 0 2px 0 rgba(255,255,255,0.5),0 6px 14px rgba(245,158,11,0.35);color:#451a03;text-shadow:0 1px 0 rgba(255,255,255,0.3)}'
      +'.rc-btn.gray{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:5px solid #94a3b8;box-shadow:inset 0 2px 0 #fff,0 4px 10px rgba(100,116,139,0.2);color:#334155;text-shadow:none}'
      +'.rc-btn:last-child{margin-bottom:0}'
      +'.rc-lap-toggle{display:flex;gap:8px;margin-bottom:14px}'
      +'.rc-lap-toggle button{flex:1;border:none;border-radius:12px;padding:10px;font-size:13px;font-weight:800;cursor:pointer;font-family:inherit;transition:all 0.15s ease}'
      +'.rc-lap-toggle button.off{background:#e2e8f0;color:#64748b;border-bottom:3px solid #cbd5e1}'
      +'.rc-lap-toggle button.on{background:linear-gradient(180deg,#38bdf8,#0ea5e9);color:#fff;border-bottom:3px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,0.4)}'
      +'.rc-pos-row{display:flex;align-items:center;gap:8px;padding:8px 10px;background:#f8fafc;border-radius:10px;margin-bottom:6px;text-align:left}'
      +'.rc-pos-place{font-size:16px;font-weight:900;width:24px;text-align:center}'
      +'.rc-pos-dot{width:16px;height:16px;border-radius:50%;flex-shrink:0}'
      +'.rc-pos-name{flex:1;font-size:12px;font-weight:700}'
      +'.rc-pos-time{font-size:10px;color:#64748b;text-align:right}';
    document.head.appendChild(st);
  }

  var wrap=document.createElement('div');
  wrap.className='rc-wrap';
  var canvas=document.createElement('canvas');
  canvas.className='rc-canvas';
  wrap.appendChild(canvas);
  container.appendChild(wrap);
  var ctx=canvas.getContext('2d');

  var staticCanvas=document.createElement('canvas');
  var staticCtx=staticCanvas.getContext('2d');

  var skidCanvas=document.createElement('canvas');
  var skidCtx=skidCanvas.getContext('2d');

  var modeOverlay=document.createElement('div');
  modeOverlay.className='rc-overlay';
  wrap.appendChild(modeOverlay);

  var podiumOverlay=document.createElement('div');
  podiumOverlay.className='rc-overlay';
  podiumOverlay.style.display='none';
  wrap.appendChild(podiumOverlay);

  var W=0, H=0, dpr=1;
  var track=null;
  var worldTransform={ scale:1, offsetX:0, offsetY:0 };
  var cars=[];
  var particles=[];
  var gameMode=1;
  var lapsTotal=3;
  var raceStarted=false;
  var raceFinished=false;
  var countdownActive=false;
  var countdownValue=0;
  var raceTime=0;
  var rafId=null;
  var lastTime=0;
  var resizeT=null;
  var controlsContainer=null;
  var skidRes=2;

  function w2s(wx, wy){
    return { x: wx*worldTransform.scale + worldTransform.offsetX, y: wy*worldTransform.scale + worldTransform.offsetY };
  }

  function pushScore(a,b){
    if(api && typeof api.setScore === 'function'){ api.setScore(a,b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(a,b); }
  }
  function pushTurn(text, color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text, color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text, color); }
  }

  function resize(){
    var r=wrap.getBoundingClientRect();
    var w=Math.floor(r.width||window.innerWidth||320);
    var h=Math.floor(r.height||window.innerHeight||480);
    if(w<10) w=window.innerWidth||320;
    if(h<10) h=window.innerHeight||480;
    dpr=Math.min(window.devicePixelRatio||1,2);
    W=w; H=h;
    canvas.width=Math.floor(W*dpr);
    canvas.height=Math.floor(H*dpr);
    canvas.style.width=W+'px';
    canvas.style.height=H+'px';
    staticCanvas.width=canvas.width;
    staticCanvas.height=canvas.height;
  }

  function onResize(){
    if(resizeT) clearTimeout(resizeT);
    resizeT=setTimeout(function(){
      resize();
      if(track){
        computeWorldTransform();
        renderStaticTrack();
        if(raceStarted||raceFinished) setupControls();
      }
    },150);
  }
  window.addEventListener('resize', onResize);

  function computeWorldTransform(){
    var b=track.bounds;
    var padding=30;
    var availW=W-padding*2;
    var availH=H-padding*2;
    var s=Math.min(availW/b.w, availH/b.h);
    worldTransform.scale=s;
    worldTransform.offsetX=W/2-(b.minX+b.w/2)*s;
    worldTransform.offsetY=H/2-(b.minY+b.h/2)*s;
  }

  /* ============ STATIC TRACK RENDER ============ */
  function renderStaticTrack(){
    if(!track) return;
    staticCtx.setTransform(1,0,0,1,0,0);
    staticCtx.clearRect(0,0,staticCanvas.width,staticCanvas.height);
    staticCtx.setTransform(dpr,0,0,dpr,0,0);

    // Grass
    var gg=staticCtx.createLinearGradient(0,0,0,H);
    gg.addColorStop(0,'#2d5a2d');
    gg.addColorStop(1,'#1a3a1a');
    staticCtx.fillStyle=gg;
    staticCtx.fillRect(0,0,W,H);

    // Grass texture
    staticCtx.fillStyle='rgba(0,0,0,0.06)';
    for(var i=0;i<300;i++){
      var gx=(i*137+53)%W, gy=(i*251+89)%H;
      staticCtx.fillRect(gx,gy,4,4);
    }

    var scale=worldTransform.scale;
    var ox=worldTransform.offsetX;
    var oy=worldTransform.offsetY;

    staticCtx.save();
    staticCtx.translate(ox,oy);
    staticCtx.scale(scale,scale);

    var cl=track.centerline;
    var hw=track.width/2;

    // Road shadow
    staticCtx.strokeStyle='#0a0a0a';
    staticCtx.lineWidth=track.width+14;
    staticCtx.lineJoin='round';
    staticCtx.lineCap='round';
    staticCtx.beginPath();
    staticCtx.moveTo(cl[0].x,cl[0].y);
    for(var i=1;i<cl.length;i++) staticCtx.lineTo(cl[i].x,cl[i].y);
    staticCtx.closePath();
    staticCtx.stroke();

    // Road
    staticCtx.strokeStyle='#3a3a3a';
    staticCtx.lineWidth=track.width;
    staticCtx.beginPath();
    staticCtx.moveTo(cl[0].x,cl[0].y);
    for(var i=1;i<cl.length;i++) staticCtx.lineTo(cl[i].x,cl[i].y);
    staticCtx.closePath();
    staticCtx.stroke();

    // Asphalt texture - subtle darker blotches
    staticCtx.save();
    staticCtx.globalAlpha=0.15;
    staticCtx.fillStyle='#222';
    for(var i=0;i<400;i++){
      var p=cl[(i*7)%cl.length];
      var ox2=(Math.random()-0.5)*track.width*0.8;
      staticCtx.beginPath();
      staticCtx.arc(p.x+ox2*0.5, p.y+ox2*0.5, 2+Math.random()*4, 0, Math.PI*2);
      staticCtx.fill();
    }
    staticCtx.restore();

    // Center dashed line
    staticCtx.save();
    staticCtx.setLineDash([14,14]);
    staticCtx.strokeStyle='rgba(255,255,255,0.28)';
    staticCtx.lineWidth=2;
    staticCtx.beginPath();
    staticCtx.moveTo(cl[0].x,cl[0].y);
    for(var i=1;i<cl.length;i++) staticCtx.lineTo(cl[i].x,cl[i].y);
    staticCtx.closePath();
    staticCtx.stroke();
    staticCtx.restore();

    // Curbs (red/white)
    for(var i=0;i<cl.length;i+=4){
      var p=cl[i];
      var p2=cl[(i+4)%cl.length];
      var isRed=Math.floor(i/4)%2===0;
      staticCtx.strokeStyle=isRed?'#dc2626':'#ffffff';
      staticCtx.lineWidth=6;
      staticCtx.lineCap='butt';
      staticCtx.beginPath();
      staticCtx.moveTo(p.x+p.nx*hw, p.y+p.ny*hw);
      staticCtx.lineTo(p2.x+p2.nx*hw, p2.y+p2.ny*hw);
      staticCtx.stroke();
      staticCtx.beginPath();
      staticCtx.moveTo(p.x-p.nx*hw, p.y-p.ny*hw);
      staticCtx.lineTo(p2.x-p2.nx*hw, p2.y-p2.ny*hw);
      staticCtx.stroke();
    }

    // Trees / decorations outside track
    var treePositions=[
      {x:30,y:40},{x:420,y:40},{x:420,y:600},{x:30,y:580},
      {x:200,y:20},{x:380,y:620},{x:50,y:300},{x:400,y:300},
      {x:250,y:620},{x:100,y:620},{x:410,y:130},{x:30,y:470}
    ];
    for(var i=0;i<treePositions.length;i++){
      var t=treePositions[i];
      staticCtx.fillStyle='#0f2e0f';
      staticCtx.beginPath();
      staticCtx.arc(t.x, t.y, 12, 0, Math.PI*2);
      staticCtx.fill();
      staticCtx.fillStyle='#1f4a1f';
      staticCtx.beginPath();
      staticCtx.arc(t.x-3, t.y-3, 8, 0, Math.PI*2);
      staticCtx.fill();
    }

    // Start/finish line
    var start=cl[0];
    staticCtx.save();
    staticCtx.translate(start.x, start.y);
    staticCtx.rotate(Math.atan2(start.ty, start.tx));
    var cellSize=hw*0.28;
    for(var row=0;row<2;row++){
      for(var col=-2;col<3;col++){
        staticCtx.fillStyle=(row+col)%2===0?'#ffffff':'#111111';
        staticCtx.fillRect(col*cellSize, (row-1)*hw/2, cellSize, hw/2);
      }
    }
    staticCtx.restore();

    staticCtx.restore();
  }

  /* ============ SKID MARKS ============ */
  function initSkidCanvas(){
    if(!track) return;
    skidCanvas.width=Math.floor(track.bounds.w*skidRes);
    skidCanvas.height=Math.floor(track.bounds.h*skidRes);
    skidCtx.clearRect(0,0,skidCanvas.width,skidCanvas.height);
  }
  function addSkid(x,y,ang,w,alpha){
    if(!track) return;
    var sx=(x-track.bounds.minX)*skidRes;
    var sy=(y-track.bounds.minY)*skidRes;
    skidCtx.save();
    skidCtx.translate(sx,sy);
    skidCtx.rotate(ang);
    skidCtx.fillStyle='rgba(0,0,0,'+alpha+')';
    skidCtx.fillRect(-w*skidRes/2, -2*skidRes, w*skidRes, 4*skidRes);
    skidCtx.restore();
  }
  function drawSkidCanvas(){
    if(!track) return;
    ctx.save();
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.translate(worldTransform.offsetX, worldTransform.offsetY);
    ctx.scale(worldTransform.scale, worldTransform.scale);
    ctx.globalAlpha=0.7;
    ctx.drawImage(skidCanvas,
      track.bounds.minX, track.bounds.minY,
      track.bounds.w, track.bounds.h);
    ctx.globalAlpha=1;
    ctx.restore();
  }

  /* ============ PARTICLES ============ */
  function spawnSmoke(x,y,ang){
    for(var i=0;i<2;i++){
      var a=ang+Math.PI+(Math.random()-0.5)*0.6;
      var sp=30+Math.random()*60;
      particles.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.7,maxLife:0.7,size:5+Math.random()*8,color:'smoke'});
    }
  }
  function spawnSparks(x,y){
    for(var i=0;i<8;i++){
      var a=Math.random()*Math.PI*2;
      var sp=60+Math.random()*150;
      particles.push({x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.4,maxLife:0.4,size:2+Math.random()*2,color:'spark'});
    }
  }
  function updateParticles(dt){
    for(var i=particles.length-1;i>=0;i--){
      var p=particles[i];
      p.x+=p.vx*dt; p.y+=p.vy*dt;
      p.vx*=(1-2.5*dt); p.vy*=(1-2.5*dt);
      p.life-=dt;
      if(p.life<=0) particles.splice(i,1);
    }
  }

  /* ============ PHYSICS ============ */
  function stepCar(car, dt, isOffTrack){
    var cosA=Math.cos(car.angle), sinA=Math.sin(car.angle);
    var vFwd = car.vx*cosA + car.vy*sinA;
    var vRight = car.vx*(-sinA) + car.vy*cosA;

    var speedFactor=Math.min(1, Math.abs(vFwd)/100);
    car.angle += car.input.steer * car.turnRate * speedFactor * dt;

    var targetMax = car.maxSpeed * (isOffTrack ? 0.45 : 1);
    var accel = car.accel * (isOffTrack ? 0.5 : 1);

    if(vFwd < targetMax){
      vFwd += accel * dt;
    }
    vFwd *= (1 - 1.2*dt);
    vFwd = Math.min(vFwd, targetMax);

    if(car.input.brake > 0.05){
      vFwd *= (1 - 4*dt);
      if(vFwd<5) vFwd=0;
    }

    var grip = car.grip;
    if(Math.abs(car.input.steer)>0.5 && Math.abs(vFwd)>150) grip*=0.45;
    if(isOffTrack) grip*=0.7;
    vRight *= Math.max(0, 1 - grip*dt);

    cosA=Math.cos(car.angle); sinA=Math.sin(car.angle);
    car.vx = cosA*vFwd + (-sinA)*vRight;
    car.vy = sinA*vFwd + cosA*vRight;
    car.speed = Math.abs(vFwd);
    car.drift = Math.abs(vRight);

    car.x += car.vx * dt;
    car.y += car.vy * dt;
  }

  function resolveWall(car, track){
    var np=nearestOnTrack(track, car.x, car.y);
    var hw=track.width/2 + car.radius;
    if(Math.abs(np.perp) > hw){
      var over=Math.abs(np.perp)-hw;
      var sgn=np.perp>0?1:-1;
      car.x -= np.nx*sgn*over;
      car.y -= np.ny*sgn*over;
      var vn=car.vx*np.nx*sgn + car.vy*np.ny*sgn;
      if(vn > 0){
        car.vx -= np.nx*sgn*vn*1.4;
        car.vy -= np.ny*sgn*vn*1.4;
        return vn>100;
      }
    }
    return false;
  }

  function resolveCarCollisions(cars){
    for(var i=0;i<cars.length;i++){
      for(var j=i+1;j<cars.length;j++){
        var a=cars[i], b=cars[j];
        var dx=b.x-a.x, dy=b.y-a.y;
        var d2=dx*dx+dy*dy;
        var minD=a.radius+b.radius;
        if(d2<minD*minD && d2>0.0001){
          var d=Math.sqrt(d2);
          var nx=dx/d, ny=dy/d;
          var ov=minD-d;
          a.x-=nx*ov*0.5; a.y-=ny*ov*0.5;
          b.x+=nx*ov*0.5; b.y+=ny*ov*0.5;
          var rvx=b.vx-a.vx, rvy=b.vy-a.vy;
          var vn=rvx*nx+rvy*ny;
          if(vn<0){
            var imp=-vn*0.8;
            a.vx-=nx*imp*0.5; a.vy-=ny*imp*0.5;
            b.vx+=nx*imp*0.5; b.vy+=ny*imp*0.5;
            if(Math.abs(vn)>80){
              spawnSparks((a.x+b.x)/2,(a.y+b.y)/2);
              haptic('light');
            }
          }
        }
      }
    }
  }

  /* ============ PROGRESS / LAP ============ */
  function updateProgress(car, track){
    var np=nearestOnTrack(track, car.x, car.y);
    var progress=np.dist/track.totalLength;
    if(progress<0) progress=0;
    if(progress>=1) progress=0.9999;
    var segIdx=Math.floor(progress*track.numSegments);
    if(segIdx<0) segIdx=0;
    if(segIdx>=track.numSegments) segIdx=track.numSegments-1;

    var expected=(car.prevSeg+1)%track.numSegments;
    if(segIdx===expected){
      car.prevSeg=segIdx;
      car.checkpoints++;
      if(car.checkpoints>=track.numSegments){
        car.checkpoints=0;
        if(!car.finished){
          car.lap++;
          if(car.bestLap===0||car.lapTime<car.bestLap) car.bestLap=car.lapTime;
          car.lapTime=0;
          if(car.lap>=lapsTotal){
            car.finished=true;
            car.finishTime=car.totalTime;
            haptic(car.isPlayer?'heavy':'light');
          }
        }
      }
    } else if(segIdx!==car.prevSeg){
      car.prevSeg=segIdx;
      car.checkpoints=0;
    }
  }

  function computePositions(cars){
    var sorted=cars.slice().sort(function(a,b){
      if(a.finished&&b.finished) return a.finishTime-b.finishTime;
      if(a.finished) return -1;
      if(b.finished) return 1;
      if(a.lap!==b.lap) return b.lap-a.lap;
      var pa=nearestOnTrack(track,a.x,a.y).dist;
      var pb=nearestOnTrack(track,b.x,b.y).dist;
      return pb-pa;
    });
    for(var i=0;i<sorted.length;i++) sorted[i].position=i+1;
  }

  /* ============ AI ============ */
  function updateAI(car, track, dt){
    var np=nearestOnTrack(track, car.x, car.y);
    var lookahead=55 + car.speed*0.4;
    var target=pointAtDist(track, np.dist + lookahead);
    var dx=target.x-car.x, dy=target.y-car.y;
    var targetAngle=Math.atan2(dy,dx);
    var diff=targetAngle-car.angle;
    while(diff>Math.PI) diff-=Math.PI*2;
    while(diff<-Math.PI) diff+=Math.PI*2;
    var steer=clamp(diff*2.2, -1, 1);

    car.aiMistakeTimer-=dt;
    if(car.aiMistakeTimer<=0){
      car.aiMistakeTimer=3+Math.random()*4;
      if(Math.random()<0.35) steer+=(Math.random()-0.5)*0.5;
    }
    car.input.steer=steer;
    car.input.brake=0;
  }

  /* ============ RENDER ============ */
  function drawCar(car){
    var s=w2s(car.x, car.y);
    var scale=worldTransform.scale;
    var cw=car.width*scale;
    var ch=car.height*scale;
    if(s.x<-cw*2||s.x>W+cw*2||s.y<-ch*2||s.y>H+ch*2) return;

    ctx.save();
    ctx.translate(s.x,s.y);
    ctx.rotate(car.angle);

    // Shadow
    ctx.fillStyle='rgba(0,0,0,0.35)';
    roundRect(ctx, -cw/2+2, -ch/2+3, cw, ch, Math.max(3,cw*0.15));
    ctx.fill();

    // Rear wheels
    var wheelW=cw*0.14, wheelH=ch*0.24;
    ctx.fillStyle='#0a0a0a';
    roundRect(ctx, -cw*0.42, -ch/2-wheelH*0.3, wheelW, wheelH, 1);
    ctx.fill();
    roundRect(ctx, -cw*0.42, ch/2-wheelH*0.7, wheelW, wheelH, 1);
    ctx.fill();

    // Front wheels (steer)
    var steerAng=car.input.steer*0.45;
    ctx.save();
    ctx.translate(cw*0.32, -ch/2-wheelH*0.3);
    ctx.rotate(steerAng);
    ctx.fillStyle='#0a0a0a';
    roundRect(ctx, -wheelW/2, 0, wheelW, wheelH, 1);
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.translate(cw*0.32, ch/2-wheelH*0.7);
    ctx.rotate(steerAng);
    ctx.fillStyle='#0a0a0a';
    roundRect(ctx, -wheelW/2, 0, wheelW, wheelH, 1);
    ctx.fill();
    ctx.restore();

    // Body
    var grad=ctx.createLinearGradient(0,-ch/2,0,ch/2);
    grad.addColorStop(0, car.colorLight);
    grad.addColorStop(0.4, car.color);
    grad.addColorStop(1, car.colorDark);
    ctx.fillStyle=grad;
    roundRect(ctx, -cw/2, -ch/2, cw, ch, Math.max(3,cw*0.18));
    ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,0.4)';
    ctx.lineWidth=Math.max(1,scale*0.8);
    ctx.stroke();

    // Windshield
    ctx.fillStyle='rgba(120,170,220,0.72)';
    roundRect(ctx, -cw*0.1, -ch*0.35, cw*0.32, ch*0.7, Math.max(2,cw*0.08));
    ctx.fill();

    // Rear window
    ctx.fillStyle='rgba(60,90,140,0.6)';
    roundRect(ctx, -cw*0.4, -ch*0.28, cw*0.13, ch*0.56, 2);
    ctx.fill();

    // Headlights
    ctx.fillStyle='#fffbb0';
    ctx.fillRect(cw/2-cw*0.08, -ch/2+ch*0.1, cw*0.08, ch*0.18);
    ctx.fillRect(cw/2-cw*0.08, ch/2-ch*0.28, cw*0.08, ch*0.18);

    // Tail lights
    var braking = car.input.brake>0.05;
    ctx.fillStyle=braking?'#ff2020':'#991111';
    if(braking){
      ctx.shadowColor='#ff2020';
      ctx.shadowBlur=8*scale;
    }
    ctx.fillRect(-cw/2, -ch/2+ch*0.15, cw*0.05, ch*0.15);
    ctx.fillRect(-cw/2, ch/2-ch*0.3, cw*0.05, ch*0.15);
    ctx.shadowBlur=0;

    // Spoiler
    ctx.fillStyle=car.colorDark;
    ctx.fillRect(-cw/2-cw*0.06, -ch/2-ch*0.06, cw*0.06, ch+ch*0.12);

    // Gloss
    ctx.fillStyle='rgba(255,255,255,0.25)';
    roundRect(ctx, -cw*0.25, -ch*0.42, cw*0.5, ch*0.14, 1);
    ctx.fill();

    ctx.restore();

    // Name label
    if(scale>0.45 && car.isPlayer){
      ctx.save();
      ctx.fillStyle=car.color;
      ctx.font='bold '+Math.max(9,Math.floor(scale*13))+'px sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='bottom';
      ctx.strokeStyle='rgba(0,0,0,0.7)';
      ctx.lineWidth=3;
      ctx.strokeText(CAR_NAMES[car.id], s.x, s.y-ch*0.75);
      ctx.fillText(CAR_NAMES[car.id], s.x, s.y-ch*0.75);
      ctx.restore();
    }
  }

  function drawParticles(){
    var scale=worldTransform.scale;
    for(var i=0;i<particles.length;i++){
      var p=particles[i];
      var s=w2s(p.x,p.y);
      var a=p.life/p.maxLife;
      var sz=p.size*scale;
      if(p.color==='spark'){
        ctx.fillStyle='rgba(255,220,50,'+a+')';
      } else {
        ctx.fillStyle='rgba(200,200,200,'+(a*0.5)+')';
      }
      ctx.beginPath();
      ctx.arc(s.x,s.y,Math.max(1,sz),0,Math.PI*2);
      ctx.fill();
    }
  }

  /* ============ HUD ============ */
  function drawHUD(){
    if(!raceStarted||raceFinished) return;

    // Top bar
    ctx.save();
    ctx.fillStyle='rgba(15,23,42,0.85)';
    roundRect(ctx, 8, 8, W-16, 46, 12);
    ctx.fill();
    ctx.strokeStyle='#475569';
    ctx.lineWidth=1.5;
    roundRect(ctx, 8, 8, W-16, 46, 12);
    ctx.stroke();

    var playerCar=null;
    for(var i=0;i<cars.length;i++) if(cars[i].isPlayer){ playerCar=cars[i]; break; }
    if(!playerCar) playerCar=cars[0];

    // Lap
    ctx.fillStyle='#fff';
    ctx.font='bold 14px sans-serif';
    ctx.textAlign='left';
    ctx.textBaseline='middle';
    var lapLabel = 'Круг ' + Math.min(lapsTotal, playerCar.lap+1) + '/' + lapsTotal;
    ctx.fillText(lapLabel, 20, 31);

    // Position
    ctx.fillStyle='#fbbf24';
    ctx.font='bold 15px sans-serif';
    ctx.textAlign='center';
    ctx.fillText(playerCar.position + '/4', W/2, 31);

    // Time
    ctx.fillStyle='#cbd5e1';
    ctx.font='bold 14px sans-serif';
    ctx.textAlign='right';
    ctx.fillText(formatTime(raceTime), W-20, 31);
    ctx.restore();

    // Position dots row under HUD
    var sorted=cars.slice().sort(function(a,b){ return a.position-b.position; });
    var dotY=64;
    for(var i=0;i<sorted.length;i++){
      var car=sorted[i];
      var dotX=20 + i*26;
      ctx.save();
      ctx.fillStyle='rgba(15,23,42,0.75)';
      roundRect(ctx, dotX-10, dotY-8, 22, 18, 6);
      ctx.fill();
      ctx.fillStyle=car.color;
      ctx.font='bold 11px sans-serif';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.fillText(car.id.charAt(0).toUpperCase(), dotX, dotY+1);
      ctx.restore();
    }
  }

  function drawCountdown(){
    if(!countdownActive) return;
    ctx.save();
    ctx.fillStyle='rgba(15,23,42,0.65)';
    ctx.fillRect(0,0,W,H);

    var cx=W/2, cy=H*0.4;

    // Traffic light box
    var bw=Math.min(80,W*0.22), bh=Math.min(180,H*0.28);
    ctx.fillStyle='#1a1a1a';
    roundRect(ctx, cx-bw/2, cy-bh/2, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle='#333';
    ctx.lineWidth=3;
    roundRect(ctx, cx-bw/2, cy-bh/2, bw, bh, 14);
    ctx.stroke();

    var lights=[
      {y:cy-bh*0.3, on:countdownValue>2.5, color:'#ef4444'},
      {y:cy, on:countdownValue<=2.5&&countdownValue>1.5, color:'#eab308'},
      {y:cy+bh*0.3, on:countdownValue<=1.5, color:'#22c55e'}
    ];
    for(var i=0;i<lights.length;i++){
      var l=lights[i];
      if(l.on){
        ctx.shadowColor=l.color;
        ctx.shadowBlur=25;
        ctx.fillStyle=l.color;
      } else {
        ctx.fillStyle='rgba(40,40,40,0.7)';
        ctx.shadowBlur=0;
      }
      ctx.beginPath();
      ctx.arc(cx, l.y, bw*0.18, 0, Math.PI*2);
      ctx.fill();
      ctx.shadowBlur=0;
    }

    // Number / START
    ctx.fillStyle='#fff';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    var txt, color;
    if(countdownValue>2.5){ txt='3'; color='#ef4444'; }
    else if(countdownValue>1.5){ txt='2'; color='#eab308'; }
    else if(countdownValue>0.5){ txt='1'; color='#eab308'; }
    else { txt='СТАРТ!'; color='#22c55e'; }

    ctx.font='bold '+Math.floor(Math.min(W*0.22, 90))+'px sans-serif';
    ctx.fillStyle=color;
    ctx.shadowColor=color;
    ctx.shadowBlur=30;
    ctx.fillText(txt, cx, H*0.78);
    ctx.shadowBlur=0;

    ctx.restore();
  }

  /* ============ CONTROLS ============ */
  function createButton(icon, color, size){
    var btn=document.createElement('button');
    btn.textContent=icon;
    btn.style.cssText='position:absolute;width:'+size+'px;height:'+size+'px;'+
      'border-radius:50%;background:rgba(15,23,42,0.8);'+
      'border:3px solid '+color+';color:'+color+';'+
      'font-size:'+Math.floor(size*0.45)+'px;font-weight:900;font-family:inherit;'+
      'box-shadow:0 4px 12px rgba(0,0,0,0.5),inset 0 2px 0 rgba(255,255,255,0.15);'+
      'touch-action:none;user-select:none;-webkit-user-select:none;'+
      'display:flex;align-items:center;justify-content:center;'+
      'text-shadow:0 1px 2px rgba(0,0,0,0.6);transition:transform 0.06s ease,background 0.06s ease;'+
      'pointer-events:auto;z-index:15;';
    return btn;
  }

  function attachSteer(btn, player, dir){
    var pointerId=null;
    var press=function(e){
      e.preventDefault();
      if(pointerId!==null) return;
      pointerId=e.pointerId;
      player.input.steer=dir;
      btn.style.transform='scale(0.92)';
      btn.style.background='rgba(15,23,42,0.95)';
      try{ btn.setPointerCapture(e.pointerId); }catch(err){}
    };
    var release=function(e){
      if(pointerId===null) return;
      if(e.pointerId!==pointerId) return;
      pointerId=null;
      player.input.steer=0;
      btn.style.transform='scale(1)';
      btn.style.background='rgba(15,23,42,0.8)';
    };
    btn.addEventListener('pointerdown',press);
    btn.addEventListener('pointerup',release);
    btn.addEventListener('pointercancel',release);
    btn.addEventListener('lostpointercapture',release);
    btn.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    btn.addEventListener('touchstart',function(e){ e.preventDefault(); },{passive:false});
  }

  function attachBrake(btn, player){
    var pointerId=null;
    btn.addEventListener('pointerdown',function(e){
      e.preventDefault();
      if(pointerId!==null) return;
      pointerId=e.pointerId;
      player.input.brake=1;
      btn.style.transform='scale(0.92)';
      try{ btn.setPointerCapture(e.pointerId); }catch(err){}
    });
    var rel=function(e){
      if(pointerId===null) return;
      if(e.pointerId!==pointerId) return;
      pointerId=null;
      player.input.brake=0;
      btn.style.transform='scale(1)';
    };
    btn.addEventListener('pointerup',rel);
    btn.addEventListener('pointercancel',rel);
    btn.addEventListener('lostpointercapture',rel);
    btn.addEventListener('touchstart',function(e){ e.preventDefault(); },{passive:false});
  }

  function setupControls(){
    if(controlsContainer){ try{ controlsContainer.remove(); }catch(e){} }
    controlsContainer=document.createElement('div');
    controlsContainer.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:15;';

    var playerCars=cars.filter(function(c){ return c.isPlayer; });

    if(gameMode===1 && playerCars[0]){
      var p=playerCars[0];
      var leftBtn=createButton('◀', p.color, 78);
      leftBtn.style.left='16px';
      leftBtn.style.bottom='20px';
      var rightBtn=createButton('▶', p.color, 78);
      rightBtn.style.right='16px';
      rightBtn.style.bottom='20px';
      var brakeBtn=createButton('✋','#fbbf24',54);
      brakeBtn.style.right='106px';
      brakeBtn.style.bottom='20px';
      brakeBtn.style.fontSize='22px';

      attachSteer(leftBtn, p, -1);
      attachSteer(rightBtn, p, 1);
      attachBrake(brakeBtn, p);

      controlsContainer.appendChild(leftBtn);
      controlsContainer.appendChild(rightBtn);
      controlsContainer.appendChild(brakeBtn);
    } else {
      var corners=['bottomLeft','bottomRight','topLeft','topRight'];
      for(var i=0;i<playerCars.length&&i<corners.length;i++){
        var player=playerCars[i];
        var corner=corners[i];
        var size = playerCars.length===2 ? 68 : (playerCars.length===3 ? 62 : 56);
        var gap = 4;
        var zone=document.createElement('div');
        zone.style.cssText='position:absolute;pointer-events:none;';
        zone.style.width=(size*2+gap)+'px';
        zone.style.height=size+'px';

        var isTop = corner.indexOf('top')===0;
        var pad = 8;

        if(corner==='bottomLeft'){ zone.style.left=pad+'px'; zone.style.bottom=pad+'px'; }
        else if(corner==='bottomRight'){ zone.style.right=pad+'px'; zone.style.bottom=pad+'px'; }
        else if(corner==='topLeft'){ zone.style.left=pad+'px'; zone.style.top=pad+'px'; }
        else if(corner==='topRight'){ zone.style.right=pad+'px'; zone.style.top=pad+'px'; }

        var lIcon = isTop ? '▶' : '◀';
        var rIcon = isTop ? '◀' : '▶';
        var leftBtn=createButton(lIcon, player.color, size);
        var rightBtn=createButton(rIcon, player.color, size);

        leftBtn.style.left='0';
        leftBtn.style.bottom='0';
        rightBtn.style.left=(size+gap)+'px';
        rightBtn.style.bottom='0';

        if(isTop){
          zone.style.transform='rotate(180deg)';
          attachSteer(leftBtn, player, -1);
          attachSteer(rightBtn, player, 1);
        } else {
          attachSteer(leftBtn, player, -1);
          attachSteer(rightBtn, player, 1);
        }

        zone.appendChild(leftBtn);
        zone.appendChild(rightBtn);
        controlsContainer.appendChild(zone);
      }
    }

    wrap.appendChild(controlsContainer);
  }

  /* ============ MODE SELECTOR ============ */
  function showModeSelector(){
    podiumOverlay.style.display='none';
    modeOverlay.style.display='flex';
    modeOverlay.innerHTML='';
    var card=document.createElement('div');
    card.className='rc-card';
    card.innerHTML='<h2>🏁 Гонки</h2><p>4 болида · каждый сам за себя</p>';

    var lapToggle=document.createElement('div');
    lapToggle.className='rc-lap-toggle';
    var b3=document.createElement('button');
    b3.textContent='3 КРУГА';
    b3.className='on';
    var b5=document.createElement('button');
    b5.textContent='5 КРУГОВ';
    b5.className='off';
    b3.addEventListener('click',function(){ lapsTotal=3; b3.className='on'; b5.className='off'; haptic('light'); });
    b5.addEventListener('click',function(){ lapsTotal=5; b3.className='off'; b5.className='on'; haptic('light'); });
    lapToggle.appendChild(b3);
    lapToggle.appendChild(b5);
    card.appendChild(lapToggle);

    function addBtn(mode, cls, title, sub){
      var b=document.createElement('button');
      b.className='rc-btn '+cls;
      b.innerHTML=title+'<small>'+sub+'</small>';
      b.addEventListener('click',function(){ haptic('medium'); startRace(mode); });
      card.appendChild(b);
    }
    addBtn(1,'blue','1 ИГРОК ПРОТИВ 3 БОТОВ','Один человек + 3 ИИ');
    addBtn(2,'red','2 ИГРОКА ПРОТИВ 2 БОТОВ','Двое на одном экране + 2 ИИ');
    addBtn(3,'gold','3 ИГРОКА ПРОТИВ 1 БОТА','Трое на одном экране + 1 ИИ');
    addBtn(4,'gray','4 ИГРОКА','Каждый сам за себя');

    modeOverlay.appendChild(card);
  }

  /* ============ START RACE ============ */
  function startRace(mode){
    gameMode=mode;
    modeOverlay.style.display='none';
    podiumOverlay.style.display='none';
    raceStarted=false;
    raceFinished=false;
    raceTime=0;
    countdownActive=true;
    countdownValue=3.5;
    particles=[];

    track=buildTrack(150, 22);
    computeWorldTransform();
    initSkidCanvas();
    renderStaticTrack();

    cars=[];
    for(var i=0;i<4;i++){
      var car=makeCar(CAR_IDS[i], track);
      var startDist = -30 - Math.floor(i/2)*28;
      var p=pointAtDist(track, startDist);
      var laneOff = (i%2===0 ? -32 : 32);
      car.x=p.x + p.nx*laneOff;
      car.y=p.y + p.ny*laneOff;
      car.angle=Math.atan2(p.ty, p.tx);
      car.prevSeg = Math.floor((((startDist%track.totalLength)+track.totalLength)%track.totalLength)/track.segmentLength);
      if(car.prevSeg<0) car.prevSeg=0;
      if(car.prevSeg>=track.numSegments) car.prevSeg=track.numSegments-1;

      car.isPlayer = (i===0) || (mode>=2 && i===1) || (mode>=3 && i===2) || (mode>=4 && i===3);
      cars.push(car);
    }

    setupControls();
    pushScore(0, lapsTotal);
    pushTurn('ПРИГОТОВЬСЯ','#475569');

    if(!rafId) startLoop();
  }

  /* ============ MAIN LOOP ============ */
  function startLoop(){
    if(rafId) return;
    lastTime=0;
    rafId=requestAnimationFrame(loop);
  }

  function loop(now){
    rafId=requestAnimationFrame(loop);
    if(!lastTime){ lastTime=now; return; }
    var dt=(now-lastTime)/1000;
    lastTime=now;
    if(dt>0.1) dt=0.1;
    if(dt<0.001) dt=0.016;

    if(countdownActive){
      countdownValue-=dt;
      if(countdownValue<=0){
        countdownActive=false;
        raceStarted=true;
        haptic('medium');
      }
    }

    if(raceStarted && !raceFinished){
      raceTime+=dt;

      for(var i=0;i<cars.length;i++){
        var car=cars[i];
        if(car.finished) continue;

        car.lapTime+=dt;
        car.totalTime+=dt;

        if(!car.isPlayer){
          updateAI(car, track, dt);
        } else {
          if(car.input.brake>0.05) car.input.brake = car.input.brake;
        }

        var np=nearestOnTrack(track, car.x, car.y);
        var isOff = Math.abs(np.perp) > track.width/2;
        stepCar(car, dt, isOff);

        if(resolveWall(car, track)){
          if(Math.random()<0.4) spawnSparks(car.x, car.y);
        }

        updateProgress(car, track);

        if(car.drift>40 && !isOff){
          var cosA=Math.cos(car.angle), sinA=Math.sin(car.angle);
          addSkid(car.x - sinA*6, car.y + cosA*6, car.angle, 3, 0.35);
          addSkid(car.x + sinA*6, car.y - cosA*6, car.angle, 3, 0.35);
          if(Math.random()<0.4) spawnSmoke(car.x, car.y, car.angle);
        }
      }

      resolveCarCollisions(cars);
      computePositions(cars);
      updateParticles(dt);

      var finishedCount=0;
      for(var i=0;i<cars.length;i++) if(cars[i].finished) finishedCount++;
      if(finishedCount>=cars.length){
        raceFinished=true;
        showPodium();
      }

      var playerCar=null;
      for(var i=0;i<cars.length;i++) if(cars[i].isPlayer){ playerCar=cars[i]; break; }
      if(playerCar){
        pushScore(Math.min(lapsTotal,playerCar.lap), lapsTotal);
        pushTurn('Позиция '+playerCar.position+'/4 · Круг '+Math.min(lapsTotal,playerCar.lap+1)+'/'+lapsTotal, '#0ea5e9');
      }
    }

    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);

    if(track){
      ctx.drawImage(staticCanvas,0,0,W,H);
      drawSkidCanvas();
      for(var i=0;i<cars.length;i++) drawCar(cars[i]);
      drawParticles();
      drawHUD();
      drawCountdown();
    }
  }

  /* ============ PODIUM ============ */
  function showPodium(){
    podiumOverlay.style.display='flex';
    podiumOverlay.innerHTML='';
    var card=document.createElement('div');
    card.className='rc-card';
    card.innerHTML='<h2>🏆 Финиш</h2><p>'+lapsTotal+' круга · '+formatTime(raceTime)+'</p>';

    var sorted=cars.slice().sort(function(a,b){
      if(a.finished&&b.finished) return a.finishTime-b.finishTime;
      if(a.finished) return -1;
      if(b.finished) return 1;
      return b.lap-a.lap;
    });

    var medals=['🥇','🥈','🥉','4️⃣'];
    for(var i=0;i<sorted.length;i++){
      var car=sorted[i];
      var row=document.createElement('div');
      row.className='rc-pos-row';
      row.style.borderLeft='4px solid '+car.color;

      var place=document.createElement('div');
      place.className='rc-pos-place';
      place.textContent=medals[i]||(i+1);

      var dot=document.createElement('div');
      dot.className='rc-pos-dot';
      dot.style.background=car.color;

      var name=document.createElement('div');
      name.className='rc-pos-name';
      name.style.color=car.color;
      name.textContent=CAR_NAMES[car.id]+(car.isPlayer?' 🎮':' 🤖');

      var time=document.createElement('div');
      time.className='rc-pos-time';
      time.textContent=car.finished?formatTime(car.finishTime):'DNF';

      row.appendChild(place);
      row.appendChild(dot);
      row.appendChild(name);
      row.appendChild(time);
      card.appendChild(row);
    }

    var b1=document.createElement('button');
    b1.className='rc-btn blue';
    b1.textContent='РЕВАНШ';
    b1.style.marginTop='12px';
    b1.addEventListener('click',function(){ haptic('medium'); startRace(gameMode); });
    card.appendChild(b1);

    var b2=document.createElement('button');
    b2.className='rc-btn gray';
    b2.textContent='СМЕНИТЬ РЕЖИМ';
    b2.addEventListener('click',function(){ haptic('medium'); showModeSelector(); });
    card.appendChild(b2);

    podiumOverlay.appendChild(card);
    haptic('heavy');
  }

  /* ============ INIT ============ */
  resize();
  showModeSelector();

  /* ============ CLEANUP ============ */
  return function cleanup(){
    if(rafId){ cancelAnimationFrame(rafId); rafId=null; }
    if(resizeT){ clearTimeout(resizeT); resizeT=null; }
    window.removeEventListener('resize', onResize);
    if(controlsContainer){ try{ controlsContainer.remove(); }catch(e){} controlsContainer=null; }
    try{ wrap.remove(); }catch(e){}
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('racing', startRacing);
}

})();
