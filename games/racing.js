(function(){
'use strict';

/* ============ UTILS ============ */
function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function lerp(a,b,t){ return a+(b-a)*t; }
function normAngle(a){ while(a>Math.PI)a-=Math.PI*2; while(a<-Math.PI)a+=Math.PI*2; return a; }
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

/* ============ TRACK DATA ============ */
var CONTROL_POINTS = [
  {x: 500, y: 300},
  {x: 1200, y: 300},
  {x: 1800, y: 400},
  {x: 2200, y: 700},
  {x: 2400, y: 1100},
  {x: 2200, y: 1500},
  {x: 1800, y: 1700},
  {x: 1500, y: 1500},
  {x: 1200, y: 1700},
  {x: 800, y: 1800},
  {x: 400, y: 1600},
  {x: 200, y: 1200},
  {x: 200, y: 800},
  {x: 300, y: 500}
];

function catmullRom(p0,p1,p2,p3,t){
  var t2=t*t, t3=t2*t;
  return {
    x: 0.5*((2*p1.x)+(-p0.x+p2.x)*t+(2*p0.x-5*p1.x+4*p2.x-p3.x)*t2+(-p0.x+3*p1.x-3*p2.x+p3.x)*t3),
    y: 0.5*((2*p1.y)+(-p0.y+p2.y)*t+(2*p0.y-5*p1.y+4*p2.y-p3.y)*t2+(-p0.y+3*p1.y-3*p2.y+p3.y)*t3)
  };
}

function buildTrack(roadWidth){
  var pts = CONTROL_POINTS, n = pts.length;
  var centerline = [];
  var samplesPerSegment = 25;
  for(var i=0;i<n;i++){
    var p0=pts[(i-1+n)%n], p1=pts[i], p2=pts[(i+1)%n], p3=pts[(i+2)%n];
    for(var s=0;s<samplesPerSegment;s++){
      var t=s/samplesPerSegment;
      var p=catmullRom(p0,p1,p2,p3,t);
      centerline.push({x:p.x,y:p.y});
    }
  }
  var totalLength = 0;
  for(var i=0;i<centerline.length;i++){
    var next = centerline[(i+1)%centerline.length];
    var prev = centerline[(i-1+centerline.length)%centerline.length];
    var tx=next.x-prev.x, ty=next.y-prev.y;
    var tl=Math.hypot(tx,ty); if(tl<0.001) tl=1;
    centerline[i].tx=tx/tl;
    centerline[i].ty=ty/tl;
    centerline[i].nx=-centerline[i].ty;
    centerline[i].ny=centerline[i].tx;
    centerline[i].distFromStart=totalLength;
    if(i>0){
      totalLength += Math.hypot(centerline[i].x-centerline[i-1].x, centerline[i].y-centerline[i-1].y);
    }
  }
  var last=centerline[centerline.length-1], first=centerline[0];
  totalLength += Math.hypot(first.x-last.x, first.y-last.y);
  return {
    centerline: centerline,
    totalLength: totalLength,
    width: roadWidth,
    numSegments: 20,
    segmentLength: totalLength/20
  };
}

function nearestPoint(track, x, y){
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
    perpDist: perp, distFromStart: p.distFromStart+along
  };
}

function pointAtDistance(track, d){
  var cl=track.centerline;
  d=((d%track.totalLength)+track.totalLength)%track.totalLength;
  var lo=0, hi=cl.length-1;
  while(lo<hi-1){
    var mid=(lo+hi)>>1;
    if(cl[mid].distFromStart<=d) lo=mid; else hi=mid;
  }
  var p1=cl[lo], p2=cl[(lo+1)%cl.length];
  var segD=p2.distFromStart-p1.distFromStart;
  if(segD<0.0001) segD=0.0001;
  var t=clamp((d-p1.distFromStart)/segD,0,1);
  return {
    x:lerp(p1.x,p2.x,t), y:lerp(p1.y,p2.y,t),
    tx:p1.tx, ty:p1.ty, nx:p1.nx, ny:p1.ny
  };
}

/* ============ CAR ============ */
var CAR_COLORS = { red:'#e11d48', blue:'#2563eb', green:'#16a34a', yellow:'#eab308' };
var CAR_COLORS_DARK = { red:'#9f1239', blue:'#1e40af', green:'#15803d', yellow:'#a16207' };
var CAR_NAMES = { red:'Красный', blue:'Синий', green:'Зелёный', yellow:'Жёлтый' };
var CAR_IDS = ['red','blue','green','yellow'];

function makeCar(id, track){
  var p = track.centerline[0];
  return {
    id:id, color:CAR_COLORS[id], colorDark:CAR_COLORS_DARK[id],
    x:p.x, y:p.y, angle:Math.atan2(p.ty,p.tx),
    vx:0, vy:0, speed:0,
    maxSpeed:200, accel:150, turnRate:2.0, grip:3.5,
    drift:0,
    lastSegIdx:0, progressDist:0, checkpointsHit:0, lap:0,
    lapTime:0, bestLap:0, totalTime:0,
    isPlayer:false, autoGas:false,
    input:{ throttle:0, brake:0, steer:0, nitro:0 },
    nitro:1, nitroActive:false,
    finished:false, finishTime:0, position:1,
    aiMistakeTime:0
  };
}

/* ============ PHYSICS ============ */
function stepCarPhysics(car, dt, isOffTrack){
  var inp = car.input;

  var speedFactor = Math.min(1, car.speed / 40);
  car.angle += inp.steer * car.turnRate * speedFactor * dt;

  var cosA = Math.cos(car.angle), sinA = Math.sin(car.angle);
  var vForward = car.vx*cosA + car.vy*sinA;
  var vRight   = car.vx*(-sinA) + car.vy*cosA;

  var maxSpeed = car.maxSpeed;
  if(car.nitroActive) maxSpeed *= 1.35;
  if(isOffTrack) maxSpeed *= 0.55;

  if(inp.throttle > 0 && vForward < maxSpeed){
    vForward += car.accel * inp.throttle * dt * (1 - vForward/maxSpeed);
  }
  if(inp.brake > 0){
    vForward -= car.accel * 1.5 * inp.brake * dt;
  }

  if(inp.nitro > 0 && car.nitro > 0 && vForward > 30){
    car.nitroActive = true;
    car.nitro -= dt * 0.4;
    vForward += car.accel * 1.2 * dt;
  } else {
    car.nitroActive = false;
  }
  if(car.nitro < 1) car.nitro += dt * 0.15;
  car.nitro = clamp(car.nitro, 0, 1);

  var grip = car.grip;
  if(Math.abs(inp.steer) > 0.6 && car.speed > 100) grip *= 0.5;
  if(isOffTrack) grip *= 0.7;
  vRight *= (1 - grip * dt);

  vForward = clamp(vForward, -30, maxSpeed);
  vForward *= (1 - 0.3 * dt);

  car.vx = cosA*vForward + (-sinA)*vRight;
  car.vy = sinA*vForward + cosA*vRight;
  car.speed = Math.abs(vForward);
  car.drift = Math.abs(vRight) / 50;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
}

function resolveWallCollision(car, track){
  var np = nearestPoint(track, car.x, car.y);
  var halfWidth = track.width/2 + 15;
  if(Math.abs(np.perpDist) > halfWidth){
    var over = Math.abs(np.perpDist) - halfWidth;
    var sign = np.perpDist > 0 ? 1 : -1;
    car.x -= np.nx*sign*over;
    car.y -= np.ny*sign*over;
    var vn = car.vx*np.nx*sign + car.vy*np.ny*sign;
    if(vn > 0){
      car.vx -= np.nx*sign*vn*1.3;
      car.vy -= np.ny*sign*vn*1.3;
      return vn > 80;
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
      var minD=26;
      if(d2<minD*minD && d2>0.0001){
        var d=Math.sqrt(d2);
        var nx=dx/d, ny=dy/d;
        var overlap=minD-d;
        a.x-=nx*overlap*0.5; a.y-=ny*overlap*0.5;
        b.x+=nx*overlap*0.5; b.y+=ny*overlap*0.5;
        var rvx=b.vx-a.vx, rvy=b.vy-a.vy;
        var vn=rvx*nx+rvy*ny;
        if(vn<0){
          var imp=-vn*0.85;
          a.vx-=nx*imp*0.5; a.vy-=ny*imp*0.5;
          b.vx+=nx*imp*0.5; b.vy+=ny*imp*0.5;
          if(Math.abs(vn)>60) haptic('light');
        }
      }
    }
  }
}

/* ============ AI ============ */
function updateAI(car, track, dt){
  var np = nearestPoint(track, car.x, car.y);
  var lookahead = 120 + car.speed*0.8;
  var target = pointAtDistance(track, np.distFromStart + lookahead);
  var dx = target.x - car.x, dy = target.y - car.y;
  var targetAngle = Math.atan2(dy, dx);
  var angleDiff = normAngle(targetAngle - car.angle);
  var steer = clamp(angleDiff * 2.5, -1, 1);

  var totalCurve = 0, sampleDist = 60, lastAngle = null;
  for(var i=1;i<=4;i++){
    var p = pointAtDistance(track, np.distFromStart + sampleDist*i);
    var a = Math.atan2(p.ty, p.tx);
    if(lastAngle !== null) totalCurve += Math.abs(normAngle(a-lastAngle));
    lastAngle = a;
  }

  var curveFactor = clamp(1 - totalCurve*1.2, 0.35, 1);
  var targetSpeed = car.maxSpeed * curveFactor;

  var throttle = car.speed < targetSpeed ? 1 : 0;
  var brake = car.speed > targetSpeed*1.15 ? 0.7 : 0;

  car.aiMistakeTime -= dt;
  if(car.aiMistakeTime <= 0){
    car.aiMistakeTime = 3 + Math.random()*5;
    if(Math.random() < 0.3) steer += (Math.random()-0.5)*0.6;
  }

  var useNitro = totalCurve < 0.3 && car.speed > car.maxSpeed*0.6 && car.nitro > 0.3;

  car.input.throttle = throttle;
  car.input.brake = brake;
  car.input.steer = steer;
  car.input.nitro = useNitro ? 1 : 0;
}

/* ============ PROGRESS ============ */
function updateProgress(car, track){
  var np = nearestPoint(track, car.x, car.y);
  car.progressDist = np.distFromStart;
  var progress = np.distFromStart / track.totalLength;
  if(progress < 0) progress = 0;
  var segIdx = Math.floor(progress * track.numSegments);
  if(segIdx >= track.numSegments) segIdx = 0;

  var expectedNext = (car.lastSegIdx + 1) % track.numSegments;
  var expectedPrev = (car.lastSegIdx - 1 + track.numSegments) % track.numSegments;

  if(segIdx === expectedNext){
    car.lastSegIdx = segIdx;
    car.checkpointsHit++;
    if(car.checkpointsHit >= track.numSegments){
      car.checkpointsHit = 0;
      if(!car.finished){
        car.lap++;
        if(car.bestLap === 0 || car.lapTime < car.bestLap) car.bestLap = car.lapTime;
        car.lapTime = 0;
        if(car.lap >= 3){
          car.finished = true;
          car.finishTime = car.totalTime;
          haptic('heavy');
        }
      }
    }
  } else if(segIdx === expectedPrev){
    car.lastSegIdx = segIdx;
    if(car.checkpointsHit > 0) car.checkpointsHit--;
  }
}

function computePositions(cars){
  var anyMoving = false;
  for(var i=0;i<cars.length;i++) if(cars[i].speed > 5){ anyMoving = true; break; }
  var sorted;
  if(!anyMoving){
    sorted = cars.slice();
  } else {
    sorted = cars.slice().sort(function(a,b){
      if(a.finished && b.finished) return a.finishTime - b.finishTime;
      if(a.finished) return -1;
      if(b.finished) return 1;
      if(a.lap !== b.lap) return b.lap - a.lap;
      return b.progressDist - a.progressDist;
    });
  }
  for(var i=0;i<sorted.length;i++) sorted[i].position = i+1;
}

/* ============ START RACING ============ */
function startRacing(api){
  var container = (api && api.domContainer) || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  if(!document.getElementById('racing-styles')){
    var st = document.createElement('style');
    st.id = 'racing-styles';
    st.textContent = ''
      + '.rc-wrap{position:absolute;inset:0;touch-action:none;overflow:hidden;background:#2d5a2d;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}'
      + '.rc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
      + '.rc-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,0.6);backdrop-filter:blur(10px);padding:20px;z-index:20;touch-action:none}'
      + '.rc-card{background:#fff;border-radius:24px;padding:26px 20px;max-width:380px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(14,165,233,0.25),inset 0 2px 0 #fff}'
      + '.rc-card h2{font-size:24px;font-weight:900;color:#0f172a;margin-bottom:6px}'
      + '.rc-card p{font-size:13px;color:#64748b;margin-bottom:18px;line-height:1.4}'
      + '.rc-btn{width:100%;border:none;border-radius:16px;padding:16px 20px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;letter-spacing:0.3px;margin-bottom:12px;text-shadow:0 1px 2px rgba(0,0,0,0.15);transition:transform 0.07s ease,border-bottom-width 0.07s ease;display:block}'
      + '.rc-btn:active{transform:translateY(4px);border-bottom-width:1px !important}'
      + '.rc-btn small{display:block;font-size:11px;font-weight:600;opacity:0.85;margin-top:4px;text-shadow:none}'
      + '.rc-btn.blue{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,0.4),0 8px 16px rgba(14,165,233,0.3)}'
      + '.rc-btn.red{background:linear-gradient(180deg,#fb7185,#f43f5e);border-bottom:5px solid #9f1239;box-shadow:inset 0 2px 0 rgba(255,255,255,0.4),0 8px 16px rgba(244,63,94,0.3)}'
      + '.rc-btn.gold{background:linear-gradient(180deg,#fcd34d,#f59e0b);border-bottom:5px solid #b45309;box-shadow:inset 0 2px 0 rgba(255,255,255,0.5),0 8px 16px rgba(245,158,11,0.35);color:#451a03;text-shadow:0 1px 0 rgba(255,255,255,0.3)}'
      + '.rc-btn.gray{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:5px solid #94a3b8;box-shadow:inset 0 2px 0 #fff,0 4px 10px rgba(100,116,139,0.2);color:#334155;text-shadow:none}'
      + '.rc-btn:last-child{margin-bottom:0}'
      + '.rc-podium-row{display:flex;align-items:center;gap:10px;padding:8px 12px;background:#f8fafc;border-radius:10px;margin-bottom:8px;text-align:left}'
      + '.rc-podium-medal{font-size:22px;width:32px;text-align:center}'
      + '.rc-podium-info{flex:1}'
      + '.rc-podium-name{font-size:13px;font-weight:800}'
      + '.rc-podium-time{font-size:11px;color:#64748b}';
    document.head.appendChild(st);
  }

  var wrap = document.createElement('div');
  wrap.className = 'rc-wrap';
  var canvas = document.createElement('canvas');
  canvas.className = 'rc-canvas';
  wrap.appendChild(canvas);
  container.appendChild(wrap);
  var ctx = canvas.getContext('2d');

  var modeOverlay = document.createElement('div');
  modeOverlay.className = 'rc-overlay';
  wrap.appendChild(modeOverlay);

  var podiumOverlay = document.createElement('div');
  podiumOverlay.className = 'rc-overlay';
  podiumOverlay.style.display = 'none';
  wrap.appendChild(podiumOverlay);

  var W = 0, H = 0, dpr = 1;
  var track = null;
  var cars = [];
  var gameMode = 1;
  var raceStarted = false;
  var raceFinished = false;
  var raceTime = 0;
  var countdownTime = 4;
  var countdownActive = false;
  var rafId = null;
  var lastTime = 0;
  var resizeT = null;
  var camera = { x:0, y:0, zoom:0.6 };
  var particles = [];
  var controlsContainer = null;
  var skidCanvas = null, skidCtx = null;
  var skidWorldW = 2600, skidWorldH = 2000;
  var lastPushedLap = -1, lastPushedPos = -1;

  var SKID_W = 2600, SKID_H = 2000;

  function pushScore(r,b){
    if(api && typeof api.setScore === 'function'){ api.setScore(r,b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(r,b); }
  }
  function pushTurn(text,color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text,color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text,color); }
  }

  function resize(){
    var r = wrap.getBoundingClientRect();
    var w = Math.floor(r.width || window.innerWidth || 320);
    var h = Math.floor(r.height || window.innerHeight || 480);
    if(w < 10) w = window.innerWidth || 320;
    if(h < 10) h = window.innerHeight || 480;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = w; H = h;
    canvas.width = Math.floor(W*dpr);
    canvas.height = Math.floor(H*dpr);
    canvas.style.width = W+'px';
    canvas.style.height = H+'px';
  }

  function onResize(){
    if(resizeT) clearTimeout(resizeT);
    resizeT = setTimeout(function(){
      resize();
      if(raceStarted && !raceFinished){
        setupControls();
      }
    }, 120);
  }
  window.addEventListener('resize', onResize);

  function initSkidCanvas(){
    skidCanvas = document.createElement('canvas');
    skidCanvas.width = SKID_W;
    skidCanvas.height = SKID_H;
    skidCtx = skidCanvas.getContext('2d');
  }

  function addSkidmark(worldX, worldY, angle, alpha, width){
    skidCtx.save();
    skidCtx.translate(worldX, worldY);
    skidCtx.rotate(angle);
    skidCtx.fillStyle = 'rgba(0,0,0,' + alpha + ')';
    skidCtx.fillRect(-width/2, -4, width, 8);
    skidCtx.restore();
  }

  function spawnSmoke(x, y, angle){
    for(var i=0;i<2;i++){
      var a = angle + Math.PI + (Math.random()-0.5)*0.5;
      var sp = 20 + Math.random()*40;
      particles.push({
        x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp,
        life:0.8, maxLife:0.8, size:4+Math.random()*6, color:'gray'
      });
    }
  }

  function spawnSparks(x, y){
    for(var i=0;i<6;i++){
      var a = Math.random()*Math.PI*2;
      var sp = 40 + Math.random()*100;
      particles.push({
        x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp,
        life:0.4, maxLife:0.4, size:2+Math.random()*2, color:'yellow'
      });
    }
  }

  function updateParticles(dt){
    for(var i=particles.length-1;i>=0;i--){
      var p = particles[i];
      p.x += p.vx*dt; p.y += p.vy*dt;
      p.vx *= (1-2*dt); p.vy *= (1-2*dt);
      p.life -= dt;
      if(p.life <= 0) particles.splice(i,1);
    }
  }

  /* ============ CAMERA ============ */
  function updateCamera(){
    var playerCars = cars.filter(function(c){ return c.isPlayer; });
    if(playerCars.length === 0) playerCars = cars;
    if(gameMode === 1){
      var p = playerCars[0];
      if(!p) return;
      camera.x = lerp(camera.x, p.x, 0.12);
      camera.y = lerp(camera.y, p.y, 0.12);
      camera.zoom = lerp(camera.zoom, 0.55, 0.05);
    } else {
      var minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
      for(var i=0;i<playerCars.length;i++){
        var c = playerCars[i];
        if(c.x<minX) minX=c.x;
        if(c.x>maxX) maxX=c.x;
        if(c.y<minY) minY=c.y;
        if(c.y>maxY) maxY=c.y;
      }
      var boxW = maxX-minX + 500;
      var boxH = maxY-minY + 500;
      var targetZoom = Math.min(W/boxW, H/boxH);
      targetZoom = clamp(targetZoom, 0.16, 0.5);
      camera.x = lerp(camera.x, (minX+maxX)/2, 0.12);
      camera.y = lerp(camera.y, (minY+maxY)/2, 0.12);
      camera.zoom = lerp(camera.zoom, targetZoom, 0.05);
    }
  }

  function worldToScreen(x,y){
    return {
      x:(x-camera.x)*camera.zoom + W/2,
      y:(y-camera.y)*camera.zoom + H/2
    };
  }

  /* ============ DRAW TRACK ============ */
  function drawTrack(){
    ctx.fillStyle = '#2d5a2d';
    ctx.fillRect(0,0,W,H);

    var cl = track.centerline;
    var screenCl = [];
    for(var i=0;i<cl.length;i++) screenCl.push(worldToScreen(cl[i].x, cl[i].y));

    // grass texture
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for(var i=0;i<200;i++){
      var gx = (i*137) % W, gy = (i*251) % H;
      ctx.fillRect(gx, gy, 3, 3);
    }

    var roadWidth = track.width * camera.zoom;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Road shadow/border
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = roadWidth + 8;
    ctx.beginPath();
    ctx.moveTo(screenCl[0].x, screenCl[0].y);
    for(var i=1;i<screenCl.length;i++) ctx.lineTo(screenCl[i].x, screenCl[i].y);
    ctx.closePath();
    ctx.stroke();

    // Asphalt
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = roadWidth;
    ctx.beginPath();
    ctx.moveTo(screenCl[0].x, screenCl[0].y);
    for(var i=1;i<screenCl.length;i++) ctx.lineTo(screenCl[i].x, screenCl[i].y);
    ctx.closePath();
    ctx.stroke();

    // Center dashed line
    ctx.save();
    ctx.setLineDash([20*camera.zoom, 20*camera.zoom]);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.max(1, 2*camera.zoom);
    ctx.beginPath();
    ctx.moveTo(screenCl[0].x, screenCl[0].y);
    for(var i=1;i<screenCl.length;i++) ctx.lineTo(screenCl[i].x, screenCl[i].y);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Curb stripes
    ctx.lineWidth = Math.max(2, 4*camera.zoom);
    for(var i=0;i<screenCl.length;i+=2){
      var p = cl[i];
      var sp = screenCl[i];
      var nextIdx = (i+2) % cl.length;
      var sp2 = screenCl[nextIdx];
      var p2 = cl[nextIdx];
      var stripeColor = (Math.floor(i/2)%2===0) ? '#dc2626' : '#ffffff';
      ctx.strokeStyle = stripeColor;
      var hw = track.width/2;
      ctx.beginPath();
      ctx.moveTo(sp.x + p.nx*hw*camera.zoom, sp.y + p.ny*hw*camera.zoom);
      ctx.lineTo(sp2.x + p2.nx*hw*camera.zoom, sp2.y + p2.ny*hw*camera.zoom);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sp.x - p.nx*hw*camera.zoom, sp.y - p.ny*hw*camera.zoom);
      ctx.lineTo(sp2.x - p2.nx*hw*camera.zoom, sp2.y - p2.ny*hw*camera.zoom);
      ctx.stroke();
    }

    // Start/finish line
    var startP = cl[0], startS = screenCl[0];
    var hw0 = track.width/2 * camera.zoom;
    ctx.save();
    ctx.translate(startS.x, startS.y);
    ctx.rotate(Math.atan2(startP.ty, startP.tx));
    var checkSize = Math.max(4, 8*camera.zoom);
    for(var row=-1;row<=1;row+=2){
      for(var col=0;col<6;col++){
        ctx.fillStyle = col%2===0 ? '#ffffff' : '#000000';
        ctx.fillRect(-checkSize*3 + col*checkSize, row*hw0/2 - checkSize/2, checkSize, hw0/2);
      }
    }
    ctx.restore();

    // Skidmarks
    ctx.save();
    ctx.translate(W/2, H/2);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);
    ctx.drawImage(skidCanvas, 0, 0);
    ctx.restore();
  }

  /* ============ DRAW CAR ============ */
  function drawCar(car){
    var s = worldToScreen(car.x, car.y);
    var zoom = camera.zoom;
    if(s.x < -100 || s.x > W+100 || s.y < -100 || s.y > H+100) return;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(car.angle);
    ctx.scale(zoom, zoom);

    var carW = 24, carH = 13;

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, -carW/2 + 2, -carH/2 + 3, carW, carH, 4);
    ctx.fill();

    // Body
    var grad = ctx.createLinearGradient(-carW/2, -carH/2, -carW/2, carH/2);
    grad.addColorStop(0, car.color);
    grad.addColorStop(1, car.colorDark);
    ctx.fillStyle = grad;
    roundRect(ctx, -carW/2, -carH/2, carW, carH, 4);
    ctx.fill();

    // Windshield
    ctx.fillStyle = 'rgba(100,150,200,0.65)';
    roundRect(ctx, -carW/6 - 2, -carH/3, carW/3 + 2, carH*0.66, 2);
    ctx.fill();

    // Headlights
    ctx.fillStyle = '#fff8b0';
    ctx.fillRect(carW/2 - 3, -carH/2 + 1, 3, 3);
    ctx.fillRect(carW/2 - 3, carH/2 - 4, 3, 3);

    // Tail lights
    ctx.fillStyle = '#ff2020';
    ctx.fillRect(-carW/2, -carH/2 + 1, 2, 3);
    ctx.fillRect(-carW/2, carH/2 - 4, 2, 3);

    // Spoiler
    ctx.fillStyle = car.colorDark;
    ctx.fillRect(-carW/2 - 2, -carH/2 - 1, 2, carH + 2);

    // Nitro flame
    if(car.nitroActive){
      ctx.fillStyle = 'rgba(255,150,50,0.85)';
      ctx.beginPath();
      ctx.moveTo(-carW/2 - 2, -3);
      ctx.lineTo(-carW/2 - 2, 3);
      ctx.lineTo(-carW/2 - 12 - Math.random()*6, 0);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();

    if(zoom > 0.35){
      ctx.save();
      ctx.fillStyle = car.color;
      ctx.font = 'bold ' + Math.max(9, Math.floor(12*zoom)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(CAR_NAMES[car.id] || '', s.x, s.y - 20*zoom);
      ctx.restore();
    }
  }

  function drawParticles(){
    for(var i=0;i<particles.length;i++){
      var p = particles[i];
      var s = worldToScreen(p.x, p.y);
      var alpha = p.life / p.maxLife;
      var size = p.size * camera.zoom;
      if(p.color === 'yellow'){
        ctx.fillStyle = 'rgba(255,220,50,' + alpha + ')';
      } else {
        ctx.fillStyle = 'rgba(150,150,150,' + (alpha*0.6) + ')';
      }
      ctx.beginPath();
      ctx.arc(s.x, s.y, size, 0, Math.PI*2);
      ctx.fill();
    }
  }

  /* ============ HUD ============ */
  function drawHUD(playerCar){
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(ctx, 10, 10, 160, 70, 12);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 10, 10, 160, 70, 12);
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    var lap = Math.min(3, playerCar.lap + 1);
    ctx.fillText('Круг ' + lap + '/3', 20, 18);

    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('Позиция ' + playerCar.position + '/4', 20, 40);

    ctx.font = '13px sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(formatTime(playerCar.lapTime), 20, 58);
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(ctx, W-110, 10, 100, 40, 10);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    roundRect(ctx, W-110, 10, 100, 40, 10);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTime(raceTime), W-60, 30);
    ctx.restore();

    drawMinimap(playerCar);
  }

  function drawMinimap(playerCar){
    var mmSize = 100;
    var mmX = W - mmSize - 10;
    var mmY = 58;
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    roundRect(ctx, mmX, mmY, mmSize, mmSize, 10);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    roundRect(ctx, mmX, mmY, mmSize, mmSize, 10);
    ctx.stroke();
    ctx.clip();

    var minX=Infinity, minY=Infinity, maxX=-Infinity, maxY=-Infinity;
    for(var i=0;i<track.centerline.length;i++){
      var p = track.centerline[i];
      if(p.x<minX) minX=p.x;
      if(p.x>maxX) maxX=p.x;
      if(p.y<minY) minY=p.y;
      if(p.y>maxY) maxY=p.y;
    }
    var tw = maxX-minX, th = maxY-minY;
    var scale = Math.min((mmSize-12)/tw, (mmSize-12)/th);
    var offsetX = mmX + 6 + (mmSize-12 - tw*scale)/2;
    var offsetY = mmY + 6 + (mmSize-12 - th*scale)/2;

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for(var i=0;i<track.centerline.length;i++){
      var p = track.centerline[i];
      var sx = offsetX + (p.x-minX)*scale;
      var sy = offsetY + (p.y-minY)*scale;
      if(i===0) ctx.moveTo(sx,sy); else ctx.lineTo(sx,sy);
    }
    ctx.closePath();
    ctx.stroke();

    for(var i=0;i<cars.length;i++){
      var c = cars[i];
      var sx = offsetX + (c.x-minX)*scale;
      var sy = offsetY + (c.y-minY)*scale;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(sx, sy, 3, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ============ CONTROLS ============ */
  function createButton(text, color, size){
    var btn = document.createElement('button');
    btn.textContent = text;
    btn.style.cssText = 'position:absolute;width:' + size + 'px;height:' + size + 'px;' +
      'border-radius:50%;' +
      'background:rgba(15,23,42,0.85);' +
      'border:3px solid ' + color + ';' +
      'color:' + color + ';' +
      'font-size:' + Math.floor(size*0.42) + 'px;' +
      'font-weight:900;font-family:inherit;' +
      'box-shadow:0 4px 12px rgba(0,0,0,0.4),inset 0 2px 0 rgba(255,255,255,0.2);' +
      'touch-action:none;user-select:none;-webkit-user-select:none;' +
      'display:flex;align-items:center;justify-content:center;' +
      'text-shadow:0 1px 2px rgba(0,0,0,0.5);' +
      'transition:transform 0.06s ease,background 0.06s ease;' +
      'pointer-events:auto;';
    return btn;
  }

  function bindSteerButtons(player, leftBtn, rightBtn){
    var leftHeld = false, rightHeld = false;
    function updateSteer(){
      player.input.steer = (rightHeld?1:0) - (leftHeld?1:0);
    }
    function attach(btn, setHeld){
      var pointerId = null;
      btn.addEventListener('pointerdown', function(e){
        e.preventDefault();
        pointerId = e.pointerId;
        setHeld(true);
        updateSteer();
        btn.style.transform = 'scale(0.92)';
        btn.style.background = 'rgba(15,23,42,0.95)';
        try{ btn.setPointerCapture(e.pointerId); }catch(err){}
      });
      btn.addEventListener('pointerup', function(e){
        e.preventDefault();
        if(pointerId !== null && e.pointerId !== pointerId) return;
        pointerId = null;
        setHeld(false);
        updateSteer();
        btn.style.transform = 'scale(1)';
        btn.style.background = 'rgba(15,23,42,0.85)';
      });
      btn.addEventListener('pointercancel', function(e){
        if(pointerId !== null && e.pointerId !== pointerId) return;
        pointerId = null;
        setHeld(false);
        updateSteer();
        btn.style.transform = 'scale(1)';
        btn.style.background = 'rgba(15,23,42,0.85)';
      });
      btn.addEventListener('touchstart', function(e){ e.preventDefault(); }, {passive:false});
    }
    attach(leftBtn, function(v){ leftHeld = v; });
    attach(rightBtn, function(v){ rightHeld = v; });
  }

  function bindHoldButton(btn, player, field){
    if(!btn) return;
    var pointerId = null;
    btn.addEventListener('pointerdown', function(e){
      e.preventDefault();
      pointerId = e.pointerId;
      player.input[field] = 1;
      btn.style.transform = 'scale(0.92)';
      btn.style.background = 'rgba(15,23,42,0.95)';
      try{ btn.setPointerCapture(e.pointerId); }catch(err){}
    });
    btn.addEventListener('pointerup', function(e){
      e.preventDefault();
      if(pointerId !== null && e.pointerId !== pointerId) return;
      pointerId = null;
      player.input[field] = 0;
      btn.style.transform = 'scale(1)';
      btn.style.background = 'rgba(15,23,42,0.85)';
    });
    btn.addEventListener('pointercancel', function(e){
      if(pointerId !== null && e.pointerId !== pointerId) return;
      pointerId = null;
      player.input[field] = 0;
      btn.style.transform = 'scale(1)';
      btn.style.background = 'rgba(15,23,42,0.85)';
    });
    btn.addEventListener('touchstart', function(e){ e.preventDefault(); }, {passive:false});
  }

  function createCornerZone(player, corner){
    var zone = document.createElement('div');
    zone.style.cssText = 'position:absolute;pointer-events:none;width:170px;height:150px;';
    var pad = 8;
    if(corner === 'bottomLeft'){ zone.style.left = pad+'px'; zone.style.bottom = pad+'px'; }
    else if(corner === 'bottomRight'){ zone.style.right = pad+'px'; zone.style.bottom = pad+'px'; }
    else if(corner === 'topLeft'){ zone.style.left = pad+'px'; zone.style.top = pad+'px'; }
    else if(corner === 'topRight'){ zone.style.right = pad+'px'; zone.style.top = pad+'px'; }

    var leftBtn = createButton('◀', player.color, 58);
    leftBtn.style.left = '0px';
    leftBtn.style.bottom = '0px';

    var rightBtn = createButton('▶', player.color, 58);
    rightBtn.style.left = '64px';
    rightBtn.style.bottom = '0px';

    var nitroBtn = createButton('N', '#fbbf24', 46);
    nitroBtn.style.right = '0px';
    nitroBtn.style.bottom = '64px';
    nitroBtn.style.color = '#000';

    zone.appendChild(leftBtn);
    zone.appendChild(rightBtn);
    zone.appendChild(nitroBtn);

    bindSteerButtons(player, leftBtn, rightBtn);
    bindHoldButton(nitroBtn, player, 'nitro');

    return zone;
  }

  function createSinglePlayerZone(player){
    var zone = document.createElement('div');
    zone.style.cssText = 'position:absolute;inset:0;pointer-events:none;';

    var leftBtn = createButton('◀', player.color, 72);
    leftBtn.style.cssText += 'left:16px;bottom:20px;pointer-events:auto;';

    var rightBtn = createButton('▶', player.color, 72);
    rightBtn.style.cssText += 'left:98px;bottom:20px;pointer-events:auto;';

    var gasBtn = createButton('▲', '#22c55e', 60);
    gasBtn.style.cssText += 'right:16px;bottom:20px;pointer-events:auto;';

    var brakeBtn = createButton('▼', '#dc2626', 54);
    brakeBtn.style.cssText += 'right:16px;bottom:94px;pointer-events:auto;';

    var nitroBtn = createButton('N', '#fbbf24', 50);
    nitroBtn.style.cssText += 'right:86px;bottom:20px;pointer-events:auto;color:#000;';

    zone.appendChild(leftBtn);
    zone.appendChild(rightBtn);
    zone.appendChild(gasBtn);
    zone.appendChild(brakeBtn);
    zone.appendChild(nitroBtn);

    bindSteerButtons(player, leftBtn, rightBtn);
    bindHoldButton(gasBtn, player, 'throttle');
    bindHoldButton(brakeBtn, player, 'brake');
    bindHoldButton(nitroBtn, player, 'nitro');

    return zone;
  }

  function setupControls(){
    if(controlsContainer){ try{ controlsContainer.remove(); }catch(e){} }
    controlsContainer = document.createElement('div');
    controlsContainer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:10;';

    var players = cars.filter(function(c){ return c.isPlayer; });

    if(gameMode === 1){
      if(players[0]) controlsContainer.appendChild(createSinglePlayerZone(players[0]));
    } else {
      var corners;
      if(gameMode === 2) corners = ['bottomLeft','bottomRight'];
      else if(gameMode === 3) corners = ['bottomLeft','bottomRight','topCenter'];
      else corners = ['bottomLeft','bottomRight','topLeft','topRight'];

      for(var i=0;i<players.length;i++){
        if(corners[i]) controlsContainer.appendChild(createCornerZone(players[i], corners[i]));
      }
    }

    wrap.appendChild(controlsContainer);
  }

  /* ============ MODE SELECTOR ============ */
  function showModeSelector(){
    podiumOverlay.style.display = 'none';
    modeOverlay.style.display = 'flex';
    modeOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'rc-card';
    card.innerHTML = '<h2>🏁 Гонки</h2><p>3 круга · 4 болида · каждый сам за себя</p>';

    function addBtn(mode, cls, title, sub){
      var b = document.createElement('button');
      b.className = 'rc-btn ' + cls;
      b.innerHTML = title + '<small>' + sub + '</small>';
      b.addEventListener('click', function(){ haptic('medium'); startRace(mode); });
      card.appendChild(b);
    }
    addBtn(1, 'blue', '1 ИГРОК ПРОТИВ 3 БОТОВ', 'Один человек + 3 ИИ');
    addBtn(2, 'red', '2 ИГРОКА ПРОТИВ 2 БОТОВ', 'Двое на одном экране + 2 ИИ');
    addBtn(3, 'gold', '3 ИГРОКА ПРОТИВ 1 БОТА', 'Трое на одном экране + 1 ИИ');
    addBtn(4, 'gray', '4 ИГРОКА', 'Каждый сам за себя');

    modeOverlay.appendChild(card);
  }

  /* ============ START RACE ============ */
  function startRace(mode){
    gameMode = mode;
    modeOverlay.style.display = 'none';
    podiumOverlay.style.display = 'none';
    raceStarted = false;
    raceFinished = false;
    raceTime = 0;
    countdownTime = 4;
    countdownActive = true;
    particles = [];
    lastPushedLap = -1;
    lastPushedPos = -1;

    if(!skidCanvas) initSkidCanvas();
    skidCtx.clearRect(0, 0, SKID_W, SKID_H);

    track = buildTrack(220);
    cars = [];

    for(var i=0;i<4;i++){
      var car = makeCar(CAR_IDS[i], track);
      var p = pointAtDistance(track, -60 - Math.floor(i/2)*40);
      car.x = p.x;
      car.y = p.y;
      var laneOff = (i % 2 === 0 ? -45 : 45);
      car.x += p.nx * laneOff;
      car.y += p.ny * laneOff;
      car.angle = Math.atan2(p.ty, p.tx);
      if(i === 0) car.isPlayer = true;
      else if(mode >= 2 && i === 1) car.isPlayer = true;
      else if(mode >= 3 && i === 2) car.isPlayer = true;
      else if(mode >= 4 && i === 3) car.isPlayer = true;
      car.lastSegIdx = Math.floor((((p.distFromStart % track.totalLength) + track.totalLength) % track.totalLength) / track.segmentLength);
      cars.push(car);
    }

    setupControls();

    camera.x = cars[0].x;
    camera.y = cars[0].y;
    camera.zoom = 0.6;

    pushScore(0, 0);
    pushTurn('ПРИГОТОВЬСЯ', '#475569');

    if(!rafId) startLoop();
  }

  /* ============ MAIN LOOP ============ */
  function startLoop(){
    if(rafId) return;
    lastTime = 0;
    rafId = requestAnimationFrame(loop);
  }

  function loop(now){
    rafId = requestAnimationFrame(loop);
    if(!lastTime){ lastTime = now; return; }
    var dt = (now - lastTime) / 1000;
    lastTime = now;
    if(dt > 0.1) dt = 0.1;
    if(dt < 0.001) dt = 0.016;

    if(countdownActive){
      countdownTime -= dt;
      if(countdownTime <= 0){
        countdownActive = false;
        raceStarted = true;
        haptic('medium');
      }
    }

    if(raceStarted && !raceFinished){
      raceTime += dt;

      for(var i=0;i<cars.length;i++){
        var car = cars[i];
        if(car.finished) continue;

        car.lapTime += dt;
        car.totalTime += dt;

        if(!car.isPlayer){
          updateAI(car, track, dt);
        } else if(gameMode >= 2){
          if(car.input.brake === 0) car.input.throttle = 1;
        }

        var np = nearestPoint(track, car.x, car.y);
        var isOffTrack = Math.abs(np.perpDist) > track.width/2;

        stepCarPhysics(car, dt, isOffTrack);

        if(resolveWallCollision(car, track)){
          if(Math.random() < 0.3) spawnSparks(car.x, car.y);
        }

        updateProgress(car, track);

        if(car.drift > 0.3 && !isOffTrack){
          addSkidmark(car.x - Math.sin(car.angle)*5, car.y + Math.cos(car.angle)*5, car.angle, 0.35, 4);
          addSkidmark(car.x + Math.sin(car.angle)*5, car.y - Math.cos(car.angle)*5, car.angle, 0.35, 4);
          if(Math.random() < 0.35) spawnSmoke(car.x, car.y, car.angle);
        }
      }

      resolveCarCollisions(cars);
      computePositions(cars);
      updateParticles(dt);

      var finishedCount = 0;
      for(var i=0;i<cars.length;i++) if(cars[i].finished) finishedCount++;
      if(finishedCount >= cars.length){
        raceFinished = true;
        showPodium();
      }

      var playerCar = cars.filter(function(c){ return c.isPlayer; })[0];
      if(playerCar){
        if(playerCar.lap !== lastPushedLap){
          lastPushedLap = playerCar.lap;
          pushScore(playerCar.lap, 3);
        }
        if(playerCar.position !== lastPushedPos){
          lastPushedPos = playerCar.position;
          pushTurn('Позиция ' + playerCar.position + '/4 · Круг ' + Math.min(3, playerCar.lap+1) + '/3', '#0ea5e9');
        }
      }

      updateCamera();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if(track){
      drawTrack();
      for(var i=0;i<cars.length;i++) drawCar(cars[i]);
      drawParticles();

      var playerCar = cars.filter(function(c){ return c.isPlayer; })[0];
      if(playerCar && (raceStarted || countdownActive)) drawHUD(playerCar);

      if(countdownActive){
        ctx.save();
        ctx.fillStyle = 'rgba(15,23,42,0.7)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 80px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var num = Math.ceil(countdownTime);
        if(num > 3){
          ctx.font = 'bold 44px sans-serif';
          ctx.fillText('ГОТОВЬСЯ', W/2, H/2);
        } else if(num > 0){
          ctx.fillText(String(num), W/2, H/2);
        } else {
          ctx.font = 'bold 56px sans-serif';
          ctx.fillStyle = '#22c55e';
          ctx.fillText('СТАРТ!', W/2, H/2);
        }
        ctx.restore();
      }
    }
  }

  /* ============ PODIUM ============ */
  function showPodium(){
    podiumOverlay.style.display = 'flex';
    podiumOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'rc-card';
    card.innerHTML = '<h2>🏆 Подиум</h2><p>Гонка завершена</p>';

    var sorted = cars.slice().sort(function(a,b){
      if(a.finished && b.finished) return a.finishTime - b.finishTime;
      if(a.finished) return -1;
      if(b.finished) return 1;
      return b.lap - a.lap || b.progressDist - a.progressDist;
    });

    var medals = ['🥇','🥈','🥉','4️⃣'];
    for(var i=0;i<sorted.length;i++){
      var car = sorted[i];
      var row = document.createElement('div');
      row.className = 'rc-podium-row';
      row.style.borderLeft = '4px solid ' + car.color;

      var medal = document.createElement('div');
      medal.className = 'rc-podium-medal';
      medal.textContent = medals[i] || '•';

      var info = document.createElement('div');
      info.className = 'rc-podium-info';

      var name = document.createElement('div');
      name.className = 'rc-podium-name';
      name.textContent = CAR_NAMES[car.id] + (car.isPlayer ? ' 🎮' : ' 🤖');
      name.style.color = car.color;

      var time = document.createElement('div');
      time.className = 'rc-podium-time';
      time.textContent = car.finished ? formatTime(car.finishTime) : 'Не финишировал';

      info.appendChild(name);
      info.appendChild(time);
      row.appendChild(medal);
      row.appendChild(info);
      card.appendChild(row);
    }

    var b1 = document.createElement('button');
    b1.className = 'rc-btn blue';
    b1.textContent = 'НОВЫЙ ЗАЕЗД';
    b1.style.marginTop = '12px';
    b1.addEventListener('click', function(){ haptic('medium'); startRace(gameMode); });
    card.appendChild(b1);

    var b2 = document.createElement('button');
    b2.className = 'rc-btn gray';
    b2.textContent = 'СМЕНИТЬ РЕЖИМ';
    b2.addEventListener('click', function(){ haptic('medium'); showModeSelector(); });
    card.appendChild(b2);

    podiumOverlay.appendChild(card);
    haptic('heavy');
  }

  /* ============ INIT ============ */
  resize();
  showModeSelector();

  /* ============ CLEANUP ============ */
  return function cleanup(){
    if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
    if(resizeT){ clearTimeout(resizeT); resizeT = null; }
    window.removeEventListener('resize', onResize);
    if(controlsContainer){ try{ controlsContainer.remove(); }catch(e){} controlsContainer = null; }
    try{ wrap.remove(); }catch(e){}
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('racing', startRacing);
}

})();
