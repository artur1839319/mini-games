(function(){
'use strict';

function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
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

var P_COLORS = { red:'#ff3b5c', blue:'#00b4ff', green:'#22c55e', yellow:'#eab308' };
var P_NAMES  = { red:'Красный', blue:'Голубой', green:'Зелёный', yellow:'Жёлтый' };
var P_SHORT  = { red:'КР', blue:'ГОЛ', green:'ЗЕЛ', yellow:'ЖЁЛ' };
var P_EMOJI  = { red:'🔴', blue:'🔵', green:'🟢', yellow:'🟡' };
var BALL_SOLID = { 1:'#facc15', 2:'#2563eb', 3:'#dc2626', 4:'#7c3aed', 5:'#f97316', 6:'#16a34a', 7:'#991b1b' };
var BALL_STRIPE = { 9:'#facc15', 10:'#2563eb', 11:'#dc2626', 12:'#7c3aed', 13:'#f97316', 14:'#16a34a', 15:'#991b1b' };

function startBilliard(api){
  var container = (api && api.domContainer) || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  /* ============ STYLES ============ */
  if(!document.getElementById('billiard-styles')){
    var st = document.createElement('style');
    st.id = 'billiard-styles';
    st.textContent = ''
      + '.bl-wrap{position:absolute;inset:0;touch-action:none;overflow:hidden;background:#0f172a;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}'
      + '.bl-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
      + '.bl-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(15,23,42,.6);backdrop-filter:blur(10px);padding:20px;z-index:20;touch-action:none}'
      + '.bl-card{background:#fff;border-radius:24px;padding:26px 20px;max-width:380px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(14,165,233,.25),inset 0 2px 0 #fff}'
      + '.bl-card h2{font-size:24px;font-weight:900;color:#0f172a;margin-bottom:6px}'
      + '.bl-card p{font-size:13px;color:#64748b;margin-bottom:18px;line-height:1.4}'
      + '.bl-btn{width:100%;border:none;border-radius:16px;padding:16px 20px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;letter-spacing:.3px;margin-bottom:12px;text-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .07s ease,border-bottom-width .07s ease;display:block}'
      + '.bl-btn:active{transform:translateY(4px);border-bottom-width:1px!important}'
      + '.bl-btn small{display:block;font-size:11px;font-weight:600;opacity:.85;margin-top:4px;text-shadow:none}'
      + '.bl-btn.blue{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(14,165,233,.3)}'
      + '.bl-btn.red{background:linear-gradient(180deg,#fb7185,#f43f5e);border-bottom:5px solid #9f1239;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(244,63,94,.3)}'
      + '.bl-btn.gold{background:linear-gradient(180deg,#fcd34d,#f59e0b);border-bottom:5px solid #b45309;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 8px 16px rgba(245,158,11,.35);color:#451a03;text-shadow:0 1px 0 rgba(255,255,255,.3)}'
      + '.bl-btn.gray{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:5px solid #94a3b8;box-shadow:inset 0 2px 0 #fff,0 4px 10px rgba(100,116,139,.2);color:#334155;text-shadow:none}'
      + '.bl-btn:last-child{margin-bottom:0}';
    document.head.appendChild(st);
  }

  /* ============ DOM ============ */
  var wrap = document.createElement('div');
  wrap.className = 'bl-wrap';
  var canvas = document.createElement('canvas');
  canvas.className = 'bl-canvas';
  wrap.appendChild(canvas);
  container.appendChild(wrap);
  var ctx = canvas.getContext('2d');

  var modeOverlay = document.createElement('div');
  modeOverlay.className = 'bl-overlay';
  wrap.appendChild(modeOverlay);

  var resultOverlay = document.createElement('div');
  resultOverlay.className = 'bl-overlay';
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
  var pointerActive = false;

  var botPhase = 'idle';
  var botStart = 0;
  var botPlan = null;

  var notification = null;
  var rafId = null;
  var lastTime = 0;

  /* ============ RESIZE / LAYOUT ============ */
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
    trayH = (gameMode === 'ffa') ? 74 : 66;
    var topPad = 34;
    var availW = W - 8;
    var availH = H - topPad - trayH - 12;
    if(availW < 60) availW = W - 4;
    if(availH < 60) availH = Math.max(60, H - trayH - 4);

    var tw, th, aspect;
    if(isPortrait) aspect = 1.55; else aspect = 0.65;
    if(isPortrait){
      th = Math.min(availH, availW * aspect);
      tw = th / aspect;
    } else {
      tw = Math.min(availW, availH / aspect);
      th = tw * aspect;
    }
    table.x = (W - tw) / 2;
    table.y = topPad + (availH - th) / 2;
    table.w = tw;
    table.h = th;

    var rail = Math.max(6, Math.min(tw,th) * 0.06);
    felt.x = table.x + rail;
    felt.y = table.y + rail;
    felt.w = table.w - rail*2;
    felt.h = table.h - rail*2;

    ballR = Math.max(5, Math.min(felt.w, felt.h) * 0.028);
    pocketR = ballR * 2.1;
    captureR = ballR * 1.5;
    maxPull = Math.min(felt.w, felt.h) * 0.42;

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
      startCuePos = { x:felt.x+felt.w*0.2, y:felt.y+felt.h/2 };
    }

    trayY = H - trayH - 4;
  }

  function makeBall(num, x, y, type, color){
    return { num:num, x:x, y:y, vx:0, vy:0, r:ballR, alive:true, type:type, color:color };
  }

  /* ============ MODE SELECTOR ============ */
  function showModeSelector(){
    resultOverlay.style.display = 'none';
    modeOverlay.style.display = 'flex';
    modeOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'bl-card';
    card.innerHTML = '<h2>🎱 Бильярд</h2><p>Выбери формат партии</p>';
    function addBtn(mode, cls, title, sub){
      var b = document.createElement('button');
      b.className = 'bl-btn ' + cls;
      b.innerHTML = title + '<small>' + sub + '</small>';
      b.addEventListener('click', function(){ haptic('medium'); startMatch(mode); });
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
    pointerActive = false;
    gameOver = false;
    shotShooter = null;
    pottedThisShot = [];
    notification = null;
    botPhase = 'idle';
    botPlan = null;
    aimDir = null; aimPower = 0; aimStart = null; aimCur = null;
    pushScore(0, 0);
    updateTurnUI();
    maybeStartBot();
    if(!rafId) startLoop();
  }

  function initPlayers(){
    players = [];
    if(gameMode === 'bot'){
      players.push({ id:'red', name:P_NAMES.red, short:P_SHORT.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, group:'solid', score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, short:P_SHORT.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:true, group:'stripe', score:0, potted:[] });
    } else if(gameMode === 'pvp'){
      players.push({ id:'red', name:P_NAMES.red, short:P_SHORT.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, group:'solid', score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, short:P_SHORT.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:false, group:'stripe', score:0, potted:[] });
    } else {
      players.push({ id:'red', name:P_NAMES.red, short:P_SHORT.red, color:P_COLORS.red, emoji:P_EMOJI.red, isBot:false, score:0, potted:[] });
      players.push({ id:'blue', name:P_NAMES.blue, short:P_SHORT.blue, color:P_COLORS.blue, emoji:P_EMOJI.blue, isBot:false, score:0, potted:[] });
      players.push({ id:'green', name:P_NAMES.green, short:P_SHORT.green, color:P_COLORS.green, emoji:P_EMOJI.green, isBot:false, score:0, potted:[] });
      players.push({ id:'yellow', name:P_NAMES.yellow, short:P_SHORT.yellow, color:P_COLORS.yellow, emoji:P_EMOJI.yellow, isBot:false, score:0, potted:[] });
    }
  }

  function initBalls(){
    balls = [];
    cueBall = makeBall(0, startCuePos.x, startCuePos.y, 'cue', '#ffffff');
    balls.push(cueBall);
    // Классическая пирамида 15 шаров с 8 в центре
    var layout = [[1],[9,2],[10,8,3],[11,4,12,5],[6,13,7,14,15]];
    var spacing = ballR * 2.08;
    var cx, apexY, rowStepX, rowStepY;
    if(isPortrait){
      cx = felt.x + felt.w * 0.5;
      apexY = felt.y + felt.h * 0.5;
      rowStepY = felt.h * 0.052;
      rowStepX = 0;
    } else {
      cx = felt.x + felt.w * 0.62;
      apexY = felt.y + felt.h * 0.5;
      rowStepX = felt.w * 0.052;
      rowStepY = 0;
    }
    for(var r = 0; r < layout.length; r++){
      var nums = layout[r];
      for(var i = 0; i < nums.length; i++){
        var n = nums[i];
        var type, color;
        if(n === 8){ type = 'eight'; color = '#111111'; }
        else if(n <= 7){ type = 'solid'; color = BALL_SOLID[n]; }
        else { type = 'stripe'; color = BALL_STRIPE[n]; }
        var off = (i - (nums.length - 1) / 2) * spacing;
        var bx, by;
        if(isPortrait){
          bx = cx + off;
          by = apexY - r * rowStepY;
        } else {
          bx = cx + r * rowStepX;
          by = apexY + off;
        }
        balls.push(makeBall(n, bx, by, type, color));
      }
    }
  }

  function pickRandomTurn(){
    turn = Math.random() < 0.5 ? 'red' : 'blue';
  }

  function currentPlayer(){
    for(var i = 0; i < players.length; i++) if(players[i].id === turn) return players[i];
    return players[0];
  }

  function updateTurnUI(){
    var p = currentPlayer();
    if(!p) return;
    var label = p.isBot ? ('Ход бота (' + p.name + ')') : ('Ход ' + p.name);
    pushTurn(label, p.color);
    // Сброс залипшего прицела при смене хода
    aiming = false; pointerActive = false;
    aimDir = null; aimPower = 0; aimStart = null; aimCur = null;
  }

  function maybeStartBot(){
    var p = currentPlayer();
    if(p && p.isBot && !gameOver){
      botPhase = 'thinking';
      botStart = performance.now();
    }
  }

  function notify(text, color){
    notification = { text:text, color:color, start:performance.now(), duration:2300 };
  }

  /* ============ PHYSICS ============ */
  function shoot(dir, power){
    if(isMoving || gameOver) return;
    if(!cueBall || !cueBall.alive) return;
    var speed = 600 + power * 1300;
    cueBall.vx = dir.x * speed;
    cueBall.vy = dir.y * speed;
    isMoving = true;
    shotShooter = turn;
    pottedThisShot = [];
    haptic('medium');
  }

  function stepPhysics(dt){
    var MAX_SPEED = 2400;
    var FRICTION = 1.35;
    var MIN_VEL = 1.0;    // <-- более агрессивное обнуление
    var WALL_BOUNCE = 0.83;
    var BALL_BOUNCE = 0.94;

    for(var i = 0; i < balls.length; i++){
      var b = balls[i];
      if(!b.alive) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    for(var i2 = 0; i2 < balls.length; i2++){
      var b2 = balls[i2];
      if(!b2.alive) continue;
      var L = felt.x + b2.r, R = felt.x + felt.w - b2.r;
      var T = felt.y + b2.r, B = felt.y + felt.h - b2.r;
      if(b2.x < L){ b2.x = L; b2.vx = -b2.vx * WALL_BOUNCE; }
      else if(b2.x > R){ b2.x = R; b2.vx = -b2.vx * WALL_BOUNCE; }
      if(b2.y < T){ b2.y = T; b2.vy = -b2.vy * WALL_BOUNCE; }
      else if(b2.y > B){ b2.y = B; b2.vy = -b2.vy * WALL_BOUNCE; }
    }
    for(var i3 = 0; i3 < balls.length; i3++){
      var a = balls[i3];
      if(!a.alive) continue;
      for(var j = i3+1; j < balls.length; j++){
        var b3 = balls[j];
        if(!b3.alive) continue;
        var dx = b3.x - a.x, dy = b3.y - a.y;
        var d2 = dx*dx + dy*dy;
        var minD = a.r + b3.r;
        if(d2 < minD*minD && d2 > 0.0001){
          var d = Math.sqrt(d2);
          var nx = dx/d, ny = dy/d;
          var ov = minD - d;
          a.x -= nx*ov*0.5; a.y -= ny*ov*0.5;
          b3.x += nx*ov*0.5; b3.y += ny*ov*0.5;
          var rvx = b3.vx - a.vx, rvy = b3.vy - a.vy;
          var vn = rvx*nx + rvy*ny;
          if(vn < 0){
            var imp = -(1 + BALL_BOUNCE) * vn / 2;
            a.vx -= imp*nx; a.vy -= imp*ny;
            b3.vx += imp*nx; b3.vy += imp*ny;
            if(Math.abs(vn) > 220) haptic('light');
          }
        }
      }
    }
    var decay = Math.exp(-FRICTION * dt);
    for(var i4 = 0; i4 < balls.length; i4++){
      var b4 = balls[i4];
      if(!b4.alive) continue;
      b4.vx *= decay;
      b4.vy *= decay;
      var sp = Math.hypot(b4.vx, b4.vy);
      if(sp > MAX_SPEED){
        var k = MAX_SPEED / sp;
        b4.vx *= k; b4.vy *= k;
      }
      if(sp < MIN_VEL){ b4.vx = 0; b4.vy = 0; }
    }
    for(var i5 = 0; i5 < balls.length; i5++){
      var b5 = balls[i5];
      if(!b5.alive) continue;
      for(var pi = 0; pi < pockets.length; pi++){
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
    for(var i = 0; i < balls.length; i++){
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
    pottedThisShot.push({ num: b.num, ball: b, type: b.type });
  }

  function findCueSpot(){
    var base = startCuePos;
    var cands = [base];
    for(var ring = 1; ring < 8; ring++){
      for(var a = 0; a < 8; a++){
        var ang = a*Math.PI/4;
        cands.push({ x:base.x + Math.cos(ang)*ring*ballR*2.4, y:base.y + Math.sin(ang)*ring*ballR*2.4 });
      }
    }
    for(var i = 0; i < cands.length; i++){
      var p = cands[i];
      if(p.x < felt.x + ballR || p.x > felt.x + felt.w - ballR) continue;
      if(p.y < felt.y + ballR || p.y > felt.y + felt.h - ballR) continue;
      var ok = true;
      for(var j = 0; j < balls.length; j++){
        var b = balls[j];
        if(!b.alive || b === cueBall) continue;
        var dx = b.x - p.x, dy = b.y - p.y;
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

  /* ============ RESOLVE SHOT ============ */
  function resolveShot(){
    // Сначала гасим движение и сбрасываем прицел — БЕЗ исключений
    isMoving = false;
    aiming = false;
    pointerActive = false;
    aimDir = null; aimPower = 0; aimStart = null; aimCur = null;

    if(!shotShooter){ pottedThisShot = []; return; }
    var shooter = shotShooter;
    var shooterPlayer = null;
    for(var pi = 0; pi < players.length; pi++) if(players[pi].id === shooter){ shooterPlayer = players[pi]; break; }
    if(!shooterPlayer){ pottedThisShot = []; shotShooter = null; return; }

    var anyPotted = false;
    var cuePotted = false;
    var ownPotted = 0;
    var oppPotted = 0;
    var eightPotted = false;

    if(gameMode === 'ffa'){
      for(var i = 0; i < pottedThisShot.length; i++){
        var rec = pottedThisShot[i];
        if(rec.num === 0){ cuePotted = true; continue; }
        shooterPlayer.score++;
        shooterPlayer.potted.push(rec.num);
        notify(P_EMOJI[shooter] + ' ' + P_NAMES[shooter] + ' забил №' + rec.num, shooterPlayer.color);
        anyPotted = true;
      }
      if(cuePotted) notify('⚠️ ' + P_NAMES[shooter] + ' уронил биток', '#f59e0b');
      refreshScores();
      advanceTurnFFA(anyPotted, cuePotted);
    } else {
      for(var i2 = 0; i2 < pottedThisShot.length; i2++){
        var rec2 = pottedThisShot[i2];
        if(rec2.num === 0){ cuePotted = true; anyPotted = true; continue; }
        if(rec2.type === 'eight'){ eightPotted = true; anyPotted = true; continue; }
        var ballType = rec2.type;
        var ballOwner = (ballType === 'solid') ? 'red' : 'blue';
        if(ballOwner === shooter){
          ownPotted++;
          shooterPlayer.potted.push(rec2.num);
          notify(P_EMOJI[shooter] + ' ' + P_NAMES[shooter] + ' забил №' + rec2.num, shooterPlayer.color);
        } else {
          oppPotted++;
          var other = (shooter === 'red') ? 'blue' : 'red';
          for(var oi = 0; oi < players.length; oi++) if(players[oi].id === other) players[oi].potted.push(rec2.num);
          notify('❌ ' + P_NAMES[shooter] + ' забил чужой №' + rec2.num, '#f59e0b');
        }
        anyPotted = true;
      }
      if(cuePotted) notify('⚠️ ' + P_NAMES[shooter] + ' уронил биток', '#f59e0b');
      refreshScores();

      if(eightPotted){
        var cleared = ballsLeftFor(shooterPlayer) === 0;
        var winner;
        if(cleared && !cuePotted && oppPotted === 0) winner = shooter;
        else winner = (shooter === 'red') ? 'blue' : 'red';
        finishGame1v1(winner);
        pottedThisShot = [];
        shotShooter = null;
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
      updateTurnUI();
      refreshScores();
      maybeStartBot();
    }
    pottedThisShot = [];
    shotShooter = null;
  }

  function advanceTurnFFA(anyPotted, cuePotted){
    var idx = 0;
    for(var i = 0; i < players.length; i++) if(players[i].id === turn) idx = i;
    if(cuePotted) resetCueBall();
    if(!anyPotted || cuePotted){
      idx = (idx + 1) % players.length;
      turn = players[idx].id;
    }
    var remaining = 0;
    for(var k = 0; k < balls.length; k++) if(balls[k].alive && balls[k].type !== 'cue') remaining++;
    if(remaining === 0){
      var best = players[0];
      for(var p = 1; p < players.length; p++) if(players[p].score > best.score) best = players[p];
      finishGameFFA(best);
      return;
    }
    updateTurnUI();
    maybeStartBot();
  }

  function ballsLeftFor(player){
    if(!player.group) return 0;
    var count = 0;
    for(var i = 0; i < balls.length; i++){
      var b = balls[i];
      if(!b.alive) continue;
      if(b.type === 'eight' || b.type === 'cue') continue;
      if(b.type === player.group) count++;
    }
    return count;
  }

  function refreshScores(){
    if(gameMode === 'ffa'){
      pushScore(players[0].score, players[1].score);
    } else {
      var r = 0, b = 0;
      for(var i = 0; i < balls.length; i++){
        var ball = balls[i];
        if(ball.alive) continue;
        if(ball.type === 'solid') r++;
        else if(ball.type === 'stripe') b++;
      }
      pushScore(r, b);
    }
  }

  function finishGame1v1(winner){
    gameOver = true;
    isMoving = false;
    showResult('Победа ' + P_NAMES[winner] + '!', '8-Ball завершён');
    haptic('heavy');
  }

  function finishGameFFA(winner){
    gameOver = true;
    isMoving = false;
    showResult(P_NAMES[winner.id] + ' побеждает!', 'Счёт: ' + winner.score + ' шаров');
    haptic('heavy');
  }

  /* ============ RESULT ============ */
  function showResult(title, sub){
    resultOverlay.style.display = 'flex';
    resultOverlay.innerHTML = '';
    var card = document.createElement('div');
    card.className = 'bl-card';
    card.innerHTML = '<h2>' + title + '</h2><p>' + (sub || '') + '</p>';
    var b1 = document.createElement('button');
    b1.className = 'bl-btn blue';
    b1.textContent = 'ИГРАТЬ СНОВА';
    b1.addEventListener('click', function(){ haptic('medium'); resultOverlay.style.display = 'none'; startMatch(gameMode); });
    card.appendChild(b1);
    var b2 = document.createElement('button');
    b2.className = 'bl-btn gray';
    b2.textContent = 'СМЕНИТЬ РЕЖИМ';
    b2.addEventListener('click', function(){ haptic('medium'); resultOverlay.style.display = 'none'; gameOver = true; showModeSelector(); });
    card.appendChild(b2);
    resultOverlay.appendChild(card);
  }

  /* ============ BOT ============ */
  function planBotShot(){
    if(!cueBall || !cueBall.alive) return null;
    var me = currentPlayer();
    if(!me) return null;
    var targets = [];
    for(var i = 0; i < balls.length; i++){
      var b = balls[i];
      if(!b.alive || b === cueBall) continue;
      if(b.type === 'eight'){
        if(gameMode === 'ffa') continue;
        if(ballsLeftFor(me) === 0) targets.push(b);
        continue;
      }
      if(gameMode === 'ffa'){
        targets.push(b);
      } else if(b.type === me.group){
        targets.push(b);
      }
    }
    if(targets.length === 0){
      for(var j = 0; j < balls.length; j++){
        if(balls[j].alive && balls[j] !== cueBall) targets.push(balls[j]);
      }
    }
    if(targets.length === 0) return null;

    var best = null;
    for(var ti = 0; ti < targets.length; ti++){
      var t = targets[ti];
      for(var pi = 0; pi < pockets.length; pi++){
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
        if(!best || score > best.score) best = { score:score, dir:{x:cnx, y:cny}, dist:cd };
      }
    }
    if(!best){
      var t0 = targets[0];
      var dx = t0.x - cueBall.x, dy = t0.y - cueBall.y;
      var d = Math.hypot(dx, dy) || 1;
      best = { dir:{x:dx/d, y:dy/d}, dist:d };
    }
    var power = clamp(0.42 + best.dist / (Math.min(felt.w, felt.h) * 0.9), 0.3, 1);
    return { dir: best.dir, power: power };
  }

  function updateBot(now){
    if(gameMode !== 'bot' && gameMode !== 'ffa') return;
    var p = currentPlayer();
    if(!p || !p.isBot || isMoving || gameOver) return;
    if(botPhase === 'idle'){
      botPhase = 'thinking';
      botStart = now;
      return;
    }
    if(botPhase === 'thinking'){
      if(now - botStart > 600){
        botPlan = planBotShot();
        if(botPlan){ botPhase = 'pulling'; botStart = now; }
        else botPhase = 'idle';
      }
    } else if(botPhase === 'pulling'){
      var prog = clamp((now - botStart) / 550, 0, 1);
      aimDir = botPlan.dir;
      aimPower = botPlan.power * prog;
      if(prog >= 1){
        var dir = botPlan.dir, power = botPlan.power;
        botPhase = 'idle'; botPlan = null;
        aimDir = null; aimPower = 0;
        shoot(dir, power);
      }
    }
  }

  /* ============ AIM ============ */
  function castAim(origin, dir){
    var best = null;
    for(var i = 0; i < balls.length; i++){
      var b = balls[i];
      if(!b.alive || b === cueBall) continue;
      var ox = b.x - origin.x, oy = b.y - origin.y;
      var tca = ox*dir.x + oy*dir.y;
      if(tca < 0) continue;
      var d2 = ox*ox + oy*oy - tca*tca;
      var sr = cueBall.r + b.r;
      if(d2 > sr*sr) continue;
      var thc = Math.sqrt(sr*sr - d2);
      var t = tca - thc;
      if(t < 0) continue;
      if(!best || t < best.t) best = { t:t, ball:b };
    }
    var wallT = Infinity;
    if(dir.x > 0.0001) wallT = Math.min(wallT, (felt.x + felt.w - cueBall.r - origin.x) / dir.x);
    if(dir.x < -0.0001) wallT = Math.min(wallT, (felt.x + cueBall.r - origin.x) / dir.x);
    if(dir.y > 0.0001) wallT = Math.min(wallT, (felt.y + felt.h - cueBall.r - origin.y) / dir.y);
    if(dir.y < -0.0001) wallT = Math.min(wallT, (felt.y + cueBall.r - origin.y) / dir.y);
    if(best && best.t < wallT) return { ghost:{x:origin.x + dir.x*best.t, y:origin.y + dir.y*best.t}, ball:best.ball };
    if(wallT === Infinity) wallT = 0;
    return { ghost:{x:origin.x + dir.x*wallT, y:origin.y + dir.y*wallT}, wall:true };
  }

  /* ============ DRAW ============ */
  function drawTable(){
    var rail = Math.max(6, Math.min(table.w, table.h) * 0.06);
    var woodG = ctx.createLinearGradient(table.x, table.y, table.x, table.y + table.h);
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
      felt.x + felt.w*0.5, felt.y + felt.h*0.45, Math.min(felt.w, felt.h)*0.1,
      felt.x + felt.w*0.5, felt.y + felt.h*0.5, Math.max(felt.w, felt.h)*0.7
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

    ctx.fillStyle = '#f1f5f9';
    var dR = Math.max(2, rail * 0.12);
    for(var i = 1; i <= 3; i++){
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
    for(var j = 1; j <= 2; j++){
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

    for(var pk = 0; pk < pockets.length; pk++){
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

    var cp = currentPlayer();
    if(cp && !gameOver){
      ctx.save();
      ctx.shadowColor = cp.color;
      ctx.shadowBlur = 24;
      ctx.strokeStyle = cp.color;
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
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,.7)';
      ctx.lineWidth = 1; ctx.stroke();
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
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.clip();
      ctx.fillStyle = b.color;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      ctx.restore();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1.2; ctx.stroke();
    } else {
      var g2 = ctx.createRadialGradient(x - r*0.35, y - r*0.4, r*0.1, x, y, r*1.05);
      g2.addColorStop(0, '#ffffff');
      g2.addColorStop(0.12, b.color);
      g2.addColorStop(0.75, b.color);
      g2.addColorStop(1, '#000000');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2);
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = 1.2; ctx.stroke();
    }
    // number circle
    ctx.beginPath();
    ctx.arc(x, y, r*0.44, 0, Math.PI*2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold ' + Math.max(6, Math.floor(r*0.65)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(b.num), x, y + 0.5);
    // gloss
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
    if(!d && botPhase === 'pulling' && botPlan){ d = botPlan.dir; }
    if(!d || p < 0.02) return;
    var result = castAim(cueBall, d);
    var cp = currentPlayer();
    var color = cp ? cp.color : '#ffffff';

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

  function findBallByNumber(num){
    for(var i = 0; i < balls.length; i++) if(balls[i].num === num) return balls[i];
    return null;
  }

  function drawMiniBall(x, y, r, ball){
    if(!ball) return;
    if(ball.type === 'stripe' || (ball.num > 8 && ball.num < 16)){
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
      ctx.save();
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.clip();
      ctx.fillStyle = ball.color;
      ctx.fillRect(x - r, y - r*0.55, r*2, r*1.1);
      ctx.restore();
    } else {
      ctx.fillStyle = ball.color;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI*2); ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, r*0.5, 0, Math.PI*2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = 'bold ' + Math.max(4, Math.floor(r*0.9)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(ball.num), x, y + 0.4);
  }

  function drawPlayerPanels(){
    var n = players.length;
    if(n === 0) return;
    var isFFA = gameMode === 'ffa';
    var gap = isFFA ? 3 : 6;
    var padding = 5;
    var totalW = W - padding*2;
    var pw = (totalW - gap*(n-1)) / n;
    var ph = trayH - gap*2;
    var y0 = trayY + gap;

    for(var i = 0; i < n; i++){
      var pl = players[i];
      var x0 = padding + i*(pw + gap);
      var isActive = (pl.id === turn && !gameOver);

      // shadow под плиткой
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      roundRect(ctx, x0, y0 + 3, pw, ph, 11);
      ctx.fill();
      ctx.restore();

      // основная плитка
      ctx.save();
      if(isActive){ ctx.shadowColor = pl.color; ctx.shadowBlur = 14; }
      var bg = ctx.createLinearGradient(x0, y0, x0, y0 + ph);
      bg.addColorStop(0, isActive ? '#ffffff' : '#f8fafc');
      bg.addColorStop(1, isActive ? '#dbeafe' : '#e2e8f0');
      ctx.fillStyle = bg;
      roundRect(ctx, x0, y0, pw, ph, 11);
      ctx.fill();
      ctx.restore();

      // цветная верхняя плашка-акцент
      ctx.fillStyle = pl.color;
      roundRect(ctx, x0, y0, pw, 8, 11);
      ctx.fill();
      ctx.fillRect(x0, y0 + 4, pw, 4);

      // внутренняя рамка
      ctx.strokeStyle = pl.color + '99';
      ctx.lineWidth = isActive ? 2 : 1;
      roundRect(ctx, x0 + 0.5, y0 + 0.5, pw - 1, ph - 1, 11);
      ctx.stroke();

      var contentY = y0 + 14;
      // имя
      var nameSize = isFFA ? Math.max(9, Math.floor(Math.min(11, pw*0.13))) : Math.max(10, Math.floor(Math.min(13, pw*0.14)));
      ctx.font = 'bold ' + nameSize + 'px sans-serif';
      ctx.fillStyle = pl.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var nm = isFFA ? pl.short : pl.name;
      ctx.fillText(nm, x0 + 5, contentY + 4);

      // счёт
      var scoreSize = isFFA ? Math.max(12, Math.floor(Math.min(16, pw*0.2))) : Math.max(14, Math.floor(Math.min(20, pw*0.22)));
      ctx.font = 'bold ' + scoreSize + 'px sans-serif';
      ctx.fillStyle = pl.color;
      ctx.textAlign = 'right';
      ctx.fillText(String(pl.score), x0 + pw - 5, contentY + 4);

      // мини-шары
      var miniR = isFFA ? Math.max(3, Math.min(6, ph*0.1)) : Math.max(4, Math.min(9, ph*0.16));
      var potted = pl.potted || [];
      if(potted.length > 0){
        var startX = x0 + 5 + miniR;
        var startY = y0 + 28 + miniR;
        var maxPerRow = Math.max(1, Math.floor((pw - 10) / (miniR*2.25)));
        var maxRows = Math.max(1, Math.floor((ph - 28 - miniR*2) / (miniR*2.25)));
        var maxShown = maxPerRow * maxRows;
        for(var k = 0; k < potted.length && k < maxShown; k++){
          var row = Math.floor(k / maxPerRow);
          var col = k % maxPerRow;
          var mx = startX + col * miniR*2.25;
          var my = startY + row * miniR*2.25;
          if(my + miniR > y0 + ph - 2) break;
          drawMiniBall(mx, my, miniR, findBallByNumber(potted[k]));
        }
        // "+N" если не всё поместилось
        if(potted.length > maxShown){
          var moreTxt = '+' + (potted.length - maxShown);
          ctx.fillStyle = pl.color;
          ctx.font = 'bold ' + Math.max(7, Math.floor(miniR*1.5)) + 'px sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(moreTxt, x0 + pw - 5, y0 + ph - 6);
        }
      }
    }
  }

  function drawTurnBanner(){
    if(gameOver) return;
    var p = currentPlayer();
    if(!p) return;
    var text = (p.isBot ? '🤖 ХОД: БОТ (' + P_NAMES[p.id].toUpperCase() + ')' : 'ХОД: ' + P_NAMES[p.id].toUpperCase());
    ctx.save();
    ctx.font = 'bold 13px sans-serif';
    var tw = ctx.measureText(text).width;
    var bw = tw + 26;
    var bh = 26;
    var bx = (W - bw) / 2;
    var by = Math.max(4, table.y - bh - 4);
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = 'rgba(15,23,42,.92)';
    roundRect(ctx, bx, by, bw, bh, 9);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, bh, 9);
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
    var alpha = elapsed < 250 ? elapsed/250 : (elapsed > notification.duration - 350 ? (notification.duration - elapsed)/350 : 1);
    alpha = clamp(alpha, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 13px sans-serif';
    var tw = ctx.measureText(notification.text).width;
    var bw = Math.min(tw + 24, W - 20);
    var bh = 28;
    var bx = (W - bw) / 2;
    var by = Math.max(4, table.y + table.h + 4);
    ctx.fillStyle = 'rgba(15,23,42,.92)';
    roundRect(ctx, bx, by, bw, bh, 9);
    ctx.fill();
    ctx.strokeStyle = notification.color;
    ctx.lineWidth = 2;
    roundRect(ctx, bx, by, bw, bh, 9);
    ctx.stroke();
    ctx.fillStyle = notification.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(notification.text, W/2, by + bh/2 + 0.5, bw - 16);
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
    for(var i = 0; i < balls.length; i++) drawBall(balls[i]);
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

    // Safety reset: если aiming залип без активного указателя
    if(aiming && !pointerActive && botPhase !== 'pulling'){
      // По факту aiming без pointerActive — уже некорректное состояние
      aiming = false; aimDir = null; aimPower = 0;
    }

    if(!gameOver){
      if(isMoving){
        var steps = Math.max(1, Math.ceil(dt / (1/180)));
        var subDt = dt / steps;
        for(var s = 0; s < steps; s++) stepPhysics(subDt);
        // дополнительная страховка: если скорости мизерные — обнуляем
        var significant = false;
        for(var i = 0; i < balls.length; i++){
          var b = balls[i];
          if(b.alive && (Math.abs(b.vx) > 0.5 || Math.abs(b.vy) > 0.5)){ significant = true; break; }
        }
        if(!significant){
          for(var i2 = 0; i2 < balls.length; i2++){ balls[i2].vx = 0; balls[i2].vy = 0; }
        }
        if(!anyBallMoving()){ resolveShot(); }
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
    pointerActive = true;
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
    pointerActive = false;
    if(!aiming) return;
    aiming = false;
    if(aimDir && aimPower > 0.05) shoot(aimDir, aimPower);
    aimDir = null; aimPower = 0; aimStart = null; aimCur = null;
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
    resizeT = setTimeout(function(){ resize(); }, 120);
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
