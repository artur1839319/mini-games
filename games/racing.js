/* ============================================================
   RACING — Top-Down Racing для MINI GAMES (Telegram Mini App)
   Файл: games/racing.js · без библиотек · Canvas + Web Audio
   ============================================================ */
(function(){
'use strict';

/* ================= HELPERS ================= */
function haptic(t){ try{ window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t||'light'); }catch(e){} }
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function lerp(a,b,t){ return a+(b-a)*t; }
function angDiff(a,b){ return Math.atan2(Math.sin(b-a),Math.cos(b-a)); }
function dist2(ax,ay,bx,by){ var dx=ax-bx,dy=ay-by; return dx*dx+dy*dy; }
function rr(g,x,y,w,h,r){
  r=Math.min(r,w/2,h/2);
  g.beginPath();
  g.moveTo(x+r,y);
  g.arcTo(x+w,y,x+w,y+h,r);
  g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);
  g.arcTo(x,y,x+w,y,r);
  g.closePath();
}
function fmtTime(t,dec){
  if(t===null||t===undefined) return '—';
  var m=Math.floor(t/60), s=t-m*60;
  var ss=(dec===2)?s.toFixed(2):s.toFixed(1);
  if(s<10) ss='0'+ss;
  return m+':'+ss;
}
function shade(hex,f){
  var n=parseInt(hex.slice(1),16), r=(n>>16)&255, g=(n>>8)&255, b=n&255;
  r=clamp(Math.round(r*f),0,255); g=clamp(Math.round(g*f),0,255); b=clamp(Math.round(b*f),0,255);
  return 'rgb('+r+','+g+','+b+')';
}

/* ================= CONSTANTS (тюнинг) ================= */
var WORLD_W=2000, WORLD_H=1400;
var TW=68;            // полуширина асфальта
var RUNOFF=52;        // травяная зона вылета до отбойника
var BARRIER=TW+RUNOFF;
var CAR_COLORS=[
  {base:'#ef4444',light:'#ff9a9a',dark:'#7f1d1d',name:'КРАСНАЯ'},
  {base:'#0ea5e9',light:'#7dd3fc',dark:'#0c4a6e',name:'СИНЯЯ'},
  {base:'#f59e0b',light:'#fde68a',dark:'#78350f',name:'ЖЁЛТАЯ'},
  {base:'#22c55e',light:'#86efac',dark:'#14532d',name:'ЗЕЛЁНАЯ'}
];
var MAX_WHEEL=150*Math.PI/180;  // макс. поворот руля (150°)
var MAX_STEER=0.52;           // макс. угол передних колёс, рад
var ENGINE=280, VMAX=345, DRAG=ENGINE/(VMAX*VMAX);
var STEP=1/120;               // фиксированный шаг физики
var N_CP=8;                   // чекпоинтов на круг

/* ================= TRACK (строится один раз) ================= */
var TRACK=null;
function getTrack(){
  if(TRACK) return TRACK;
  var CP=[[720,1110],[1120,1110],[1500,1060],[1740,880],[1780,620],[1620,420],
          [1360,330],[1130,400],[980,560],[800,590],[640,470],[500,330],
          [320,360],[220,560],[230,830],[340,1060]];
  var SUB=36, pts=[], i, j;
  for(i=0;i<CP.length;i++){
    var p0=CP[(i+CP.length-1)%CP.length], p1=CP[i], p2=CP[(i+1)%CP.length], p3=CP[(i+2)%CP.length];
    for(j=0;j<SUB;j++){
      var t=j/SUB, t2=t*t, t3=t2*t;
      pts.push({
        x:0.5*((2*p1[0])+(-p0[0]+p2[0])*t+(2*p0[0]-5*p1[0]+4*p2[0]-p3[0])*t2+(-p0[0]+3*p1[0]-3*p2[0]+p3[0])*t3),
        y:0.5*((2*p1[1])+(-p0[1]+p2[1])*t+(2*p0[1]-5*p1[1]+4*p2[1]-p3[1])*t2+(-p0[1]+3*p1[1]-3*p2[1]+p3[1])*t3)
      });
    }
  }
  var N=pts.length, sArr=new Array(N), tan=new Array(N), nor=new Array(N), curv=new Array(N), curvS=new Array(N);
  var L=0; sArr[0]=0;
  for(i=1;i<N;i++){ L+=Math.sqrt(dist2(pts[i-1].x,pts[i-1].y,pts[i].x,pts[i].y)); sArr[i]=L; }
  L+=Math.sqrt(dist2(pts[N-1].x,pts[N-1].y,pts[0].x,pts[0].y));
  for(i=0;i<N;i++){
    var pr=pts[(i+N-1)%N], nx=pts[(i+1)%N];
    var tx=nx.x-pr.x, ty=nx.y-pr.y, tl=Math.sqrt(tx*tx+ty*ty)||1;
    tx/=tl; ty/=tl;
    tan[i]={x:tx,y:ty}; nor[i]={x:-ty,y:tx};
  }
  var ds=8*(L/N);
  for(i=0;i<N;i++){
    var a=tan[(i+N-4)%N], b=tan[(i+4)%N];
    curv[i]=Math.atan2(a.x*b.y-a.y*b.x, a.x*b.x+a.y*b.y)/ds;
  }
  for(i=0;i<N;i++){
    var sm=0; for(j=-2;j<=2;j++) sm+=curv[(i+j+N)%N];
    curvS[i]=sm/5;
  }

  /* --- Path2D: лента, кромки, отбойники, осевая "резина" --- */
  var ribbon=new Path2D(), edgeA=new Path2D(), edgeB=new Path2D(),
      barA=new Path2D(), barB=new Path2D(), groove=new Path2D();
  for(i=0;i<=N;i++){
    var k=i%N, P=pts[k], n=nor[k];
    var ax=P.x+n.x*TW, ay=P.y+n.y*TW, bx=P.x-n.x*TW, by=P.y-n.y*TW;
    if(i===0){ ribbon.moveTo(ax,ay); edgeA.moveTo(ax,ay); edgeB.moveTo(bx,by); groove.moveTo(P.x,P.y); }
    else{ ribbon.lineTo(ax,ay); edgeA.lineTo(ax,ay); edgeB.lineTo(bx,by); groove.lineTo(P.x,P.y); }
  }
  ribbon.closePath(); edgeA.closePath(); edgeB.closePath(); groove.closePath();
  for(i=N;i>=0;i--){
    var k2=i%N, P2=pts[k2], n2=nor[k2];
    var cx2=P2.x-n2.x*TW, cy2=P2.y-n2.y*TW;
    if(i===N) ribbon.moveTo(cx2,cy2); else ribbon.lineTo(cx2,cy2);
  }
  ribbon.closePath();
  for(i=0;i<=N;i++){
    var k3=i%N, P3=pts[k3], n3=nor[k3];
    var ax3=P3.x+n3.x*BARRIER, ay3=P3.y+n3.y*BARRIER, bx3=P3.x-n3.x*BARRIER, by3=P3.y-n3.y*BARRIER;
    if(i===0){ barA.moveTo(ax3,ay3); barB.moveTo(bx3,by3); } else{ barA.lineTo(ax3,ay3); barB.lineTo(bx3,by3); }
  }
  barA.closePath(); barB.closePath();

  /* --- Поребрики в поворотах --- */
  var mask=new Array(N);
  for(i=0;i<N;i++) mask[i]=Math.abs(curvS[i])>0.0042;
  var mask2=new Array(N);
  for(i=0;i<N;i++){
    mask2[i]=false;
    for(j=-4;j<=4;j++) if(mask[(i+j+N)%N]){ mask2[i]=true; break; }
  }
  var curbRed=new Path2D(), curbWhite=new Path2D();
  for(i=0;i<N;i+=2){
    if(!mask2[i]) continue;
    var i2=(i+2)%N;
    for(var side=-1;side<=1;side+=2){
      var q=((Math.floor(sArr[i]/16)%2)===0)?curbRed:curbWhite;
      var pA=pts[i], nA=nor[i], pB=pts[i2], nB=nor[i2];
      q.moveTo(pA.x+nA.x*TW*side, pA.y+nA.y*TW*side);
      q.lineTo(pB.x+nB.x*TW*side, pB.y+nB.y*TW*side);
      q.lineTo(pB.x+nB.x*(TW-9)*side, pB.y+nB.y*(TW-9)*side);
      q.lineTo(pA.x+nA.x*(TW-9)*side, pA.y+nA.y*(TW-9)*side);
      q.closePath();
    }
  }

  /* --- Стартовая клетчатая линия --- */
  var P0=pts[0], T0=tan[0], N0=nor[0];
  function sq(x1,y1,x2,y2){ // прямоугольник в осях (тангенс, нормаль)
    var p=new Path2D();
    function pt(u,v){ return {x:P0.x+T0.x*u+N0.x*v, y:P0.y+T0.y*u+N0.y*v}; }
    var a=pt(x1,y1), b=pt(x2,y1), c=pt(x2,y2), d=pt(x1,y2);
    p.moveTo(a.x,a.y); p.lineTo(b.x,b.y); p.lineTo(c.x,c.y); p.lineTo(d.x,d.y); p.closePath();
    return p;
  }
  var startWhite=sq(0,-TW+4,16,TW-4), startBlack=new Path2D();
  var cols=10, cw=(2*TW-8)/cols;
  for(var r=0;r<2;r++) for(var c=0;c<cols;c++){
    if((r+c)%2===0) startBlack.addPath(sq(r*8,-TW+4+c*cw,(r+1)*8,-TW+4+(c+1)*cw));
  }

  /* --- Текстуры: трава и асфальт --- */
  var grassTile=document.createElement('canvas'); grassTile.width=160; grassTile.height=160;
  var g=grassTile.getContext('2d');
  g.fillStyle='#569b4e'; g.fillRect(0,0,160,160);
  for(i=0;i<4;i++){ if(i%2===0){ g.fillStyle='rgba(255,255,255,0.045)'; g.fillRect(i*40,0,40,160); } }
  for(i=0;i<2400;i++){
    var gl=40+Math.random()*70;
    g.fillStyle='rgba('+Math.round(gl*0.55)+','+Math.round(110+gl*0.6)+','+Math.round(gl*0.5)+','+(0.25+Math.random()*0.3)+')';
    g.fillRect(Math.random()*160,Math.random()*160,1,1+Math.random()*2);
  }
  var asphTile=document.createElement('canvas'); asphTile.width=128; asphTile.height=128;
  g=asphTile.getContext('2d');
  g.fillStyle='#585d66'; g.fillRect(0,0,128,128);
  for(i=0;i<2200;i++){
    var v=70+Math.random()*60;
    g.fillStyle='rgba('+v+','+v+','+(v+6)+','+(0.2+Math.random()*0.35)+')';
    g.fillRect(Math.random()*128,Math.random()*128,1,1);
  }
  g.strokeStyle='rgba(0,0,0,0.12)'; g.lineWidth=1;
  for(i=0;i<3;i++){
    g.beginPath();
    var cx=Math.random()*128, cy=Math.random()*128;
    g.moveTo(cx,cy);
    for(j=0;j<4;j++){ cx+=(Math.random()-0.5)*40; cy+=(Math.random()-0.5)*40; g.lineTo(cx,cy); }
    g.stroke();
  }

  /* --- Статичный слой декора (отбойники, шины, деревья, трибуны) --- */
  var decor=document.createElement('canvas'); decor.width=WORLD_W; decor.height=WORLD_H;
  var d=decor.getContext('2d');
  // отбойники
  d.lineJoin='round';
  d.strokeStyle='#6b7280'; d.lineWidth=8; d.stroke(barA); d.stroke(barB);
  d.strokeStyle='#aeb8c4'; d.lineWidth=3.5; d.stroke(barA); d.stroke(barB);
  d.fillStyle='#475569';
  for(i=0;i<N;i+=10){
    for(var sd=-1;sd<=1;sd+=2){
      var px=pts[i].x+nor[i].x*(BARRIER+5)*sd, py=pts[i].y+nor[i].y*(BARRIER+5)*sd;
      d.fillRect(px-2.5,py-2.5,5,5);
    }
  }
  // стопки шин на апексах
  var lastZone=-999;
  for(i=0;i<N;i+=4){
    if(Math.abs(curvS[i])>0.0075 && i-lastZone>18){
      lastZone=i;
      var side=-Math.sign(curvS[i]);
      for(j=-1;j<=1;j++){
        var ti=(i+j*2+N)%N;
        var tx2=pts[ti].x+nor[ti].x*(BARRIER+17)*side, ty2=pts[ti].y+nor[ti].y*(BARRIER+17)*side;
        d.fillStyle='rgba(15,23,42,0.2)'; d.beginPath(); d.ellipse(tx2+3,ty2+4,10,8,0,0,7); d.fill();
        d.fillStyle='#23272e'; d.beginPath(); d.arc(tx2,ty2,9,0,7); d.fill();
        d.fillStyle='#3d434c'; d.beginPath(); d.arc(tx2,ty2,4.5,0,7); d.fill();
        d.strokeStyle='rgba(255,255,255,0.25)'; d.lineWidth=1.5;
        d.beginPath(); d.arc(tx2,ty2,7,-2.4,-0.9); d.stroke();
      }
    }
  }
  // трибуны
  var stands=[{x:520,y:1246,w:560,h:92},{x:1180,y:66,w:430,h:86}];
  var crowd=['#f87171','#60a5fa','#fbbf24','#34d399','#f472b6','#e2e8f0','#a78bfa','#fb923c'];
  stands.forEach(function(st){
    d.fillStyle='rgba(15,23,42,0.18)'; rr(d,st.x+8,st.y+10,st.w,st.h,8); d.fill();
    d.fillStyle='#cbd5e1'; rr(d,st.x,st.y,st.w,st.h,8); d.fill();
    d.fillStyle='#94a3b8'; rr(d,st.x,st.y,st.w,20,8); d.fill();
    for(var sx=st.x+6;sx<st.x+st.w-10;sx+=28){
      d.fillStyle=(Math.floor(sx/28)%2===0)?'#64748b':'#e2e8f0';
      d.fillRect(sx,st.y+3,20,14);
    }
    for(var ry=st.y+30;ry<st.y+st.h-8;ry+=12){
      for(var rx=st.x+10;rx<st.x+st.w-8;rx+=9){
        d.fillStyle=crowd[Math.floor(Math.random()*crowd.length)];
        d.beginPath(); d.arc(rx+Math.random()*3,ry+Math.random()*3,2.4,0,7); d.fill();
      }
    }
    d.fillStyle='#f1f5f9'; d.fillRect(st.x,st.y+st.h-7,st.w,7);
    d.strokeStyle='#94a3b8'; d.lineWidth=2; rr(d,st.x,st.y,st.w,st.h,8); d.stroke();
  });
  // деревья
  var trees=[];
  for(var att=0;att<400&&trees.length<44;att++){
    var tx3=36+Math.random()*(WORLD_W-72), ty3=36+Math.random()*(WORLD_H-72), tr=20+Math.random()*17;
    var ok=true, q;
    for(q=0;q<N;q+=4){ if(dist2(tx3,ty3,pts[q].x,pts[q].y)<(BARRIER+42+tr)*(BARRIER+42+tr)){ ok=false; break; } }
    if(ok) stands.forEach(function(st){ if(tx3>st.x-tr-14&&tx3<st.x+st.w+tr+14&&ty3>st.y-tr-14&&ty3<st.y+st.h+tr+14) ok=false; });
    if(ok) for(q=0;q<trees.length;q++){ if(dist2(tx3,ty3,trees[q].x,trees[q].y)<Math.pow(tr+trees[q].r+8,2)){ ok=false; break; } }
    if(!ok) continue;
    trees.push({x:tx3,y:ty3,r:tr});
    d.fillStyle='rgba(15,23,42,0.18)'; d.beginPath(); d.ellipse(tx3+7,ty3+9,tr*1.1,tr*0.8,0,0,7); d.fill();
    d.fillStyle='#2b8a3e'; d.beginPath(); d.arc(tx3,ty3,tr,0,7); d.fill();
    d.fillStyle='#37b24d'; d.beginPath(); d.arc(tx3-tr*0.35,ty3-tr*0.25,tr*0.62,0,7); d.fill();
    d.fillStyle='#40c057'; d.beginPath(); d.arc(tx3+tr*0.3,ty3-tr*0.3,tr*0.5,0,7); d.fill();
    d.fillStyle='rgba(255,255,255,0.22)'; d.beginPath(); d.arc(tx3-tr*0.28,ty3-tr*0.38,tr*0.26,0,7); d.fill();
  }
  // столбы стартовой арки
  for(var sp=-1;sp<=1;sp+=2){
    var gx=P0.x+N0.x*(TW+16)*sp, gy=P0.y+N0.y*(TW+16)*sp;
    d.fillStyle='rgba(15,23,42,0.25)'; d.beginPath(); d.arc(gx+4,gy+5,8,0,7); d.fill();
    d.fillStyle='#334155'; d.beginPath(); d.arc(gx,gy,7,0,7); d.fill();
    d.fillStyle='#64748b'; d.beginPath(); d.arc(gx-2,gy-2,2.5,0,7); d.fill();
  }

  TRACK={pts:pts,N:N,s:sArr,L:L,tan:tan,nor:nor,curv:curvS,
    ribbon:ribbon,edgeA:edgeA,edgeB:edgeB,barA:barA,barB:barB,groove:groove,
    curbRed:curbRed,curbWhite:curbWhite,startWhite:startWhite,startBlack:startBlack,
    grassTile:grassTile,asphTile:asphTile,decor:decor,P0:P0,T0:T0,N0:N0};
  return TRACK;
}

