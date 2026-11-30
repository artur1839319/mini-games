(function(){
'use strict';

function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }

var COLORS = { red:'#ff3b5c', blue:'#00b4ff', yellow:'#facc15', green:'#22c55e' };
var CAR_IDS = ['red','blue','yellow','green'];
var LAP_DIST = 2000;
var TOTAL_LAPS = 3;

function startRacing(api){
  var mode = (api && api.mode) || 'bot';
  var container = (api && api.dom) || document.getElementById('game-dom') || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  var wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:0;touch-action:none;overflow:hidden;pointer-events:auto;background:#87ceeb;';
  container.appendChild(wrap);

  var canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
  wrap.appendChild(canvas);
  var ctx = canvas.getContext('2d');

  var W = 0, H = 0, dpr = 1;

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
  resize();
  window.addEventListener('resize', resize);

  function pushScore(r,b){
    if(api && typeof api.setScore === 'function'){ api.setScore(r,b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(r,b); }
    else {
      var re = document.getElementById('score-red'), be = document.getElementById('score-blue');
      if(re) re.textContent = r;
      if(be) be.textContent = b;
    }
  }
  function pushTurn(text,color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text,color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text,color); }
    else {
      var el = document.getElementById('turn-indicator');
      if(el){ el.textContent = text; el.style.color = color||'#475569'; }
    }
  }

  /* ============ STATE ============ */
  var cars = [];
  var obstacles = [];
  var camDist = 0;
  var state = 'select';
  var countdownStart = 0;
  var raceStartTime = 0;
  var lastTime = 0;
  var rafId = null;
  var playerCount = 1;
  var finishOrder = [];
  var wheelPositions = [];
  var activeTouches = {};
  var podiumEl = null;
  var podiumTimeout = null;

  /* ============ PLAYER SELECT ============ */
  var selectOverlay = document.createElement('div');
  selectOverlay.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55);backdrop-filter:blur(10px);z-index:30;padding:20px;';
  wrap.appendChild(selectOverlay);

  function renderSelectOverlay(){
    selectOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:24px;padding:26px 20px;max-width:360px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(0,0,0,.4);';
    var h = document.createElement('h2');
    h.textContent = '🏁 Выбери заезд';
    h.style.cssText = 'font-size:22px;font-weight:900;color:#0f172a;margin-bottom:6px;';
    card.appendChild(h);
    var sub = document.createElement('p');
    sub.textContent = '3 круга · грязь · нитро';
    sub.style.cssText = 'font-size:13px;color:#64748b;margin-bottom:18px;';
    card.appendChild(sub);

    var btnDefs = [
      { n:1, t:'1 ИГРОК', s:'vs 3 умных бота', bg:'linear-gradient(180deg,#38bdf8,#0ea5e9)', bd:'#0369a1' },
      { n:2, t:'2 ИГРОКА', s:'1 на 1 + 2 бота', bg:'linear-gradient(180deg,#fb7185,#f43f5e)', bd:'#9f1239' },
      { n:4, t:'4 ИГРОКА', s:'каждый сам за себя', bg:'linear-gradient(180deg,#fcd34d,#f59e0b)', bd:'#b45309' }
    ];
    btnDefs.forEach(function(def){
      var btn = document.createElement('button');
      var lbl = document.createElement('div');
      lbl.textContent = def.t;
      var subL = document.createElement('span');
      subL.textContent = def.s;
      subL.style.cssText = 'display:block;font-size:11px;font-weight:600;opacity:.9;margin-top:3px;';
      btn.appendChild(lbl);
      btn.appendChild(subL);
      btn.style.cssText = 'width:100%;border:none;border-radius:16px;padding:14px 20px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;background:'+def.bg+';border-bottom:5px solid '+def.bd+';box-shadow:inset 0 2px 0 rgba(255,255,255,.35),0 8px 16px rgba(0,0,0,.25);margin-bottom:12px;text-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .07s ease,border-bottom-width .07s ease;';
      btn.addEventListener('click', function(){
        haptic('medium');
        playerCount = def.n;
        startRaceSetup();
      });
      btn.addEventListener('touchstart', function(){ btn.style.transform='translateY(4px)'; btn.style.borderBottomWidth='1px'; }, {passive:true});
      btn.addEventListener('touchend', function(){ btn.style.transform=''; btn.style.borderBottomWidth='5px'; });
      btn.addEventListener('mousedown', function(){ btn.style.transform='translateY(4px)'; btn.style.borderBottomWidth='1px'; });
      btn.addEventListener('mouseup', function(){ btn.style.transform=''; btn.style.borderBottomWidth='5px'; });
      card.appendChild(btn);
    });
    selectOverlay.appendChild(card);
  }
  renderSelectOverlay();

  /* ============ CARS ============ */
  function setupCars(){
    cars = [];
    var laneMap = { red:-0.6, blue:0.6, yellow:-0.2, green:0.2 };
    CAR_IDS.forEach(function(id){
      var isHuman = false;
      if(id === 'red') isHuman = true;
      if(id === 'blue' && playerCount >= 2) isHuman = true;
      if(id === 'yellow' && playerCount >= 4) isHuman = true;
      if(id === 'green' && playerCount >= 4) isHuman = true;
      cars.push({
        id:id, color:COLORS[id],
        dist:0, prevDist:0,
        lane:laneMap[id], targetLane:laneMap[id],
        speed:0, boost:0, slow:0, bounce:0, bounceDir:1,
        isHuman:isHuman, wheelAngle:0,
        particles:[], finishTime:null, finishPlace:null, lap:0
      });
    });
  }

  function spawnObstacles(){
    obstacles = [];
    for(var d = 400; d < LAP_DIST * TOTAL_LAPS; d += 170){
      var r = Math.random();
      var type = r < 0.4 ? 'mud' : (r < 0.72 ? 'rock' : 'boost');
      var lane = (Math.random()*2 - 1) * 0.8;
      obstacles.push({ dist:d, lane:lane, type:type });
    }
  }

  /* ============ RACE START ============ */
  function startRaceSetup(){
    if(podiumEl){ podiumEl.remove(); podiumEl = null; }
    if(podiumTimeout){ clearTimeout(podiumTimeout); podiumTimeout = null; }
    selectOverlay.style.display = 'none';
    setupCars();
    spawnObstacles();
    state = 'countdown';
    countdownStart = performance.now();
    raceStartTime = 0;
    finishOrder = [];
    activeTouches = {};
    pushScore(0, 0);
    pushTurn('ПРИГОТОВЬСЯ', '#475569');
  }

  /* ============ ROAD CURVE ============ */
  function roadCurveAt(d){
    return Math.sin(d / 800) * 0.7 + Math.sin(d / 350) * 0.35;
  }

  /* ============ UPDATE ============ */
  function update(now){
    rafId = requestAnimationFrame(update);
    if(!lastTime) lastTime = now;
    var dt = (now - lastTime) / 1000;
    lastTime = now;
    if(dt > 0.1) dt = 0.1;
    if(dt < 0.001) dt = 0.016;

    if(state === 'countdown'){
      var elapsed = (now - countdownStart) / 1000;
      if(elapsed >= 3.5){
        state = 'racing';
        raceStartTime = now;
        pushTurn('ГОНКА!', '#22c55e');
        haptic('medium');
      }
    } else if(state === 'racing'){
      updateRace(dt, now);
    }
    render(now);
  }

  function computeCamDist(){
    if(!cars.length) return 0;
    if(playerCount === 1){
      var red = cars[0];
      return red ? red.dist - 300 : 0;
    }
    var humans = cars.filter(function(c){ return c.isHuman; });
    var minD = Infinity;
    humans.forEach(function(c){ if(c.dist < minD) minD = c.dist; });
    if(!isFinite(minD)) minD = 0;
    return minD - (playerCount === 2 ? 250 : 200);
  }

  function updateRace(dt, now){
    camDist = computeCamDist();

    cars.forEach(function(car){
      car.prevDist = car.dist;
      car.boost = Math.max(0, car.boost - dt * 0.8);
      car.slow = Math.max(0, car.slow - dt * 0.8);
      car.bounce = Math.max(0, car.bounce - dt * 2);

      var baseSpeed = 95;
      var speedMul = 1 + car.boost * 1.2 - car.slow * 0.65;
      car.speed = baseSpeed * speedMul;

      if(car.isHuman){
        car.lane += Math.sin(car.wheelAngle * Math.PI / 180) * 1.8 * dt;
      } else {
        var lookMin = car.dist + 80;
        var lookMax = car.dist + 700;
        var bestLane = car.lane, bestScore = -Infinity;
        for(var tl = -0.9; tl <= 0.9; tl += 0.2){
          var score = -Math.abs(tl - car.lane) * 0.3;
          for(var oi = 0; oi < obstacles.length; oi++){
            var obs = obstacles[oi];
            if(obs.dist > lookMin && obs.dist < lookMax && Math.abs(tl - obs.lane) < 0.28){
              if(obs.type === 'rock') score -= 10;
              else if(obs.type === 'mud') score -= 5;
              else score += 4;
            }
          }
          if(score > bestScore){ bestScore = score; bestLane = tl; }
        }
        car.targetLane = bestLane;
        car.lane += clamp(bestLane - car.lane, -1, 1) * 2 * dt;
      }

      if(car.bounce > 0) car.lane += car.bounceDir * car.bounce * 3 * dt;
      car.lane = clamp(car.lane, -0.95, 0.95);
      car.dist += car.speed * dt;

      for(var k = 0; k < obstacles.length; k++){
        var o = obstacles[k];
        if(car.prevDist <= o.dist && car.dist > o.dist && Math.abs(car.lane - o.lane) < 0.25){
          if(o.type === 'mud'){ car.slow = 1; haptic('light'); }
          else if(o.type === 'rock'){ car.bounce = 1; car.bounceDir = Math.random() < 0.5 ? -1 : 1; haptic('heavy'); }
          else { car.boost = 1; haptic('light'); }
        }
      }

      var newLap = Math.floor(car.dist / LAP_DIST);
      if(newLap > car.lap && newLap <= TOTAL_LAPS) car.lap = newLap;

      if(!car.finishTime && car.dist >= LAP_DIST * TOTAL_LAPS){
        car.finishTime = now - raceStartTime;
        car.finishPlace = finishOrder.length + 1;
        finishOrder.push(car.id);
        if(finishOrder.length === 1){
          podiumTimeout = setTimeout(function(){
            if(state !== 'finished'){
              state = 'finished';
              showPodium();
            }
          }, 1400);
        }
      }

      if(car.speed > 5){
        var numP = car.slow > 0.3 ? 3 : 1;
        for(var p = 0; p < numP; p++){
          car.particles.push({
            x: car.lane + (Math.random()-0.5)*0.12,
            d: car.dist - Math.random()*30,
            vx: (Math.random()-0.5)*0.5,
            vd: -Math.random()*50,
            life: 0.6 + Math.random()*0.4,
            size: 2 + Math.random()*3
          });
        }
      }
      car.particles = car.particles.filter(function(p){
        p.d += p.vd * dt; p.x += p.vx * dt; p.life -= dt;
        return p.life > 0 && p.d > camDist - 100;
      });
    });

    var leader = cars[0];
    cars.forEach(function(c){ if(c.dist > leader.dist) leader = c; });
    var lap = Math.min(TOTAL_LAPS, Math.floor(leader.dist / LAP_DIST) + 1);
    pushScore(lap, TOTAL_LAPS);
    pushTurn('КРУГ ' + lap + '/' + TOTAL_LAPS, '#0ea5e9');
  }

  /* ============ RENDER ============ */
  function render(now){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);

    var horizon = H * 0.42;
    var ground = H * 0.95;

    var skyGrad = ctx.createLinearGradient(0, 0, 0, horizon);
    skyGrad.addColorStop(0, '#6cb6e8');
    skyGrad.addColorStop(1, '#b8d8e8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, horizon);

    drawCloud(W*0.2, horizon*0.25, 60);
    drawCloud(W*0.65, horizon*0.35, 80);
    drawCloud(W*0.85, horizon*0.15, 50);

    ctx.fillStyle = '#4a7c59';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    for(var i=0;i<=20;i++){
      var x = (i/20)*W;
      var hy = horizon - 15 - Math.sin(i*0.7)*20 - Math.sin(i*1.3)*10;
      ctx.lineTo(x, hy);
    }
    ctx.lineTo(W, horizon);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3d6b4a';
    ctx.fillRect(0, horizon, W, H - horizon);

    var camDepth = 400;
    var maxZ = 2200;
    var segments = 70;
    var baseHalfW = W * 0.42;
    var curveAmp = W * 0.25;

    for(var sIdx = segments - 1; sIdx >= 0; sIdx--){
      var z1 = (sIdx+1) * (maxZ / segments);
      var z0 = sIdx * (maxZ / segments);
      var s1 = camDepth / (camDepth + z1);
      var s0 = camDepth / (camDepth + z0);
      var y1 = horizon + (ground - horizon) * s1;
      var y0 = horizon + (ground - horizon) * s0;
      var c1 = W/2 + roadCurveAt(camDist + z1) * curveAmp * s1;
      var c0 = W/2 + roadCurveAt(camDist + z0) * curveAmp * s0;
      var hw1 = baseHalfW * s1;
      var hw0 = baseHalfW * s0;
      var band = Math.floor((camDist + z0) / 60) % 2;

      ctx.fillStyle = band ? '#5a5a5a' : '#4a4a4a';
      ctx.beginPath();
      ctx.moveTo(c0 - hw0, y0);
      ctx.lineTo(c0 + hw0, y0);
      ctx.lineTo(c1 + hw1, y1);
      ctx.lineTo(c1 - hw1, y1);
      ctx.closePath();
      ctx.fill();

      if(band && sIdx < 50){
        var clw0 = Math.max(1, hw0 * 0.025);
        var clw1 = Math.max(1, hw1 * 0.025);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(c0 - clw0, y0);
        ctx.lineTo(c0 + clw0, y0);
        ctx.lineTo(c1 + clw1, y1);
        ctx.lineTo(c1 - clw1, y1);
        ctx.closePath();
        ctx.fill();
      }
    }

    obstacles.forEach(function(obs){
      var z = obs.dist - camDist;
      if(z < 20 || z > maxZ) return;
      var scale = camDepth / (camDepth + z);
      var y = horizon + (ground - horizon) * scale;
      var cx = W/2 + roadCurveAt(obs.dist) * curveAmp * scale;
      var hw = baseHalfW * scale;
      var x = cx + obs.lane * hw;
      var size = 25 * scale;
      if(obs.type === 'mud'){
        ctx.fillStyle = 'rgba(60,30,10,0.85)';
        ctx.beginPath();
        ctx.ellipse(x, y, size*1.4, size*0.7, 0, 0, Math.PI*2);
        ctx.fill();
        ctx.fillStyle = 'rgba(40,20,5,0.9)';
        ctx.beginPath();
        ctx.ellipse(x, y, size*0.85, size*0.4, 0, 0, Math.PI*2);
        ctx.fill();
      } else if(obs.type === 'rock'){
        ctx.fillStyle = '#666';
        ctx.beginPath();
        ctx.arc(x, y, size*0.7, 0, Math.PI*2);
        ctx.fill();
        ctx.fillStyle = '#888';
        ctx.beginPath();
        ctx.arc(x - size*0.2, y - size*0.2, size*0.4, 0, Math.PI*2);
        ctx.fill();
      } else {
        ctx.save();
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 15 * scale;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(x, y - size*0.8);
        ctx.lineTo(x + size*0.6, y);
        ctx.lineTo(x + size*0.2, y);
        ctx.lineTo(x + size*0.2, y + size*0.6);
        ctx.lineTo(x - size*0.2, y + size*0.6);
        ctx.lineTo(x - size*0.2, y);
        ctx.lineTo(x - size*0.6, y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    });

    var visible = [];
    cars.forEach(function(car){
      var z = car.dist - camDist;
      if(z < 15 || z > maxZ) return;
      visible.push({ car:car, z:z });
    });
    visible.sort(function(a,b){ return b.z - a.z; });

    visible.forEach(function(item){
      var car = item.car;
      var z = item.z;
      var scale = camDepth / (camDepth + z);
      var y = horizon + (ground - horizon) * scale;
      var cx = W/2 + roadCurveAt(car.dist) * curveAmp * scale;
      var hw = baseHalfW * scale;
      var x = cx + car.lane * hw;

      car.particles.forEach(function(p){
        var pz = p.d - camDist;
        if(pz < 10 || pz > maxZ) return;
        var ps = camDepth / (camDepth + pz);
        var py = horizon + (ground - horizon) * ps;
        var pcx = W/2 + roadCurveAt(p.d) * curveAmp * ps;
        var phw = baseHalfW * ps;
        var px = pcx + p.x * phw;
        ctx.fillStyle = 'rgba(60,35,15,' + (p.life*0.7) + ')';
        ctx.beginPath();
        ctx.arc(px, py, p.size * ps, 0, Math.PI*2);
        ctx.fill();
      });

      drawCar(x, y, scale, car);
    });

    if(state === 'countdown') drawCountdown(now);
    if(state === 'racing') drawRaceHUD(now);
    drawWheels();
  }

  function drawCloud(x, y, size){
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, size*0.5, 0, Math.PI*2);
    ctx.arc(x - size*0.4, y + size*0.1, size*0.35, 0, Math.PI*2);
    ctx.arc(x + size*0.4, y + size*0.1, size*0.4, 0, Math.PI*2);
    ctx.fill();
  }

  function shadeColor(hex, amt){
    var r = parseInt(hex.slice(1,3),16);
    var g = parseInt(hex.slice(3,5),16);
    var b = parseInt(hex.slice(5,7),16);
    r = Math.round(clamp(r + r*amt, 0, 255));
    g = Math.round(clamp(g + g*amt, 0, 255));
    b = Math.round(clamp(b + b*amt, 0, 255));
    return '#' + [r,g,b].map(function(v){ return v.toString(16).padStart(2,'0'); }).join('');
  }

  function drawCar(x, y, scale, car){
    var size = 60 * scale;
    var height = 50 * scale;
    if(size < 3) return;

    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + height*0.35, size*0.5, size*0.15, 0, 0, Math.PI*2);
    ctx.fill();

    ctx.fillStyle = '#1a1a1a';
    var ww = size * 0.22, wh = height * 0.5;
    ctx.fillRect(x - size*0.42, y + height*0.05, ww, wh);
    ctx.fillRect(x + size*0.2, y + height*0.05, ww, wh);
    ctx.fillRect(x - size*0.38, y - height*0.35, ww*0.8, wh*0.4);
    ctx.fillRect(x + size*0.18, y - height*0.35, ww*0.8, wh*0.4);

    var grad = ctx.createLinearGradient(x, y - height*0.4, x, y + height*0.2);
    grad.addColorStop(0, car.color);
    grad.addColorStop(1, shadeColor(car.color, -0.3));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - size*0.4, y + height*0.15);
    ctx.lineTo(x - size*0.35, y - height*0.15);
    ctx.lineTo(x - size*0.25, y - height*0.4);
    ctx.lineTo(x + size*0.25, y - height*0.4);
    ctx.lineTo(x + size*0.35, y - height*0.15);
    ctx.lineTo(x + size*0.4, y + height*0.15);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.moveTo(x - size*0.25, y - height*0.38);
    ctx.lineTo(x + size*0.25, y - height*0.38);
    ctx.lineTo(x + size*0.3, y - height*0.25);
    ctx.lineTo(x - size*0.3, y - height*0.25);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = shadeColor(car.color, -0.5);
    ctx.fillRect(x - size*0.35, y + height*0.05, size*0.7, height*0.1);

    ctx.fillStyle = '#ff2a2a';
    ctx.fillRect(x - size*0.35, y + height*0.1, size*0.15, height*0.08);
    ctx.fillRect(x + size*0.2, y + height*0.1, size*0.15, height*0.08);

    if(scale > 0.3){
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.max(8, Math.floor(12*scale)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(CAR_IDS.indexOf(car.id) + 1), x, y - height*0.1);
    }
  }

  function drawCountdown(now){
    var elapsed = (now - countdownStart) / 1000;
    var step = Math.floor(elapsed);
    var message, color;
    if(step < 1){ message = '3'; color = '#ef4444'; }
    else if(step < 2){ message = '2'; color = '#eab308'; }
    else if(step < 3){ message = '1'; color = '#eab308'; }
    else { message = 'СТАРТ!'; color = '#22c55e'; }

    var cx = W/2, cy = H/2;
    var bw = Math.min(120, W*0.35), bh = Math.min(200, H*0.3);

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    roundRect(ctx, cx - bw/2, cy - bh/2, bw, bh, 20);
    ctx.fill();
    var lightY = [cy - bh*0.28, cy, cy + bh*0.28];
    for(var i=0;i<3;i++){
      var active = (i === 0 && step < 1) || (i === 1 && step >= 1 && step < 3) || (i === 2 && step >= 3);
      var lc = i === 0 ? '#ef4444' : (i === 1 ? '#eab308' : '#22c55e');
      ctx.fillStyle = active ? lc : 'rgba(60,60,60,0.6)';
      if(active){ ctx.shadowColor = lc; ctx.shadowBlur = 20; }
      ctx.beginPath();
      ctx.arc(cx, lightY[i], bw*0.18, 0, Math.PI*2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    ctx.save();
    ctx.font = 'bold ' + Math.floor(Math.min(W,H)*0.16) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 30;
    ctx.fillText(message, cx, H*0.8);
    ctx.restore();
  }

  function drawRaceHUD(now){
    var elapsed = (now - raceStartTime) / 1000;
    var leader = cars[0];
    cars.forEach(function(c){ if(c.dist > leader.dist) leader = c; });
    var lap = Math.min(TOTAL_LAPS, Math.floor(leader.dist / LAP_DIST) + 1);

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, 10, 10, 160, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('КРУГ ' + lap + '/' + TOTAL_LAPS, 20, 28);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(elapsed.toFixed(1) + 'с', 20, 48);
    ctx.restore();
  }

  function drawWheels(){
    if(state !== 'racing' && state !== 'countdown'){ wheelPositions = []; return; }

    var defs = [];
    if(playerCount === 1){
      defs.push({ carId:'red', x:W/2, y:H-80, r:55, color:COLORS.red, flipped:false });
    } else if(playerCount === 2){
      defs.push({ carId:'red', x:70, y:H-80, r:50, color:COLORS.red, flipped:false });
      defs.push({ carId:'blue', x:W-70, y:H-80, r:50, color:COLORS.blue, flipped:false });
    } else {
      defs.push({ carId:'red', x:60, y:H-60, r:42, color:COLORS.red, flipped:false });
      defs.push({ carId:'blue', x:W-60, y:H-60, r:42, color:COLORS.blue, flipped:false });
      defs.push({ carId:'yellow', x:60, y:60, r:42, color:COLORS.yellow, flipped:true });
      defs.push({ carId:'green', x:W-60, y:60, r:42, color:COLORS.green, flipped:true });
    }
    wheelPositions = defs;
    defs.forEach(drawWheel);
  }

  function drawWheel(def){
    var car = null;
    for(var i=0;i<cars.length;i++){ if(cars[i].id === def.carId){ car = cars[i]; break; } }
    if(!car) return;

    ctx.save();
    ctx.translate(def.x, def.y);
    if(def.flipped) ctx.rotate(Math.PI);

    ctx.shadowColor = def.color;
    ctx.shadowBlur = 15;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.beginPath();
    ctx.arc(0, 0, def.r + 6, 0, Math.PI*2);
    ctx.fill();
    ctx.shadowBlur = 0;

    var g = ctx.createRadialGradient(0, 0, def.r*0.7, 0, 0, def.r);
    g.addColorStop(0, '#1a1a1a');
    g.addColorStop(1, '#333');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, def.r, 0, Math.PI*2);
    ctx.fill();

    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.arc(0, 0, def.r*0.85, 0, Math.PI*2);
    ctx.fill();

    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    for(var i=0;i<3;i++){
      var ang = (i/3)*Math.PI*2 + car.wheelAngle*Math.PI/180;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang)*def.r*0.8, Math.sin(ang)*def.r*0.8);
      ctx.stroke();
    }

    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(0, 0, def.r*0.2, 0, Math.PI*2);
    ctx.fill();

    var mA = -Math.PI/2 + car.wheelAngle*Math.PI/180;
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(Math.cos(mA)*def.r*0.92, Math.sin(mA)*def.r*0.92, def.r*0.13, 0, Math.PI*2);
    ctx.fill();

    ctx.restore();
  }

  function roundRect(c, x, y, w, h, r){
    c.beginPath();
    c.moveTo(x+r, y);
    c.lineTo(x+w-r, y);
    c.quadraticCurveTo(x+w, y, x+w, y+r);
    c.lineTo(x+w, y+h-r);
    c.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
    c.lineTo(x+r, y+h);
    c.quadraticCurveTo(x, y+h, x, y+h-r);
    c.lineTo(x, y+r);
    c.quadraticCurveTo(x, y, x+r, y);
    c.closePath();
  }

  /* ============ PODIUM ============ */
  function showPodium(){
    var ranked = cars.slice().sort(function(a,b){
      if(a.finishPlace && b.finishPlace) return a.finishPlace - b.finishPlace;
      if(a.finishPlace) return -1;
      if(b.finishPlace) return 1;
      return b.dist - a.dist;
    });

    podiumEl = document.createElement('div');
    podiumEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.65);backdrop-filter:blur(10px);z-index:40;padding:20px;';
    var card = document.createElement('div');
    card.style.cssText = 'background:#fff;border-radius:24px;padding:24px 20px;max-width:380px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(0,0,0,.4);';

    var title = document.createElement('h2');
    title.textContent = '🏁 ФИНИШ';
    title.style.cssText = 'font-size:26px;font-weight:900;color:#0f172a;margin-bottom:16px;';
    card.appendChild(title);

    var places = ['🥇 1 МЕСТО', '🥈 2 МЕСТО', '🥉 3 МЕСТО', '4 МЕСТО'];
    ranked.forEach(function(car, i){
      if(i >= 4) return;
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 14px;background:#f8fafc;border-radius:12px;margin-bottom:8px;border-left:5px solid ' + car.color + ';';
      var sw = document.createElement('div');
      sw.style.cssText = 'width:24px;height:24px;border-radius:50%;background:' + car.color + ';border:2px solid rgba(0,0,0,0.2);';
      var text = document.createElement('div');
      text.style.cssText = 'flex:1;text-align:left;';
      var pl = document.createElement('div');
      pl.textContent = places[i];
      pl.style.cssText = 'font-size:13px;font-weight:800;color:#334155;';
      var tl = document.createElement('div');
      tl.textContent = car.finishTime ? (car.finishTime/1000).toFixed(2) + 'с' : 'не финишировал';
      tl.style.cssText = 'font-size:11px;color:#64748b;';
      text.appendChild(pl);
      text.appendChild(tl);
      row.appendChild(sw);
      row.appendChild(text);
      card.appendChild(row);
    });

    var btn = document.createElement('button');
    btn.textContent = 'НОВЫЙ ЗАЕЗД';
    btn.style.cssText = 'width:100%;border:none;border-radius:14px;padding:14px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(14,165,233,.35);font-family:inherit;margin-top:12px;transition:transform .07s ease,border-bottom-width .07s ease;';
    btn.addEventListener('click', function(){
      haptic('medium');
      if(podiumEl){ podiumEl.remove(); podiumEl = null; }
      state = 'select';
      selectOverlay.style.display = 'flex';
      renderSelectOverlay();
      cars = [];
      obstacles = [];
      finishOrder = [];
      wheelPositions = [];
      activeTouches = {};
      pushScore(0, 0);
      pushTurn('Выбери заезд', '#475569');
    });
    btn.addEventListener('touchstart', function(){ btn.style.transform='translateY(4px)'; btn.style.borderBottomWidth='1px'; }, {passive:true});
    btn.addEventListener('touchend', function(){ btn.style.transform=''; btn.style.borderBottomWidth='5px'; });
    card.appendChild(btn);

    podiumEl.appendChild(card);
    wrap.appendChild(podiumEl);
    haptic('heavy');
  }

  /* ============ TOUCH INPUT ============ */
  function getWheelAtPoint(px, py){
    for(var i=0;i<wheelPositions.length;i++){
      var w = wheelPositions[i];
      var dx = px - w.x, dy = py - w.y;
      if(dx*dx + dy*dy <= (w.r + 35)*(w.r + 35)) return { index:i, wheel:w };
    }
    return null;
  }

  function handleTouchStart(e){
    if(state !== 'racing' && state !== 'countdown') return;
    e.preventDefault();
    var rect = canvas.getBoundingClientRect();
    for(var i=0;i<e.changedTouches.length;i++){
      var t = e.changedTouches[i];
      var px = t.clientX - rect.left;
      var py = t.clientY - rect.top;
      var hit = getWheelAtPoint(px, py);
      if(hit){
        activeTouches[t.identifier] = {
          wheelIndex: hit.index,
          wheel: hit.wheel,
          startX: px,
          currentX: px
        };
        haptic('light');
      }
    }
  }

  function handleTouchMove(e){
    if(state !== 'racing' && state !== 'countdown') return;
    e.preventDefault();
    var rect = canvas.getBoundingClientRect();
    for(var i=0;i<e.changedTouches.length;i++){
      var t = e.changedTouches[i];
      var data = activeTouches[t.identifier];
      if(!data) continue;
      var px = t.clientX - rect.left;
      data.currentX = px;
      var car = null;
      for(var ci=0;ci<cars.length;ci++){ if(cars[ci].id === data.wheel.carId){ car = cars[ci]; break; } }
      if(!car) continue;
      var dx = data.currentX - data.startX;
      var maxDrag = data.wheel.r * 1.2;
      var angle = clamp(dx / maxDrag * 60, -60, 60);
      car.wheelAngle = angle;
    }
  }

  function handleTouchEnd(e){
    for(var i=0;i<e.changedTouches.length;i++){
      var t = e.changedTouches[i];
      var data = activeTouches[t.identifier];
      if(data){
        for(var ci=0;ci<cars.length;ci++){
          if(cars[ci].id === data.wheel.carId){ cars[ci].wheelAngle = 0; break; }
        }
        delete activeTouches[t.identifier];
      }
    }
  }

  canvas.addEventListener('touchstart', handleTouchStart, {passive:false});
  canvas.addEventListener('touchmove', handleTouchMove, {passive:false});
  canvas.addEventListener('touchend', handleTouchEnd, {passive:false});
  canvas.addEventListener('touchcancel', handleTouchEnd, {passive:false});

  /* ============ INIT ============ */
  if(!rafId){
    lastTime = 0;
    rafId = requestAnimationFrame(update);
  }

  /* ============ CLEANUP ============ */
  return function cleanup(){
    if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
    if(podiumTimeout){ clearTimeout(podiumTimeout); podiumTimeout = null; }
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('touchstart', handleTouchStart);
    canvas.removeEventListener('touchmove', handleTouchMove);
    canvas.removeEventListener('touchend', handleTouchEnd);
    canvas.removeEventListener('touchcancel', handleTouchEnd);
    if(podiumEl){ try{ podiumEl.remove(); }catch(e){} podiumEl = null; }
    try{ wrap.remove(); }catch(e){}
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('racing', startRacing);
}

})();
