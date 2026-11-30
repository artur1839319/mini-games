(function(){
'use strict';

/* ================================================================
   UTILS
================================================================ */
function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }

let _svgId = 0;
function pieceSVG(type, color){
  const uid = 'ch' + (++_svgId);
  const c = color === 'w'
    ? { light:'#ffffff', mid:'#eef2f8', dark:'#94a3b8', outline:'#64748b', shadow:'rgba(71,85,105,0.4)', eye:'#475569', hi:'rgba(255,255,255,0.75)' }
    : { light:'#64748b', mid:'#1e293b', dark:'#0b1220', outline:'#000000', shadow:'rgba(0,0,0,0.55)', eye:'#cbd5e1', hi:'rgba(148,163,184,0.4)' };
  const defs = `<defs>
    <radialGradient id="${uid}g" cx="0.38" cy="0.28" r="0.88">
      <stop offset="0" stop-color="${c.light}"/>
      <stop offset="0.55" stop-color="${c.mid}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </radialGradient>
    <linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c.mid}"/>
      <stop offset="1" stop-color="${c.dark}"/>
    </linearGradient>
  </defs>`;
  const shadow = `<ellipse cx="20" cy="57.5" rx="12" ry="2.6" fill="${c.shadow}"/>`;
  const base = `<ellipse cx="20" cy="53.2" rx="12.5" ry="3.2" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.5"/>`;
  let body = '';
  if(type === 'p'){
    body = `<path d="M 13 53 Q 13 47 15 41 Q 12 33 12 28 Q 12 21 20 19 Q 28 21 28 28 Q 28 33 25 41 Q 27 47 27 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="20" cy="15.5" r="7" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <ellipse cx="17" cy="12.5" rx="2.4" ry="1.5" fill="${c.hi}"/>`;
  } else if(type === 'r'){
    body = `<path d="M 11 53 L 11 24 L 9.5 24 L 9.5 11 L 14 11 L 14 16 L 17.5 16 L 17.5 11 L 22.5 11 L 22.5 16 L 26 16 L 26 11 L 30.5 11 L 30.5 24 L 29 24 L 29 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <rect x="11" y="23.5" width="18" height="1.6" fill="${c.dark}" opacity="0.55"/>
      <rect x="12.5" y="12.2" width="2.4" height="3.6" fill="${c.hi}"/>`;
  } else if(type === 'n'){
    body = `<path d="M 12.5 53 L 12.5 46 Q 8 40 10 32 Q 13 22 20 16 Q 22 12 22 9 Q 25 12 27.5 14 Q 30 18 30 24 Q 30 29 28 33 Q 27 38 28 44 L 28 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="22.5" cy="19.5" r="1.2" fill="${c.eye}"/>
      <ellipse cx="16" cy="28" rx="3" ry="1.6" fill="${c.hi}"/>`;
  } else if(type === 'b'){
    body = `<path d="M 13 53 Q 13 48 16 44 Q 12 40 12 34 Q 12 26 20 22 Q 28 26 28 34 Q 28 40 24 44 Q 27 48 27 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <path d="M 20 22 Q 16.5 18 18 14 Q 20 10 22 14 Q 23.5 18 20 22 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="20" cy="7.5" r="2.2" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>`;
  } else if(type === 'q'){
    body = `<path d="M 11 53 Q 11 48 13 44 L 13 38 L 11 20 L 15 28 L 18 16 L 20 26 L 22 16 L 25 28 L 29 20 L 27 38 L 27 44 Q 29 48 29 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="11" cy="18.5" r="2.3" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="18" cy="14" r="2.3" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="22" cy="14" r="2.3" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>
      <circle cx="29" cy="18.5" r="2.3" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>`;
  } else if(type === 'k'){
    body = `<path d="M 11 53 Q 11 48 13 44 L 13 36 L 11 20 L 15 26 L 20 16 L 25 26 L 29 20 L 27 36 L 27 44 Q 29 48 29 53 Z" fill="url(#${uid}g)" stroke="${c.outline}" stroke-width="0.4"/>
      <rect x="19" y="5" width="2" height="9" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>
      <rect x="16.5" y="7.5" width="7" height="2" fill="url(#${uid}b)" stroke="${c.outline}" stroke-width="0.4"/>`;
  }
  return `<svg viewBox="0 0 40 60" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet">${defs}${shadow}${base}${body}</svg>`;
}

/* ================================================================
   RULES ENGINE
================================================================ */
const BACK = ['r','n','b','q','k','b','n','r'];

function initialState(){
  const board = Array.from({length:8}, () => Array(8).fill(null));
  let id = 0;
  for(let c = 0; c < 8; c++){
    board[0][c] = { type: BACK[c], color: 'b', id: ++id };
    board[1][c] = { type: 'p',     color: 'b', id: ++id };
    board[6][c] = { type: 'p',     color: 'w', id: ++id };
    board[7][c] = { type: BACK[c], color: 'w', id: ++id };
  }
  return { board, turn: 'w', castling: { wk:true, wq:true, bk:true, bq:true }, epTarget: null, halfmove: 0, fullmove: 1 };
}

function cloneState(s){
  const board = new Array(8);
  for(let r = 0; r < 8; r++){
    board[r] = new Array(8);
    for(let c = 0; c < 8; c++){
      const p = s.board[r][c];
      board[r][c] = p ? { type: p.type, color: p.color, id: p.id } : null;
    }
  }
  return {
    board,
    turn: s.turn,
    castling: { wk:s.castling.wk, wq:s.castling.wq, bk:s.castling.bk, bq:s.castling.bq },
    epTarget: s.epTarget ? { r: s.epTarget.r, c: s.epTarget.c } : null,
    halfmove: s.halfmove,
    fullmove: s.fullmove
  };
}

function findKing(state, color){
  for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){
    const p = state.board[r][c];
    if(p && p.type === 'k' && p.color === color) return { r, c };
  }
  return null;
}

