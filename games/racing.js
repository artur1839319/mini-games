/*
 * RACING.JS — самостоятельная 3D-гоночная игра
 *
 * Подключение:
 *   <div id="racing-game"></div>
 *   <script type="module" src="./racing.js"></script>
 *
 * Three.js загружается с CDN. Для локального запуска используйте локальный
 * веб-сервер (например: python -m http.server), а не file://.
 *
 * Режимы:
 * 1) 1 игрок + 3 бота
 * 2) 2 игрока + 2 бота
 * 3) 3 игрока + 1 бот
 * 4) 4 игрока без ботов
 *
 * Локальные клавиши:
 * P1: W A S D
 * P2: стрелки
 * P3: I J K L
 * P4: T F G H
 * Пробел — ручной тормоз для P1; Shift — ручной тормоз для P2.
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const ROOT_ID = 'racing-game';
const root = document.getElementById(ROOT_ID) || document.body.appendChild(
  Object.assign(document.createElement('div'), { id: ROOT_ID })
);

const style = document.createElement('style');
style.textContent = `
#${ROOT_ID}{position:relative;width:100%;height:100vh;min-height:560px;overflow:hidden;background:#08121c;color:#fff;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;isolation:isolate}
#${ROOT_ID} *{box-sizing:border-box}
#${ROOT_ID} canvas{display:block;width:100%;height:100%;touch-action:none}
#${ROOT_ID} .rg-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:22px;background:linear-gradient(135deg,rgba(3,10,19,.88),rgba(4,17,29,.72));z-index:5;overflow:auto}
#${ROOT_ID} .rg-panel{width:min(760px,100%);padding:clamp(20px,4vw,38px);border:1px solid rgba(255,255,255,.16);border-radius:26px;background:linear-gradient(145deg,rgba(17,35,51,.96),rgba(7,18,30,.97));box-shadow:0 24px 90px #0009}
#${ROOT_ID} .rg-kicker{font-size:11px;letter-spacing:.24em;text-transform:uppercase;color:#66d9ff;font-weight:800}
#${ROOT_ID} h1{font-size:clamp(36px,7vw,68px);line-height:.95;margin:12px 0 10px;letter-spacing:-.06em}
#${ROOT_ID} .rg-sub{color:#a9bdcb;line-height:1.55;margin:0 0 24px}
#${ROOT_ID} .rg-modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#${ROOT_ID} .rg-mode{border:1px solid #ffffff24;background:#ffffff09;color:#fff;border-radius:15px;padding:15px;text-align:left;cursor:pointer;transition:.18s}
#${ROOT_ID} .rg-mode:hover,#${ROOT_ID} .rg-mode.active{border-color:#5bd8ff;background:#1a526b66;transform:translateY(-1px)}
#${ROOT_ID} .rg-mode b{display:block;font-size:15px;margin-bottom:5px}
#${ROOT_ID} .rg-mode small{color:#9db2c1;font-size:12px}
#${ROOT_ID} .rg-actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:20px}
#${ROOT_ID} .rg-primary{border:0;border-radius:13px;padding:14px 23px;background:linear-gradient(100deg,#18bde9,#387bff);color:white;font-weight:900;letter-spacing:.04em;cursor:pointer;box-shadow:0 8px 26px #138dcc44}
#${ROOT_ID} .rg-secondary{border:1px solid #ffffff2a;border-radius:13px;padding:13px 18px;background:#ffffff0b;color:#dceaf2;font-weight:700;cursor:pointer}
#${ROOT_ID} .rg-note{font-size:11px;color:#8da3b2;margin-top:16px;line-height:1.5}
#${ROOT_ID} .rg-hud{position:absolute;inset:0;pointer-events:none;z-index:2;display:none}
#${ROOT_ID} .rg-top{position:absolute;left:16px;right:16px;top:14px;display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
#${ROOT_ID} .rg-glass{background:rgba(5,15,25,.72);border:1px solid #ffffff20;backdrop-filter:blur(12px);border-radius:14px;padding:10px 14px;box-shadow:0 8px 28px #0004}
#${ROOT_ID} .rg-position{font-size:26px;font-weight:950;line-height:1}
#${ROOT_ID} .rg-muted{font-size:10px;color:#9eb3c1;text-transform:uppercase;letter-spacing:.12em}
#${ROOT_ID} .rg-speed{font-size:28px;font-weight:950;font-variant-numeric:tabular-nums}
#${ROOT_ID} .rg-bottom{position:absolute;left:18px;right:18px;bottom:18px;display:flex;justify-content:space-between;align-items:end}
#${ROOT_ID} .rg-lap{font-weight:900;font-size:18px}
#${ROOT_ID} .rg-touch{display:flex;gap:9px;pointer-events:auto}
#${ROOT_ID} .rg-touch button{width:64px;height:64px;border-radius:18px;border:1px solid #ffffff45;background:#0b1c2dcc;color:#fff;font-size:23px;font-weight:900;backdrop-filter:blur(10px);touch-action:none}
#${ROOT_ID} .rg-touch button:active{background:#167da8}
#${ROOT_ID} .rg-countdown{position:absolute;left:50%;top:43%;transform:translate(-50%,-50%);font-size:clamp(60px,14vw,120px);font-weight:1000;text-shadow:0 8px 40px #000;display:none}
#${ROOT_ID} .rg-toast{position:absolute;top:22%;left:50%;transform:translateX(-50%);font-weight:900;font-size:clamp(20px,4vw,34px);text-shadow:0 4px 20px #000;white-space:nowrap}
#${ROOT_ID} .rg-results{width:min(520px,100%)}
#${ROOT_ID} .rg-result-row{display:flex;justify-content:space-between;padding:11px 0;border-bottom:1px solid #ffffff16;color:#d8e6ef}
#${ROOT_ID} .rg-result-row:first-child{color:#71e1ff;font-weight:900}
@media(max-width:600px){#${ROOT_ID}{min-height:500px}#${ROOT_ID} .rg-panel{border-radius:20px}#${ROOT_ID} .rg-modes{grid-template-columns:1fr}#${ROOT_ID} .rg-top{left:9px;right:9px;top:9px}#${ROOT_ID} .rg-bottom{left:10px;right:10px;bottom:12px}#${ROOT_ID} .rg-touch button{width:55px;height:55px;border-radius:15px}#${ROOT_ID} .rg-speed{font-size:22px}}
`;
document.head.appendChild(style);

root.innerHTML = `
  <div class="rg-hud" id="rg-hud">
    <div class="rg-top">
      <div class="rg-glass"><div class="rg-muted">Позиция</div><div class="rg-position" id="rg-position">1 / 4</div></div>
      <div class="rg-glass" style="text-align:center"><div class="rg-muted">Круг</div><div class="rg-lap" id="rg-lap">1 / 3</div></div>
      <div class="rg-glass" style="text-align:right"><div class="rg-muted">Скорость</div><div class="rg-speed"><span id="rg-speed">0</span> <small style="font-size:11px">КМ/Ч</small></div></div>
    </div>
    <div class="rg-countdown" id="rg-countdown">3</div>
    <div class="rg-toast" id="rg-toast"></div>
    <div class="rg-bottom">
      <div class="rg-glass"><div class="rg-muted">Трасса · Спринт</div><div style="font-weight:900">COASTLINE GP</div></div>
      <div class="rg-touch">
        <button data-control="left" aria-label="Влево">◀</button>
        <button data-control="brake" aria-label="Тормоз">▼</button>
        <button data-control="right" aria-label="Вправо">▶</button>
        <button data-control="gas" aria-label="Газ">▲</button>
      </div>
    </div>
  </div>
  <div class="rg-overlay" id="rg-menu">
    <div class="rg-panel">
      <div class="rg-kicker">ARCADE MOTORSPORT · 3D RACING</div>
      <h1>RACE<br>THE LIMIT</h1>
      <p class="rg-sub">Выбери формат заезда. Четыре машины, динамичная трасса, преследующая камера и быстрые гонки.</p>
      <div class="rg-modes">
        <button class="rg-mode active" data-mode="1"><b>01 · Одиночка</b><small>Ты против трёх ботов</small></button>
        <button class="rg-mode" data-mode="2"><b>02 · Дуэт</b><small>Два игрока против двух ботов</small></button>
        <button class="rg-mode" data-mode="3"><b>03 · Трое в гонке</b><small>Три игрока и один бот</small></button>
        <button class="rg-mode" data-mode="4"><b>04 · Все против всех</b><small>Четыре игрока, без ботов</small></button>
      </div>
      <div class="rg-actions">
        <button class="rg-primary" id="rg-start">НАЧАТЬ ГОНКУ</button>
        <button class="rg-secondary" id="rg-help">УПРАВЛЕНИЕ</button>
      </div>
      <div class="rg-note" id="rg-help-text">P1: WASD · P2: стрелки · P3: IJKL · P4: TFGH. На телефоне доступны экранные кнопки для первого игрока. Для 2–4 игроков это локальный режим на одном устройстве.</div>
    </div>
  </div>
  <div class="rg-overlay" id="rg-results" style="display:none">
    <div class="rg-panel rg-results">
      <div class="rg-kicker">FINISH LINE</div><h1 style="font-size:48px">ФИНИШ!</h1>
      <p class="rg-sub">Результаты заезда</p>
      <div id="rg-result-list"></div>
      <div class="rg-actions">
        <button class="rg-primary" id="rg-again">ЕЩЁ ЗАЕЗД</button>
        <button class="rg-secondary" id="rg-home">В МЕНЮ</button>
      </div>
    </div>
  </div>
`;

const $ = (id) => root.querySelector(`#${id}`);
let selectedMode = 1;
let scene, camera, renderer, clock;
let cars = [];
let running = false;
let countdown = 0;
let raceElapsed = 0;
let finishShown = false;
let animationId = 0;
const TOTAL_LAPS = 3;
const TRACK = { rx: 62, rz: 38, road: 15 };
const controls = {};
const pressed = new Set();

const playerKeys = [
  { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', brake: 'Space' },
  { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', brake: 'ShiftRight' },
  { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', brake: 'KeyU' },
  { up: 'KeyT', down: 'KeyG', left: 'KeyF', right: 'KeyH', brake: 'KeyY' }
];

function makeRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(root.clientWidth, root.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  root.insertBefore(renderer.domElement, root.firstChild);
}

function initScene() {
  if (renderer) {
    cancelAnimationFrame(animationId);
    animationId = 0;
    renderer.dispose();
    renderer.domElement.remove();
  }
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9ac8e4);
  scene.fog = new THREE.Fog(0x9ac8e4, 125, 290);
  camera = new THREE.PerspectiveCamera(62, root.clientWidth / root.clientHeight, 0.1, 600);
  camera.position.set(0, 15, 28);
  makeRenderer();
  clock = new THREE.Clock();

  const hemi = new THREE.HemisphereLight(0xdff4ff, 0x53624d, 2.0);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffedcf, 3.2);
  sun.position.set(-65, 110, -35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -120; sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -120;
  scene.add(sun);

  buildWorld();
  window.addEventListener('resize', onResize);
}

function buildWorld() {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.MeshStandardMaterial({ color: 0x557c50, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.15;
  ground.receiveShadow = true;
  scene.add(ground);

  // Тёмная асфальтовая овальная трасса с внутренним газоном.
  const outer = new THREE.Shape();
  outer.absellipse(0, 0, TRACK.rx + TRACK.road / 2, TRACK.rz + TRACK.road / 2, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, TRACK.rx - TRACK.road / 2, TRACK.rz - TRACK.road / 2, 0, Math.PI * 2, true, 0);
  outer.holes.push(hole);
  const road = new THREE.Mesh(new THREE.ShapeGeometry(outer, 128), new THREE.MeshStandardMaterial({
    color: 0x303940, roughness: 0.92, metalness: 0.02
  }));
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  road.receiveShadow = true;
  scene.add(road);

  const innerGrass = new THREE.Mesh(new THREE.CircleGeometry(1, 100), new THREE.MeshStandardMaterial({ color: 0x648e55, roughness: 1 }));
  innerGrass.scale.set(TRACK.rx - TRACK.road / 2 - 0.1, TRACK.rz - TRACK.road / 2 - 0.1, 1);
  innerGrass.rotation.x = -Math.PI / 2;
  innerGrass.position.y = 0.025;
  scene.add(innerGrass);

  addTrackLine(TRACK.rx, TRACK.rz, 0xeeeeeb, 0.18);
  addTrackLine(TRACK.rx + TRACK.road / 2 - 0.5, TRACK.rz + TRACK.road / 2 - 0.5, 0xf2f2ed, 0.25);
  addTrackLine(TRACK.rx - TRACK.road / 2 + 0.5, TRACK.rz - TRACK.road / 2 + 0.5, 0xf2f2ed, 0.25);
  addCurbs();
  addStartLine();
  addScenery();
}

function ellipsePoint(t, rx = TRACK.rx, rz = TRACK.rz) {
  return new THREE.Vector3(rx * Math.cos(t), 0, rz * Math.sin(t));
}
function addTrackLine(rx, rz, color, radius) {
  const points = [];
  for (let i = 0; i <= 240; i++) points.push(ellipsePoint(i / 240 * Math.PI * 2, rx, rz).add(new THREE.Vector3(0, 0.07, 0)));
  const curve = new THREE.CatmullRomCurve3(points, true);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 320, radius, 6, true), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
  scene.add(mesh);
}
function addCurbs() {
  const red = new THREE.MeshStandardMaterial({ color: 0xe94d4d, roughness: .8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf5f2e9, roughness: .8 });
  for (let i = 0; i < 80; i++) {
    const t = i / 80 * Math.PI * 2;
    for (const side of [-1, 1]) {
      const rx = TRACK.rx + side * (TRACK.road / 2 - .7);
      const rz = TRACK.rz + side * (TRACK.road / 2 - .7);
      const p = ellipsePoint(t, rx, rz);
      const block = new THREE.Mesh(new THREE.BoxGeometry(3.2, .22, .85), (i % 2 ? red : white));
      block.position.set(p.x, .17, p.z);
      block.rotation.y = -Math.atan2(TRACK.rz * Math.cos(t), -TRACK.rx * Math.sin(t));
      block.receiveShadow = true;
      scene.add(block);
    }
  }
}
function addStartLine() {
  const group = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const tile = new THREE.Mesh(new THREE.BoxGeometry(1.25, .035, TRACK.road), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x101419 : 0xffffff }));
    tile.position.set(-TRACK.rx + i * 1.25, .08, 0);
    group.add(tile);
  }
  group.position.set(TRACK.rx, 0, 0);
  group.rotation.y = Math.PI / 2;
  scene.add(group);
}
function addScenery() {
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x24583a, roughness: 1 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4935 });
  for (let i = 0; i < 72; i++) {
    const t = i / 72 * Math.PI * 2;
    const p = ellipsePoint(t, TRACK.rx + 25 + (i % 3) * 4, TRACK.rz + 23 + (i % 4) * 3);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.35, .55, 3.2, 7), trunkMat);
    trunk.position.y = 1.6;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(2.4, 6, 8), treeMat);
    crown.position.y = 5.3;
    tree.add(trunk, crown);
    tree.position.set(p.x, 0, p.z);
    tree.rotation.y = t;
    tree.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(tree);
  }
  // Небольшие трибуны у стартовой прямой.
  for (let side of [-1, 1]) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(28, 5, 8), new THREE.MeshStandardMaterial({ color: 0x586b78, roughness: .8 }));
    stand.position.set(-TRACK.rx - 15, 2.5, side * 31);
    stand.castShadow = true; stand.receiveShadow = true; scene.add(stand);
    for (let i = 0; i < 7; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.2, .25, 8.1), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x287a9d : 0xd5e0e6 }));
      stripe.position.set(-TRACK.rx - 27 + i * 4, 5.1, side * 31);
      scene.add(stripe);
    }
  }
}

function createCar(color, number, isBot) {
  const group = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: .55, roughness: .28 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x101820, metalness: .35, roughness: .35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x142c3c, metalness: .45, roughness: .16 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, .72, 4.7), paint);
  body.position.y = .82; body.castShadow = true; group.add(body);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.25, .22, 1.3), paint);
  hood.position.set(0, 1.13, -1.35); group.add(hood);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, .85, 2.05), glass);
  cabin.position.set(0, 1.48, .15); cabin.castShadow = true; group.add(cabin);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.78, .12, 1.5), dark);
  roof.position.set(0, 1.94, .18); group.add(roof);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.4, .12, .38), dark);
  spoiler.position.set(0, 1.45, 2.05); group.add(spoiler);
  const wheelGeo = new THREE.CylinderGeometry(.48, .48, .32, 16);
  for (const x of [-1.25, 1.25]) for (const z of [-1.45, 1.45]) {
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, .48, z);
    wheel.castShadow = true; group.add(wheel);
  }
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffd77a, emissiveIntensity: 1.2 });
  for (const x of [-.78, .78]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.48, .18, .08), lampMat);
    lamp.position.set(x, .9, -2.37); group.add(lamp);
  }
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.55, .28, .04), new THREE.MeshStandardMaterial({ color: 0xf5f5f0 }));
  plate.position.set(0, 1.1, -2.39); group.add(plate);
  group.scale.setScalar(1);
  scene.add(group);
  return {
    group, color, number, isBot,
    angle: Math.PI + number * .075,
    progress: 0,
    speed: 0,
    lateral: (number - 1.5) * 2.5,
    steer: 0,
    lap: 0,
    finished: false,
    finishTime: 0,
    name: isBot ? `БОТ ${number}` : `ИГРОК ${number + 1}`,
    maxSpeed: isBot ? 40 + Math.random() * 4 : 46,
    skill: .82 + Math.random() * .15
  };
}

function resetCars() {
  cars.forEach(c => scene.remove(c.group));
  const colors = [0x12b9ef, 0xff5b47, 0xffc247, 0x9b75ff];
  const humanCount = 5 - selectedMode;
  cars = [];
  for (let i = 0; i < 4; i++) cars.push(createCar(colors[i], i, i >= humanCount));
  cars.forEach((car, i) => {
    car.angle = Math.PI + i * .07;
    car.progress = 0;
    car.speed = 0;
    car.lap = 0;
    car.finished = false;
    car.finishTime = 0;
    car.lateral = (i - 1.5) * 2.6;
    updateCarTransform(car);
  });
}

function updateCarTransform(car) {
  const p = ellipsePoint(car.angle);
  const tangent = new THREE.Vector3(-TRACK.rx * Math.sin(car.angle), 0, TRACK.rz * Math.cos(car.angle)).normalize();
  const normal = new THREE.Vector3(tangent.z, 0, -tangent.x);
  p.addScaledVector(normal, car.lateral);
  car.group.position.set(p.x, 0, p.z);
  // Модель смотрит локально вдоль -Z.
  car.group.rotation.y = Math.atan2(-tangent.x, -tangent.z);
  car.group.rotation.y += car.steer * .08;
}

function readPlayerInput(index) {
  const k = playerKeys[index];
  const touch = index === 0 ? controls : {};
  const down = (code) => pressed.has(code);
  return {
    gas: down(k.up) || !!touch.gas,
    brake: down(k.down) || down(k.brake) || !!touch.brake,
    left: down(k.left) || !!touch.left,
    right: down(k.right) || !!touch.right
  };
}

function updateCar(car, dt, index) {
  if (car.finished) return;
  const humanCount = 5 - selectedMode;
  let input;
  if (index < humanCount) input = readPlayerInput(index);
  else {
    const targetSpeed = car.maxSpeed * car.skill;
    const curveCorrection = Math.sin(car.angle * 2) * .06;
    input = { gas: car.speed < targetSpeed, brake: car.speed > targetSpeed + 2, left: false, right: false };
    car.steer = curveCorrection;
  }

  if (index < humanCount) {
    const steering = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    car.steer += (steering - car.steer) * Math.min(1, dt * 7);
  } else {
    car.steer += (0 - car.steer) * Math.min(1, dt * 2);
  }

  const accel = input.gas ? 23 : 0;
  const brake = input.brake ? 38 : 0;
  car.speed += (accel - brake - car.speed * .34) * dt;
  car.speed = THREE.MathUtils.clamp(car.speed, 0, car.maxSpeed);
  if (input.brake && car.speed > 15) car.speed *= 1 - dt * .7;

  const angularSpeed = car.speed / TRACK.rx;
  car.angle += angularSpeed * dt * .72;
  car.lateral += car.steer * dt * (car.speed * .15);
  car.lateral *= Math.max(.0, 1 - dt * 1.4);
  const maxLateral = TRACK.road / 2 - 2;
  car.lateral = THREE.MathUtils.clamp(car.lateral, -maxLateral, maxLateral);

  // Простая потеря скорости на резком повороте и столкновениях.
  if (Math.abs(car.steer) > .65 && car.speed > 30) car.speed -= dt * 5;
  updateCarTransform(car);

  const lapProgress = (car.angle - Math.PI) / (Math.PI * 2);
  const completed = Math.floor(lapProgress);
  if (completed > car.lap) car.lap = Math.min(completed, TOTAL_LAPS);
  if (car.lap >= TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = raceElapsed;
    car.speed = 0;
  }
}

function handleCollisions() {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    if (a.finished || b.finished) continue;
    const d = a.group.position.distanceTo(b.group.position);
    if (d < 2.8) {
      const push = (2.8 - d) * .5;
      a.lateral -= push * (a.lateral <= b.lateral ? 1 : -1);
      b.lateral += push * (a.lateral <= b.lateral ? 1 : -1);
      a.speed *= .985; b.speed *= .985;
    }
  }
}

function getRaceOrder() {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const pa = a.lap * Math.PI * 2 + (a.angle % (Math.PI * 2));
    const pb = b.lap * Math.PI * 2 + (b.angle % (Math.PI * 2));
    return pb - pa;
  });
}

function updateCamera(dt) {
  const targetCar = cars[0];
  const forward = new THREE.Vector3(-Math.sin(targetCar.angle), 0, Math.cos(targetCar.angle));
  const target = targetCar.group.position.clone();
  const desired = target.clone().addScaledVector(forward, -13).add(new THREE.Vector3(0, 7.5, 0));
  camera.position.lerp(desired, 1 - Math.pow(.001, dt));
  camera.lookAt(target.clone().add(new THREE.Vector3(0, 1.2, 0)));
}

function updateHud() {
  const order = getRaceOrder();
  const place = order.indexOf(cars[0]) + 1;
  $('rg-position').textContent = `${place} / 4`;
  $('rg-lap').textContent = `${Math.min(cars[0].lap + 1, TOTAL_LAPS)} / ${TOTAL_LAPS}`;
  $('rg-speed').textContent = Math.round(cars[0].speed * 3.6);
}

function showResults() {
  running = false;
  $('rg-hud').style.display = 'none';
  $('rg-results').style.display = 'flex';
  const order = getRaceOrder();
  $('rg-result-list').innerHTML = order.map((car, i) =>
    `<div class="rg-result-row"><span>${i + 1}. ${car.name}</span><span>${car.finished ? `${car.finishTime.toFixed(2)} сек` : 'Не финишировал'}</span></div>`
  ).join('');
}

function frame() {
  animationId = requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .04);
  if (running && countdown <= 0) {
    raceElapsed += dt;
    for (let i = 0; i < cars.length; i++) updateCar(cars[i], dt, i);
    handleCollisions();
    updateCamera(dt);
    updateHud();
    if (cars.every(c => c.finished) || (cars[0].finished && cars.filter(c => !c.finished).length === 0)) showResults();
  } else if (running && countdown > 0) {
    countdown -= dt;
    const count = Math.ceil(countdown);
    $('rg-countdown').textContent = count > 0 ? count : 'GO!';
    if (countdown <= 0) {
      $('rg-countdown').style.display = 'none';
      $('rg-toast').textContent = 'ПОЕХАЛИ!';
      setTimeout(() => { if ($('rg-toast')) $('rg-toast').textContent = ''; }, 1200);
    }
  }
  if (renderer && scene && camera) renderer.render(scene, camera);
}

function startRace() {
  initScene();
  resetCars();
  raceElapsed = 0;
  finishShown = false;
  running = true;
  countdown = 3.2;
  $('rg-menu').style.display = 'none';
  $('rg-results').style.display = 'none';
  $('rg-hud').style.display = 'block';
  $('rg-countdown').style.display = 'block';
  $('rg-countdown').textContent = '3';
  $('rg-toast').textContent = '';
  updateCamera(.1);
  if (!animationId) frame();
}

function onResize() {
  if (!renderer || !camera) return;
  const w = root.clientWidth, h = root.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

root.querySelectorAll('.rg-mode').forEach(button => {
  button.addEventListener('click', () => {
    selectedMode = Number(button.dataset.mode);
    root.querySelectorAll('.rg-mode').forEach(b => b.classList.toggle('active', b === button));
  });
});
$('rg-start').addEventListener('click', startRace);
$('rg-again').addEventListener('click', startRace);
$('rg-home').addEventListener('click', () => {
  running = false;
  $('rg-results').style.display = 'none';
  $('rg-menu').style.display = 'flex';
});
$('rg-help').addEventListener('click', () => {
  const note = $('rg-help-text');
  note.style.color = note.style.color ? '' : '#69dcff';
  note.textContent = note.textContent.includes('P1:') ?
    'Игрок 1: W/A/S/D + Space. Игрок 2: стрелки + правый Shift. Игрок 3: I/J/K/L + U. Игрок 4: T/F/G/H + Y. На мобильном экране — кнопки газа, тормоза и поворота.' :
    'P1: WASD · P2: стрелки · P3: IJKL · P4: TFGH. На телефоне доступны экранные кнопки для первого игрока. Для 2–4 игроков это локальный режим на одном устройстве.';
});

window.addEventListener('keydown', e => {
  pressed.add(e.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', e => pressed.delete(e.code));
window.addEventListener('blur', () => { pressed.clear(); Object.keys(controls).forEach(k => controls[k] = false); });

root.querySelectorAll('[data-control]').forEach(button => {
  const name = button.dataset.control;
  const down = e => { e.preventDefault(); controls[name] = true; };
  const up = e => { e.preventDefault(); controls[name] = false; };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('pointerleave', up);
});

// Стартовый фон — готовим сцену, но не запускаем гонку до нажатия кнопки.
initScene();
camera.position.set(0, 95, 120);
camera.lookAt(0, 0, 0);
frame();