/* ================= CSS ================= */
var CSS=''
+'.rc-scene{position:absolute;inset:0;overflow:hidden;background:#569b4e;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:"Segoe UI",system-ui,-apple-system,sans-serif}'
+'.rc-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}'
+'.rc-hud{position:absolute;top:0;left:0;right:0;z-index:5;display:none;align-items:center;gap:8px;padding:8px 10px;background:rgba(255,255,255,.86);backdrop-filter:blur(8px);border-bottom:1px solid #e2e8f0;box-shadow:0 4px 14px rgba(14,165,233,.12)}'
+'.rc-hbtn{border:none;border-radius:12px;min-width:40px;height:40px;font-size:17px;font-weight:900;cursor:pointer;font-family:inherit;background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:3px solid #94a3b8;color:#334155;flex-shrink:0}'
+'.rc-hbtn:active{transform:translateY(2px);border-bottom-width:1px}'
+'.rc-hmid{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}'
+'.rc-timer{font-size:17px;font-weight:900;color:#0f172a;font-variant-numeric:tabular-nums;letter-spacing:.5px}'
+'.rc-ff{font-size:12px;color:#f59e0b;margin-left:4px;display:none}'
+'.rc-chips{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}'
+'.rc-chip{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:800;color:#334155;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:8px;padding:2px 8px;white-space:nowrap}'
+'.rc-dot{width:9px;height:9px;border-radius:50%;display:inline-block;box-shadow:0 0 4px rgba(0,0,0,.25)}'
+'.rc-toast{position:absolute;top:26%;left:50%;transform:translate(-50%,-50%) scale(.8);z-index:6;background:rgba(255,255,255,.95);border-bottom:4px solid #cbd5e1;border-radius:16px;padding:12px 22px;font-size:17px;font-weight:900;color:#0f172a;box-shadow:0 12px 30px rgba(14,165,233,.25);opacity:0;pointer-events:none;transition:opacity .25s ease,transform .25s ease;text-align:center;white-space:nowrap}'
+'.rc-toast.show{opacity:1;transform:translate(-50%,-50%) scale(1)}'
+'.rc-overlay{position:absolute;inset:0;z-index:10;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(255,255,255,.72);backdrop-filter:blur(10px);overflow-y:auto;touch-action:pan-y}'
+'.rc-card{background:#fff;border-radius:26px;padding:24px 20px;max-width:420px;width:100%;border-bottom:6px solid #cbd5e1;box-shadow:0 20px 50px rgba(14,165,233,.22),inset 0 2px 0 #fff;text-align:center;margin:auto;animation:rc-pop .3s cubic-bezier(.34,1.56,.64,1) both}'
+'@keyframes rc-pop{0%{transform:scale(.85);opacity:0}100%{transform:scale(1);opacity:1}}'
+'.rc-title{font-size:26px;font-weight:900;color:#0f172a;letter-spacing:.3px}'
+'.rc-sub{font-size:13px;color:#64748b;margin:4px 0 14px}'
+'.rc-sec{font-size:11px;font-weight:900;letter-spacing:1px;color:#94a3b8;text-align:left;margin:12px 2px 6px}'
+'.rc-modes{display:grid;grid-template-columns:1fr 1fr;gap:10px}'
+'.rc-mode{border:2px solid #e2e8f0;border-radius:16px;background:linear-gradient(160deg,#ffffff,#f8fafc);padding:12px 6px;cursor:pointer;font-family:inherit;transition:transform .07s ease;box-shadow:0 4px 10px rgba(14,165,233,.08)}'
+'.rc-mode:active{transform:scale(.96)}'
+'.rc-mode.sel{border-color:#f43f5e;background:linear-gradient(160deg,#fff1f2,#ffe4e6);box-shadow:0 6px 16px rgba(244,63,94,.25)}'
+'.rc-mode b{display:block;font-size:15px;font-weight:900;color:#0f172a}'
+'.rc-mode small{display:block;font-size:11px;font-weight:700;color:#64748b;margin-top:2px}'
+'.rc-laps{display:flex;gap:10px}'
+'.rc-lap{flex:1;border:2px solid #e2e8f0;border-radius:14px;background:#f8fafc;padding:10px 4px;cursor:pointer;font-family:inherit;font-size:14px;font-weight:900;color:#0f172a}'
+'.rc-lap small{display:block;font-size:10px;font-weight:700;color:#64748b}'
+'.rc-lap.sel{border-color:#0ea5e9;background:#e0f2fe;box-shadow:0 6px 16px rgba(14,165,233,.25)}'
+'.rc-btn{border:none;border-radius:18px;padding:15px 20px;font-size:16px;font-weight:800;color:#fff;cursor:pointer;font-family:inherit;width:100%;margin-top:12px;letter-spacing:.4px;text-shadow:0 1px 2px rgba(0,0,0,.15);transition:transform .07s ease,border-bottom-width .07s ease}'
+'.rc-btn:active{transform:translateY(4px);border-bottom-width:1px!important}'
+'.rc-red{background:linear-gradient(180deg,#fb7185,#f43f5e);border-bottom:5px solid #9f1239;box-shadow:inset 0 2px 0 rgba(255,255,255,.55),0 10px 22px rgba(244,63,94,.35)}'
+'.rc-blue{background:linear-gradient(180deg,#38bdf8,#0ea5e9);border-bottom:5px solid #0369a1;box-shadow:inset 0 2px 0 rgba(255,255,255,.55),0 10px 22px rgba(14,165,233,.35)}'
+'.rc-gray{background:linear-gradient(180deg,#e2e8f0,#cbd5e1);border-bottom:5px solid #94a3b8;color:#334155;text-shadow:none;box-shadow:inset 0 2px 0 #fff}'
+'.rc-hint{font-size:11px;color:#94a3b8;margin-top:12px;line-height:1.5}'
+'.rc-podium{display:flex;align-items:flex-end;justify-content:center;gap:8px;margin:16px 0 4px;height:190px}'
+'.rc-pcol{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;width:23%;height:100%}'
+'.rc-pmedal{font-size:20px}'
+'.rc-pname{font-size:10px;font-weight:900;color:#334155;margin:2px 0;white-space:nowrap}'
+'.rc-pbar{width:100%;border-radius:10px 10px 4px 4px;display:flex;align-items:flex-start;justify-content:center;color:#fff;font-size:22px;font-weight:900;padding-top:6px;text-shadow:0 2px 3px rgba(0,0,0,.3);box-shadow:inset 0 3px 0 rgba(255,255,255,.35),0 6px 14px rgba(0,0,0,.18);animation:rc-grow .5s cubic-bezier(.34,1.4,.64,1) both;transform-origin:bottom}'
+'@keyframes rc-grow{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}'
+'.rc-ptime{font-size:11px;font-weight:800;color:#475569;margin-top:4px;font-variant-numeric:tabular-nums}'
+'.rc-safe{position:absolute;bottom:0;left:0;width:0;height:env(safe-area-inset-bottom,0px);pointer-events:none;visibility:hidden}';

