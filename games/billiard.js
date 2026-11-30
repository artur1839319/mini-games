(function(){
'use strict';

/* ===================== UTIL ===================== */
function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function typeOf(num){ if(num===8||num===0) return null; return num<8 ? 'solid' : 'stripe'; }
function opposite(t){ return t==='solid'?'stripe':'solid'; }

var BALL_COLORS = {
  1:'#facc15', 2:'#2563eb', 3:'#dc2626', 4:'#7c3aed', 5:'#f97316',
  6:'#16a34a', 7:'#991b1b', 8:'#111111',
  9:'#facc15', 10:'#2563eb', 11:'#dc2626', 12:'#7c3aed', 13:'#f97316',
  14:'#16a34a', 15:'#991b1b'
};

/* ===================== START ===================== */
function startBilliard(api){
  var mode = (api && api.mode) || 'bot';
  var container = (api && api.dom) || document.getElementById('game-dom') || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  /* ---- DOM ---- */
  var wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:0;touch-action:none;overflow:hidden;pointer-events:auto;';
  var canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
  wrap.appendChild(canvas);
  container.appendChild(wrap);

  var resultOverlay = document.createElement('div');
  resultOverlay.style.cssText = 'position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(15,23,42,.55);backdrop-filter:blur(8px);z-index:50;padding:24px;';
  resultOverlay.innerHTML = '<div style="background:#fff;border-radius:24px;padding:28px 22px;max-width:340px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 24px 60px rgba(0,0,0,.35);">'
    + '<h2 id="bl-result-title" style="font-size:26px;font-weight:900;margin-bottom:8px;color:#0f172a;"></h2>'
    + '<p id="bl-result-sub" style="font-size:14px;color:#475569;margin-bottom:20px;"></p>'
    + '<button id="bl-replay" style="border:none;border-radius:14px;padding:14px 32px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;width:100%;font-family:inherit;">Играть снова</button>'
    + '</div>';
  wrap.appendChild(resultOverlay);

  var ctx = canvas.getContext('2d');
  var W = 0, H = 0, dpr = 1;

  /* ---- SCORE / TURN HELPERS ---- */
  function pushScore(r,b){
    if(api && typeof api.setScore === 'function'){ api.setScore(r,b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(r,b); return; }
    var re = document.getElementById('score-red'), be = document.getElementById('score-blue');
    if(re) re.textContent = r;
    if(be) be.textContent = b;
  }
  function pushTurn(text,color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text,color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text,color); return; }
    var el = document.getElementById('turn-indicator');
    if(el){ el.textContent = text; el.style.color = color || '#475569'; }
  }

  /* ---- GEOMETRY ---- */
  var table = {x:0,y:0,w:0,h:0};
  var felt = {x:0,y:0,w:0,h:0};
  var ballR = 10, pocketR = 20, captureR = 17;
  var pockets = [];
  var startCuePos = {x:0,y:0};
  var trayArea = {y:0,h:0};
  var maxPull = 100;

  function computeLayout(){
    var trayH = clamp(H * 0.1, 46, 72);
    var topPad = 8;
    var bottomPad = trayH + 14;
    var availW = W - 16;
    var availH = H - topPad - bottomPad;
    if(availW < 50 || availH < 50){ availW = Math.max(50, W-10); availH = Math.max(50, H-10); }
    var aspect = 1.55;
    var tw = Math.min(availW, availH / aspect);
    var th = tw * aspect;
    if(th > availH){ th = availH; tw = th / aspect; }
    var tx = (W - tw) / 2;
    var ty = topPad + (availH - th) / 2;
    table = { x:tx, y:ty, w:tw, h:th };
    var rail = Math.min(tw, th) * 0.055;
    felt = { x:tx + rail, y:ty + rail, w:tw - rail*2, h:th - rail*2 };
    ballR = Math.max(5, Math.min(felt.w, felt.h) * 0.024);
    pocketR = ballR * 2.1;
    captureR = ballR * 1.7;
    pockets = [
      {x:felt.x, y:felt.y},
      {x:felt.x + felt.w/2, y:felt.y},
      {x:felt.x + felt.w, y:felt.y},
      {x:felt.x, y:felt.y + felt.h},
      {x:felt.x + felt.w/2, y:felt.y + felt.h},
      {x:felt.x + felt.w, y:felt.y + felt.h}
    ];
    startCuePos = { x: felt.x + felt.w/2, y: felt.y + felt.h*0.78 };
    trayArea = { y: H - trayH - 6, h: trayH };
    maxPull = Math.min(felt.w, felt.h) * 0.38;
  }

  /* ---- STATE ---- */
  var balls = [];
  var groups = { red:null, blue:null };
  var pocketedSet = new Set();
  var redPottedByPlayer = [];
  var bluePottedByPlayer = [];
  var redScore = 0, blueScore = 0;
  var turn = 'red';
  var shotShooter = 'red';
  var pottedThisShot = [];
  var isMoving = false;
  var gameOver = false;
  var winner = null;
  var aiming = false;
  var aimPointer = null;
  var cueVisible = true;

  var botPhase = 'idle';
  var botStart = 0;
  var botPlan = null;

  var rafId = null;
  var lastTime = 0;

  /* ---- BALL FACTORY ---- */
  function makeBall(num,x,y){
    return {
      num:num,
      x:x, y:y, vx:0, vy:0,
      r:ballR,
      alive:true,
      type: num===0 ? 'cue' : (num===8 ? 'eight' : typeOf(num))
    };
  }

  function cueBall(){ for(var i=0;i<balls.length;i++) if(balls[i].num===0) return balls[i]; return null; }

  /* ---- RESET ---- */
  function resetGame(){
    computeLayout();
    balls = [];
    groups = { red:null, blue:null };
    pocketedSet = new Set();
    redPottedByPlayer = [];
    bluePottedByPlayer = [];
    redScore = 0; blueScore = 0;
    turn = 'red';
    shotShooter = 'red';
    pottedThisShot = [];
    isMoving = false;
    gameOver = false;
    winner = null;
    aiming = false; aimPointer = null;
    botPhase = 'idle'; botPlan = null; botStart = 0;
    resultOverlay.style.display = 'none';

    var cue = makeBall(0, startCuePos.x, startCuePos.y);
    balls.push(cue);

    // pyramid
    var layout = [
      [1],
      [9,2],
      [3,8,10],
      [11,4,12,5],
      [6,13,7,14,15]
    ];
    var spacing = ballR * 2.06;
    var apexY = felt.y + felt.h * 0.30;
    var cx = felt.x + felt.w / 2;
    for(var row=0; row<layout.length; row++){
      var nums = layout[row];
      var y = apexY - row * spacing;
      for(var i=0; i<nums.length; i++){
        var x = cx + (i - (nums.length-1)/2) * spacing;
        balls.push(makeBall(nums[i], x, y));
      }
    }
    pushScore(0,0);
    updateTurnUI();
    pushTurn('Ход КРАСНОГО','#ff3b5c');
  }

  /* ---- SCORE/TURN ---- */
  function recomputeScore(){
    var r=0,b=0;
    pocketedSet.forEach(function(n){
      if(n===0||n===8) return;
      var t = typeOf(n);
      if(groups.red && t===groups.red) r++;
      if(groups.blue && t===groups.blue) b++;
    });
    redScore=r; blueScore=b;
    pushScore(r,b);
  }

  function updateTurnUI(){
    if(gameOver) return;
    if(turn==='red') pushTurn('ХОД: КРАСНЫЙ','#ff3b5c');
    else pushTurn(mode==='bot'?'ХОД: БОТ (ГОЛУБОЙ)':'ХОД: ГОЛУБОЙ','#00b4ff');
  }

  /* ---- POCKETING ---- */
  function pocketBall(b){
    if(!b.alive) return;
    b.alive=false; b.vx=0; b.vy=0;
    if(b.num===0){
      pottedThisShot.push(0);
      haptic('light');
      return;
    }
    pottedThisShot.push(b.num);
    pocketedSet.add(b.num);
    if(shotShooter==='red') redPottedByPlayer.push(b.num);
    else bluePottedByPlayer.push(b.num);
    haptic('light');
  }

  function findFreeSpotNear(pos){
    var cands = [{x:pos.x,y:pos.y}];
    for(var ring=1; ring<8; ring++){
      for(var a=0; a<8; a++){
        var ang = a*Math.PI/4;
        cands.push({ x:pos.x + Math.cos(ang)*ring*ballR*2.4, y:pos.y + Math.sin(ang)*ring*ballR*2.4 });
      }
    }
    for(var i=0;i<cands.length;i++){
      var p = cands[i];
      if(p.x < felt.x + ballR || p.x > felt.x + felt.w - ballR) continue;
      if(p.y < felt.y + ballR || p.y > felt.y + felt.h - ballR) continue;
      var ok = true;
      for(var j=0;j<balls.length;j++){
        var b = balls[j];
        if(!b.alive || b.num===0) continue;
        var dx = b.x-p.x, dy=b.y-p.y;
        if(dx*dx+dy*dy < (ballR*2.08)*(ballR*2.08)){ ok=false; break; }
      }
      if(ok) return p;
    }
    return { x: felt.x + felt.w/2, y: felt.y + felt.h*0.78 };
  }

  function resetCueBall(){
    var cue = cueBall();
    if(!cue) return;
    var spot = findFreeSpotNear(startCuePos);
    cue.x = spot.x; cue.y = spot.y;
    cue.vx = 0; cue.vy = 0;
    cue.alive = true;
  }

  /* ---- SHOT RESOLUTION ---- */
  function allCleared(player){
    var g = groups[player];
    if(!g) return false;
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive || b.num===0 || b.num===8) continue;
      if(typeOf(b.num)===g) return false;
    }
    return true;
  }

  function switchTurn(){
    turn = turn==='red' ? 'blue' : 'red';
  }

  function resolveShot(){
    var shooter = shotShooter;
    var other = shooter==='red' ? 'blue' : 'red';
    var foul = false;
    var ownPotted = 0;
    var oppPotted = 0;
    var eightPotted = false;
    var cuePotted = false;

    for(var i=0;i<pottedThisShot.length;i++){
      var n = pottedThisShot[i];
      if(n===0){ cuePotted = true; continue; }
      if(n===8){ eightPotted = true; continue; }
      var t = typeOf(n);
      if(!groups[shooter]){
        groups[shooter] = t;
        groups[other] = opposite(t);
      }
      if(t === groups[shooter]) ownPotted++;
      else { oppPotted++; foul = true; }
    }

    recomputeScore();

    if(eightPotted){
      var cleared = allCleared(shooter);
      if(cleared && !cuePotted && oppPotted===0){
        winner = shooter;
      } else {
        winner = other;
      }
      gameOver = true;
      showResult(winner);
      pottedThisShot = [];
      return;
    }

    if(cuePotted) foul = true;

    if(foul){
      switchTurn();
      resetCueBall();
    } else if(ownPotted > 0){
      // continue
    } else {
      switchTurn();
    }

    pottedThisShot = [];
    updateTurnUI();
    recomputeScore();

    if(!gameOver && mode==='bot' && turn==='blue' && !isMoving){
      botPhase = 'thinking';
      botStart = performance.now();
    }
  }

  /* ---- SHOOT ---- */
  function shoot(dir, power){
    var cue = cueBall();
    if(!cue || !cue.alive) return;
    var speed = 9 + power*32;
    cue.vx = dir.x * speed;
    cue.vy = dir.y * speed;
    isMoving = true;
    shotShooter = turn;
    pottedThisShot = [];
    haptic('medium');
  }

  /* ---- PHYSICS ---- */
  function stepPhysics(dt){
    var SUB = 6;
    var subDt = dt / SUB;
    for(var s=0; s<SUB; s++){
      for(var i=0;i<balls.length;i++){
        var b = balls[i];
        if(!b.alive) continue;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
      }
      // pockets
      for(var i=0;i<balls.length;i++){
        var b = balls[i];
        if(!b.alive) continue;
        for(var p=0;p<pockets.length;p++){
          var dx = b.x - pockets[p].x;
          var dy = b.y - pockets[p].y;
          if(dx*dx+dy*dy < captureR*captureR){
            pocketBall(b);
            break;
          }
        }
      }
      // cushions
      for(var i=0;i<balls.length;i++){
        var b = balls[i];
        if(!b.alive) continue;
        var L = felt.x + b.r, R = felt.x + felt.w - b.r;
        var T = felt.y + b.r, B = felt.y + felt.h - b.r;
        if(b.x < L){ b.x = L; b.vx = -b.vx * 0.86; }
        if(b.x > R){ b.x = R; b.vx = -b.vx * 0.86; }
        if(b.y < T){ b.y = T; b.vy = -b.vy * 0.86; }
        if(b.y > B){ b.y = B; b.vy = -b.vy * 0.86; }
      }
      // ball collisions
      for(var i=0;i<balls.length;i++){
        var a = balls[i];
        if(!a.alive) continue;
        for(var j=i+1;j<balls.length;j++){
          var b = balls[j];
          if(!b.alive) continue;
          var dx = b.x-a.x, dy = b.y-a.y;
          var d2 = dx*dx+dy*dy;
          var minD = a.r+b.r;
          if(d2 < minD*minD && d2 > 0.0001){
            var d = Math.sqrt(d2);
            var nx = dx/d, ny = dy/d;
            var overlap = minD - d;
            a.x -= nx*overlap/2; a.y -= ny*overlap/2;
            b.x += nx*overlap/2; b.y += ny*overlap/2;
            var rvx = b.vx-a.vx, rvy = b.vy-a.vy;
            var vn = rvx*nx + rvy*ny;
            if(vn < 0){
              var imp = -(1+0.94)*vn/2;
              a.vx -= imp*nx; a.vy -= imp*ny;
              b.vx += imp*nx; b.vy += imp*ny;
            }
          }
        }
      }
      // friction
      var f = Math.pow(0.985, subDt);
      for(var i=0;i<balls.length;i++){
        var b = balls[i];
        if(!b.alive) continue;
        b.vx *= f; b.vy *= f;
        if(Math.abs(b.vx) < 0.05) b.vx = 0;
        if(Math.abs(b.vy) < 0.05) b.vy = 0;
      }
    }
  }

  function anyBallMoving(){
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(b.alive && (b.vx!==0 || b.vy!==0)) return true;
    }
    return false;
  }

  /* ---- AIM GEOMETRY ---- */
  function rayCast(origin, dir, ignoreBall){
    var best = null;
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive || b === ignoreBall) continue;
      var ox = b.x - origin.x, oy = b.y - origin.y;
      var tca = ox*dir.x + oy*dir.y;
      if(tca < 0) continue;
      var d2 = ox*ox+oy*oy - tca*tca;
      var rr = (b.r + (ignoreBall?ignoreBall.r:0)) * (ignoreBall?1:1);
      var rad = b.r + (ignoreBall ? ignoreBall.r : 0);
      if(ignoreBall) rad = b.r + ignoreBall.r;
      else rad = b.r + (origin.r||0);
      if(d2 > rad*rad) continue;
      var thc = Math.sqrt(rad*rad - d2);
      var t = tca - thc;
      if(t < 0) continue;
      if(!best || t < best.t) best = { t:t, ball:b };
    }
    // cushions
    var bounds = [
      { axis:'x', v: felt.x + (ignoreBall?ignoreBall.r:0), dir:-1 },
      { axis:'x', v: felt.x + felt.w - (ignoreBall?ignoreBall.r:0), dir:1 },
      { axis:'y', v: felt.y + (ignoreBall?ignoreBall.r:0), dir:-1 },
      { axis:'y', v: felt.y + felt.h - (ignoreBall?ignoreBall.r:0), dir:1 }
    ];
    for(var k=0;k<bounds.length;k++){
      var bd = bounds[k];
      if(bd.axis==='x'){
        if(Math.abs(dir.x) < 1e-6) continue;
        var t = (bd.v - origin.x) / dir.x;
        if(t < 0) continue;
        var y = origin.y + dir.y * t;
        if(y < felt.y || y > felt.y+felt.h) continue;
        if(!best || t < best.t) best = { t:t, ball:null };
      } else {
        if(Math.abs(dir.y) < 1e-6) continue;
        var t2 = (bd.v - origin.y) / dir.y;
        if(t2 < 0) continue;
        var x = origin.x + dir.x * t2;
        if(x < felt.x || x > felt.x+felt.w) continue;
        if(!best || t2 < best.t) best = { t:t2, ball:null };
      }
    }
    return best;
  }

  /* ---- BOT ---- */
  function planBotShot(){
    var cue = cueBall();
    if(!cue) return;
    var g = groups.blue;
    var targets = [];
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive || b.num===0 || b.num===8) continue;
      if(g && typeOf(b.num) === g) targets.push(b);
    }
    if(targets.length === 0){
      for(var i=0;i<balls.length;i++){
        if(balls[i].alive && balls[i].num===8) targets.push(balls[i]);
      }
    }
    if(targets.length === 0){
      // any ball
      for(var i=0;i<balls.length;i++){
        if(balls[i].alive && balls[i].num!==0) targets.push(balls[i]);
      }
    }
    if(targets.length === 0) return;

    var best = null;
    for(var ti=0; ti<targets.length; ti++){
      var t = targets[ti];
      for(var p=0;p<pockets.length;p++){
        var pocket = pockets[p];
        var dxp = pocket.x - t.x, dyp = pocket.y - t.y;
        var dp = Math.sqrt(dxp*dxp + dyp*dyp);
        if(dp < 1) continue;
        var dpx = dxp/dp, dpy = dyp/dp;
        var ghost = { x: t.x - dpx * ballR*2, y: t.y - dpy * ballR*2 };
        var dxc = ghost.x - cue.x, dyc = ghost.y - cue.y;
        var dc = Math.sqrt(dxc*dxc + dyc*dyc);
        if(dc < 1) continue;
        var dcx = dxc/dc, dcy = dyc/dc;
        var align = dcx*dpx + dcy*dpy;
        if(align < 0.15) continue;
        var score = align*100 - dc*0.08 - dp*0.05;
        if(!best || score > best.score){
          best = { score:score, dir:{x:dcx,y:dcy}, dist:dc };
        }
      }
    }
    if(!best){
      var t = targets[0];
      var dx = t.x - cue.x, dy = t.y - cue.y;
      var d = Math.sqrt(dx*dx+dy*dy) || 1;
      best = { dir:{x:dx/d, y:dy/d}, dist:d };
    }
    var power = clamp(0.45 + best.dist / (Math.min(felt.w,felt.h)*0.9), 0.35, 1);
    botPlan = { dir: best.dir, power: power };
  }

  /* ---- DRAWING ---- */
  function roundRect(c,x,y,w,h,r){
    if(r>w/2) r=w/2;
    if(r>h/2) r=h/2;
    c.beginPath();
    c.moveTo(x+r,y);
    c.arcTo(x+w,y,x+w,y+h,r);
    c.arcTo(x+w,y+h,x,y+h,r);
    c.arcTo(x,y+h,x,y,r);
    c.arcTo(x,y,x+w,y,r);
    c.closePath();
  }

  function drawTable(){
    // background
    var bg = ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,'#141720');
    bg.addColorStop(1,'#0f1320');
    ctx.fillStyle = bg;
    ctx.fillRect(0,0,W,H);

    var activeColor = turn==='red' ? '#ff3b5c' : '#00b4ff';

    // glow border
    ctx.save();
    ctx.shadowColor = activeColor;
    ctx.shadowBlur = 24;
    ctx.strokeStyle = activeColor;
    ctx.lineWidth = 3;
    roundRect(ctx, table.x-4, table.y-4, table.w+8, table.h+8, 16);
    ctx.stroke();
    ctx.restore();

    // outer wood
    var wood = ctx.createLinearGradient(table.x, table.y, table.x, table.y+table.h);
    wood.addColorStop(0,'#6f4324');
    wood.addColorStop(0.5,'#4a2b14');
    wood.addColorStop(1,'#2e190a');
    ctx.fillStyle = wood;
    roundRect(ctx, table.x, table.y, table.w, table.h, 12);
    ctx.fill();

    // wood highlight
    ctx.save();
    ctx.strokeStyle = 'rgba(255,220,180,.18)';
    ctx.lineWidth = 2;
    roundRect(ctx, table.x+3, table.y+3, table.w-6, table.h-6, 10);
    ctx.stroke();
    ctx.restore();

    // felt
    var rail = Math.min(table.w, table.h)*0.055;
    var g = ctx.createRadialGradient(
      felt.x + felt.w/2, felt.y + felt.h*0.45, Math.min(felt.w,felt.h)*0.1,
      felt.x + felt.w/2, felt.y + felt.h*0.5, Math.max(felt.w,felt.h)*0.75
    );
    g.addColorStop(0,'#157347');
    g.addColorStop(1,'#0b3d24');
    ctx.fillStyle = g;
    ctx.fillRect(felt.x, felt.y, felt.w, felt.h);

    // felt inner shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.lineWidth = 6;
    ctx.strokeRect(felt.x+3, felt.y+3, felt.w-6, felt.h-6);
    ctx.restore();

    // diamond markers
    ctx.fillStyle = '#f1f5f9';
    var diamonds = [];
    for(var i=1;i<=3;i++){
      diamonds.push({x:felt.x + felt.w*i/4, y:table.y + rail/2});
      diamonds.push({x:felt.x + felt.w*i/4, y:table.y + table.h - rail/2});
    }
    for(var i=1;i<=2;i++){
      diamonds.push({x:table.x + rail/2, y:felt.y + felt.h*i/3});
      diamonds.push({x:table.x + table.w - rail/2, y:felt.y + felt.h*i/3});
    }
    diamonds.forEach(function(d){
      ctx.beginPath();
      ctx.arc(d.x, d.y, Math.max(2, rail*0.12), 0, Math.PI*2);
      ctx.fill();
    });

    // pockets
    pockets.forEach(function(p){
      ctx.save();
      var pg = ctx.createRadialGradient(p.x,p.y,pocketR*0.1,p.x,p.y,pocketR);
      pg.addColorStop(0,'#000');
      pg.addColorStop(0.7,'#0a0a0a');
      pg.addColorStop(1,'#1c1c1c');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p.x,p.y,pocketR,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
      // chrome rim
      ctx.strokeStyle = 'rgba(180,190,200,.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x,p.y,pocketR*0.92,0,Math.PI*2);
      ctx.stroke();
    });
  }

  function drawBall(b){
    if(!b.alive) return;
    var x = b.x, y = b.y, r = b.r;
    // shadow
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x + r*0.18, y + r*0.32, r*0.98, r*0.8, 0, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.fill();
    ctx.restore();

    if(b.num === 0){
      // cue
      var cg = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      cg.addColorStop(0,'#ffffff');
      cg.addColorStop(0.75,'#f1f5f9');
      cg.addColorStop(1,'#cbd5e1');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // highlight
      ctx.beginPath();
      ctx.arc(x - r*0.35, y - r*0.4, r*0.22, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fill();
      return;
    }

    var baseColor = BALL_COLORS[b.num] || '#888';
    var isStripe = b.num > 8;

    if(isStripe){
      var g1 = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      g1.addColorStop(0,'#ffffff');
      g1.addColorStop(0.7,'#f8fafc');
      g1.addColorStop(1,'#cbd5e1');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.clip();
      ctx.fillStyle = baseColor;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      // stripe shading
      var sg = ctx.createLinearGradient(x, y - r*0.55, x, y + r*0.55);
      sg.addColorStop(0,'rgba(255,255,255,.35)');
      sg.addColorStop(0.5,'rgba(255,255,255,0)');
      sg.addColorStop(1,'rgba(0,0,0,.25)');
      ctx.fillStyle = sg;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      var g2 = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      g2.addColorStop(0,'#ffffff');
      g2.addColorStop(0.12, baseColor);
      g2.addColorStop(0.75, baseColor);
      g2.addColorStop(1,'#000000');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // number circle
    var nr = r*0.44;
    ctx.beginPath();
    ctx.arc(x,y,nr,0,Math.PI*2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.15)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold ' + Math.max(6, Math.floor(r*0.7)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(b.num), x, y + 0.5);

    // gloss
    ctx.beginPath();
    ctx.ellipse(x - r*0.32, y - r*0.42, r*0.28, r*0.18, -0.5, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fill();
  }

  function drawCueStick(cue, dir, power, color){
    var pull = ballR*1.6 + power * maxPull * 0.7;
    var len = Math.min(felt.w, felt.h) * 0.42;
    var w = ballR * 0.32;
    var ang = Math.atan2(dir.y, dir.x);
    ctx.save();
    ctx.translate(cue.x, cue.y);
    ctx.rotate(ang);
    var sx = -(ballR + pull);
    var ex = sx - len;
    var g = ctx.createLinearGradient(sx,0,ex,0);
    g.addColorStop(0,'#f5e6c8');
    g.addColorStop(0.08,'#d9b98a');
    g.addColorStop(0.45,'#a06a3a');
    g.addColorStop(1,'#3a2410');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, -w);
    ctx.lineTo(ex, -w*0.55);
    ctx.lineTo(ex, w*0.55);
    ctx.lineTo(sx, w);
    ctx.closePath();
    ctx.fill();
    // wrap
    ctx.fillStyle = color;
    ctx.fillRect(sx - w*0.2, -w*0.95, w*0.7, w*1.9);
    // tip
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(sx, -w*0.9, w*0.45, w*1.8);
    // gloss on cue
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx, -w*0.4);
    ctx.lineTo(ex, -w*0.25);
    ctx.stroke();
    ctx.restore();
  }

  function drawAim(){
    var cue = cueBall();
    if(!cue || !cue.alive || isMoving || gameOver) return;
    var dir = null, power = 0, color = turn==='red' ? '#ff3b5c' : '#00b4ff';

    if(aiming && aimPointer){
      var dx = cue.x - aimPointer.x;
      var dy = cue.y - aimPointer.y;
      var dist = Math.sqrt(dx*dx+dy*dy);
      if(dist < 4) return;
      dir = { x: dx/dist, y: dy/dist };
      power = clamp(dist / maxPull, 0, 1);
    } else if(botPhase === 'pulling' && botPlan){
      dir = botPlan.dir;
      var prog = clamp((performance.now() - botStart) / 500, 0, 1);
      power = botPlan.power * prog;
    }
    if(!dir || power <= 0.02) return;

    var hit = rayCast(cue, dir, cue);
    var lineEnd;
    if(hit){
      lineEnd = { x: cue.x + dir.x * hit.t, y: cue.y + dir.y * hit.t };
    } else {
      lineEnd = { x: cue.x + dir.x * felt.w, y: cue.y + dir.y * felt.h };
    }

    // dashed aim line
    ctx.save();
    ctx.setLineDash([8,7]);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cue.x, cue.y);
    ctx.lineTo(lineEnd.x, lineEnd.y);
    ctx.stroke();
    ctx.restore();

    // ghost
    if(hit && hit.ball){
      var gx = cue.x + dir.x * (hit.t - ballR);
      var gy = cue.y + dir.y * (hit.t - ballR);
      ctx.beginPath();
      ctx.arc(gx, gy, ballR, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // deflection direction
      var tdx = hit.ball.x - gx, tdy = hit.ball.y - gy;
      var td = Math.sqrt(tdx*tdx+tdy*tdy) || 1;
      tdx/=td; tdy/=td;
      ctx.save();
      ctx.setLineDash([5,5]);
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.beginPath();
      ctx.moveTo(hit.ball.x, hit.ball.y);
      ctx.lineTo(hit.ball.x + tdx*felt.w*0.25, hit.ball.y + tdy*felt.h*0.25);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(lineEnd.x, lineEnd.y, ballR*0.7, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    drawCueStick(cue, dir, power, color);
  }

  function drawTrays(){
    var trayH = trayArea.h;
    var y = trayArea.y;
    var w = Math.min((W - 24)/2, 320);
    var leftX = 12;
    var rightX = W - 12 - w;

    function drawTray(x, label, color, nums, group){
      ctx.save();
      // wood tray
      var g = ctx.createLinearGradient(x, y, x, y+trayH);
      g.addColorStop(0,'#6f4324');
      g.addColorStop(1,'#2e190a');
      ctx.fillStyle = g;
      roundRect(ctx, x, y, w, trayH, 12);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      roundRect(ctx, x+1.5, y+1.5, w-3, trayH-3, 10);
      ctx.stroke();

      // label
      ctx.fillStyle = color;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var labelText = label;
      if(group) labelText += ' • ' + (group==='solid'?'СПЛОШНЫЕ':'ПОЛОСАТЫЕ');
      ctx.fillText(labelText, x+10, y+12);

      // ball miniatures
      var sr = Math.min(trayH*0.32, 9);
      var startX = x + 10;
      var maxPerRow = Math.floor((w - 20) / (sr*2.2));
      for(var i=0;i<nums.length;i++){
        var bx = startX + (i % maxPerRow) * sr*2.2 + sr;
        var by = y + 26 + Math.floor(i / maxPerRow) * sr*2.2 + sr;
        if(by > y + trayH - 4) break;
        var num = nums[i];
        var col = BALL_COLORS[num] || '#888';
        var isStripe = num>8;
        ctx.beginPath();
        ctx.arc(bx, by, sr, 0, Math.PI*2);
        ctx.fillStyle = isStripe ? '#f8fafc' : col;
        ctx.fill();
        if(isStripe){
          ctx.save();
          ctx.beginPath(); ctx.arc(bx,by,sr,0,Math.PI*2); ctx.clip();
          ctx.fillStyle = col;
          ctx.fillRect(bx-sr, by-sr*0.5, sr*2, sr);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(bx, by, sr*0.42, 0, Math.PI*2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.font = 'bold ' + Math.max(5, Math.floor(sr*0.85)) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(num), bx, by+0.5);
      }
      ctx.restore();
    }

    var redNums = redPottedByPlayer;
    var blueNums = bluePottedByPlayer;
    if(groups.red){
      redNums = Array.from(pocketedSet).filter(function(n){ return typeOf(n) === groups.red; });
    }
    if(groups.blue){
      blueNums = Array.from(pocketedSet).filter(function(n){ return typeOf(n) === groups.blue; });
    }

    drawTray(leftX, 'КРАСНЫЙ', '#ff3b5c', redNums, groups.red);
    drawTray(rightX, 'ГОЛУБОЙ', '#00b4ff', blueNums, groups.blue);
  }

  function drawTurnBanner(){
    var text = turn==='red' ? 'ХОД: КРАСНЫЙ' : (mode==='bot' ? 'ХОД: БОТ (ГОЛУБОЙ)' : 'ХОД: ГОЛУБОЙ');
    var color = turn==='red' ? '#ff3b5c' : '#00b4ff';
    ctx.save();
    ctx.font = 'bold 14px sans-serif';
    var tw = ctx.measureText(text).width;
    var bw = tw + 34;
    var bh = 30;
    var bx = (W - bw)/2;
    var by = table.y - bh - 2;
    if(by < 2) by = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = 'rgba(15,19,32,.92)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W/2, by + bh/2 + 0.5);
    ctx.restore();
  }

  function draw(){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    drawTable();
    for(var i=0;i<balls.length;i++) drawBall(balls[i]);
    if(!isMoving) drawAim();
    drawTurnBanner();
    drawTrays();
  }

  /* ---- RESULT ---- */
  function showResult(w){
    var title = w==='red' ? 'ПОБЕДА КРАСНОГО!' : 'ПОБЕДА ГОЛУБОГО!';
    if(w==='blue' && mode==='bot') title = 'ПОБЕДА БОТА!';
    resultOverlay.querySelector('#bl-result-title').textContent = title;
    resultOverlay.querySelector('#bl-result-sub').textContent = '8-Ball завершён';
    resultOverlay.style.display = 'flex';
    haptic('heavy');
    pushTurn(title, w==='red'?'#ff3b5c':'#00b4ff');
  }

  resultOverlay.querySelector('#bl-replay').addEventListener('click', function(){
    haptic('medium');
    resetGame();
  });

  /* ---- UPDATE LOOP ---- */
  function update(now){
    rafId = requestAnimationFrame(update);
    if(!lastTime) lastTime = now;
    var dt = (now - lastTime) / 16.667;
    lastTime = now;
    if(dt > 2.5) dt = 2.5;
    if(dt < 0.1) dt = 0.1;

    if(!gameOver){
      if(isMoving){
        stepPhysics(dt);
        if(!anyBallMoving()){
          isMoving = false;
          for(var i=0;i<balls.length;i++){ balls[i].vx = 0; balls[i].vy = 0; }
          resolveShot();
          cueVisible = true;
        }
      } else {
        // bot scheduler
        if(mode==='bot' && turn==='blue'){
          if(botPhase==='thinking'){
            if(now - botStart > 600){
              planBotShot();
              if(botPlan){
                botPhase = 'pulling';
                botStart = now;
              } else {
                botPhase = 'idle';
              }
            }
          } else if(botPhase==='pulling'){
            if(now - botStart > 520){
              shoot(botPlan.dir, botPlan.power);
              botPhase = 'idle';
              botPlan = null;
            }
          } else if(botPhase==='idle'){
            botPhase = 'thinking';
            botStart = now;
          }
        }
      }
    }
    draw();
  }

  /* ---- INPUT ---- */
  function canHumanAim(){
    if(gameOver || isMoving || aiming) return false;
    if(turn==='red') return true;
    if(mode==='pvp' && turn==='blue') return true;
    return false;
  }

  function pointerPos(e){
    var r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left), y: (e.clientY - r.top) };
  }

  function onDown(e){
    if(!canHumanAim()) return;
    var cue = cueBall();
    if(!cue || !cue.alive) return;
    aiming = true;
    aimPointer = pointerPos(e);
    try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  }
  function onMove(e){
    if(!aiming) return;
    aimPointer = pointerPos(e);
    e.preventDefault();
  }
  function onUp(e){
    if(!aiming) return;
    aiming = false;
    var cue = cueBall();
    if(!cue || !aimPointer) return;
    var dx = cue.x - aimPointer.x;
    var dy = cue.y - aimPointer.y;
    var dist = Math.sqrt(dx*dx + dy*dy);
    if(dist < 5) return;
    var power = clamp(dist / maxPull, 0, 1);
    shoot({ x: dx/dist, y: dy/dist }, power);
    aimPointer = null;
    e.preventDefault();
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('touchstart', function(e){ e.preventDefault(); }, {passive:false});
  canvas.addEventListener('touchmove', function(e){ e.preventDefault(); }, {passive:false});

  /* ---- RESIZE ---- */
  function resize(){
    var r = wrap.getBoundingClientRect();
    var w = Math.floor(r.width || window.innerWidth || 320);
    var h = Math.floor(r.height || window.innerHeight || 480);
    if(w < 10) w = window.innerWidth || 320;
    if(h < 10) h = window.innerHeight || 480;
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = w; H = h;
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr,0,0,dpr,0,0);
    resetGame();
  }

  var resizeT = null;
  function onResize(){
    clearTimeout(resizeT);
    resizeT = setTimeout(resize, 120);
  }
  window.addEventListener('resize', onResize);

  /* ---- INIT ---- */
  requestAnimationFrame(function(){
    resize();
    rafId = requestAnimationFrame(update);
  });

  /* ---- CLEANUP ---- */
  return function cleanup(){
    if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
    if(resizeT) clearTimeout(resizeT);
    window.removeEventListener('resize', onResize);
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    try{ wrap.remove(); }catch(e){}
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('billiard', startBilliard);
}

})();