function isAttacked(state, r, c, byColor){
  for(const[dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){
    const nr = r + dr, nc = c + dc;
    if(nr<0||nr>7||nc<0||nc>7) continue;
    const p = state.board[nr][nc];
    if(p && p.color === byColor && p.type === 'n') return true;
  }
  const pawnRow = r + (byColor === 'w' ? 1 : -1);
  for(const dc of [-1,1]){
    const nc = c + dc;
    if(pawnRow<0||pawnRow>7||nc<0||nc>7) continue;
    const p = state.board[pawnRow][nc];
    if(p && p.color === byColor && p.type === 'p') return true;
  }
  for(const[dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]){
    const nr = r + dr, nc = c + dc;
    if(nr<0||nr>7||nc<0||nc>7) continue;
    const p = state.board[nr][nc];
    if(p && p.color === byColor && p.type === 'k') return true;
  }
  for(const[dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
    let nr = r + dr, nc = c + dc;
    while(nr>=0&&nr<8&&nc>=0&&nc<8){
      const p = state.board[nr][nc];
      if(p){
        if(p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  for(const[dr,dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]){
    let nr = r + dr, nc = c + dc;
    while(nr>=0&&nr<8&&nc>=0&&nc<8){
      const p = state.board[nr][nc];
      if(p){
        if(p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr; nc += dc;
    }
  }
  return false;
}

function isInCheck(state, color){
  const k = findKing(state, color);
  if(!k) return false;
  return isAttacked(state, k.r, k.c, color === 'w' ? 'b' : 'w');
}

function pseudoMoves(state, r, c){
  const p = state.board[r][c];
  if(!p) return [];
  const moves = [];
  const color = p.color;
  const enemy = color === 'w' ? 'b' : 'w';

  if(p.type === 'p'){
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;
    const promoRow = color === 'w' ? 0 : 7;
    const r1 = r + dir;
    if(r1 >= 0 && r1 < 8 && !state.board[r1][c]){
      if(r1 === promoRow) moves.push({ to:{ r:r1, c }, promotion: 'q' });
      else {
        moves.push({ to:{ r:r1, c } });
        if(r === startRow){
          const r2 = r + 2*dir;
          if(r2 >= 0 && r2 < 8 && !state.board[r2][c]) moves.push({ to:{ r:r2, c } });
        }
      }
    }
    if(r1 >= 0 && r1 < 8){
      for(const dc of [-1,1]){
        const nc = c + dc;
        if(nc < 0 || nc > 7) continue;
        const t = state.board[r1][nc];
        if(t && t.color === enemy){
          if(r1 === promoRow) moves.push({ to:{ r:r1, c:nc }, promotion: 'q' });
          else moves.push({ to:{ r:r1, c:nc } });
        } else if(!t && state.epTarget && state.epTarget.r === r1 && state.epTarget.c === nc){
          moves.push({ to:{ r:r1, c:nc }, ep: true });
        }
      }
    }
  } else if(p.type === 'n'){
    for(const[dr,dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]){
      const nr = r + dr, nc = c + dc;
      if(nr<0||nr>7||nc<0||nc>7) continue;
      const t = state.board[nr][nc];
      if(!t || t.color !== color) moves.push({ to:{ r:nr, c:nc } });
    }
  } else if(p.type === 'b' || p.type === 'r' || p.type === 'q'){
    let dirs;
    if(p.type === 'b') dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
    else if(p.type === 'r') dirs = [[-1,0],[1,0],[0,-1],[0,1]];
    else dirs = [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
    for(const[dr,dc] of dirs){
      let nr = r + dr, nc = c + dc;
      while(nr>=0&&nr<8&&nc>=0&&nc<8){
        const t = state.board[nr][nc];
        if(!t){ moves.push({ to:{ r:nr, c:nc } }); }
        else { if(t.color !== color) moves.push({ to:{ r:nr, c:nc } }); break; }
        nr += dr; nc += dc;
      }
    }
  } else if(p.type === 'k'){
    for(const[dr,dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]){
      const nr = r + dr, nc = c + dc;
      if(nr<0||nr>7||nc<0||nc>7) continue;
      const t = state.board[nr][nc];
      if(!t || t.color !== color) moves.push({ to:{ r:nr, c:nc } });
    }
    if(color === 'w' && r === 7 && c === 4){
      if(state.castling.wk && !state.board[7][5] && !state.board[7][6]
        && state.board[7][7] && state.board[7][7].type === 'r' && state.board[7][7].color === 'w'
        && !isAttacked(state,7,4,'b') && !isAttacked(state,7,5,'b') && !isAttacked(state,7,6,'b')){
        moves.push({ to:{ r:7, c:6 }, castle:{ rookFrom:{ r:7, c:7 }, rookTo:{ r:7, c:5 } } });
      }
      if(state.castling.wq && !state.board[7][3] && !state.board[7][2] && !state.board[7][1]
        && state.board[7][0] && state.board[7][0].type === 'r' && state.board[7][0].color === 'w'
        && !isAttacked(state,7,4,'b') && !isAttacked(state,7,3,'b') && !isAttacked(state,7,2,'b')){
        moves.push({ to:{ r:7, c:2 }, castle:{ rookFrom:{ r:7, c:0 }, rookTo:{ r:7, c:3 } } });
      }
    } else if(color === 'b' && r === 0 && c === 4){
      if(state.castling.bk && !state.board[0][5] && !state.board[0][6]
        && state.board[0][7] && state.board[0][7].type === 'r' && state.board[0][7].color === 'b'
        && !isAttacked(state,0,4,'w') && !isAttacked(state,0,5,'w') && !isAttacked(state,0,6,'w')){
        moves.push({ to:{ r:0, c:6 }, castle:{ rookFrom:{ r:0, c:7 }, rookTo:{ r:0, c:5 } } });
      }
      if(state.castling.bq && !state.board[0][3] && !state.board[0][2] && !state.board[0][1]
        && state.board[0][0] && state.board[0][0].type === 'r' && state.board[0][0].color === 'b'
        && !isAttacked(state,0,4,'w') && !isAttacked(state,0,3,'w') && !isAttacked(state,0,2,'w')){
        moves.push({ to:{ r:0, c:2 }, castle:{ rookFrom:{ r:0, c:0 }, rookTo:{ r:0, c:3 } } });
      }
    }
  }
  return moves;
}

function legalMoves(state, r, c){
  const p = state.board[r][c];
  if(!p) return [];
  const pseudo = pseudoMoves(state, r, c);
  const out = [];
  for(const m of pseudo){
    const clone = cloneState(state);
    applyMove(clone, { r, c }, m.to, m);
    if(!isInCheck(clone, p.color)) out.push(m);
  }
  return out;
}

function allLegalMoves(state, color){
  const moves = [];
  for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){
    const p = state.board[r][c];
    if(!p || p.color !== color) continue;
    for(const m of legalMoves(state, r, c)){
      moves.push({ from:{ r, c }, to: m.to, info: m });
    }
  }
  return moves;
}

function applyMove(state, from, to, info){
  const piece = state.board[from.r][from.c];
  if(!piece) return null;
  const capturedAtTarget = state.board[to.r][to.c];
  let captured = capturedAtTarget;
  let epCaptured = null;
  let epPos = null;

  state.board[to.r][to.c] = piece;
  state.board[from.r][from.c] = null;

  if(info && info.ep){
    epPos = { r: from.r, c: to.c };
    epCaptured = state.board[epPos.r][epPos.c];
    state.board[epPos.r][epPos.c] = null;
    captured = epCaptured;
  }

  if(info && info.promotion){
    piece.type = info.promotion;
  }

  if(info && info.castle){
    const rf = info.castle.rookFrom, rt = info.castle.rookTo;
    state.board[rt.r][rt.c] = state.board[rf.r][rf.c];
    state.board[rf.r][rf.c] = null;
  }

  if(piece.type === 'k'){
    if(piece.color === 'w'){ state.castling.wk = false; state.castling.wq = false; }
    else { state.castling.bk = false; state.castling.bq = false; }
  }
  if(piece.type === 'r'){
    if(piece.color === 'w'){
      if(from.r === 7 && from.c === 0) state.castling.wq = false;
      if(from.r === 7 && from.c === 7) state.castling.wk = false;
    } else {
      if(from.r === 0 && from.c === 0) state.castling.bq = false;
      if(from.r === 0 && from.c === 7) state.castling.bk = false;
    }
  }

  if(piece.type === 'p' && Math.abs(to.r - from.r) === 2){
    state.epTarget = { r: (from.r + to.r) / 2, c: from.c };
  } else {
    state.epTarget = null;
  }

  if(piece.type === 'p' || captured) state.halfmove = 0;
  else state.halfmove++;
  if(state.turn === 'b') state.fullmove++;
  state.turn = state.turn === 'w' ? 'b' : 'w';
  return { piece, captured };
}

/* ================================================================
   EVALUATION & BOTS
================================================================ */
const PIECE_VAL = { p:100, n:320, b:330, r:500, q:900, k:20000 };
const SCORE_VAL = { p:1, n:3, b:3, r:5, q:9, k:0 };

const PST = {
  p: [
    [0,0,0,0,0,0,0,0],
    [50,50,50,50,50,50,50,50],
    [10,10,20,30,30,20,10,10],
    [5,5,10,25,25,10,5,5],
    [0,0,0,20,20,0,0,0],
    [5,-5,-10,0,0,-10,-5,5],
    [5,10,10,-20,-20,10,10,5],
    [0,0,0,0,0,0,0,0]
  ],
  n: [
    [-50,-40,-30,-30,-30,-30,-40,-50],
    [-40,-20,0,0,0,0,-20,-40],
    [-30,0,10,15,15,10,0,-30],
    [-30,5,15,20,20,15,5,-30],
    [-30,0,15,20,20,15,0,-30],
    [-30,5,10,15,15,10,5,-30],
    [-40,-20,0,5,5,0,-20,-40],
    [-50,-40,-30,-30,-30,-30,-40,-50]
  ],
  b: [
    [-20,-10,-10,-10,-10,-10,-10,-20],
    [-10,0,0,0,0,0,0,-10],
    [-10,0,5,10,10,5,0,-10],
    [-10,5,5,10,10,5,5,-10],
    [-10,0,10,10,10,10,0,-10],
    [-10,10,10,10,10,10,10,-10],
    [-10,5,0,0,0,0,5,-10],
    [-20,-10,-10,-10,-10,-10,-10,-20]
  ],
  r: [
    [0,0,0,0,0,0,0,0],
    [5,10,10,10,10,10,10,5],
    [-5,0,0,0,0,0,0,-5],
    [-5,0,0,0,0,0,0,-5],
    [-5,0,0,0,0,0,0,-5],
    [-5,0,0,0,0,0,0,-5],
    [-5,0,0,0,0,0,0,-5],
    [0,0,0,5,5,0,0,0]
  ],
  q: [
    [-20,-10,-10,-5,-5,-10,-10,-20],
    [-10,0,0,0,0,0,0,-10],
    [-10,0,5,5,5,5,0,-10],
    [-5,0,5,5,5,5,0,-5],
    [0,0,5,5,5,5,0,-5],
    [-10,5,5,5,5,5,0,-10],
    [-10,0,5,0,0,0,0,-10],
    [-20,-10,-10,-5,-5,-10,-10,-20]
  ],
  k: [
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-30,-40,-40,-50,-50,-40,-40,-30],
    [-20,-30,-30,-40,-40,-30,-30,-20],
    [-10,-20,-20,-20,-20,-20,-20,-10],
    [20,20,0,0,0,0,20,20],
    [20,30,10,0,0,10,30,20]
  ]
};

function evalState(state){
  let score = 0;
  for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){
    const p = state.board[r][c];
    if(!p) continue;
    const pst = PST[p.type];
    const bonus = pst ? (p.color === 'w' ? pst[r][c] : pst[7-r][c]) : 0;
    const total = PIECE_VAL[p.type] + bonus;
    if(p.color === 'w') score += total;
    else score -= total;
  }
  return score;
}

function easyBotMove(state){
  const moves = allLegalMoves(state, 'b');
  if(moves.length === 0) return null;
  if(Math.random() < 0.22) return moves[Math.floor(Math.random() * moves.length)];
  let best = moves[0], bestScore = -Infinity;
  for(const m of moves){
    const target = state.board[m.to.r][m.to.c];
    let score = 0;
    if(target) score += PIECE_VAL[target.type] * 10;
    score += Math.random() * 60;
    if(score > bestScore){ bestScore = score; best = m; }
  }
  return best;
}

function hardBotMove(state){
  const blackMoves = allLegalMoves(state, 'b');
  if(blackMoves.length === 0) return null;
  let bestMove = blackMoves[0];
  let bestScore = Infinity;
  for(const bm of blackMoves){
    const c1 = cloneState(state);
    applyMove(c1, bm.from, bm.to, bm.info);
    const wMoves = allLegalMoves(c1, 'w');
    let score;
    if(wMoves.length === 0){
      score = isInCheck(c1, 'w') ? -1000000 : 0;
    } else {
      score = -Infinity;
      for(const wm of wMoves){
        const c2 = cloneState(c1);
        applyMove(c2, wm.from, wm.to, wm.info);
        const s = evalState(c2);
        if(s > score) score = s;
      }
    }
    if(score < bestScore){ bestScore = score; bestMove = bm; }
  }
  return bestMove;
}

/* ================================================================
   CSS
================================================================ */
function injectStyles(){
  if(document.getElementById('chess-styles')) return;
  const style = document.createElement('style');
  style.id = 'chess-styles';
  style.textContent = `
    .chess-scene{position:absolute;inset:0;display:flex;flex-direction:column;padding:6px;gap:4px;pointer-events:auto;font-family:'Segoe UI',system-ui,sans-serif}
    .chess-controls{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap;padding:2px}
    .ch-btn{border:none;border-radius:10px;padding:7px 11px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;transition:transform .07s ease,border-bottom-width .07s ease;background:linear-gradient(180deg,#f8fafc,#e2e8f0);border-bottom:4px solid #cbd5e1;color:#334155;box-shadow:inset 0 2px 0 #fff,0 4px 10px rgba(100,116,139,.18);text-shadow:none;letter-spacing:.2px}
    .ch-btn:active{transform:translateY(3px);border-bottom-width:1px!important}
    .ch-btn.active{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom-color:#0369a1;color:#fff;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),0 4px 10px rgba(14,165,233,.35)}
    .ch-btn.hint-off{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom-color:#94a3b8;color:#475569}
    .ch-btn.hint-on{background:linear-gradient(180deg,#4ade80,#22c55e);border-bottom-color:#15803d;color:#fff}
    .bot-controls{display:flex;gap:4px}
    .captured-tray{flex-shrink:0;height:44px;border-radius:10px;background:rgba(255,255,255,.65);border:1px solid rgba(203,213,225,.7);padding:4px 6px;display:flex;align-items:center;gap:2px;overflow-x:auto;overflow-y:hidden}
    .captured-tray::-webkit-scrollbar{height:0}
    .tray-piece{width:28px;height:28px;flex-shrink:0;animation:trayIn .35s cubic-bezier(.34,1.56,.64,1)}
    .tray-piece svg{width:100%;height:100%;display:block}
    @keyframes trayIn{from{opacity:0;transform:scale(.4) translateY(-12px)}to{opacity:1;transform:scale(1) translateY(0)}}
    .board-area{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;perspective:1000px;perspective-origin:50% 42%;position:relative}
    .board-wrap{position:relative;transform:rotateX(28deg);transform-style:preserve-3d;border-radius:10px;background:linear-gradient(160deg,#5a3d23,#3a2510);padding:8px;box-shadow:0 14px 0 #1a0e05,0 22px 44px rgba(0,0,0,.4),inset 0 2px 0 rgba(255,255,255,.15)}
    .board-cells{position:absolute;inset:8px;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border-radius:2px;overflow:hidden}
    .cell{position:relative;box-shadow:inset 0 0 0 1px rgba(0,0,0,.04)}
    .cell.light{background:linear-gradient(135deg,#f8fafc,#e2e8f0)}
    .cell.dark{background:linear-gradient(135deg,#64748b,#475569)}
    .cell.selected{box-shadow:inset 0 0 0 3px rgba(14,165,233,.9),inset 0 0 20px rgba(14,165,233,.35)}
    .cell.last-from{background-image:linear-gradient(rgba(250,204,21,.35),rgba(250,204,21,.35))}
    .cell.last-to{background-image:linear-gradient(rgba(250,204,21,.5),rgba(250,204,21,.5))}
    .board-pieces{position:absolute;inset:8px;pointer-events:none;transform-style:preserve-3d}
    .board-pieces>*{pointer-events:auto}
    .piece{position:absolute;width:12.5%;height:12.5%;cursor:pointer;transform-style:preserve-3d;overflow:visible;transition:left .32s cubic-bezier(.34,1.2,.64,1),top .32s cubic-bezier(.34,1.2,.64,1)}
    .piece-inner{width:100%;height:100%;transform:rotateX(-28deg) scale(1.25);transform-origin:center bottom;transform-style:preserve-3d;filter:drop-shadow(0 4px 3px rgba(0,0,0,.35));transition:filter .2s}
    .piece-inner svg{width:100%;height:100%;display:block;overflow:visible}
    .piece.moving .piece-inner{animation:piece-lift .35s ease-in-out}
    @keyframes piece-lift{0%{transform:rotateX(-28deg) scale(1.25)}25%{transform:rotateX(-28deg) scale(1.5)}75%{transform:rotateX(-28deg) scale(1.5)}100%{transform:rotateX(-28deg) scale(1.25)}}
    .piece.in-check .piece-inner{animation:check-pulse 1s ease-in-out infinite}
    @keyframes check-pulse{0%,100%{filter:drop-shadow(0 0 6px rgba(239,68,68,.9)) drop-shadow(0 4px 3px rgba(0,0,0,.35))}50%{filter:drop-shadow(0 0 18px rgba(239,68,68,1)) drop-shadow(0 4px 3px rgba(0,0,0,.35))}}
    .hint-dot{position:absolute;width:12.5%;height:12.5%;margin-left:-6.25%;margin-top:-6.25%;pointer-events:none;display:flex;align-items:center;justify-content:center}
    .hint-dot::before{content:'';width:26%;height:26%;border-radius:50%;background:radial-gradient(circle,rgba(34,197,94,.9),rgba(22,163,74,.7));box-shadow:0 0 8px rgba(34,197,94,.7)}
    .hint-ring{position:absolute;width:12.5%;height:12.5%;pointer-events:none;border-radius:50%;box-shadow:inset 0 0 0 3px rgba(239,68,68,.85),0 0 14px rgba(239,68,68,.6)}
    .chess-result{position:absolute;inset:0;background:rgba(15,23,42,.55);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:24px;z-index:100;animation:fadeIn .3s ease}
    @keyframes fadeIn{from{opacity:0}to{opacity:1}}
    .result-card{background:#fff;border-radius:24px;padding:28px 24px;max-width:340px;width:100%;text-align:center;border-bottom:6px solid #cbd5e1;box-shadow:0 24px 60px rgba(14,165,233,.3),inset 0 2px 0 #fff;animation:popIn .4s cubic-bezier(.34,1.56,.64,1)}
    @keyframes popIn{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}
    .result-card h2{font-size:28px;font-weight:900;color:#0f172a;margin-bottom:8px;background:linear-gradient(135deg,#f43f5e,#0ea5e9);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
    .result-card p{font-size:15px;color:#475569;margin-bottom:20px}
    .result-btn{border:none;border-radius:14px;padding:14px 32px;font-size:15px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.4),0 8px 16px rgba(14,165,233,.35);transition:transform .07s ease,border-bottom-width .07s ease;width:100%}
    .result-btn:active{transform:translateY(4px);border-bottom-width:1px!important}
    .status-toast{position:absolute;top:8px;left:50%;transform:translateX(-50%);padding:6px 16px;border-radius:10px;background:linear-gradient(180deg,#fef2f2,#fee2e2);border:1px solid #fca5a5;color:#b91c1c;font-size:13px;font-weight:800;z-index:50;box-shadow:0 6px 14px rgba(239,68,68,.25);animation:toastIn .3s cubic-bezier(.34,1.56,.64,1)}
    @keyframes toastIn{from{opacity:0;transform:translate(-50%,-20px)}to{opacity:1;transform:translate(-50%,0)}}
  `;
  document.head.appendChild(style);
}

/* ================================================================
   MAIN
================================================================ */
let activeTimers = [];
function safeTimeout(fn, ms){ const id = setTimeout(() => { activeTimers = activeTimers.filter(t => t !== id); fn(); }, ms); activeTimers.push(id); return id; }
function clearActiveTimers(){ activeTimers.forEach(id => { clearTimeout(id); clearInterval(id); }); activeTimers = []; }

function startChess(api){
  injectStyles();
  clearActiveTimers();

  const mode = (api && api.mode) || 'bot';
  const container = (api && api.dom) || document.getElementById('game-dom') || document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML = '';

  function pushScore(r, b){
    if(api && typeof api.setScore === 'function') { api.setScore(r, b); return; }
    if(window.GameHub && typeof window.GameHub.setScore === 'function') { window.GameHub.setScore(r, b); return; }
    const rEl = document.getElementById('score-red');
    const bEl = document.getElementById('score-blue');
    if(rEl) rEl.textContent = r;
    if(bEl) bEl.textContent = b;
  }
  function pushTurn(text, color){
    if(api && typeof api.setTurn === 'function') { api.setTurn(text, color); return; }
    if(window.GameHub && typeof window.GameHub.setTurn === 'function') { window.GameHub.setTurn(text, color); return; }
    const el = document.getElementById('turn-indicator');
    if(el) { el.textContent = text; el.style.color = color || '#475569'; }
  }

  let state = initialState();
  let selected = null;
  let valid = [];
  let lastMove = null;
  let gameOver = false;
  let hintsEnabled = true;
  let botLevel = 'easy';
  let botThinking = false;
  let redScore = 0, blueScore = 0;

  const scene = document.createElement('div');
  scene.className = 'chess-scene';
  scene.innerHTML = `
    <div class="chess-controls">
      <button class="ch-btn hint-on" data-action="hints">💡 Подсказки: ВКЛ</button>
      <div class="bot-controls" style="display:${mode === 'bot' ? 'flex' : 'none'}">
        <button class="ch-btn active" data-level="easy">Бот: Лёгкий</button>
        <button class="ch-btn" data-level="hard">Сложный</button>
      </div>
    </div>
    <div class="captured-tray" id="chess-tray-blue"></div>
    <div class="board-area" id="chess-board-area">
      <div class="board-wrap" id="chess-board-wrap">
        <div class="board-cells" id="chess-cells"></div>
        <div class="board-pieces" id="chess-pieces"></div>
      </div>
    </div>
    <div class="captured-tray" id="chess-tray-red"></div>
  `;
  container.appendChild(scene);

  const boardArea = scene.querySelector('#chess-board-area');
  const boardWrap = scene.querySelector('#chess-board-wrap');
  const cellsEl = scene.querySelector('#chess-cells');
  const piecesEl = scene.querySelector('#chess-pieces');
  const trayRed = scene.querySelector('#chess-tray-red');
  const trayBlue = scene.querySelector('#chess-tray-blue');

  const pieceElements = {};

  /* ---- layout ---- */
  function layout(){
    const r = boardArea.getBoundingClientRect();
    const size = Math.max(160, Math.min(r.width * 0.98, r.height / Math.cos(28 * Math.PI / 180) * 0.95));
    boardWrap.style.width = size + 'px';
    boardWrap.style.height = size + 'px';
  }

  /* ---- cells ---- */
  function buildCells(){
    cellsEl.innerHTML = '';
    for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){
      const cell = document.createElement('div');
      cell.className = 'cell ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
      cell.dataset.r = r;
      cell.dataset.c = c;
      cellsEl.appendChild(cell);
    }
  }

  /* ---- pieces ---- */
  function createPieceEl(piece, r, c){
    const el = document.createElement('div');
    el.className = 'piece';
    el.dataset.id = piece.id;
    el.dataset.r = r;
    el.dataset.c = c;
    el.style.left = (c * 12.5) + '%';
    el.style.top = (r * 12.5) + '%';
    el.style.transition = 'none';
    const inner = document.createElement('div');
    inner.className = 'piece-inner';
    inner.innerHTML = pieceSVG(piece.type, piece.color);
    el.appendChild(inner);
    piecesEl.appendChild(el);
    pieceElements[piece.id] = el;
    void el.offsetWidth;
    el.style.transition = '';
    return el;
  }

  function renderAllPieces(){
    piecesEl.innerHTML = '';
    for(const k in pieceElements) delete pieceElements[k];
    for(let r = 0; r < 8; r++) for(let c = 0; c < 8; c++){
      const p = state.board[r][c];
      if(p) createPieceEl(p, r, c);
    }
  }

  /* ---- hints ---- */
  function renderHints(){
    cellsEl.querySelectorAll('.hint-dot,.hint-ring').forEach(n => n.remove());
    if(!hintsEnabled || !selected) return;
    for(const m of valid){
      const target = state.board[m.to.r][m.to.c];
      const isCapture = target || m.ep;
      const el = document.createElement('div');
      el.style.left = (m.to.c * 12.5 + 6.25) + '%';
      el.style.top = (m.to.r * 12.5 + 6.25) + '%';
      if(isCapture){ el.className = 'hint-ring'; }
      else { el.className = 'hint-dot'; }
      cellsEl.appendChild(el);
    }
  }

  /* ---- selection ---- */
  function renderSelection(){
    cellsEl.querySelectorAll('.cell.selected,.cell.last-from,.cell.last-to').forEach(n => {
      n.classList.remove('selected'); n.classList.remove('last-from'); n.classList.remove('last-to');
    });
    if(lastMove){
      const fEl = cellsEl.querySelector(`.cell[data-r="${lastMove.from.r}"][data-c="${lastMove.from.c}"]`);
      const tEl = cellsEl.querySelector(`.cell[data-r="${lastMove.to.r}"][data-c="${lastMove.to.c}"]`);
      if(fEl) fEl.classList.add('last-from');
      if(tEl) tEl.classList.add('last-to');
    }
    if(selected){
      const el = cellsEl.querySelector(`.cell[data-r="${selected.r}"][data-c="${selected.c}"]`);
      if(el) el.classList.add('selected');
    }
  }

  /* ---- check pulse ---- */
  function renderCheck(){
    scene.querySelectorAll('.piece.in-check').forEach(n => n.classList.remove('in-check'));
    if(gameOver) return;
    if(isInCheck(state, state.turn)){
      const k = findKing(state, state.turn);
      if(k){
        const p = state.board[k.r][k.c];
        const el = pieceElements[p.id];
        if(el) el.classList.add('in-check');
      }
    }
  }

  /* ---- turn UI ---- */
  function updateTurnUI(){
    const who = state.turn === 'w' ? 'КРАСНОГО' : 'ГОЛУБОГО';
    const color = state.turn === 'w' ? '#f43f5e' : '#0ea5e9';
    if(isInCheck(state, state.turn)) pushTurn('ШАХ! Ход ' + who, color);
    else if(botThinking) pushTurn('Бот думает...', color);
    else pushTurn('Ход ' + who, color);
  }

  /* ---- capture handling ---- */
  function addToTray(piece){
    const tray = piece.color === 'b' ? trayRed : trayBlue;
    const mini = document.createElement('div');
    mini.className = 'tray-piece';
    mini.innerHTML = pieceSVG(piece.type, piece.color);
    tray.appendChild(mini);
  }

  function registerCapture(capturedPiece){
    if(!capturedPiece) return;
    if(capturedPiece.color === 'b') redScore += SCORE_VAL[capturedPiece.type];
    else blueScore += SCORE_VAL[capturedPiece.type];
    pushScore(redScore, blueScore);
    addToTray(capturedPiece);
  }

  /* ---- animate move ---- */
  function performMove(from, to, info){
    if(gameOver) return;
    const movingPiece = state.board[from.r][from.c];
    if(!movingPiece) return;

    const result = applyMove(state, from, to, info);
    const movedPiece = result.piece;
    const captured = result.captured;

    const el = pieceElements[movedPiece.id];
    if(el){
      el.classList.add('moving');
      el.style.left = (to.c * 12.5) + '%';
      el.style.top = (to.r * 12.5) + '%';
      el.dataset.r = to.r;
      el.dataset.c = to.c;
    }

    if(captured){
      const capEl = pieceElements[captured.id];
      if(capEl){
        safeTimeout(() => { capEl.remove(); }, 200);
      }
      delete pieceElements[captured.id];
      registerCapture(captured);
      haptic('medium');
    } else {
      haptic('light');
    }

    if(info && info.promotion){
      safeTimeout(() => {
        if(el){
          const inner = el.querySelector('.piece-inner');
          if(inner) inner.innerHTML = pieceSVG(movedPiece.type, movedPiece.color);
        }
      }, 300);
    }

    if(info && info.castle){
      const rt = info.castle.rookTo;
      const rook = state.board[rt.r][rt.c];
      if(rook){
        const rEl = pieceElements[rook.id];
        if(rEl){
          rEl.classList.add('moving');
          rEl.style.left = (rt.c * 12.5) + '%';
          rEl.style.top = (rt.r * 12.5) + '%';
          rEl.dataset.r = rt.r;
          rEl.dataset.c = rt.c;
          safeTimeout(() => rEl.classList.remove('moving'), 400);
        }
      }
    }

    safeTimeout(() => {
      if(el) el.classList.remove('moving');
    }, 400);

    lastMove = { from: { r: from.r, c: from.c }, to: { r: to.r, c: to.c } };
    selected = null;
    valid = [];
    renderSelection();
    renderHints();

    updateTurnUI();
    renderCheck();
    checkGameEnd();

    if(!gameOver && mode === 'bot' && state.turn === 'b'){
      botThinking = true;
      updateTurnUI();
      safeTimeout(runBot, 420);
    }
  }

  function runBot(){
    if(gameOver) return;
    if(state.turn !== 'b') { botThinking = false; updateTurnUI(); return; }
    const move = botLevel === 'easy' ? easyBotMove(state) : hardBotMove(state);
    botThinking = false;
    if(move){
      performMove(move.from, move.to, move.info);
    } else {
      checkGameEnd();
    }
  }

  /* ---- game end ---- */
  function checkGameEnd(){
    const moves = allLegalMoves(state, state.turn);
    if(moves.length > 0) return;
    gameOver = true;
    if(isInCheck(state, state.turn)){
      const winner = state.turn === 'w' ? 'ГОЛУБОЙ' : 'КРАСНЫЙ';
      showResult('МАТ!', 'Победа ' + (state.turn === 'w' ? 'Чёрных (Голубой)' : 'Белых (Красный)'));
    } else {
      showResult('ПАТ', 'Ничья — нет доступных ходов');
    }
  }

  function showResult(title, sub){
    const overlay = document.createElement('div');
    overlay.className = 'chess-result';
    overlay.innerHTML = `
      <div class="result-card">
        <h2>${title}</h2>
        <p>${sub}</p>
        <button class="result-btn" id="chess-replay">Играть снова</button>
      </div>
    `;
    scene.appendChild(overlay);
    overlay.querySelector('#chess-replay').onclick = () => {
      haptic('medium');
      startChess(api);
    };
  }

  /* ---- click handling ---- */
  boardWrap.addEventListener('click', (e) => {
    if(gameOver) return;
    if(botThinking) return;
    if(mode === 'bot' && state.turn === 'b') return;
    let r = -1, c = -1;
    const pieceEl = e.target.closest('.piece');
    if(pieceEl){
      r = +pieceEl.dataset.r;
      c = +pieceEl.dataset.c;
    } else {
      const cell = e.target.closest('.cell');
      if(cell){ r = +cell.dataset.r; c = +cell.dataset.c; }
    }
    if(r < 0 || c < 0) return;

    if(selected){
      const move = valid.find(m => m.to.r === r && m.to.c === c);
      if(move){ performMove(selected, { r, c }, move); return; }
    }

    const p = state.board[r][c];
    if(p && p.color === state.turn){
      selected = { r, c };
      valid = legalMoves(state, r, c);
      renderSelection();
      renderHints();
      haptic('light');
    } else {
      selected = null;
      valid = [];
      renderSelection();
      renderHints();
    }
  });

  /* ---- controls ---- */
  const hintBtn = scene.querySelector('[data-action="hints"]');
  hintBtn.addEventListener('click', () => {
    hintsEnabled = !hintsEnabled;
    hintBtn.textContent = hintsEnabled ? '💡 Подсказки: ВКЛ' : '💡 Подсказки: ВЫКЛ';
    hintBtn.classList.toggle('hint-on', hintsEnabled);
    hintBtn.classList.toggle('hint-off', !hintsEnabled);
    renderHints();
    haptic();
  });

  scene.querySelectorAll('[data-level]').forEach(btn => {
    btn.addEventListener('click', () => {
      botLevel = btn.dataset.level;
      scene.querySelectorAll('[data-level]').forEach(b => b.classList.toggle('active', b === btn));
      haptic();
    });
  });

  /* ---- resize ---- */
  let resizeT = null;
  const onResize = () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(layout, 60);
  };
  window.addEventListener('resize', onResize);

  /* ---- init ---- */
  buildCells();
  renderAllPieces();
  pushScore(0, 0);
  updateTurnUI();
  safeTimeout(() => { layout(); }, 30);
  safeTimeout(() => { layout(); }, 150);

  return function cleanup(){
    clearActiveTimers();
    window.removeEventListener('resize', onResize);
    if(resizeT) clearTimeout(resizeT);
  };
}

if(window.GameHub && typeof window.GameHub.register === 'function'){
  window.GameHub.register('chess', startChess);
}

})();
