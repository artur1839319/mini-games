(function(){
'use strict';

function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }

var WIN_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
var _svgUid = 0;

function xSVG(){
  var id = 'x' + (++_svgUid);
  return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'
    + '<defs>'
    + '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#ff6b8a"/>'
    + '<stop offset="0.45" stop-color="#ff3b5c"/>'
    + '<stop offset="1" stop-color="#b91c3a"/>'
    + '</linearGradient>'
    + '</defs>'
    + '<g stroke="url(#' + id + ')" stroke-width="26" stroke-linecap="round" fill="none">'
    + '<line x1="24" y1="24" x2="76" y2="76"/>'
    + '<line x1="76" y1="24" x2="24" y2="76"/>'
    + '</g>'
    + '<g stroke="#ffffff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.6">'
    + '<line x1="30" y1="30" x2="44" y2="44"/>'
    + '<line x1="70" y1="30" x2="56" y2="44"/>'
    + '</g>'
    + '</svg>';
}

function oSVG(){
  var id = 'o' + (++_svgUid);
  return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet">'
    + '<defs>'
    + '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#5fd0ff"/>'
    + '<stop offset="0.45" stop-color="#00b4ff"/>'
    + '<stop offset="1" stop-color="#0070b8"/>'
    + '</linearGradient>'
    + '</defs>'
    + '<circle cx="50" cy="50" r="28" stroke="url(#' + id + ')" stroke-width="24" fill="none"/>'
    + '<path d="M 32 36 A 26 26 0 0 1 58 28" stroke="#ffffff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.65"/>'
    + '</svg>';
}

var CSS = ''
  + '.ttt-scene{position:absolute;inset:0;background:radial-gradient(ellipse at top,#ffffff 0%,#f1f5f9 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;touch-action:none;user-select:none;-webkit-user-select:none;font-family:"Segoe UI",system-ui,-apple-system,sans-serif;overflow:hidden}'
  + '.ttt-wrap{display:flex;flex-direction:column;align-items:center;gap:16px;width:100%;max-width:440px}'
  + '.ttt-banner{padding:12px 22px;border-radius:16px;background:linear-gradient(180deg,#ffffff,#f1f5f9);border-bottom:4px solid #cbd5e1;box-shadow:0 6px 16px rgba(14,165,233,.18),inset 0 2px 0 #fff;font-size:15px;font-weight:900;letter-spacing:.4px;text-align:center;color:#ff3b5c;min-width:200px;transition:color .25s ease}'
  + '.ttt-board{position:relative;width:100%;aspect-ratio:1/1;max-width:440px;max-height:440px;background:linear-gradient(145deg,#ffffff,#e2e8f0);border-radius:28px;padding:14px;box-shadow:0 12px 30px rgba(14,165,233,.18),0 4px 0 #cbd5e1,inset 0 2px 0 rgba(255,255,255,.9);box-sizing:border-box}'
  + '.ttt-grid{position:relative;width:100%;height:100%;display:grid;grid-template-columns:1fr 1fr 1fr;grid-template-rows:1fr 1fr 1fr;gap:10px;border-radius:18px}'
  + '.ttt-grid::before{content:"";position:absolute;inset:0;background:linear-gradient(135deg,#ff3b5c 0%,#a855f7 50%,#00b4ff 100%);border-radius:18px;box-shadow:inset 0 3px 0 rgba(255,255,255,.4),inset 0 -3px 0 rgba(0,0,0,.2);z-index:0}'
  + '.ttt-cell{position:relative;z-index:1;background:linear-gradient(145deg,#ffffff 0%,#f8fafc 100%);border-radius:14px;box-shadow:inset 4px 4px 12px rgba(255,59,92,.1),inset -4px -4px 12px rgba(0,180,255,.1),inset 0 0 0 1px rgba(226,232,240,.7);cursor:pointer;display:flex;align-items:center;justify-content:center;padding:8%;transition:transform .1s ease;box-sizing:border-box}'
  + '.ttt-cell:active:not(.filled){transform:scale(.95)}'
  + '.ttt-cell.filled{cursor:default}'
  + '.ttt-cell svg{width:100%;height:100%;display:block;filter:drop-shadow(0 5px 6px rgba(0,0,0,.22))}'
  + '.ttt-cell.pop svg{animation:ttt-pop .42s cubic-bezier(.34,1.56,.64,1) both}'
  + '@keyframes ttt-pop{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.13);opacity:1}100%{transform:scale(1);opacity:1}}'
  + '.ttt-win-line{position:absolute;height:14px;border-radius:7px;transform-origin:left center;pointer-events:none;z-index:10;box-shadow:0 0 20px currentColor,0 0 40px currentColor,0 5px 12px rgba(0,0,0,.35)}'
  + '.ttt-btn{border:none;border-radius:18px;padding:16px 36px;font-size:16px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.45),0 10px 22px rgba(14,165,233,.4);transition:transform .07s ease,border-bottom-width .07s ease;letter-spacing:.5px;text-shadow:0 1px 2px rgba(0,0,0,.15)}'
  + '.ttt-btn:active{transform:translateY(4px);border-bottom-width:1px!important}'
  + '.ttt-btn.hidden{display:none}';

function startTicTacToe(api){
  var mode = (api && api.mode) || 'bot';
  var container = (api && api.dom) || document.getElementById('game-dom') || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  if(!document.getElementById('ttt-styles')){
    var st = document.createElement('style');
    st.id = 'ttt-styles';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---- DOM ---- */
  var scene = document.createElement('div');
  scene.className = 'ttt-scene';

  var wrap = document.createElement('div');
  wrap.className = 'ttt-wrap';

  var banner = document.createElement('div');
  banner.className = 'ttt-banner';
  banner.textContent = 'ХОД';

  var boardEl = document.createElement('div');
  boardEl.className = 'ttt-board';

  var grid = document.createElement('div');
  grid.className = 'ttt-grid';

  var cells = [];
  for(var i = 0; i < 9; i++){
    var cell = document.createElement('div');
    cell.className = 'ttt-cell';
    cell.dataset.idx = i;
    grid.appendChild(cell);
    cells.push(cell);
  }

  var againBtn = document.createElement('button');
  againBtn.className = 'ttt-btn hidden';
  againBtn.textContent = 'ИГРАТЬ СНОВА';

  boardEl.appendChild(grid);
  wrap.appendChild(banner);
  wrap.appendChild(boardEl);
  wrap.appendChild(againBtn);
  scene.appendChild(wrap);
  container.appendChild(scene);

  /* ---- STATE ---- */
  var board = [null,null,null,null,null,null,null,null,null];
  var turn = 'X';
  var gameOver = false;
  var botThinking = false;
  var showFirstBanner = true;
  var redWins = 0, blueWins = 0;
  var bannerTimeout = null, botTimeout = null, firstBannerTimeout = null;

  /* ---- HELPERS ---- */
  function pushScore(r, b){
    if(api && typeof api.setScore === 'function'){ api.setScore(r, b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function'){ window.GameHub.setScore(r, b); }
  }
  function pushTurn(text, color){
    if(api && typeof api.setTurn === 'function'){ api.setTurn(text, color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function'){ window.GameHub.setTurn(text, color); }
  }
  function colorOf(mark){ return mark === 'X' ? '#ff3b5c' : '#00b4ff'; }
  function nameOf(mark){ return mark === 'X' ? 'КРАСНЫЙ' : 'ГОЛУБОЙ'; }

  function updateBanner(){
    var isX = turn === 'X';
    var color = isX ? '#ff3b5c' : '#00b4ff';
    var name = isX ? 'КРАСНЫЙ' : 'ГОЛУБОЙ';
    var mark = isX ? 'X' : 'O';
    if(showFirstBanner){
      banner.textContent = 'Первым ходит: ' + name + ' (' + mark + ')';
    } else {
      banner.textContent = 'ХОД: ' + name;
    }
    banner.style.color = color;
    pushTurn((showFirstBanner ? 'Первым ходит: ' : 'ХОД: ') + name, color);
  }

  function checkWin(b){
    for(var i = 0; i < WIN_LINES.length; i++){
      var L = WIN_LINES[i];
      if(b[L[0]] && b[L[0]] === b[L[1]] && b[L[1]] === b[L[2]]) return L;
    }
    return null;
  }

  function isFull(b){
    for(var i = 0; i < 9; i++) if(b[i] === null) return false;
    return true;
  }

  /* ---- MINIMAX BOT ---- */
  function minimax(b, player, depth){
    var w = checkWin(b);
    if(w){ var winner = b[w[0]]; return winner === 'O' ? (10 - depth) : (depth - 10); }
    if(isFull(b)) return 0;

    if(player === 'O'){
      var best = -Infinity;
      for(var i = 0; i < 9; i++){
        if(b[i] === null){
          b[i] = 'O';
          var s = minimax(b, 'X', depth + 1);
          b[i] = null;
          if(s > best) best = s;
        }
      }
      return best;
    } else {
      var bestX = Infinity;
      for(var j = 0; j < 9; j++){
        if(b[j] === null){
          b[j] = 'X';
          var s2 = minimax(b, 'O', depth + 1);
          b[j] = null;
          if(s2 < bestX) bestX = s2;
        }
      }
      return bestX;
    }
  }

  function bestBotMove(b){
    var best = -Infinity, bestIdx = -1;
    for(var i = 0; i < 9; i++){
      if(b[i] === null){
        b[i] = 'O';
        var s = minimax(b, 'X', 0);
        b[i] = null;
        if(s > best){ best = s; bestIdx = i; }
      }
    }
    return bestIdx;
  }

  function randomMove(b){
    var avail = [];
    for(var i = 0; i < 9; i++) if(b[i] === null) avail.push(i);
    if(!avail.length) return -1;
    return avail[Math.floor(Math.random() * avail.length)];
  }

  function botChooseMove(){
    if(Math.random() < 0.2) return randomMove(board);
    return bestBotMove(board);
  }

  /* ---- RENDER ---- */
  function renderMark(idx, mark){
    var cell = cells[idx];
    cell.classList.add('filled');
    var wrapper = document.createElement('div');
    wrapper.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;';
    wrapper.innerHTML = mark === 'X' ? xSVG() : oSVG();
    cell.innerHTML = '';
    cell.appendChild(wrapper);
    cell.classList.add('pop');
    setTimeout(function(){ cell.classList.remove('pop'); }, 460);
  }

  function clearCells(){
    for(var i = 0; i < 9; i++){
      cells[i].className = 'ttt-cell';
      cells[i].innerHTML = '';
    }
    var oldWin = grid.querySelector('.ttt-win-line');
    if(oldWin) oldWin.remove();
  }

  function drawWinLine(line, mark){
    var firstCell = cells[line[0]];
    var lastCell = cells[line[2]];
    var gridRect = grid.getBoundingClientRect();
    var r1 = firstCell.getBoundingClientRect();
    var r2 = lastCell.getBoundingClientRect();
    var x1 = r1.left + r1.width / 2 - gridRect.left;
    var y1 = r1.top + r1.height / 2 - gridRect.top;
    var x2 = r2.left + r2.width / 2 - gridRect.left;
    var y2 = r2.top + r2.height / 2 - gridRect.top;
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy);
    var ang = Math.atan2(dy, dx);
    var lineEl = document.createElement('div');
    lineEl.className = 'ttt-win-line';
    lineEl.style.left = x1 + 'px';
    lineEl.style.top = (y1 - 7) + 'px';
    lineEl.style.width = '0px';
    lineEl.style.transform = 'rotate(' + ang + 'rad)';
    lineEl.style.background = colorOf(mark);
    lineEl.style.color = colorOf(mark);
    grid.appendChild(lineEl);
    requestAnimationFrame(function(){
      lineEl.style.transition = 'width .42s cubic-bezier(.34,1.4,.64,1)';
      lineEl.style.width = len + 'px';
    });
  }

  /* ---- GAME LOGIC ---- */
  function placeMark(idx, mark){
    if(board[idx] !== null || gameOver) return;
    board[idx] = mark;
    renderMark(idx, mark);
    haptic('medium');
    showFirstBanner = false;
    if(firstBannerTimeout){ clearTimeout(firstBannerTimeout); firstBannerTimeout = null; }

    var w = checkWin(board);
    if(w){
      gameOver = true;
      drawWinLine(w, mark);
      if(mark === 'X') redWins++;
      else blueWins++;
      pushScore(redWins, blueWins);
      pushTurn((mark === 'X' ? 'КРАСНЫЙ' : 'ГОЛУБОЙ') + ' ПОБЕДИЛ!', colorOf(mark));
      banner.textContent = (mark === 'X' ? 'КРАСНЫЙ' : 'ГОЛУБОЙ') + ' ПОБЕДИЛ!';
      banner.style.color = colorOf(mark);
      haptic('heavy');
      againBtn.classList.remove('hidden');
      return;
    }

    if(isFull(board)){
      gameOver = true;
      banner.textContent = 'НИЧЬЯ';
      banner.style.color = '#475569';
      pushTurn('НИЧЬЯ', '#475569');
      againBtn.classList.remove('hidden');
      return;
    }

    turn = turn === 'X' ? 'O' : 'X';
    updateBanner();

    if(mode === 'bot' && turn === 'O' && !gameOver){
      botThinking = true;
      botTimeout = setTimeout(function(){
        if(gameOver){ botThinking = false; return; }
        var idx2 = botChooseMove();
        botThinking = false;
        if(idx2 >= 0) placeMark(idx2, 'O');
      }, 450);
    }
  }

  function handleCellClick(e){
    if(gameOver || botThinking) return;
    if(mode === 'bot' && turn === 'O') return;
    var idx = parseInt(e.currentTarget.dataset.idx, 10);
    if(board[idx] !== null) return;
    haptic();
    placeMark(idx, turn);
  }

  for(var ci = 0; ci < cells.length; ci++){
    cells[ci].addEventListener('click', handleCellClick);
  }

  /* ---- NEW GAME ---- */
  function newGame(){
    if(bannerTimeout){ clearTimeout(bannerTimeout); bannerTimeout = null; }
    if(botTimeout){ clearTimeout(botTimeout); botTimeout = null; }
    if(firstBannerTimeout){ clearTimeout(firstBannerTimeout); firstBannerTimeout = null; }

    board = [null,null,null,null,null,null,null,null,null];
    gameOver = false;
    botThinking = false;
    showFirstBanner = true;
    clearCells();
    againBtn.classList.add('hidden');
    pushScore(redWins, blueWins);

    turn = Math.random() < 0.5 ? 'X' : 'O';
    updateBanner();

    firstBannerTimeout = setTimeout(function(){
      showFirstBanner = false;
      updateBanner();
    }, 1400);

    if(mode === 'bot' && turn === 'O'){
      botThinking = true;
      botTimeout = setTimeout(function(){
        if(gameOver){ botThinking = false; return; }
        var idx = botChooseMove();
        botThinking = false;
        if(idx >= 0) placeMark(idx, 'O');
      }, 1400);
    }
  }

  againBtn.addEventListener('click', function(){
    haptic('medium');
    newGame();
  });

  /* ---- INIT ---- */
  redWins = 0; blueWins = 0;
  pushScore(0, 0);
  newGame();

  /* ---- CLEANUP ---- */
  return function cleanup(){
    if(bannerTimeout) clearTimeout(bannerTimeout);
    if(botTimeout) clearTimeout(botTimeout);
    if(firstBannerTimeout) clearTimeout(firstBannerTimeout);
    for(var k = 0; k < cells.length; k++){
      cells[k].removeEventListener('click', handleCellClick);
    }
    try{ scene.remove(); }catch(err){}
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('tictactoe', startTicTacToe);
}

})();
