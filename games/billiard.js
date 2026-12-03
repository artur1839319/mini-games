(function(){
'use strict';

function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function normalize(x,y){ var d=Math.hypot(x,y); return d<0.0001?{x:0,y:0}:{x:x/d,y:y/d}; }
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

var P_COLORS = { red:'#ff3b5c', blue:'#00b4ff', green:'#22c55e', orange:'#f97316' };
var P_NAMES = { red:'Красный', blue:'Голубой', green:'Зелёный', orange:'Оранжевый' };
var P_EMOJI = { red:'🔴', blue:'🔵', green:'🟢', orange:'🟠' };
var SOLID_COLORS = { 1:'#facc15', 2:'#2563eb', 3:'#dc2626', 4:'#7c3aed', 5:'#f97316', 6:'#16a34a', 7:'#991b1b' };
var STRIPE_COLORS = { 9:'#facc15', 10:'#2563eb', 11:'#dc2626', 12:'#7c3aed', 13:'#f97316', 14:'#16a34a', 15:'#991b1b' };

function startBilliard(api){
  var container = (api && api.domContainer) || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  /* ============ STYLES ============ */
  if(!document.getElementById('billiard-styles')){
    var st = document.createElement('style');
    st.id = 'billiard-styles';
    st.textContent = ''
      + '.billiard-wrap{position:absolute;inset:0;touch-action:none;overflow:hidden;background:#0f172a}'
      + '.billiard-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
      + '.billiard-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.55);backdrop-filter:blur(10px);padding:20px;z-index:20;touch-action:none}'
      + '.billiard-card{background:#fff;border-radius:24px;padding:26px 20px;max-width:380px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(14,165,233,.25),inset 0 2px 0 #fff;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}'
      + '.billiard-card h2{font-size:24px;font-weight:900;color:#0f172a;margin-bottom:6px}'
      + '.billiard-card p{font-size:13px;color:#64748b;margin-bottom:18px;line-height:1.4}'
      + '.billiard-btn{width:100%;border:none;border-radius:16px;padding:16px 20px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;letter-spacing:.3px;margin-bottom:12px;text-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .07s ease,border-bottom-width .07s ease;display:block}'
      + '.billiard-btn:active{transform:translateY(4px);border-bottom-width:1px!important}'
      + '.billiard-btn small{display:block;font-size:11px;font-weight:600;opacity:.85;margin-top:4px;text-shadow:none}'
      + '.billiard-btn.blue{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(14,165,233,.3)}'
      + '.billiard-btn.red{background:linear-gradient(180deg,#fb7185,#f43f5e);border-bottom:5px solid #9f1239;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(244,63,94,.3)}'
      + '.billiard-btn.gold{background:linear-gradient(180deg,#fcd34d,#f59e0b);border-bottom:5px solid #b45309;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 8px 16px rgba(245,158,11,.35);color:#451a03;text-shadow:0 1px 0 rgba(255,255,255,.3)}'
      + '.billiard-btn.gray{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:5px solid #94a3b8;box-shadow:inset 0 2px 0 #fff,0 4px 10px rgba(100,116,139,.2);color:#334155;text-shadow:none}'
      + '.billiard-btn:last-child{margin-bottom:0}';
    document.head.appendChild(st);
  }

  /* ============ DOM ============ */
  var wrap = document.createElement('div');
  wrap.className = 'billiard-wrap';
  var canvas = document.createElement('canvas');
  canvas.className = 'billiard-canvas';
  wrap.appendChild(canvas);
  container.appendChild(wrap);
  var ctx = canvas.getContext('2d');

  var modeOverlay = document.createElement('div');
  modeOverlay.className = 'billiard-overlay';
  wrap.appendChild(modeOverlay);

  var resultOverlay = document.createElement('div');
  resultOverlay.className = 'billiard-overlay';
  resultOverlay.style.display = 'none';
  wrap.appendChild(resultOverlay);

  /* ============ SCORE / TURN ============ */
  function pushScore(r,b){
    if(api && typeof api.setScore === 'function'){ api.setScore(r,b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(r,b); }
  }
  function pushTurn(text, color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text, color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text, color); }
  }

  /* ============ STATE ============ */
  var W = 0, H = 0, dpr = 1;
  var table = { x:0, y:0, w:0, h:0 };
  var felt = { x:0, y:0, w:0, h:0 };
  var pockets = [];
  var ballR = 10, pocketR = 20, captureR = 16;
  var startCuePos = { x:0, y:0 };
  var trayY = 0, trayH = 70;
  var maxPull = 120;
  var isPortrait = false;

  var gameMode = null;
  var players = [];
  var balls = [];
  var turn = null;
  var isMoving = false;
  var gameOver = false;
  var shotShooter = null;
  var pottedThisShot = [];
  var cueBall = null;

  var aiming = false;
  var aimStart = null;
  var aimCur = null;
  var aimDir = null;
  var aimPower = 0;

  var botPhase = 'idle';
  var botStart = 0;
  var botPlan = null;
  var botTimer = null;

  var notification = null;
  var rafId = null;
  var lastTime = 0;

  /* ============ RESIZE ============ */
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
    computeLayout();
  }

  function computeLayout(){
    isPortrait = W < H * 1.05;
    trayH = gameMode === 'ffa' ? 78 : 70;
    var topPad = 42;
    var availW = W - 12;
    var availH = H - topPad - trayH - 24;
    if(availW < 60) availW = W - 4;
    if(availH < 60) availH = Math.max(60, H - trayH - 4);

    var tw, th;
    if(isPortrait){
      th = Math.min(availH, availW * 1.6);
      tw = th / 1.6;
    } else {
      tw = Math.min(availW, availH * 1.6);
      th = tw / 1.6;
    }
    table.x = (W - tw) / 2;
    table.y = topPad + (availH - th) / 2;
    table.w = tw;
    table.h = th;

    var rail = Math.max(6, Math.min(tw,th) * 0.055);
    felt.x = table.x + rail;
    felt.y = table.y + rail;
    felt.w = table.w - rail*2;
    felt.h = table.h - rail*2;

    ballR = Math.max(5, Math.min(felt.w, felt.h) * 0.026);
    pocketR = ballR * 2.15;
    captureR = ballR * 1.55;
    maxPull = Math.min(felt.w, felt.h) * 0.4;

    pockets = [];
    if(isPortrait){
      pockets.push({x:felt.x, y:felt.y});
      pockets.push({x:felt.x+felt.w, y:felt.y});
      pockets.push({x:felt.x, y:felt.y+felt.h});
      pockets.push({x:felt.x+felt.w, y:felt.y+felt.h});
      pockets.push({x:felt.x, y:felt.y+felt.h/2});
      pockets.push({x:felt.x+felt.w, y:felt.y+felt.h/2});
      startCuePos = { x:felt.x+felt.w/2, y:felt.y+felt.h*0.82 };
    } else {
      pockets.push({x:felt.x, y:felt.y});
      pockets.push({x:felt.x+felt.w, y:felt.y});
      pockets.push({x:felt.x, y:felt.y+felt.h});
      pockets.push({x:felt.x+felt.w, y:felt.y+felt.h});
      pockets.push({x:felt.x+felt.w/2, y:felt.y});
      pockets.push({x:felt.x+felt.w/2, y:felt.y+felt.h});
      startCuePos = { x:felt.x+felt.w*0.18, y:felt.y+felt.h/2 };
    }

    trayY = H - trayH - 6;
  }

  /* ============ BALL ============ */
  function makeBall(num, x, y, type, color, owner){
    return {
      num:num, x:x, y:y, vx:0, vy:0, r:ballR,
      alive:true, type:type, color:color, owner:owner||null
    };
  }

  /* ============ MODE SELECTOR ============ */
  function showModeSelector(){
    resultOverlay.style.display = 'none';
    modeOverlay.style.display = 'flex';
    modeOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'billiard-card';
    var h = document.createElement('h2');
    h.textContent = '🎱 Бильярд';
    card.appendChild(h);
    var p = document.createElement('p');
    p.textContent = 'Выбери формат партии';
    card.appendChild(p);

    function addBtn(mode, cls, title, sub){
      var b = document.createElement('button');
      b.className = 'billiard-btn ' + cls;
      b.innerHTML = title + '<small>' + sub + '</small>';
      b.addEventListener('click', function(){
        haptic('medium');
        startMatch(mode);
      });
      card.appendChild(b);
    }
    addBtn('bot','blue','1 НА 1 ПРОТИВ БОТА','Сразись с умным ИИ');
    addBtn('pvp','red','1 НА 1 (ДВА ИГРОКА)','Красный против Синего');
    addBtn('ffa','gold','КАЖДЫЙ САМ ЗА СЕБЯ','4 игрока · кто больше забьёт');

    modeOverlay.appendChild(card);
  }

  /* ============ START MATCH ============ */
  function startMatch(mode){
    gameMode = mode;
    modeOverlay.style.display = 'none';
    resultOverlay.style.display = 'none';
    computeLayout();
    initPlayers();
    initBalls();
    pickRandomTurn();
    isMoving = false;
    aiming = false;
    gameOver = false;
    shotShooter = null;
    pottedThisShot = [];
    notification = null;
    botPhase = 'idle';
    botPlan = null;
    if(botTimer){ clearTimeout(botTimer); botTimer = null; }
    pushScore(0, 0);
    updateTurnUI();
    maybeStartBot();
    if(!rafId) startLoop();
  }

  function initPlayers(){
    players = [];
    if(gameMode === 'bot'){
      players.push({ id:'red', name:P_NAMES.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, group:'solid', score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:true, group:'stripe', score:0, potted:[] });
    } else if(gameMode === 'pvp'){
      players.push({ id:'red', name:P_NAMES.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, group:'solid', score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:false, group:'stripe', score:0, potted:[] });
    } else {
      players.push({ id:'red', name:P_NAMES.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:true, score:0, potted:[] });
      players.push({ id:'green', name:P_NAMES.green, color:P_COLORS.green, emoji:P_EMOJI.green, isBot:true, score:0, potted:[] });
      players.push({ id:'orange', name:P_NAMES.orange, color:P_COLORS.orange, emoji:P_EMOJI.orange, isBot:true, score:0, potted:[] });
    }
  }

  function initBalls(){
    balls = [];
    cueBall = makeBall(0, startCuePos.x, startCuePos.y, 'cue', '#ffffff', null);
    balls.push(cueBall);
    var layout, spacing = ballR * 2.08;
    if(gameMode === 'ffa'){
      var ffaLayout = [[1],[2,3],[4,5,6],[7,8,9],[10,11,12]];
      var cx, apexY, rowStep, by, bx;
      if(isPortrait){
        cx = felt.x + felt.w * 0.5;
        apexY = felt.y + felt.h * 0.5;
        rowStep = felt.h * 0.055;
      } else {
        apexY = felt.y + felt.h * 0.5;
        cx = felt.x + felt.w * 0.65;
        rowStep = felt.w * 0.05;
      }
      for(var r = 0; r < ffaLayout.length; r++){
        var nums = ffaLayout[r];
        for(var i = 0; i < nums.length; i++){
          var n = nums[i];
          var owner;
          if(n <= 3) owner = 'red';
          else if(n <= 6) owner = 'blue';
          else if(n <= 9) owner = 'green';
          else owner = 'orange';
          var off = (i - (nums.length - 1) / 2) * spacing;
          if(isPortrait){
            bx = cx + off;
            by = apexY - r * rowStep;
          } else {
            bx = cx + r * rowStep;
            by = apexY + off;
          }
          balls.push(makeBall(n, bx, by, 'player', P_COLORS[owner], owner));
        }
      }
    } else {
      var standardLayout = [[1],[2,3],[4,8,5],[6,9,10,7],[11,12,13,14,15]];
      var cx2, apexY2, rowStep2;
      if(isPortrait){
        cx2 = felt.x + felt.w * 0.5;
        apexY2 = felt.y + felt.h * 0.52;
        rowStep2 = felt.h * 0.055;
      } else {
        apexY2 = felt.y + felt.h * 0.5;
        cx2 = felt.x + felt.w * 0.65;
        rowStep2 = felt.w * 0.05;
      }
      for(var r2 = 0; r2 < standardLayout.length; r2++){
        var nums2 = standardLayout[r2];
        for(var i2 = 0; i2 < nums2.length; i2++){
          var n2 = nums2[i2];
          var type, color, owner2;
          if(n2 === 8){ type = 'eight'; color = '#111111'; owner2 = null; }
          else if(n2 <= 7){ type = 'solid'; color = SOLID_COLORS[n2]; owner2 = 'red'; }
          else { type = 'stripe'; color = STRIPE_COLORS[n2]; owner2 = 'blue'; }
          var off2 = (i2 - (nums2.length - 1) / 2) * spacing;
          var bx2, by2;
          if(isPortrait){
            bx2 = cx2 + off2;
            by2 = apexY2 - r2 * rowStep2;
          } else {
            bx2 = cx2 + r2 * rowStep2;
            by2 = apexY2 + off2;
          }
          balls.push(makeBall(n2, bx2, by2, type, color, owner2));
        }
      }
    }
  }

  function pickRandomTurn(){
    var arr = players.filter(function(p){ return !p.isBot; });
    if(arr.length === 0) arr = players;
    var chosen = arr[Math.floor(Math.random() * arr.length)];
    turn = chosen.id;
  }

  function currentPlayer(){
    for(var i=0;i<players.length;i++) if(players[i].id===turn) return players[i];
    return players[0];
  }

  function updateTurnUI(){
    var p = currentPlayer();
    var suffix = (p.isBot ? 'Бот (' + p.name + ')' : p.name);
    pushTurn('Ход ' + (p.isBot ? 'бота (' + p.name + ')' : p.name), p.color);
  }

  function maybeStartBot(){
    var p = currentPlayer();
    if(p && p.isBot && !isMoving && !gameOver){
      botPhase = 'thinking';
      botStart = performance.now();
    }
  }

  /* ============ NOTIFICATION ============ */
  function notify(text, color){
    notification = { text:text, color:color, start:performance.now(), duration:2200 };
  }

  /* ============ SHOOT ============ */
  function shoot(dir, power){
    if(isMoving || gameOver) return;
    if(!cueBall || !cueBall.alive) return;
    var speed = 550 + power * 1250;
    cueBall.vx = dir.x * speed;
    cueBall.vy = dir.y * speed;
    isMoving = true;
    shotShooter = turn;
    pottedThisShot = [];
    haptic('medium');
  }

  /* ============ PHYSICS ============ */
  function stepPhysics(dt){
    var MAX_SPEED = 2400;
    var FRICTION = 1.25;
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for(var i2=0;i2<balls.length;i2++){
      var b2 = balls[i2];
      if(!b2.alive) continue;
      var L = felt.x + b2.r, R = felt.x + felt.w - b2.r;
      var T = felt.y + b2.r, B = felt.y + felt.h - b2.r;
      if(b2.x < L){ b2.x = L; b2.vx = -b2.vx * 0.83; }
      else if(b2.x > R){ b2.x = R; b2.vx = -b2.vx * 0.83; }
      if(b2.y < T){ b2.y = T; b2.vy = -b2.vy * 0.83; }
      else if(b2.y > B){ b2.y = B; b2.vy = -b2.vy * 0.83; }
    }
    for(var i3=0;i3<balls.length;i3++){
      var a = balls[i3];
      if(!a.alive) continue;
      for(var j=i3+1;j<balls.length;j++){
        var b3 = balls[j];
        if(!b3.alive) continue;
        var dx = b3.x - a.x, dy = b3.y - a.y;
        var d2 = dx*dx + dy*dy;
        var minD = a.r + b3.r;
        if(d2 < minD*minD && d2 > 0.0001){
          var d = Math.sqrt(d2);
          var nx = dx/d, ny = dy/d;
          var overlap = minD - d;
          a.x -= nx*overlap*0.5; a.y -= ny*overlap*0.5;
          b3.x += nx*overlap*0.5; b3.y += ny*overlap*0.5;
          var rvx = b3.vx - a.vx, rvy = b3.vy - a.vy;
          var vn = rvx*nx + rvy*ny;
          if(vn < 0){
            var j2 = -(1 + 0.94) * vn / 2;
            a.vx -= j2*nx; a.vy -= j2*ny;
            b3.vx += j2*nx; b3.vy += j2*ny;
            if(Math.abs(vn) > 250) haptic('light');
          }
        }
      }
    }
    var decay = Math.exp(-FRICTION * dt);
    for(var i4=0;i4<balls.length;i4++){
      var b4 = balls[i4];
      if(!b4.alive) continue;
      b4.vx *= decay; b4.vy *= decay;
      var sp = Math.hypot(b4.vx, b4.vy);
      if(sp > MAX_SPEED){ var k = MAX_SPEED/sp; b4.vx *= k; b4.vy *= k; }
      if(sp < 8){ b4.vx = 0; b4.vy = 0; }
    }
    for(var i5=0;i5<balls.length;i5++){
      var b5 = balls[i5];
      if(!b5.alive) continue;
      for(var pi=0;pi<pockets.length;pi++){
        var pk = pockets[pi];
        var pdx = b5.x - pk.x, pdy = b5.y - pk.y;
        if(pdx*pdx + pdy*pdy < captureR*captureR){
          pocketBall(b5);
          break;
        }
      }
    }
  }

  function anyBallMoving(){
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(b.alive && (b.vx !== 0 || b.vy !== 0)) return true;
    }
    return false;
  }

  /* ============ POCKET ============ */
  function pocketBall(b){
    if(!b.alive) return;
    b.alive = false;
    b.vx = 0; b.vy = 0;
    haptic('light');
    if(b.type === 'cue'){
      pottedThisShot.push({ num:0, isCue:true, ball:b });
      return;
    }
    pottedThisShot.push({ num:b.num, ball:b, owner:b.owner, type:b.type });
  }

  function findCueSpot(){
    var base = startCuePos;
    var cands = [base];
    for(var ring=1;ring<8;ring++){
      for(var a=0;a<8;a++){
        var ang = a*Math.PI/4;
        cands.push({x:base.x+Math.cos(ang)*ring*ballR*2.4, y:base.y+Math.sin(ang)*ring*ballR*2.4});
      }
    }
    for(var i=0;i<cands.length;i++){
      var p = cands[i];
      if(p.x < felt.x+ballR || p.x > felt.x+felt.w-ballR) continue;
      if(p.y < felt.y+ballR || p.y > felt.y+felt.h-ballR) continue;
      var ok = true;
      for(var j=0;j<balls.length;j++){
        var b = balls[j];
        if(!b.alive || b === cueBall) continue;
        var dx = b.x-p.x, dy = b.y-p.y;
        if(dx*dx + dy*dy < (ballR*2.1)*(ballR*2.1)){ ok = false; break; }
      }
      if(ok) return p;
    }
    return base;
  }

  function resetCueBall(){
    if(!cueBall) return;
    var spot = findCueSpot();
    cueBall.x = spot.x;
    cueBall.y = spot.y;
    cueBall.vx = 0; cueBall.vy = 0;
    cueBall.alive = true;
  }

  /* ============ SHOT RESOLUTION ============ */
  function ballsLeftFor(player){
    if(!player.group) return 0;
    var count = 0;
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive) continue;
      if(b.type === 'eight') continue;
      if(b.type === player.group) count++;
    }
    return count;
  }

  function eightAlive(){
    for(var i=0;i<balls.length;i++) if(balls[i].alive && balls[i].type === 'eight') return true;
    return false;
  }

  function resolveShot(){
    if(!shotShooter){ isMoving = false; return; }
    var shooter = shotShooter;
    var shooterPlayer = players.filter(function(p){ return p.id === shooter; })[0];
    if(!shooterPlayer){ isMoving = false; return; }
    var anyPotted = false;
    var cuePotted = false;
    var ownPotted = 0;
    var oppPotted = 0;
    var eightPotted = false;
    var ffaPots = 0;

    if(gameMode === 'ffa'){
      for(var i=0;i<pottedThisShot.length;i++){
        var rec = pottedThisShot[i];
        if(rec.isCue){ cuePotted = true; continue; }
        if(rec.owner === shooter){
          ownPotted++;
          shooterPlayer.score++;
          shooterPlayer.potted.push(rec.num);
          notify(P_EMOJI[shooter] + ' ' + P_NAMES[shooter] + ' забил №' + rec.num, shooterPlayer.color);
        } else {
          oppPotted++;
          ffaPots++;
          shooterPlayer.score++;
          shooterPlayer.potted.push(rec.num);
          notify(P_EMOJI[shooter] + ' ' + P_NAMES[shooter] + ' забил №' + rec.num, shooterPlayer.color);
        }
        anyPotted = true;
      }
      if(cuePotted){
        notify('⚠️ ' + P_NAMES[shooter] + ' уронил биток', '#f59e0b');
      }
      refreshScores();
      advanceTurnFFA(anyPotted, cuePotted);
    } else {
      for(var i2=0;i2<pottedThisShot.length;i2++){
        var rec2 = pottedThisShot[i2];
        if(rec2.isCue){ cuePotted = true; continue; }
        if(rec2.type === 'eight'){ eightPotted = true; anyPotted = true; continue; }
        if(rec2.owner === shooter){
          ownPotted++;
          var redP = players[0], blueP = players[1];
          if(shooter === 'red'){ redP.potted.push(rec2.num); }
          else { blueP.potted.push(rec2.num); }
          notify(P_EMOJI[shooter] + ' ' + P_NAMES[shooter] + ' забил №' + rec2.num, shooterPlayer.color);
        } else {
          oppPotted++;
          if(shooter === 'red'){ players[1].potted.push(rec2.num); }
          else { players[0].potted.push(rec2.num); }
          notify('❌ ' + P_NAMES[shooter] + ' забил чужой №' + rec2.num, '#f59e0b');
        }
        anyPotted = true;
      }
      if(cuePotted) notify('⚠️ ' + P_NAMES[shooter] + ' уронил биток', '#f59e0b');
      refreshScores();

      if(eightPotted){
        var cleared = ballsLeftFor(shooterPlayer) === 0;
        var winner;
        if(cleared && !cuePotted && oppPotted === 0){
          winner = shooter;
        } else {
          winner = (shooter === 'red') ? 'blue' : 'red';
        }
        finishGame1v1(winner);
        return;
      }

      var foul = cuePotted || oppPotted > 0;
      if(foul){
        resetCueBall();
        turn = (shooter === 'red') ? 'blue' : 'red';
      } else if(ownPotted > 0){
        turn = shooter;
      } else {
        turn = (shooter === 'red') ? 'blue' : 'red';
      }
      if(clearedGroupsEmpty() && !eightPotted){
        // both groups not empty; keep playing
      }
      updateTurnUI();
      refreshScores();
      maybeStartBot();
    }
    pottedThisShot = [];
    shotShooter = null;
    isMoving = false;
  }

  function advanceTurnFFA(anyPotted, cuePotted){
    var idx = 0;
    for(var i=0;i<players.length;i++) if(players[i].id === turn) idx = i;
    if(cuePotted) resetCueBall();
    if(!anyPotted || cuePotted){
      idx = (idx + 1) % players.length;
      turn = players[idx].id;
    }
    updateTurnUI();
    var totalPotted = 0;
    for(var k=0;k<balls.length;k++) if(!balls[k].alive && balls[k].type !== 'cue') totalPotted++;
    var totalColored = 12;
    if(totalPotted >= totalColored){
      var best = players[0];
      for(var p=1;p<players.length;p++) if(players[p].score > best.score) best = players[p];
      finishGameFFA(best);
      return;
    }
    maybeStartBot();
  }

  function clearedGroupsEmpty(){
    var rLeft = ballsLeftFor(players[0]);
    var bLeft = ballsLeftFor(players[1]);
    return rLeft === 0 || bLeft === 0;
  }

  function refreshScores(){
    if(gameMode === 'ffa'){
      pushScore(players[0].score, players[1].score);
    } else {
      var rP = players[0], bP = players[1];
      var r = 0, b = 0;
      for(var i=0;i<balls.length;i++){
        var ball = balls[i];
        if(ball.alive || ball.type === 'cue' || ball.type === 'eight') continue;
        if(ball.type === 'solid') r++;
        else if(ball.type === 'stripe') b++;
      }
      pushScore(r, b);
    }
  }

  function finishGame1v1(winner){
    gameOver = true;
    isMoving = false;
    var wname = P_NAMES[winner];
    showResult('Победа ' + wname + '!', '8-Ball завершён');
    haptic('heavy');
  }

  function finishGameFFA(winner){
    gameOver = true;
    isMoving = false;
    showResult(P_NAMES[winner.id] + ' побеждает!', 'Счёт: ' + winner.score + ' шаров');
    haptic('heavy');
  }

  /* ============ RESULT OVERLAY ============ */
  function showResult(title, sub){
    resultOverlay.style.display = 'flex';
    resultOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'billiard-card';
    var h = document.createElement('h2');
    h.textContent = title;
    card.appendChild(h);
    var p = document.createElement('p');
    p.textContent = sub || '';
    card.appendChild(p);
    var b1 = document.createElement('button');
    b1.className = 'billiard-btn blue';
    b1.textContent = 'ИГРАТЬ СНОВА';
    b1.addEventListener('click', function(){
      haptic('medium');
      resultOverlay.style.display = 'none';
      startMatch(gameMode);
    });
    card.appendChild(b1);
    var b2 = document.createElement('button');
    b2.className = 'billiard-btn gray';
    b2.textContent = 'СМЕНИТЬ РЕЖИМ';
    b2.addEventListener('click', function(){
      haptic('medium');
      resultOverlay.style.display = 'none';
      gameOver = true;
      showModeSelector();
    });
    card.appendChild(b2);
    resultOverlay.appendChild(card);
  }

  /* ============ BOT ============ */
  function planBotShot(){
    if(!cueBall || !cueBall.alive) return null;
    var me = currentPlayer();
    if(!me) return null;
    var targets = [];
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive || b === cueBall) continue;
      if(b.type === 'eight'){
        if(gameMode === 'ffa') continue;
        if(ballsLeftFor(me) === 0) targets.push(b);
        continue;
      }
      if(gameMode === 'ffa'){
        if(b.owner === me.id) targets.push(b);
      } else {
        if(b.type === me.group) targets.push(b);
      }
    }
    if(targets.length === 0){
      for(var j=0;j<balls.length;j++){
        if(balls[j].alive && balls[j] !== cueBall) targets.push(balls[j]);
      }
    }
    if(targets.length === 0) return null;

    var best = null;
    for(var ti=0;ti<targets.length;ti++){
      var t = targets[ti];
      for(var pi=0;pi<pockets.length;pi++){
        var pk = pockets[pi];
        var tpdx = pk.x - t.x, tpdy = pk.y - t.y;
        var tpd = Math.hypot(tpdx, tpdy);
        if(tpd < 1) continue;
        var tnx = tpdx / tpd, tny = tpdy / tpd;
        var gx = t.x - tnx * (cueBall.r + t.r);
        var gy = t.y - tny * (cueBall.r + t.r);
        var cdx = gx - cueBall.x, cdy = gy - cueBall.y;
        var cd = Math.hypot(cdx, cdy);
        if(cd < 1) continue;
        var cnx = cdx / cd, cny = cdy / cd;
        var align = cnx*tnx + cny*tny;
        if(align < 0.3) continue;
        var score = align*100 - cd*0.08 - tpd*0.06 + Math.random()*3;
        if(!best || score > best.score){
          best = { score:score, dir:{x:cnx,y:cny}, dist:cd };
        }
      }
    }
    if(!best){
      var t0 = targets[0];
      var dx = t0.x - cueBall.x, dy = t0.y - cueBall.y;
      var d = Math.hypot(dx, dy) || 1;
      best = { dir:{x:dx/d, y:dy/d}, dist:d };
    }
    var power = clamp(0.42 + best.dist / (Math.min(felt.w,felt.h) * 0.9), 0.3, 1);
    return { dir: best.dir, power: power };
  }

  function updateBot(now){
    if(gameMode !== 'bot' && gameMode !== 'ffa') return;
    var p = currentPlayer();
    if(!p || !p.isBot || isMoving || gameOver) return;
    if(botPhase === 'thinking'){
      if(now - botStart > 600){
        botPlan = planBotShot();
        if(botPlan){
          botPhase = 'pulling';
          botStart = now;
        } else {
          botPhase = 'idle';
        }
      }
    } else if(botPhase === 'pulling'){
      var prog = clamp((now - botStart) / 550, 0, 1);
      aimDir = botPlan.dir;
      aimPower = botPlan.power * prog;
      if(prog >= 1){
        var dir = botPlan.dir, power = botPlan.power;
        botPhase = 'idle';
        botPlan = null;
        aimDir = null;
        aimPower = 0;
        shoot(dir, power);
      }
    }
  }

  /* ============ AIM CAST ============ */
  function castAim(origin, dir){
    var best = null;
    for(var i=0;i<balls.length;i++){
      var b = balls[i];
      if(!b.alive || b === cueBall) continue;
      var ox = b.x - origin.x, oy = b.y - origin.y;
      var t_ca = ox*dir.x + oy*dir.y;
      if(t_ca < 0) continue;
      var d2 = ox*ox + oy*oy - t_ca*t_ca;
      var sum_r = cueBall.r + b.r;
      if(d2 > sum_r*sum_r) continue;
      var thc = Math.sqrt(sum_r*sum_r - d2);
      var t = t_ca - thc;
      if(t < 0) continue;
      if(!best || t < best.t) best = { t:t, ball:b };
    }
    var wallT = Infinity;
    if(dir.x > 0.0001) wallT = Math.min(wallT, (felt.x + felt.w - cueBall.r - origin.x) / dir.x);
    if(dir.x < -0.0001) wallT = Math.min(wallT, (felt.x + cueBall.r - origin.x) / dir.x);
    if(dir.y > 0.0001) wallT = Math.min(wallT, (felt.y + felt.h - cueBall.r - origin.y) / dir.y);
    if(dir.y < -0.0001) wallT = Math.min(wallT, (felt.y + cueBall.r - origin.y) / dir.y);
    if(best && best.t < wallT){
      return { ghost:{x:origin.x + dir.x*best.t, y:origin.y + dir.y*best.t}, ball:best.ball };
    }
    if(wallT === Infinity) wallT = 0;
    return { ghost:{x:origin.x + dir.x*wallT, y:origin.y + dir.y*wallT}, wall:true };
  }

  /* ============ RENDER ============ */
  function drawTable(){
    var rail = Math.max(6, Math.min(table.w, table.h) * 0.055);
    var woodG = ctx.createLinearGradient(table.x, table.y, table.x, table.y+table.h);
    woodG.addColorStop(0, '#6f4324');
    woodG.addColorStop(0.5, '#4a2b14');
    woodG.addColorStop(1, '#2e190a');
    ctx.fillStyle = woodG;
    roundRect(ctx, table.x, table.y, table.w, table.h, rail*0.9);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,220,180,.15)';
    ctx.lineWidth = 2;
    roundRect(ctx, table.x+3, table.y+3, table.w-6, table.h-6, rail*0.75);
    ctx.stroke();
    ctx.restore();

    var feltG = ctx.createRadialGradient(
      felt.x + felt.w*0.5, felt.y + felt.h*0.45, Math.min(felt.w,felt.h)*0.1,
      felt.x + felt.w*0.5, felt.y + felt.h*0.5, Math.max(felt.w,felt.h)*0.7
    );
    feltG.addColorStop(0, '#157347');
    feltG.addColorStop(1, '#0b3d24');
    ctx.fillStyle = feltG;
    ctx.fillRect(felt.x, felt.y, felt.w, felt.h);

    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(felt.x+2, felt.y+2, felt.w-4, felt.h-4);
    ctx.restore();

    // diamond markers
    ctx.fillStyle = '#f1f5f9';
    var dR = Math.max(2, rail * 0.12);
    for(var i=1;i<=3;i++){
      if(isPortrait){
        var y = felt.y + felt.h * i/4;
        ctx.beginPath(); ctx.arc(table.x + rail/2, y, dR, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(table.x + table.w - rail/2, y, dR, 0, Math.PI*2); ctx.fill();
      } else {
        var x = felt.x + felt.w * i/4;
        ctx.beginPath(); ctx.arc(x, table.y + rail/2, dR, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x, table.y + table.h - rail/2, dR, 0, Math.PI*2); ctx.fill();
      }
    }
    for(var j=1;j<=2;j++){
      if(isPortrait){
        var x2 = felt.x + felt.w * j/3;
        ctx.beginPath(); ctx.arc(x2, table.y + rail/2, dR, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(x2, table.y + table.h - rail/2, dR, 0, Math.PI*2); ctx.fill();
      } else {
        var y2 = felt.y + felt.h * j/3;
        ctx.beginPath(); ctx.arc(table.x + rail/2, y2, dR, 0, Math.PI*2); ctx.fill();
        ctx.beginPath(); ctx.arc(table.x + table.w - rail/2, y2, dR, 0, Math.PI*2); ctx.fill();
      }
    }

    // pockets
    for(var pk=0;pk<pockets.length;pk++){
      var p = pockets[pk];
      var pg = ctx.createRadialGradient(p.x, p.y, pocketR*0.1, p.x, p.y, pocketR);
      pg.addColorStop(0, '#000');
      pg.addColorStop(0.7, '#0a0a0a');
      pg.addColorStop(1, '#1c1c1c');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pocketR, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,190,200,.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pocketR*0.92, 0, Math.PI*2);
      ctx.stroke();
    }

    // border glow
    var p2 = currentPlayer();
    if(p2 && !gameOver){
      ctx.save();
      ctx.shadowColor = p2.color;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = p2.color;
      ctx.lineWidth = 3.5;
      roundRect(ctx, table.x-3, table.y-3, table.w+6, table.h+6, rail*0.9+3);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBall(b){
    if(!b.alive) return;
    var x = b.x, y = b.y, r = b.r;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x + r*0.15, y + r*0.28, r*0.95, r*0.78, 0, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fill();
    ctx.restore();

    if(b.type === 'cue'){
      var cg = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      cg.addColorStop(0, '#ffffff');
      cg.addColorStop(0.8, '#f1f5f9');
      cg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x - r*0.35, y - r*0.4, r*0.2, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.fill();
      return;
    }

    if(b.type === 'stripe'){
      var sg = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.7, '#f8fafc');
      sg.addColorStop(1, '#cbd5e1');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.clip();
      ctx.fillStyle = b.color;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      var g2 = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      g2.addColorStop(0, '#ffffff');
      g2.addColorStop(0.12, b.color);
      g2.addColorStop(0.75, b.color);
      g2.addColorStop(1, '#000000');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if(b.type === 'eight'){
      ctx.beginPath();
      ctx.arc(x, y, r*0.44, 0, Math.PI*2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold ' + Math.max(6, Math.floor(r*0.65)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('8', x, y + 0.5);
    } else if(b.type === 'solid' || b.type === 'stripe'){
      ctx.beginPath();
      ctx.arc(x, y, r*0.44, 0, Math.PI*2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold ' + Math.max(6, Math.floor(r*0.65)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.num), x, y + 0.5);
    } else if(b.type === 'player'){
      ctx.beginPath();
      ctx.arc(x, y, r*0.44, 0, Math.PI*2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.font = 'bold ' + Math.max(6, Math.floor(r*0.6)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(b.num), x, y + 0.5);
    }

    ctx.beginPath();
    ctx.ellipse(x - r*0.32, y - r*0.42, r*0.28, r*0.18, -0.5, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fill();
  }

  function drawCueStick(cue, dir, power, playerColor){
    var pull = cue.r * 1.5 + power * maxPull * 0.55;
    var len = Math.min(felt.w, felt.h) * 0.42;
    var w = Math.max(2, cue.r * 0.32);
    var ang = Math.atan2(dir.y, dir.x);
    ctx.save();
    ctx.translate(cue.x, cue.y);
    ctx.rotate(ang);
    var sx = -(cue.r + pull);
    var ex = sx - len;
    var g = ctx.createLinearGradient(sx, 0, ex, 0);
    g.addColorStop(0, '#f5e6c8');
    g.addColorStop(0.08, '#d4b57a');
    g.addColorStop(0.45, '#a06a3a');
    g.addColorStop(1, '#3a1f0a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, -w);
    ctx.lineTo(ex, -w*0.5);
    ctx.lineTo(ex, w*0.5);
    ctx.lineTo(sx, w);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = playerColor;
    ctx.fillRect(sx - w*0.15, -w*0.95, w*0.65, w*1.9);
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(sx, -w*0.85, w*0.4, w*1.7);
    ctx.restore();
  }

  function drawAim(){
    if(!cueBall || !cueBall.alive || isMoving || gameOver) return;
    var d = aimDir, p = aimPower;
    if((!d || p < 0.02) && !(botPhase === 'pulling' && botPlan)){
      return;
    }
    if(!d) return;
    var result = castAim(cueBall, d);
    var p2 = currentPlayer();
    var color = p2 ? p2.color : '#ffffff';

    ctx.save();
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cueBall.x, cueBall.y);
    ctx.lineTo(result.ghost.x, result.ghost.y);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(result.ghost.x, result.ghost.y, cueBall.r, 0, Math.PI*2);
    ctx.stroke();
    ctx.restore();

    if(result.ball){
      var tdx = result.ball.x - result.ghost.x;
      var tdy = result.ball.y - result.ghost.y;
      var td = Math.hypot(tdx, tdy);
      if(td > 0.1){
        tdx /= td; tdy /= td;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(result.ball.x, result.ball.y);
        ctx.lineTo(result.ball.x + tdx * Math.min(felt.w, felt.h) * 0.25, result.ball.y + tdy * Math.min(felt.w, felt.h) * 0.25);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawCueStick(cueBall, d, p, color);
  }

  function drawMiniBall(x, y, r, ball){
    if(ball.type === 'stripe'){
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.clip();
      ctx.fillStyle = ball.color;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      ctx.restore();
    } else {
      ctx.fillStyle = ball.color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, r*0.5, 0, Math.PI*2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold ' + Math.max(5, Math.floor(r*0.8)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(ball.num), x, y + 0.5);
  }

  function drawPlayerPanels(){
    var n = players.length;
    if(n === 0) return;
    var gap = 4;
    var padding = 8;
    var totalW = W - padding*2;
    var pw = (totalW - gap*(n-1)) / n;
    var ph = trayH - gap*2;
    var y0 = trayY + gap;

    for(var i=0;i<n;i++){
      var pl = players[i];
      var x0 = padding + i*(pw+gap);
      var isActive = (pl.id === turn && !gameOver);
      var activeGlow = isActive ? 16 : 0;

      ctx.save();
      if(activeGlow > 0){
        ctx.shadowColor = pl.color;
        ctx.shadowBlur = activeGlow;
      }
      var bg = ctx.createLinearGradient(x0, y0, x0, y0+ph);
      bg.addColorStop(0, isActive ? '#ffffff' : '#f8fafc');
      bg.addColorStop(1, isActive ? '#f1f5f9' : '#e2e8f0');
      ctx.fillStyle = bg;
      roundRect(ctx, x0, y0, pw, ph, 12);
      ctx.fill();
      ctx.strokeStyle = pl.color;
      ctx.lineWidth = isActive ? 2.5 : 1.5;
      roundRect(ctx, x0, y0, pw, ph, 12);
      ctx.stroke();
      ctx.restore();

      var labelY = y0 + ph * 0.24;
      ctx.fillStyle = pl.color;
      ctx.font = 'bold ' + Math.floor(Math.min(12, ph*0.2)) + 'px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var labelTxt = (pl.isBot ? '🤖 ' : '') + pl.name;
      if(pw < 90) labelTxt = pl.name;
      ctx.fillText(labelTxt, x0 + 8, labelY);

      var scoreTxt = String(pl.score);
      ctx.font = 'bold ' + Math.floor(Math.min(18, ph*0.28)) + 'px sans-serif';
      ctx.fillStyle = pl.color;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(scoreTxt, x0 + pw - 8, labelY);

      var miniR = Math.min(ph * 0.18, pw * 0.09);
      var perRow = Math.max(1, Math.floor((pw - 12) / (miniR*2.3)));
      var startX = x0 + 10 + miniR;
      var startY = y0 + ph * 0.6 + miniR;
      for(var k=0;k<pl.potted.length;k++){
        if(k >= perRow*2) break;
        var row = Math.floor(k / perRow);
        var col = k % perRow;
        var mx = startX + col * miniR*2.3;
        var my = startY + row * miniR*2.2;
        if(my > y0 + ph - miniR) break;
        var foundBall = null;
        for(var bi=0;bi<balls.length;bi++){
          if(balls[bi].num === pl.potted[k] && balls[bi].owner === pl.id){ foundBall = balls[bi]; break; }
        }
        if(!foundBall){
          for(var bi2=0;bi2<balls.length;bi2++){
            if(balls[bi2].num === pl.potted[k]){ foundBall = balls[bi2]; break; }
          }
        }
        if(foundBall){
          var miniBall = { num:foundBall.num, type:foundBall.type, color:foundBall.color };
          ctx.save();
          ctx.globalAlpha = 0.9;
          drawMiniBall(mx, my, miniR, miniBall);
          ctx.restore();
        }
      }
    }
  }

  function drawTurnBanner(){
    if(gameOver) return;
    var p = currentPlayer();
    if(!p) return;
    var text = (p.isBot ? '🤖 ХОД: ' + P_NAMES[p.id].toUpperCase() : 'ХОД: ' + P_NAMES[p.id].toUpperCase());
    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    var tw = ctx.measureText(text).width;
    var bw = tw + 28;
    var bh = 28;
    var bx = (W - bw)/2;
    var by = table.y - bh - 6;
    if(by < 4) by = 4;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = 'rgba(15,23,42,.9)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    ctx.fillStyle = p.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W/2, by + bh/2 + 0.5);
    ctx.restore();
  }

  function drawNotification(now){
    if(!notification) return;
    var elapsed = now - notification.start;
    if(elapsed > notification.duration){ notification = null; return; }
    var alpha = elapsed < 300 ? elapsed/300 : (elapsed > notification.duration - 400 ? (notification.duration - elapsed)/400 : 1);
    alpha = Math.max(0, Math.min(1, alpha));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 14px sans-serif';
    var tw = ctx.measureText(notification.text).width;
    var bw = tw + 28;
    var bh = 32;
    var bx = (W - bw)/2;
    var by = Math.max(8, table.y - 64);
    ctx.fillStyle = 'rgba(15,23,42,.92)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = notification.color;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.stroke();
    ctx.fillStyle = notification.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(notification.text, W/2, by + bh/2 + 0.5);
    ctx.restore();
  }

  function draw(){
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#1e293b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawTable();
    for(var i=0;i<balls.length;i++) drawBall(balls[i]);
    if(!gameOver) drawAim();
    drawTurnBanner();
    drawPlayerPanels();
    drawNotification(performance.now());
  }

  /* ============ LOOP ============ */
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

    if(!gameOver){
      if(isMoving){
        var steps = Math.max(1, Math.ceil(dt / (1/180)));
        var subDt = dt / steps;
        for(var s=0;s<steps;s++) stepPhysics(subDt);
        if(!anyBallMoving()){
          for(var i=0;i<balls.length;i++){ balls[i].vx = 0; balls[i].vy = 0; }
          resolveShot();
        }
      } else {
        updateBot(now);
      }
    }
    draw();
  }

  /* ============ INPUT ============ */
  function pt(e){
    var r = canvas.getBoundingClientRect();
    return { x:e.clientX - r.left, y:e.clientY - r.top };
  }

  function canHumanAim(){
    if(gameOver || isMoving || aiming) return false;
    var p = currentPlayer();
    if(!p || p.isBot) return false;
    return true;
  }

  function onDown(e){
    if(!canHumanAim()) return;
    if(!cueBall || !cueBall.alive) return;
    aiming = true;
    aimStart = pt(e);
    aimCur = aimStart;
    aimDir = null;
    aimPower = 0;
    try{ canvas.setPointerCapture(e.pointerId); }catch(err){}
    e.preventDefault();
  }

  function onMove(e){
    if(!aiming) return;
    aimCur = pt(e);
    var dx = aimCur.x - aimStart.x;
    var dy = aimCur.y - aimStart.y;
    var d = Math.hypot(dx, dy);
    if(d < 6){ aimDir = null; aimPower = 0; e.preventDefault(); return; }
    aimDir = { x:-dx/d, y:-dy/d };
    aimPower = Math.min(d / maxPull, 1);
    e.preventDefault();
  }

  function onUp(e){
    if(!aiming) return;
    aiming = false;
    if(aimDir && aimPower > 0.05){
      shoot(aimDir, aimPower);
    }
    aimDir = null;
    aimPower = 0;
    aimStart = null;
    aimCur = null;
    e.preventDefault();
  }

  canvas.addEventListener('pointerdown', onDown, {passive:false});
  canvas.addEventListener('pointermove', onMove, {passive:false});
  canvas.addEventListener('pointerup', onUp, {passive:false});
  canvas.addEventListener('pointercancel', onUp, {passive:false});
  canvas.addEventListener('touchstart', function(e){ if(canHumanAim() || aiming) e.preventDefault(); }, {passive:false});
  canvas.addEventListener('touchmove', function(e){ e.preventDefault(); }, {passive:false});

  /* ============ RESIZE LISTENER ============ */
  var resizeT = null;
  function onResize(){
    if(resizeT) clearTimeout(resizeT);
    resizeT = setTimeout(function(){
      resize();
      if(gameMode && !gameOver){ /* keep positions, table is static per match */ }
    }, 120);
  }
  window.addEventListener('resize', onResize);

  /* ============ INIT ============ */
  resize();
  showModeSelector();
  startLoop();

  /* ============ CLEANUP ============ */
  return function cleanup(){
    if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
    if(resizeT){ clearTimeout(resizeT); resizeT = null; }
    if(botTimer){ clearTimeout(botTimer); botTimer = null; }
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