/* ============================================================
   START RACING
   ============================================================ */
function startRacing(api){
  var container=(api&&(api.dom||api.domContainer))||document.getElementById('game-dom')||document.getElementById('game-arena');
  if(!container) return function(){};
  container.innerHTML='';
  if(!document.getElementById('racing-styles')){
    var st=document.createElement('style'); st.id='racing-styles'; st.textContent=CSS;
    document.head.appendChild(st);
  }
  var T=getTrack();

  /* ---------- DOM ---------- */
  var scene=document.createElement('div'); scene.className='rc-scene';
  var canvas=document.createElement('canvas'); canvas.className='rc-canvas';
  var ctx=canvas.getContext('2d');
  var hud=document.createElement('div'); hud.className='rc-hud';
  var btnExit=document.createElement('button'); btnExit.className='rc-hbtn'; btnExit.textContent='✕';
  var hmid=document.createElement('div'); hmid.className='rc-hmid';
  var timerEl=document.createElement('div'); timerEl.className='rc-timer';
  var timerTxt=document.createElement('span'); timerTxt.textContent='0:00.0';
  var ffEl=document.createElement('span'); ffEl.className='rc-ff'; ffEl.textContent='⏩';
  timerEl.appendChild(timerTxt); timerEl.appendChild(ffEl);
  var chipsEl=document.createElement('div'); chipsEl.className='rc-chips';
  hmid.appendChild(timerEl); hmid.appendChild(chipsEl);
  var btnMute=document.createElement('button'); btnMute.className='rc-hbtn';
  hud.appendChild(btnExit); hud.appendChild(hmid); hud.appendChild(btnMute);
  var toastEl=document.createElement('div'); toastEl.className='rc-toast';
  var menuOv=document.createElement('div'); menuOv.className='rc-overlay';
  var finishOv=document.createElement('div'); finishOv.className='rc-overlay'; finishOv.style.display='none';
  var safeProbe=document.createElement('div'); safeProbe.className='rc-safe';
  scene.appendChild(canvas); scene.appendChild(hud); scene.appendChild(toastEl);
  scene.appendChild(menuOv); scene.appendChild(finishOv); scene.appendChild(safeProbe);
  container.appendChild(scene);

  /* ---------- STATE ---------- */
  var cfg={humans:(api&&api.mode==='pvp')?2:1, laps:3};
  var state='menu';               // menu | countdown | racing | finished
  var cars=[], wheels=[], particles=[], finishOrder=[];
  var raceTime=0, cd=0, cdPrev=4, goFlash=0, timeScale=1, finishDelay=0, finishShown=false;
  var cam={x:WORLD_W/2,y:WORLD_H/2,zoom:0.3}, shake=0;
  var W=300,H=300,dpr=1,baseZoom=0.7,fitZoom=0.2,safeBottom=0;
  var raf=0, last=performance.now(), acc=0, hudAcc=0, skidFadeAcc=0, attractT=0;
  var running=true, cleaned=false, toastTO=null, wrongWayAcc=0, wrongWayMsg=0;
  var grassPat=ctx.createPattern(T.grassTile,'repeat');
  var asphPat=ctx.createPattern(T.asphTile,'repeat');
  var skid=document.createElement('canvas'); skid.width=1500; skid.height=1050;
  var sk=skid.getContext('2d'); sk.scale(0.75,0.75); sk.lineCap='round';
  var chipRefs=[];

  /* ---------- HUB ---------- */
  function pushScore(r,b){
    if(api&&typeof api.setScore==='function'){ api.setScore(r,b); return; }
    if(window.GameHub&&typeof window.GameHub.setScore==='function') window.GameHub.setScore(r,b);
  }
  function pushTurn(t,c){
    if(api&&typeof api.setTurn==='function'){ api.setTurn(t,c); return; }
    if(window.GameHub&&typeof window.GameHub.setTurn==='function') window.GameHub.setTurn(t,c);
  }

  /* ---------- AUDIO (процедурный) ---------- */
  var AC=null,master=null,engO1=null,engO2=null,engGain=null,noiseSrc=null,scrGain=null,muted=false,lastCrash=0;
  try{ muted=localStorage.getItem('rc_muted')==='1'; }catch(e){}
  btnMute.textContent=muted?'🔇':'🔊';
  function initAudio(){
    if(AC) return;
    try{
      var Ctor=window.AudioContext||window.webkitAudioContext; if(!Ctor) return;
      AC=new Ctor();
      master=AC.createGain(); master.gain.value=muted?0:0.85; master.connect(AC.destination);
      var lp=AC.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=850;
      engGain=AC.createGain(); engGain.gain.value=0;
      engO1=AC.createOscillator(); engO1.type='sawtooth'; engO1.frequency.value=58;
      engO2=AC.createOscillator(); engO2.type='square'; engO2.frequency.value=29;
      var eg2=AC.createGain(); eg2.gain.value=0.5;
      engO1.connect(lp); engO2.connect(eg2); eg2.connect(lp); lp.connect(engGain); engGain.connect(master);
      engO1.start(); engO2.start();
      var nb=AC.createBuffer(1,AC.sampleRate*1.5,AC.sampleRate), ch=nb.getChannelData(0);
      for(var i=0;i<ch.length;i++) ch[i]=Math.random()*2-1;
      noiseSrc=AC.createBufferSource(); noiseSrc.buffer=nb; noiseSrc.loop=true;
      var bp=AC.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=950; bp.Q.value=4;
      scrGain=AC.createGain(); scrGain.gain.value=0;
      noiseSrc.connect(bp); bp.connect(scrGain); scrGain.connect(master); noiseSrc.start();
    }catch(e){ AC=null; }
  }
  function resumeAudio(){ try{ if(AC&&AC.state==='suspended') AC.resume(); }catch(e){} }
  function beep(f,dur,vol,type){
    if(!AC||muted) return;
    try{
      var o=AC.createOscillator(), g=AC.createGain(), t=AC.currentTime;
      o.type=type||'sine'; o.frequency.value=f;
      g.gain.setValueAtTime(vol||0.2,t); g.gain.exponentialRampToValueAtTime(0.001,t+dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t+dur+0.02);
    }catch(e){}
  }
  function crashSound(power){
    if(!AC||muted) return;
    var now=performance.now(); if(now-lastCrash<120) return; lastCrash=now;
    try{
      var t=AC.currentTime, v=clamp(power/300,0.12,0.5);
      var o=AC.createOscillator(), g=AC.createGain();
      o.type='sine'; o.frequency.setValueAtTime(90,t); o.frequency.exponentialRampToValueAtTime(38,t+0.14);
      g.gain.setValueAtTime(v,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.16);
      o.connect(g); g.connect(master); o.start(t); o.stop(t+0.2);
      var ns=AC.createBufferSource(); ns.buffer=noiseSrc.buffer; ns.playbackRate.value=0.5;
      var lp=AC.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=500;
      var ng=AC.createGain(); ng.gain.setValueAtTime(v*0.8,t); ng.gain.exponentialRampToValueAtTime(0.001,t+0.12);
      ns.connect(lp); lp.connect(ng); ng.connect(master); ns.start(t); ns.stop(t+0.15);
    }catch(e){}
  }
  function audioFrame(){
    if(!AC||!engGain) return;
    try{
      var t=AC.currentTime, sn=0, slip=0, i;
      for(i=0;i<cars.length;i++){
        if(!cars[i].isHuman) continue;
        sn=Math.max(sn,Math.abs(cars[i].vf)/VMAX);
        if(!cars[i].grass) slip=Math.max(slip,cars[i].slip);
      }
      var active=(state==='racing'||state==='countdown');
      var rev=(state==='countdown')?(0.18+0.1*Math.sin(performance.now()/90)):0;
      var f=58+150*(sn+rev)+Math.sin(performance.now()/33)*1.5;
      engO1.frequency.setTargetAtTime(f,t,0.06);
      engO2.frequency.setTargetAtTime(f*0.5,t,0.06);
      engGain.gain.setTargetAtTime(active?(0.045+0.05*sn+rev*0.06):0,t,0.1);
      scrGain.gain.setTargetAtTime(state==='racing'?clamp(slip/260,0,1)*0.13:0,t,0.07);
    }catch(e){}
  }
  btnMute.addEventListener('click',function(){
    haptic(); muted=!muted; btnMute.textContent=muted?'🔇':'🔊';
    try{ localStorage.setItem('rc_muted',muted?'1':'0'); }catch(e){}
    try{ if(master) master.gain.setTargetAtTime(muted?0:0.85,AC.currentTime,0.05); }catch(e){}
  });

  /* ---------- TOAST ---------- */
  function toast(msg,color,dur){
    toastEl.textContent=msg; toastEl.style.color=color||'#0f172a';
    toastEl.classList.add('show');
    if(toastTO) clearTimeout(toastTO);
    toastTO=setTimeout(function(){ toastEl.classList.remove('show'); },dur||1800);
  }

  /* ---------- CARS ---------- */
  function makeCar(idx){
    return {idx:idx,col:CAR_COLORS[idx],isHuman:false,x:0,y:0,a:0,vx:0,vy:0,vf:0,vl:0,slip:0,
      steerVis:0,ctrl:{steer:0,throttle:0,brake:0,reverse:false},
      trackIdx:0,s:0,prevS:0,lat:0,grass:false,lap:0,nextCp:1,
      finished:false,finishTime:null,progress:0,place:1,
      skillTop:1,skillLat:1,offset:0,phase:Math.random()*7,botSteer:0,
      lowT:0,recover:0,smokeAcc:0,grassAcc:0,prevRear:null,brakeLight:false};
  }
  for(var ci=0;ci<4;ci++) cars.push(makeCar(ci));

  function sampleAtS(s){
    s=((s%T.L)+T.L)%T.L;
    var lo=0,hi=T.N-1;
    while(lo<hi){ var mid=(lo+hi+1)>>1; if(T.s[mid]<=s) lo=mid; else hi=mid-1; }
    return lo;
  }
  function resetRace(){
    finishOrder=[]; particles.length=0; raceTime=0; timeScale=1; finishShown=false;
    wrongWayAcc=0; wrongWayMsg=0; shake=0;
    sk.clearRect(0,0,WORLD_W,WORLD_H);
    for(var k=0;k<4;k++){
      var c=cars[k], row=Math.floor(k/2), col=k%2;
      var s0=T.L-70-row*34, lat=(col===0?-26:26);
      var i=sampleAtS(s0), P=T.pts[i], n=T.nor[i], tn=T.tan[i];
      c.isHuman=k<cfg.humans;
      c.x=P.x+n.x*lat; c.y=P.y+n.y*lat; c.a=Math.atan2(tn.y,tn.x);
      c.vx=0; c.vy=0; c.vf=0; c.vl=0; c.slip=0; c.steerVis=0;
      c.ctrl.steer=0; c.ctrl.throttle=0; c.ctrl.brake=1; c.ctrl.reverse=false;
      c.trackIdx=i; c.s=s0; c.prevS=s0; c.lat=lat; c.grass=false;
      c.lap=0; c.nextCp=1; c.finished=false; c.finishTime=null; c.progress=s0; c.place=k+1;
      c.skillTop=c.isHuman?1:(0.93+((k*37)%10)/100+Math.random()*0.03);
      c.skillLat=c.isHuman?1:(0.9+Math.random()*0.12);
      c.offset=(Math.random()*2-1)*14; c.phase=Math.random()*7; c.botSteer=0;
      c.lowT=0; c.recover=0; c.smokeAcc=0; c.grassAcc=0; c.prevRear=null; c.brakeLight=false;
    }
    wheels=[];
    for(var h=0;h<cfg.humans;h++) wheels.push({carIdx:h,col:CAR_COLORS[h],cx:0,cy:0,R:70,angle:0,av:0,touchId:null,enabled:true,hintT:6});
    layoutWheels();
    buildChips();
    snapCamera();
  }

  /* ---------- LAYOUT / RESIZE ---------- */
  function layoutWheels(){
    var n=wheels.length, i;
    if(n===1){
      var R=clamp(Math.min(W,H)*0.23,78,128);
      wheels[0].R=R; wheels[0].cx=W/2; wheels[0].cy=H-R-14-safeBottom;
    }else{
      var Rm=clamp(Math.min(W,H)*0.16,50,88);
      var topY=56+Rm+8, botY=H-Rm-12-safeBottom, lx=Rm+12, rx=W-Rm-12;
      var pos=(n===2)?[[lx,botY],[rx,topY]]:(n===3)?[[lx,botY],[rx,botY],[lx,topY]]:[[lx,botY],[rx,botY],[lx,topY],[rx,topY]];
      for(i=0;i<n;i++){ wheels[i].R=Rm; wheels[i].cx=pos[i][0]; wheels[i].cy=pos[i][1]; }
    }
  }
  function resize(){
    W=container.clientWidth||300; H=container.clientHeight||300;
    dpr=Math.min(window.devicePixelRatio||1,3);
    canvas.width=Math.round(W*dpr); canvas.height=Math.round(H*dpr);
    baseZoom=clamp(Math.min(W,H)/560,0.5,1.15);
    fitZoom=Math.min(W/(WORLD_W+140),H/(WORLD_H+140));
    safeBottom=safeProbe.offsetHeight||0;
    layoutWheels();
  }
  var ro=null;
  if(typeof ResizeObserver!=='undefined'){ ro=new ResizeObserver(function(){ resize(); }); ro.observe(container); }
  window.addEventListener('resize',resize);
  window.addEventListener('orientationchange',resize);
  resize();

  /* ---------- CAMERA ---------- */
  function camTargets(){
    if(state==='menu') return {x:WORLD_W/2,y:WORLD_H/2,z:fitZoom*(1+0.03*Math.sin(attractT*0.5))};
    var humansAlive=cars.filter(function(c){ return c.isHuman; });
    if(cfg.humans===1){
      var p=cars[0];
      return {x:p.x+p.vx*0.38,y:p.y+p.vy*0.38,z:baseZoom};
    }
    var minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
    for(var i=0;i<4;i++){
      minX=Math.min(minX,cars[i].x); maxX=Math.max(maxX,cars[i].x);
      minY=Math.min(minY,cars[i].y); maxY=Math.max(maxY,cars[i].y);
    }
    var pad=170, bw=maxX-minX+pad*2, bh=maxY-minY+pad*2;
    var z=clamp(Math.min(W/bw,H/bh),fitZoom,baseZoom*0.9);
    return {x:(minX+maxX)/2,y:(minY+maxY)/2,z:z};
  }
  function clampCam(){
    var vw=W/cam.zoom, vh=H/cam.zoom, m=120;
    cam.x=(vw<WORLD_W+m*2)?clamp(cam.x,vw/2-m,WORLD_W-vw/2+m):WORLD_W/2;
    cam.y=(vh<WORLD_H+m*2)?clamp(cam.y,vh/2-m,WORLD_H-vh/2+m):WORLD_H/2;
  }
  function snapCamera(){ var t=camTargets(); cam.x=t.x; cam.y=t.y; cam.zoom=t.z; clampCam(); }
  function updateCamera(dt){
    var t=camTargets();
    var k=1-Math.exp(-4.2*dt), kz=1-Math.exp(-2.6*dt);
    cam.x=lerp(cam.x,t.x,k); cam.y=lerp(cam.y,t.y,k); cam.zoom=lerp(cam.zoom,t.z,kz);
    clampCam();
    shake*=Math.exp(-6*dt);
  }

  /* ---------- INPUT: ВИРТУАЛЬНЫЕ РУЛИ (multi-touch) ---------- */
  function canvasPoint(cx,cy){
    var r=canvas.getBoundingClientRect();
    return {x:cx-r.left,y:cy-r.top};
  }
  function grabWheel(id,p){
    for(var i=0;i<wheels.length;i++){
      var w=wheels[i];
      if(!w.enabled||w.touchId!==null) continue;
      if(dist2(p.x,p.y,w.cx,w.cy)<Math.pow(w.R*1.3,2)){
        w.touchId=id; w.av=0; w.prevA=Math.atan2(p.y-w.cy,p.x-w.cx);
        haptic(); return true;
      }
    }
    return false;
  }
  function moveWheel(id,p){
    for(var i=0;i<wheels.length;i++){
      var w=wheels[i];
      if(w.touchId!==id) continue;
      var a=Math.atan2(p.y-w.cy,p.x-w.cx);
      if(dist2(p.x,p.y,w.cx,w.cy)>Math.pow(w.R*0.22,2)){
        w.angle=clamp(w.angle+angDiff(w.prevA,a),-MAX_WHEEL,MAX_WHEEL);
      }
      w.prevA=a; return;
    }
  }
  function releaseWheel(id){
    for(var i=0;i<wheels.length;i++) if(wheels[i].touchId===id){ wheels[i].touchId=null; wheels[i].av=0; }
  }
  function onTouchStart(e){
    e.preventDefault(); resumeAudio();
    for(var i=0;i<e.changedTouches.length;i++){
      var t=e.changedTouches[i];
      grabWheel(t.identifier,canvasPoint(t.clientX,t.clientY));
    }
  }
  function onTouchMove(e){
    e.preventDefault();
    for(var i=0;i<e.changedTouches.length;i++){
      var t=e.changedTouches[i];
      moveWheel(t.identifier,canvasPoint(t.clientX,t.clientY));
    }
  }
  function onTouchEnd(e){
    e.preventDefault();
    for(var i=0;i<e.changedTouches.length;i++) releaseWheel(e.changedTouches[i].identifier);
  }
  canvas.addEventListener('touchstart',onTouchStart,{passive:false});
  canvas.addEventListener('touchmove',onTouchMove,{passive:false});
  canvas.addEventListener('touchend',onTouchEnd,{passive:false});
  canvas.addEventListener('touchcancel',onTouchEnd,{passive:false});
  // мышь — как палец (для теста на десктопе)
  var mouseDown=false;
  function onMouseDown(e){ e.preventDefault(); mouseDown=true; grabWheel('m',canvasPoint(e.clientX,e.clientY)); }
  function onMouseMove(e){ if(mouseDown) moveWheel('m',canvasPoint(e.clientX,e.clientY)); }
  function onMouseUp(){ if(mouseDown){ mouseDown=false; releaseWheel('m'); } }
  canvas.addEventListener('mousedown',onMouseDown);
  window.addEventListener('mousemove',onMouseMove);
  window.addEventListener('mouseup',onMouseUp);
  function prevent(e){ e.preventDefault(); }
  scene.addEventListener('gesturestart',prevent);
  scene.addEventListener('dblclick',prevent);
  canvas.addEventListener('contextmenu',prevent);

  /* ---------- BOT AI ---------- */
  function botControl(c,dt,skill){
    var look=70+Math.abs(c.vf)*0.75;
    var ti=(c.trackIdx+Math.round(look/(T.L/T.N)))%T.N;
    // кривизна впереди → целевая скорость
    var kMax=0.0001, span=Math.round((80+Math.abs(c.vf)*0.9)/(T.L/T.N));
    for(var k=4;k<=span;k+=3){
      var kk=Math.abs(T.curv[(c.trackIdx+k)%T.N]);
      if(kk>kMax) kMax=kk;
    }
    var targetV=clamp(Math.sqrt(235*c.skillLat*skill/kMax),125,VMAX*c.skillTop*skill);
    // апекс + личный сдвиг
    var curve=T.curv[ti];
    var latT=Math.sign(curve)*Math.min(30,Math.abs(curve)*4200)+c.offset*Math.sin(raceTime*0.35+c.phase);
    // обгон / объезд
    for(var i=0;i<4;i++){
      var o=cars[i]; if(o===c) continue;
      var dx=o.x-c.x, dy=o.y-c.y;
      var fwd=dx*Math.cos(c.a)+dy*Math.sin(c.a);
      var side=-dx*Math.sin(c.a)+dy*Math.cos(c.a);
      if(fwd>0&&fwd<105&&Math.abs(side)<30){
        latT=clamp(o.lat+(o.lat>0?-42:42),-(TW-24),TW-24);
        if(fwd<55) targetV=Math.min(targetV,Math.abs(o.vf)*0.95+30);
      }
    }
    latT=clamp(latT,-(TW-22),TW-22);
    var tp=T.pts[ti], tn=T.nor[ti];
    var tx=tp.x+tn.x*latT, ty=tp.y+tn.y*latT;
    var desired=Math.atan2(ty-c.y,tx-c.x);
    var diff=angDiff(c.a,desired);
    var steerT=clamp(diff*2.6,-1,1);
    c.botSteer=lerp(c.botSteer,steerT,1-Math.exp(-7*dt));
    c.ctrl.steer=c.botSteer;
    c.ctrl.reverse=false;
    if(c.recover>0){
      c.recover-=dt;
      c.ctrl.reverse=true; c.ctrl.throttle=0.7; c.ctrl.brake=0;
      c.ctrl.steer=clamp(-Math.sign(c.lat),-1,1);
      return;
    }
    if(Math.abs(diff)>1.25){ c.ctrl.throttle=0.35; c.ctrl.brake=0; }
    else if(c.vf>targetV+12){ c.ctrl.throttle=0; c.ctrl.brake=1; }
    else{ c.ctrl.throttle=1; c.ctrl.brake=0; }
    // лёгкая «резинка» к лидеру-человеку
    var bestH=-1e9;
    for(i=0;i<4;i++) if(cars[i].isHuman&&!cars[i].finished) bestH=Math.max(bestH,cars[i].progress);
    if(bestH>-1e8&&!c.isHuman){
      var gap=bestH-c.progress;
      if(gap>500){ c.ctrl.throttle=Math.min(1,c.ctrl.throttle*1.08); }
      else if(gap<-550&&c.ctrl.throttle>0){ c.ctrl.throttle*=0.94; }
    }
    // застрял → сдаёт назад
    if(Math.abs(c.vf)<20&&state==='racing'&&!c.finished){ c.lowT+=dt; if(c.lowT>2.5){ c.recover=1.1; c.lowT=0; } }
    else c.lowT=0;
  }

  /* ---------- PHYSICS ---------- */
  function carStep(c,dt){
    var ctrl=c.ctrl;
    var fwdX=Math.cos(c.a), fwdY=Math.sin(c.a);
    // руль → передние колёса
    c.steerVis=lerp(c.steerVis,ctrl.steer*MAX_STEER,1-Math.exp(-14*dt));
    var steerEff=ctrl.steer*MAX_STEER/(1+Math.abs(c.vf)/140);
    var eff=(Math.abs(c.vf)<40)?(c.vf<0?-40:40):c.vf;
    c.a+=eff/34*Math.tan(steerEff)*dt;
    fwdX=Math.cos(c.a); fwdY=Math.sin(c.a);
    var rgtX=-fwdY, rgtY=fwdX;
    var vf=c.vx*fwdX+c.vy*fwdY, vl=c.vx*rgtX+c.vy*rgtY;
    c.slip=Math.abs(vl);
    // двигатель / тормоз / сопротивление
    var grassF=c.grass?0.45:1;
    var eng=ctrl.reverse?-170:ENGINE*ctrl.throttle*grassF*(c.isHuman?1:c.skillTop);
    vf+=eng*dt;
    vf-=DRAG*vf*Math.abs(vf)*dt*(c.grass?2.2:1);
    vf-=0.3*vf*dt;
    c.brakeLight=false;
    if(ctrl.brake>0){
      c.brakeLight=true;
      var dec=430*ctrl.brake*dt;
      if(Math.abs(vf)<=dec) vf=0; else vf-=(vf>0?1:-1)*dec;
    }
    if(c.grass) vf*=Math.exp(-0.9*dt);
    vf=clamp(vf,-95,380);
    // сцепление / дрифт
    var grip=c.grass?3.4:(Math.abs(c.lat)>TW-9?8:9);
    if(c.slip>50&&!c.grass) grip=2.3;
    vl*=Math.exp(-grip*dt);
    c.vf=vf; c.vl=vl;
    c.vx=fwdX*vf+rgtX*vl; c.vy=fwdY*vf+rgtY*vl;
    c.x+=c.vx*dt; c.y+=c.vy*dt;

    /* --- позиция на трассе --- */
    var best=c.trackIdx, bd=Infinity;
    for(var k=-10;k<=10;k++){
      var i=(c.trackIdx+k+T.N)%T.N;
      var dd=dist2(c.x,c.y,T.pts[i].x,T.pts[i].y);
      if(dd<bd){ bd=dd; best=i; }
    }
    c.trackIdx=best;
    var P=T.pts[best], tn=T.tan[best], nn=T.nor[best];
    var along=(c.x-P.x)*tn.x+(c.y-P.y)*tn.y;
    c.s=((T.s[best]+along)%T.L+T.L)%T.L;
    c.lat=(c.x-P.x)*nn.x+(c.y-P.y)*nn.y;
    c.grass=Math.abs(c.lat)>TW-4;

    /* --- отбойник --- */
    var limit=BARRIER-13;
    if(Math.abs(c.lat)>limit){
      var sgn=c.lat>0?1:-1;
      var over=Math.abs(c.lat)-limit;
      c.x-=nn.x*sgn*over; c.y-=nn.y*sgn*over;
      var vn=(c.vx*nn.x+c.vy*nn.y)*sgn;
      if(vn>0){
        c.vx-=nn.x*sgn*vn*1.45; c.vy-=nn.y*sgn*vn*1.45;
        c.vx*=0.96; c.vy*=0.96;
        if(vn>70){ spawnSparks(c.x+nn.x*sgn*12,c.y+nn.y*sgn*12,vn); crashSound(vn); if(c.isHuman) shake=Math.min(9,vn/35); }
      }
      c.lat=sgn*limit;
    }

    /* --- чекпоинты и круги --- */
    if(!c.finished&&state==='racing'){
      var fd=(c.s-c.prevS+T.L)%T.L;
      if(fd>0&&fd<250){
        var targetS=(c.nextCp*T.L/N_CP)%T.L;
        var toT=(targetS-c.prevS+T.L)%T.L;
        if(toT>0&&toT<=fd){
          if(c.nextCp===N_CP){
            c.lap++;
            c.nextCp=1;
            if(c.isHuman&&c.lap<cfg.laps){ toast('КРУГ '+(c.lap+1)+'/'+cfg.laps,c.col.base,1200); beep(700,0.1,0.15); }
            if(c.lap>=cfg.laps) onCarFinish(c);
          }else c.nextCp++;
        }
      }
      c.prevS=c.s;
    }
    c.progress=c.lap*T.L+c.s;

    /* --- следы шин и дым --- */
    var speed=Math.sqrt(c.vx*c.vx+c.vy*c.vy);
    var skidding=(c.slip>55||(Math.abs(ctrl.steer)>0.8&&speed>190))&&!c.grass&&speed>80;
    var rx=c.x-fwdX*13, ry=c.y-fwdY*13;
    if(skidding){
      var alpha=clamp(c.slip/240,0.1,0.42);
      sk.strokeStyle='rgba(22,24,28,'+alpha+')'; sk.lineWidth=3.4;
      if(c.prevRear){
        sk.beginPath();
        sk.moveTo(c.prevRear.lx,c.prevRear.ly); sk.lineTo(rx+rgtX*9,ry+rgtY*9);
        sk.moveTo(c.prevRear.rx,c.prevRear.ry); sk.lineTo(rx-rgtX*9,ry-rgtY*9);
        sk.stroke();
      }
      c.prevRear={lx:rx+rgtX*9,ly:ry+rgtY*9,rx:rx-rgtX*9,ry:ry-rgtY*9};
      if(c.slip>90){
        c.smokeAcc+=dt;
        if(c.smokeAcc>0.035){ c.smokeAcc=0; spawnSmoke(rx,ry); }
      }
    }else c.prevRear=null;
    if(c.grass&&speed>90){
      c.grassAcc+=dt;
      if(c.grassAcc>0.05){ c.grassAcc=0; spawnGrass(rx,ry); }
    }
  }

  function collideCars(){
    for(var i=0;i<4;i++) for(var j=i+1;j<4;j++){
      var A=cars[i], B=cars[j];
      if(dist2(A.x,A.y,B.x,B.y)>60*60) continue;
      var fa={x:Math.cos(A.a),y:Math.sin(A.a)}, fb={x:Math.cos(B.a),y:Math.sin(B.a)};
      var bestPen=0,bnx=0,bny=0,bpx=0,bpy=0;
      for(var sa=-1;sa<=1;sa+=2) for(var sb=-1;sb<=1;sb+=2){
        var ax=A.x+fa.x*11*sa, ay=A.y+fa.y*11*sa;
        var bx=B.x+fb.x*11*sb, by=B.y+fb.y*11*sb;
        var dx=bx-ax, dy=by-ay, d=Math.sqrt(dx*dx+dy*dy)||0.001;
        var pen=25-d;
        if(pen>bestPen){ bestPen=pen; bnx=dx/d; bny=dy/d; bpx=(ax+bx)/2; bpy=(ay+by)/2; }
      }
      if(bestPen>0){
        A.x-=bnx*(bestPen/2+0.1); A.y-=bny*(bestPen/2+0.1);
        B.x+=bnx*(bestPen/2+0.1); B.y+=bny*(bestPen/2+0.1);
        var vn=(B.vx-A.vx)*bnx+(B.vy-A.vy)*bny;
        if(vn<0){
          var imp=-1.35*vn/2;
          A.vx-=bnx*imp; A.vy-=bny*imp;
          B.vx+=bnx*imp; B.vy+=bny*imp;
          if(-vn>80){
            spawnSparks(bpx,bpy,-vn); crashSound(-vn);
            if(A.isHuman||B.isHuman){ shake=Math.min(9,-vn/35); haptic('medium'); }
          }
        }
      }
    }
  }

  function onCarFinish(c){
    c.finished=true; c.finishTime=raceTime; finishOrder.push(c);
    if(c.isHuman){
      toast('🏁 ФИНИШ! МЕСТО '+finishOrder.length,c.col.base,2400);
      haptic('heavy'); beep(523,0.12,0.2); setTimeout(function(){ beep(659,0.12,0.2); },120); setTimeout(function(){ beep(784,0.2,0.22); },240);
      for(var i=0;i<wheels.length;i++) if(wheels[i].carIdx===c.idx) wheels[i].enabled=false;
    }
    var humansDone=cars.every(function(x){ return !x.isHuman||x.finished; });
    var allDone=cars.every(function(x){ return x.finished; });
    if(allDone){ state='finished'; finishDelay=1.0; }
    else if(humansDone) timeScale=3;
  }

  function updatePlaces(){
    var arr=cars.slice().sort(function(a,b){
      var ka=a.finished?1e12-a.finishTime:a.progress;
      var kb=b.finished?1e12-b.finishTime:b.progress;
      return kb-ka;
    });
    for(var i=0;i<4;i++) arr[i].place=i+1;
  }

  /* ---------- PARTICLES ---------- */
  function spawnSparks(x,y,power){
    var n=Math.min(12,4+Math.floor(power/40));
    for(var i=0;i<n;i++){
      var a=Math.random()*Math.PI*2, sp=60+Math.random()*power*0.8;
      particles.push({t:'s',x:x,y:y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:0.25+Math.random()*0.25,max:0.5,
        col:['#ffd166','#ff9f43','#fff3b0'][Math.floor(Math.random()*3)]});
    }
    if(particles.length>240) particles.splice(0,particles.length-240);
  }
  function spawnSmoke(x,y){
    particles.push({t:'m',x:x+(Math.random()-0.5)*8,y:y+(Math.random()-0.5)*8,vx:(Math.random()-0.5)*20,vy:(Math.random()-0.5)*20,life:0.7,max:0.7,r:4});
  }
  function spawnGrass(x,y){
    particles.push({t:'g',x:x,y:y,vx:(Math.random()-0.5)*90,vy:(Math.random()-0.5)*90,life:0.4,max:0.4});
  }
  function updateParticles(dt){
    for(var i=particles.length-1;i>=0;i--){
      var p=particles[i];
      p.life-=dt;
      if(p.life<=0){ particles.splice(i,1); continue; }
      p.x+=p.vx*dt; p.y+=p.vy*dt;
      p.vx*=Math.exp(-3*dt); p.vy*=Math.exp(-3*dt);
      if(p.t==='m') p.r+=14*dt;
    }
  }

  /* ---------- SIM STEP ---------- */
  function stepSim(dt){
    var i;
    // пружина руля
    for(i=0;i<wheels.length;i++){
      var w=wheels[i];
      if(w.touchId===null){
        w.av+=(-120*w.angle-13*w.av)*dt;
        w.angle+=w.av*dt;
        if(Math.abs(w.angle)<0.002&&Math.abs(w.av)<0.01){ w.angle=0; w.av=0; }
      }
      if(w.hintT>0&&state==='racing') w.hintT-=dt;
    }
    if(state==='countdown'){
      cd-=dt;
      var cNow=Math.ceil(cd);
      if(cNow!==cdPrev&&cNow>0){ cdPrev=cNow; beep(600,0.12,0.2); haptic(); }
      if(cd<=0){ state='racing'; goFlash=0.9; beep(900,0.3,0.25); haptic('medium'); }
    }
    if(state==='racing') raceTime+=dt;
    if(goFlash>0) goFlash-=dt;

    if(state==='countdown'){
      for(i=0;i<4;i++){ cars[i].ctrl.throttle=0; cars[i].ctrl.brake=1; cars[i].ctrl.steer=(cars[i].isHuman&&wheels[i])?wheels[i].angle/MAX_WHEEL:0; cars[i].steerVis=cars[i].ctrl.steer*MAX_STEER; }
      return;
    }
    if(state!=='racing'&&state!=='finished') return;

    for(i=0;i<4;i++){
      var c=cars[i];
      if(state==='finished'){ botControl(c,dt,0.5); }
      else if(c.finished){ botControl(c,dt,0.55); }
      else if(c.isHuman){
        var wh=null;
        for(var q=0;q<wheels.length;q++) if(wheels[q].carIdx===i) wh=wheels[q];
        c.ctrl.steer=wh?wh.angle/MAX_WHEEL:0;
        c.ctrl.throttle=1; c.ctrl.brake=0; c.ctrl.reverse=false;
      }
      else botControl(c,dt,1);
      carStep(c,dt);
    }
    collideCars();
    updatePlaces();

    // предупреждение о развороте (для игрока 1)
    if(state==='racing'&&!cars[0].finished){
      var tn=T.tan[cars[0].trackIdx];
      var dot=cars[0].vx*tn.x+cars[0].vy*tn.y;
      if(dot<-50) wrongWayAcc+=dt; else wrongWayAcc=0;
      wrongWayMsg-=dt;
      if(wrongWayAcc>1.2&&wrongWayMsg<=0){ toast('↩ РАЗВЕРНИСЬ!','#f43f5e',1400); wrongWayMsg=4; wrongWayAcc=0; }
    }
    // предохранитель
    if(state==='racing'&&raceTime>240){
      for(i=0;i<4;i++) if(!cars[i].finished) cars[i].finishTime=null;
      state='finished'; finishDelay=0.6;
    }
  }

  /* ---------- RENDER: WORLD ---------- */
  function drawWorld(){
    var viewW=W/cam.zoom, viewH=H/cam.zoom;
    var x0=cam.x-viewW/2-40, y0=cam.y-viewH/2-40;
    ctx.fillStyle=grassPat; ctx.fillRect(x0,y0,viewW+80,viewH+80);
    ctx.fillStyle=asphPat; ctx.fill(T.ribbon,'evenodd');
    ctx.strokeStyle='rgba(0,0,0,0.09)'; ctx.lineWidth=30; ctx.stroke(T.groove);
    ctx.fillStyle='#e03131'; ctx.fill(T.curbRed);
    ctx.fillStyle='#f8f9fa'; ctx.fill(T.curbWhite);
    ctx.strokeStyle='rgba(255,255,255,0.85)'; ctx.lineWidth=3;
    ctx.stroke(T.edgeA); ctx.stroke(T.edgeB);
    ctx.fillStyle='#f8f9fa'; ctx.fill(T.startWhite);
    ctx.fillStyle='#1a1d21'; ctx.fill(T.startBlack);
    ctx.drawImage(skid,0,0,WORLD_W,WORLD_H);
    ctx.drawImage(T.decor,0,0,WORLD_W,WORLD_H);
  }
  function drawGantry(){
    var P=T.P0, ang=Math.atan2(T.T0.y,T.T0.x);
    ctx.save(); ctx.translate(P.x,P.y); ctx.rotate(ang);
    ctx.fillStyle='rgba(15,23,42,0.22)'; rr(ctx,7,-(TW+10),14,(TW+10)*2,4); ctx.fill();
    ctx.fillStyle='#1f2937'; rr(ctx,1,-(TW+16),14,(TW+16)*2,4); ctx.fill();
    ctx.save(); ctx.translate(8,0); ctx.rotate(Math.PI/2);
    ctx.fillStyle='#fff'; ctx.font='900 10px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('S T A R T',0,0);
    ctx.restore(); ctx.restore();
  }

  /* ---------- RENDER: CAR ---------- */
  function drawCar(c){
    var col=c.col;
    ctx.save(); ctx.translate(c.x,c.y); ctx.rotate(c.a);
    // индикатор живого игрока
    if(c.isHuman&&!c.finished&&state!=='menu'){
      ctx.strokeStyle=col.base; ctx.globalAlpha=0.3; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.arc(0,0,27,0,7); ctx.stroke(); ctx.globalAlpha=1;
    }
    // тень
    ctx.fillStyle='rgba(15,23,42,0.28)'; rr(ctx,-19,-8.5,44,24,9); ctx.fill();
    // колёса
    ctx.fillStyle='#14161a';
    rr(ctx,-17,-12.5,9,5,2); ctx.fill(); rr(ctx,-17,7.5,9,5,2); ctx.fill();
    for(var s=-1;s<=1;s+=2){
      ctx.save(); ctx.translate(12.5,10*s); ctx.rotate(c.steerVis);
      rr(ctx,-4.5,-2.5,9,5,2); ctx.fill(); ctx.restore();
    }
    // кузов
    var g=ctx.createLinearGradient(0,-11,0,11);
    g.addColorStop(0,col.dark); g.addColorStop(0.28,col.base); g.addColorStop(0.5,col.light);
    g.addColorStop(0.72,col.base); g.addColorStop(1,col.dark);
    ctx.fillStyle=g; rr(ctx,-21,-10.5,42,21,8); ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,0.35)'; ctx.lineWidth=1; rr(ctx,-21,-10.5,42,21,8); ctx.stroke();
    // полосы
    ctx.fillStyle='rgba(255,255,255,0.7)';
    rr(ctx,-19,-2.8,38,1.9,1); ctx.fill(); rr(ctx,-19,0.9,38,1.9,1); ctx.fill();
    // лобовое стекло
    var wg=ctx.createLinearGradient(3,0,9,0);
    wg.addColorStop(0,'#334155'); wg.addColorStop(1,'#0f172a');
    ctx.fillStyle=wg;
    ctx.beginPath(); ctx.moveTo(9,-7.5); ctx.lineTo(3.5,-8.5); ctx.lineTo(3.5,8.5); ctx.lineTo(9,7.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle='rgba(255,255,255,0.55)'; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(7.6,-5.5); ctx.lineTo(5.2,-6.4); ctx.stroke();
    // крыша + номер
    ctx.fillStyle=shade(col.base,1.12); rr(ctx,-6,-7.5,9.5,15,3); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(-1.2,0,4.8,0,7); ctx.fill();
    ctx.fillStyle='#0f172a'; ctx.font='900 7px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(String(c.idx+1),-1.2,0.5);
    // заднее стекло
    ctx.fillStyle='rgba(30,41,59,0.92)';
    ctx.beginPath(); ctx.moveTo(-6.5,-7); ctx.lineTo(-11,-6); ctx.lineTo(-11,6); ctx.lineTo(-6.5,7); ctx.closePath(); ctx.fill();
    // фары / стопы
    ctx.fillStyle='#ffe9a8'; rr(ctx,19,-7.5,2.6,4,1.2); ctx.fill(); rr(ctx,19,3.5,2.6,4,1.2); ctx.fill();
    ctx.fillStyle=c.brakeLight?'#ff5a5a':'#a02525';
    rr(ctx,-21.8,-8,2.2,4.6,1); ctx.fill(); rr(ctx,-21.8,3.4,2.2,4.6,1); ctx.fill();
    // спойлер
    ctx.fillStyle=col.dark; rr(ctx,-23,-11.5,4.5,23,2); ctx.fill();
    ctx.fillStyle=shade(col.base,0.6); rr(ctx,-23,-12.5,4.5,3,1); ctx.fill(); rr(ctx,-23,9.5,4.5,3,1); ctx.fill();
    ctx.restore();
  }

  /* ---------- RENDER: PARTICLES ---------- */
  function drawParticles(){
    var i,p;
    for(i=0;i<particles.length;i++){
      p=particles[i];
      if(p.t==='m'){
        ctx.fillStyle='rgba(130,132,138,'+(0.28*p.life/p.max)+')';
        ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,7); ctx.fill();
      }else if(p.t==='g'){
        ctx.fillStyle='rgba(46,110,40,'+(0.8*p.life/p.max)+')';
        ctx.fillRect(p.x-1.5,p.y-1.5,3,3);
      }
    }
    ctx.save(); ctx.globalCompositeOperation='lighter';
    for(i=0;i<particles.length;i++){
      p=particles[i];
      if(p.t!=='s') continue;
      ctx.globalAlpha=clamp(p.life/p.max,0,1);
      ctx.fillStyle=p.col;
      ctx.fillRect(p.x-1.6,p.y-1.6,3.2,3.2);
    }
    ctx.restore(); ctx.globalAlpha=1;
  }

  /* ---------- RENDER: WHEEL ---------- */
  function drawWheel(w){
    var R=w.R, held=w.touchId!==null;
    ctx.save(); ctx.translate(w.cx,w.cy);
    ctx.globalAlpha=w.enabled?0.97:0.32;
    ctx.fillStyle='rgba(15,23,42,0.2)'; ctx.beginPath(); ctx.arc(0,5,R+5,0,7); ctx.fill();
    if(held){ ctx.strokeStyle=w.col.base; ctx.globalAlpha=0.5; ctx.lineWidth=4; ctx.beginPath(); ctx.arc(0,0,R*1.04,0,7); ctx.stroke(); ctx.globalAlpha=w.enabled?0.97:0.32; }
    ctx.strokeStyle='#262b33'; ctx.lineWidth=R*0.2; ctx.beginPath(); ctx.arc(0,0,R*0.88,0,7); ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,0.14)'; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(0,0,R*0.97,0,7); ctx.stroke();
    ctx.save(); ctx.rotate(w.angle);
    var spokes=[Math.PI/2,Math.PI*7/6,Math.PI*11/6];
    for(var i=0;i<3;i++){
      ctx.save(); ctx.rotate(spokes[i]);
      ctx.fillStyle='#333a45'; rr(ctx,R*0.16,-R*0.09,R*0.64,R*0.18,R*0.08); ctx.fill();
      ctx.fillStyle=w.col.base; ctx.globalAlpha*=0.85; rr(ctx,R*0.2,-R*0.03,R*0.5,R*0.06,R*0.03); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle=w.col.base; rr(ctx,-R*0.075,-R*1.0,R*0.15,R*0.24,R*0.05); ctx.fill();
    ctx.fillStyle='#1b2027'; ctx.beginPath(); ctx.arc(0,0,R*0.3,0,7); ctx.fill();
    ctx.strokeStyle=w.col.base; ctx.lineWidth=2.5; ctx.beginPath(); ctx.arc(0,0,R*0.3,0,7); ctx.stroke();
    ctx.fillStyle=w.col.light; ctx.font='900 '+Math.round(R*0.26)+'px "Segoe UI",system-ui,sans-serif';
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('P'+(w.carIdx+1),0,1);
    ctx.restore();
    // подсказка первые секунды
    if(w.hintT>0&&state==='racing'&&!held){
      var a=0.25+0.15*Math.sin(performance.now()/280);
      ctx.strokeStyle='rgba(255,255,255,'+a+')'; ctx.lineWidth=3;
      ctx.beginPath(); ctx.arc(0,0,R*1.22,-2.4,-0.7); ctx.stroke();
      ctx.beginPath(); ctx.arc(0,0,R*1.22,0.7,2.4); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha=1;
  }

  /* ---------- RENDER: FRAME ---------- */
  function render(dt){
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    var shx=(Math.random()-0.5)*shake, shy=(Math.random()-0.5)*shake;
    ctx.save();
    ctx.translate(W/2+shx,H/2+shy); ctx.scale(cam.zoom,cam.zoom); ctx.translate(-cam.x,-cam.y);
    drawWorld();
    for(var i=0;i<4;i++) drawCar(cars[i]);
    drawParticles();
    drawGantry();
    ctx.restore();
    // рули
    if(state==='racing'||state==='countdown'||state==='finished')
      for(i=0;i<wheels.length;i++) drawWheel(wheels[i]);
    // отсчёт
    if(state==='countdown'){
      var n=Math.ceil(cd), frac=cd-Math.floor(cd);
      var sc=1+0.35*(1-frac);
      ctx.save(); ctx.translate(W/2,H*0.34); ctx.scale(sc,sc);
      ctx.fillStyle='rgba(15,23,42,0.35)'; ctx.beginPath(); ctx.arc(0,0,58,0,7); ctx.fill();
      for(i=0;i<3;i++){
        ctx.fillStyle=(3-i<=n)?'#f43f5e':'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(-30+i*30,-72,9,0,7); ctx.fill();
      }
      ctx.fillStyle='#fff'; ctx.font='900 84px "Segoe UI",system-ui,sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.shadowColor='rgba(0,0,0,0.4)'; ctx.shadowBlur=14;
      ctx.fillText(String(n),0,4);
      ctx.restore();
    }
    if(goFlash>0){
      ctx.save(); ctx.translate(W/2,H*0.34);
      var gs=1+0.25*(0.9-goFlash);
      ctx.scale(gs,gs); ctx.globalAlpha=clamp(goFlash/0.4,0,1);
      ctx.fillStyle='#22c55e'; ctx.font='900 64px "Segoe UI",system-ui,sans-serif';
      ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.shadowColor='rgba(0,0,0,0.4)'; ctx.shadowBlur=14;
      ctx.fillText('СТАРТ!',0,0);
      ctx.restore(); ctx.globalAlpha=1;
    }
  }

  /* ---------- HUD ---------- */
  function buildChips(){
    chipsEl.innerHTML=''; chipRefs=[];
    for(var i=0;i<cfg.humans;i++){
      var chip=document.createElement('span'); chip.className='rc-chip';
      var dot=document.createElement('i'); dot.className='rc-dot'; dot.style.background=CAR_COLORS[i].base;
      var lbl=document.createElement('span'); lbl.textContent='К1/'+cfg.laps+' · М'+(i+1)+'/4';
      chip.appendChild(dot); chip.appendChild(lbl);
      chipsEl.appendChild(chip); chipRefs.push(lbl);
    }
  }
  function hudTick(){
    timerTxt.textContent=fmtTime(raceTime);
    ffEl.style.display=(timeScale>1&&state==='racing')?'inline':'none';
    for(var i=0;i<chipRefs.length;i++){
      var c=cars[i];
      chipRefs[i].textContent=c.finished?('🏁 М'+c.place):('К'+Math.min(c.lap+1,cfg.laps)+'/'+cfg.laps+' · М'+c.place+'/4');
    }
    pushScore(cars[0].lap,cars[1].lap);
    if(state==='racing'||state==='countdown'){
      if(cfg.humans===1) pushTurn('КРУГ '+Math.min(cars[0].lap+1,cfg.laps)+'/'+cfg.laps+' · МЕСТО '+cars[0].place+' · '+fmtTime(raceTime),cars[0].col.base);
      else pushTurn('ЗАЕЗД · '+cfg.humans+' ИГРОКА · '+fmtTime(raceTime),'#475569');
    }else if(state==='finished') pushTurn('ФИНИШ 🏁','#475569');
  }

  /* ---------- MENU ---------- */
  function buildMenu(){
    menuOv.innerHTML='';
    var card=document.createElement('div'); card.className='rc-card';
    card.innerHTML='<div class="rc-title">🏁 ГОНКИ</div>'
      +'<div class="rc-sub">Кольцевая трасса · каждый сам за себя · 4 машины</div>'
      +'<div class="rc-sec">РЕЖИМ ЗАЕЗДА</div><div class="rc-modes"></div>'
      +'<div class="rc-sec">ДИСТАНЦИЯ</div><div class="rc-laps"></div>';
    var modes=card.querySelector('.rc-modes');
    var titles=[['1 ИГРОК','+ 3 бота'],['2 ИГРОКА','+ 2 бота'],['3 ИГРОКА','+ 1 бот'],['4 ИГРОКА','без ботов']];
    titles.forEach(function(t,i){
      var b=document.createElement('button'); b.className='rc-mode'+(cfg.humans===i+1?' sel':'');
      b.innerHTML='<b>'+t[0]+'</b><small>'+t[1]+'</small>';
      b.addEventListener('click',function(){
        haptic(); cfg.humans=i+1;
        var all=modes.querySelectorAll('.rc-mode');
        for(var k=0;k<all.length;k++) all[k].classList.remove('sel');
        b.classList.add('sel'); beep(1100,0.04,0.08);
      });
      modes.appendChild(b);
    });
    var laps=card.querySelector('.rc-laps');
    [[3,'≈ 1 минута'],[5,'≈ 1.5 минуты']].forEach(function(lp){
      var b=document.createElement('button'); b.className='rc-lap'+(cfg.laps===lp[0]?' sel':'');
      b.innerHTML=lp[0]+' КРУГА<small>'+lp[1]+'</small>';
      if(lp[0]===5) b.innerHTML='5 КРУГОВ<small>'+lp[1]+'</small>';
      b.addEventListener('click',function(){
        haptic(); cfg.laps=lp[0];
        var all=laps.querySelectorAll('.rc-lap');
        for(var k=0;k<all.length;k++) all[k].classList.remove('sel');
        b.classList.add('sel'); beep(1100,0.04,0.08);
      });
      laps.appendChild(b);
    });
    var start=document.createElement('button'); start.className='rc-btn rc-red'; start.textContent='🏁 НА СТАРТ';
    start.addEventListener('click',function(){ haptic('medium'); initAudio(); resumeAudio(); startRace(); });
    var back=document.createElement('button'); back.className='rc-btn rc-gray'; back.textContent='← В меню игр';
    back.addEventListener('click',exitToMenu);
    var hint=document.createElement('div'); hint.className='rc-hint';
    hint.textContent='Управление: крути руль пальцем по кругу — газ автоматический. Отпустил руль — колёса сами возвращаются в центр. В режимах на 2–4 игроков каждый крутит свой руль в углу экрана.';
    card.appendChild(start); card.appendChild(back); card.appendChild(hint);
    menuOv.appendChild(card);
  }

  /* ---------- FINISH ---------- */
  function showFinish(){
    var order=finishOrder.slice();
    var rest=cars.filter(function(c){ return !c.finished; })
      .sort(function(a,b){ return b.progress-a.progress; });
    order=order.concat(rest);
    var names=cars.map(function(c){
      if(!c.isHuman) return 'БОТ';
      return c.idx===0?'ВЫ':'ИГРОК '+(c.idx+1);
    });
    var won=order[0].idx===0&&order[0].isHuman;
    finishOv.innerHTML='';
    var card=document.createElement('div'); card.className='rc-card';
    var h=document.createElement('div'); h.className='rc-title';
    h.textContent=won?'🏆 ПОБЕДА!':'🏁 ФИНИШ!';
    var sub=document.createElement('div'); sub.className='rc-sub';
    sub.textContent=cfg.laps+' круга · '+cfg.humans+' игрок(а) · '+fmtTime(raceTime);
    var pod=document.createElement('div'); pod.className='rc-podium';
    var layout=[{p:1,h:118,med:'🥈'},{p:0,h:150,med:'🥇'},{p:2,h:92,med:'🥉'},{p:3,h:70,med:'4️⃣'}];
    layout.forEach(function(sl,li){
      var c=order[sl.p]; if(!c) return;
      var col=document.createElement('div'); col.className='rc-pcol';
      var med=document.createElement('div'); med.className='rc-pmedal'; med.textContent=sl.med;
      var nm=document.createElement('div'); nm.className='rc-pname'; nm.textContent=names[c.idx];
      var bar=document.createElement('div'); bar.className='rc-pbar';
      bar.style.height=sl.h+'px'; bar.style.animationDelay=(li*0.08)+'s';
      bar.style.background='linear-gradient(180deg,'+c.col.light+','+c.col.base+' 40%,'+c.col.dark+')';
      bar.textContent=String(sl.p+1);
      var tm=document.createElement('div'); tm.className='rc-ptime'; tm.textContent=fmtTime(c.finishTime,2);
      col.appendChild(med); col.appendChild(nm); col.appendChild(bar); col.appendChild(tm);
      pod.appendChild(col);
    });
    var rematch=document.createElement('button'); rematch.className='rc-btn rc-red'; rematch.textContent='🔄 РЕВАНШ';
    rematch.addEventListener('click',function(){ haptic('medium'); resumeAudio(); startRace(); });
    var setup=document.createElement('button'); setup.className='rc-btn rc-blue'; setup.textContent='⚙️ РЕЖИМ И ДИСТАНЦИЯ';
    setup.addEventListener('click',function(){
      haptic(); finishOv.style.display='none'; state='menu';
      resetRace(); buildMenu(); menuOv.style.display='flex'; hud.style.display='none';
      pushTurn('ГОНКИ · выбор режима','#475569');
    });
    var toMenu=document.createElement('button'); toMenu.className='rc-btn rc-gray'; toMenu.textContent='← В МЕНЮ ИГР';
    toMenu.addEventListener('click',exitToMenu);
    card.appendChild(h); card.appendChild(sub); card.appendChild(pod);
    card.appendChild(rematch); card.appendChild(setup); card.appendChild(toMenu);
    finishOv.appendChild(card);
    finishOv.style.display='flex';
    haptic('heavy');
  }

  /* ---------- FLOW ---------- */
  function startRace(){
    menuOv.style.display='none'; finishOv.style.display='none';
    hud.style.display='flex';
    resetRace();
    state='countdown'; cd=3.0; cdPrev=4; goFlash=0;
    hudTick();
    pushTurn('СТАРТ ЧЕРЕЗ 3…','#475569');
  }
  function exitToMenu(){
    haptic();
    try{
      var b=document.getElementById('btn-exit');
      if(b){ b.click(); return; }
    }catch(e){}
    cleanup();
  }
  btnExit.addEventListener('click',exitToMenu);

  /* ---------- MAIN LOOP ---------- */
  function loop(now){
    if(!running) return;
    raf=requestAnimationFrame(loop);
    var dt=clamp((now-last)/1000,0,0.05); last=now;
    attractT+=dt;
    acc+=dt*(state==='racing'?timeScale:1);
    var steps=0;
    while(acc>=STEP&&steps<20){ stepSim(STEP); acc-=STEP; steps++; }
    if(steps===20) acc=0;
    updateParticles(dt);
    updateCamera(dt);
    skidFadeAcc+=dt;
    if(skidFadeAcc>6){
      skidFadeAcc=0;
      sk.save(); sk.globalCompositeOperation='destination-out';
      sk.fillStyle='rgba(0,0,0,0.16)'; sk.fillRect(0,0,WORLD_W,WORLD_H); sk.restore();
    }
    render(dt);
    audioFrame();
    hudAcc+=dt;
    if(hudAcc>0.12){ hudAcc=0; if(state!=='menu') hudTick(); }
    if(state==='finished'&&!finishShown){
      finishDelay-=dt;
      if(finishDelay<=0){ finishShown=true; showFinish(); }
    }
  }
  function onVis(){
    if(document.hidden){ try{ if(master) master.gain.setTargetAtTime(0,AC.currentTime,0.05); }catch(e){} }
    else{ last=performance.now(); try{ if(master) master.gain.setTargetAtTime(muted?0:0.85,AC.currentTime,0.1); }catch(e){} }
  }
  document.addEventListener('visibilitychange',onVis);

  /* ---------- INIT ---------- */
  resetRace();
  buildMenu();
  pushScore(0,0);
  pushTurn('ГОНКИ · выбор режима','#475569');
  last=performance.now();
  raf=requestAnimationFrame(loop);

  /* ---------- CLEANUP ---------- */
  function cleanup(){
    if(cleaned) return; cleaned=true; running=false;
    cancelAnimationFrame(raf);
    if(toastTO) clearTimeout(toastTO);
    if(ro) try{ ro.disconnect(); }catch(e){}
    window.removeEventListener('resize',resize);
    window.removeEventListener('orientationchange',resize);
    window.removeEventListener('mousemove',onMouseMove);
    window.removeEventListener('mouseup',onMouseUp);
    document.removeEventListener('visibilitychange',onVis);
    canvas.removeEventListener('touchstart',onTouchStart);
    canvas.removeEventListener('touchmove',onTouchMove);
    canvas.removeEventListener('touchend',onTouchEnd);
    canvas.removeEventListener('touchcancel',onTouchEnd);
    canvas.removeEventListener('mousedown',onMouseDown);
    canvas.removeEventListener('contextmenu',prevent);
    scene.removeEventListener('gesturestart',prevent);
    scene.removeEventListener('dblclick',prevent);
    try{ if(engO1) engO1.stop(); }catch(e){}
    try{ if(engO2) engO2.stop(); }catch(e){}
    try{ if(noiseSrc) noiseSrc.stop(); }catch(e){}
    try{ if(AC) AC.close(); }catch(e){}
    AC=null;
    try{ scene.remove(); }catch(e){}
  }
  return cleanup;
}

/* ================= REGISTER ================= */
if(window.GameHub&&typeof window.GameHub.register==='function'){
  window.GameHub.register('racing',startRacing);
}
})();
