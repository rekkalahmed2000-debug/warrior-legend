import * as THREE from 'three';
import './style.css';

const app = document.getElementById('app');
app.innerHTML = `
  <div id="menu" class="screen">
    <div class="menu">
      <div class="sigil"></div>
      <h1>أسطورة المحارب</h1>
      <p class="english">WARRIOR LEGEND</p>
      <button id="play" class="primary">PLAY</button>
      <p class="menu-note">المملكة الملعونة تنتظر محررها</p>
    </div>
  </div>
  <div id="hud">
    <div class="bar-row">
      <div class="bar"><div id="healthFill" class="bar-fill"></div><span class="bar-label">الصحة</span></div>
      <div class="bar"><div id="staminaFill" class="bar-fill"></div><span class="bar-label">القوة</span></div>
    </div>
    <div id="quest"><strong>المهمة: بوابة الظلام</strong><span id="questText">تتبع النور نحو الحارس الأسطوري</span></div>
    <div id="bossHud"><div id="bossName">حارس القلعة – أرغور</div><div class="bar" id="bossBar"><div id="bossFill" class="bar-fill"></div></div></div>
    <div id="statusText"></div>
  </div>
  <div class="controls" id="controls">
    <div id="stick" class="stick"><div id="stickKnob" class="stick-knob"></div></div>
    <div class="action-cluster">
      <button id="lock" class="action" aria-label="تثبيت الكاميرا">◎</button>
      <button id="attack" class="action" aria-label="هجوم">⚔</button>
      <button id="heavy" class="action" aria-label="ضربة قوية">✦</button>
      <button id="jump" class="action" aria-label="قفز">↑</button>
      <button id="dodge" class="action" aria-label="تفادي">↯</button>
      <button id="magic" class="action" aria-label="سحر">✧</button>
    </div>
  </div>
  <div class="top-actions"><button id="inventoryBtn" aria-label="المخزن">🎒</button><button id="pauseBtn" aria-label="الإعدادات">⚙</button></div>
  <div id="panel"><div class="panel-card">
    <div class="panel-head"><h2 id="panelTitle">المخزن</h2><button id="closePanel" class="close">×</button></div>
    <div id="panelBody"></div>
  </div></div>
`;

const menu = document.getElementById('menu');
const panel = document.getElementById('panel');
const panelBody = document.getElementById('panelBody');
const panelTitle = document.getElementById('panelTitle');
const statusText = document.getElementById('statusText');

let scene, camera, renderer, clock, sunLight;
let player, boss, enemies = [], particles = [];
let keys = {}, moveInput = new THREE.Vector2(), stickPointer = null;
let cameraYaw = Math.PI, cameraPitch = .25;
let lockedTarget = null;
let playing = false, paused = false;
let hp = 100, stamina = 100, xp = 0, level = 1, coins = 120;
let attackCooldown = 0, dodgeTime = 0, invulnerable = 0, jumpVelocity = 0, grounded = true;
let weatherTime = 0, bossPhase = 1, bossDefeated = false;

function mat(color, roughness = .75, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addMesh(group, geometry, material, position, cast = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function createWorld() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090f14);
  scene.fog = new THREE.FogExp2(0x0b1419, .009);

  camera = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, .1, 700);
  renderer = new THREE.WebGLRenderer({ antialias: innerWidth < 800 ? false : true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  app.appendChild(renderer.domElement);

  clock = new THREE.Clock();
  const hemi = new THREE.HemisphereLight(0x9ab1bd, 0x252019, 1.8);
  scene.add(hemi);
  sunLight = new THREE.DirectionalLight(0xe9d4a7, 3.1);
  sunLight.position.set(-90, 120, 50);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(innerWidth < 800 ? 1024 : 2048, innerWidth < 800 ? 1024 : 2048);
  sunLight.shadow.camera.left = sunLight.shadow.camera.bottom = -120;
  sunLight.shadow.camera.right = sunLight.shadow.camera.top = 120;
  sunLight.shadow.camera.far = 300;
  scene.add(sunLight);

  const groundGeo = new THREE.PlaneGeometry(260, 260, 40, 40);
  const pos = groundGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, Math.sin(x * .045) * 1.1 + Math.cos(y * .055) * .9 - .8);
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, mat(0x263128, .98));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  createCastle();
  createForest();
  createShrine();
  player = createWarrior();
  player.position.set(0, 0, 38);
  scene.add(player);

  enemies = [createEnemy(-18, 8), createEnemy(18, 11), createEnemy(-8, -8)];
  enemies.forEach(e => scene.add(e));
  boss = createBoss(0, -38);
  scene.add(boss);
  createStars();
  bindEvents();
  updateHUD();
  animate();
}

function createCastle() {
  const castle = new THREE.Group();
  const stone = mat(0x3d4342, .92);
  for (const x of [-24, -8, 8, 24]) {
    const tower = addMesh(castle, new THREE.CylinderGeometry(6, 7, 26, 8), stone, [x, 13, -58]);
    tower.rotation.y = .2;
  }
  addMesh(castle, new THREE.BoxGeometry(58, 20, 8), stone, [0, 10, -58]);
  addMesh(castle, new THREE.BoxGeometry(12, 15, 9), mat(0x282e2e), [0, 7.5, -52.8]);
  for (let i = -20; i <= 20; i += 10) {
    const roof = addMesh(castle, new THREE.ConeGeometry(7, 8, 4), mat(0x4b4438), [i, 25, -58]);
    roof.rotation.y = Math.PI / 4;
  }
  scene.add(castle);
}

function createForest() {
  const trunkMat = mat(0x3a291c);
  const leafMat = mat(0x142819);
  for (let i = 0; i < 90; i++) {
    const angle = i * 2.399, radius = 30 + (i % 11) * 7;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius - 6;
    if (Math.abs(x) < 12 && z > -45) continue;
    const tree = new THREE.Group();
    addMesh(tree, new THREE.CylinderGeometry(.35, .65, 5, 6), trunkMat, [0, 2.5, 0]);
    for (let j = 0; j < 3; j++) {
      addMesh(tree, new THREE.ConeGeometry(3.2 - j * .55, 4.2, 7), leafMat, [0, 5 + j * 2.2, 0]);
    }
    tree.position.set(x, 0, z);
    tree.scale.setScalar(.75 + (i % 5) * .12);
    scene.add(tree);
  }
  for (let i = 0; i < 25; i++) {
    const rock = addMesh(scene, new THREE.DodecahedronGeometry(1 + (i % 4) * .45, 0), mat(0x454947), [
      (i - 12) * 7, .6, 42 - (i % 7) * 8
    ]);
    rock.rotation.set(i, i * .7, i * .2);
  }
}

function createShrine() {
  const shrine = new THREE.Group();
  const stone = mat(0x555552, .7);
  addMesh(shrine, new THREE.BoxGeometry(10, 1, 10), stone, [0, .5, 45]);
  for (const x of [-4, 4]) addMesh(shrine, new THREE.CylinderGeometry(.7, 1, 5, 6), stone, [x, 3, 45]);
  addMesh(shrine, new THREE.BoxGeometry(10, 1, 1), stone, [0, 5.5, 45]);
  scene.add(shrine);
}

function createStars() {
  const geo = new THREE.BufferGeometry();
  const vertices = [];
  for (let i = 0; i < 300; i++) {
    vertices.push((Math.random() - .5) * 240, 30 + Math.random() * 70, (Math.random() - .5) * 240);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xaec0c7, size: .3, transparent: true, opacity: .6 })));
}

function createWarrior() {
  const g = new THREE.Group();
  g.userData = { leftArm: null, rightArm: null, leftLeg: null, rightLeg: null, sword: null };
  addMesh(g, new THREE.CapsuleGeometry(.55, 1.15, 4, 8), mat(0x4a5559), [0, 1.7, 0]);
  addMesh(g, new THREE.SphereGeometry(.48, 12, 8), mat(0xb49a78), [0, 3.15, 0]);
  const hair = addMesh(g, new THREE.SphereGeometry(.51, 10, 6, 0, Math.PI * 2, 0, Math.PI * .48), mat(0x17191a), [0, 3.35, -.02]);
  hair.rotation.x = -.12;
  addMesh(g, new THREE.CylinderGeometry(.58, .7, .55, 8), mat(0x6c5b3d, .55, .15), [0, 2.55, 0]);

  g.userData.leftArm = addMesh(g, new THREE.CapsuleGeometry(.16, .85, 3, 6), mat(0x596266), [-.72, 1.85, 0]);
  g.userData.rightArm = addMesh(g, new THREE.CapsuleGeometry(.16, .85, 3, 6), mat(0x596266), [.72, 1.85, 0]);
  g.userData.leftLeg = addMesh(g, new THREE.CapsuleGeometry(.22, .9, 3, 6), mat(0x343737), [-.32, .65, 0]);
  g.userData.rightLeg = addMesh(g, new THREE.CapsuleGeometry(.22, .9, 3, 6), mat(0x343737), [.32, .65, 0]);
  addMesh(g, new THREE.BoxGeometry(.18, .65, .18), mat(0x9b9b8d, .35, .7), [-.72, 1.25, .38]);
  g.userData.sword = addMesh(g, new THREE.BoxGeometry(.12, 1.9, .05), mat(0xbfc6c4, .25, .85), [.72, 1.55, .38]);
  g.userData.sword.rotation.z = -.45;
  addMesh(g, new THREE.BoxGeometry(.45, .12, .12), mat(0x745e38, .4, .5), [.72, 1.05, .38]);
  g.position.y = 0;
  return g;
}

function createEnemy(x, z) {
  const g = new THREE.Group();
  addMesh(g, new THREE.CapsuleGeometry(.48, 1.1, 4, 7), mat(0x4a2621), [0, 1.45, 0]);
  addMesh(g, new THREE.SphereGeometry(.38, 8, 6), mat(0x8d7357), [0, 2.75, 0]);
  addMesh(g, new THREE.ConeGeometry(.55, 1, 5), mat(0x251d18), [0, 3.35, 0]);
  addMesh(g, new THREE.BoxGeometry(.09, 1.35, .06), mat(0xaaa99c, .3, .65), [.58, 1.15, .35]);
  g.position.set(x, 0, z);
  g.userData = { hp: 55, maxHp: 55, speed: 2.2, attackTimer: 1 + Math.random(), dead: false, hitTime: 0 };
  return g;
}

function createBoss(x, z) {
  const g = new THREE.Group();
  const armor = mat(0x2d3336, .5, .45);
  addMesh(g, new THREE.CapsuleGeometry(1.55, 2.5, 6, 10), armor, [0, 3.2, 0]);
  addMesh(g, new THREE.SphereGeometry(1.15, 12, 8), mat(0x7d6b50), [0, 6.2, 0]);
  addMesh(g, new THREE.BoxGeometry(2.7, .45, 1.2), mat(0x171a1b, .4), [0, 7.1, 0]);
  for (const side of [-1, 1]) {
    addMesh(g, new THREE.CapsuleGeometry(.5, 2.4, 5, 8), armor, [side * 2.1, 3.6, 0]);
    addMesh(g, new THREE.BoxGeometry(.25, 4, .18), mat(0xaaa9a1, .25, .8), [side * 2.4, 1.9, .7]);
  }
  g.position.set(x, 0, z);
  g.scale.setScalar(.92);
  g.userData = { hp: 280, maxHp: 280, speed: 3.1, attackTimer: 2, dead: false, hitTime: 0, phase: 1 };
  return g;
}

function showStatus(text, duration = 1500) {
  statusText.textContent = text;
  statusText.classList.add('show');
  clearTimeout(showStatus.timer);
  showStatus.timer = setTimeout(() => statusText.classList.remove('show'), duration);
}

function bindEvents() {
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyQ') toggleLock();
    if (e.code === 'Space') jump();
    if (e.code === 'KeyJ') attack(false);
    if (e.code === 'KeyK') attack(true);
    if (e.code === 'KeyL') magic();
    if (e.code === 'KeyI') openInventory();
  });
  addEventListener('keyup', e => keys[e.code] = false);

  const stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
  stick.addEventListener('pointerdown', e => {
    stickPointer = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    updateStick(e);
  });
  stick.addEventListener('pointermove', e => { if (e.pointerId === stickPointer) updateStick(e); });
  const clearStick = e => {
    if (e.pointerId !== stickPointer) return;
    stickPointer = null; moveInput.set(0, 0); knob.style.transform = '';
  };
  stick.addEventListener('pointerup', clearStick);
  stick.addEventListener('pointercancel', clearStick);
  function updateStick(e) {
    const r = stick.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.min(r.width * .32, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    knob.style.transform = `translate(${Math.cos(a)*len}px,${Math.sin(a)*len}px)`;
    moveInput.set(dx / (r.width * .32), dy / (r.height * .32));
    moveInput.clampLength(0, 1);
  }

  let lookPointer = null, lookX = 0, lookY = 0;
  renderer.domElement.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    lookPointer = e.pointerId; lookX = e.clientX; lookY = e.clientY;
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerId !== lookPointer) return;
    cameraYaw -= (e.clientX - lookX) * .004;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + (e.clientY - lookY) * .003, -.15, .85);
    lookX = e.clientX; lookY = e.clientY;
  });
  renderer.domElement.addEventListener('pointerup', e => { if (e.pointerId === lookPointer) lookPointer = null; });
  renderer.domElement.addEventListener('pointercancel', () => lookPointer = null);

  document.getElementById('play').addEventListener('click', startGame);
  document.getElementById('attack').addEventListener('pointerdown', e => { e.preventDefault(); attack(false); });
  document.getElementById('heavy').addEventListener('pointerdown', e => { e.preventDefault(); attack(true); });
  document.getElementById('jump').addEventListener('pointerdown', e => { e.preventDefault(); jump(); });
  document.getElementById('dodge').addEventListener('pointerdown', e => { e.preventDefault(); dodge(); });
  document.getElementById('magic').addEventListener('pointerdown', e => { e.preventDefault(); magic(); });
  document.getElementById('lock').addEventListener('pointerdown', e => { e.preventEvent?.(); toggleLock(); });
  document.getElementById('inventoryBtn').addEventListener('click', openInventory);
  document.getElementById('pauseBtn').addEventListener('click', openSettings);
  document.getElementById('closePanel').addEventListener('click', closePanel);
  panel.addEventListener('click', e => { if (e.target === panel) closePanel(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) openSettings(); });
}

function startGame() {
  menu.classList.add('hidden');
  playing = true;
  paused = false;
  clock.start();
  showStatus('بوابة الظلام', 2200);
  ensureAudio();
  try { if (renderer.domElement.requestFullscreen) renderer.domElement.requestFullscreen?.(); } catch {}
}

function toggleLock() {
  if (lockedTarget) { lockedTarget = null; showStatus('تم التحرر من التثبيت', 700); return; }
  const possible = [...enemies, boss].filter(e => e && e.visible && e.userData.hp > 0);
  possible.sort((a, b) => a.position.distanceTo(player.position) - b.position.distanceTo(player.position));
  const target = possible.find(e => e.position.distanceTo(player.position) < 42);
  if (target) { lockedTarget = target; showStatus('تم تثبيت الهدف', 700); }
}

function jump() {
  if (!playing || paused || !grounded) return;
  jumpVelocity = 7.2;
  grounded = false;
  ensureAudio();
}

function dodge() {
  if (!playing || paused || stamina < 25 || dodgeTime > 0) return;
  stamina -= 25; dodgeTime = .55; invulnerable = .45;
  showStatus('مراوغة', 300);
  const dir = getMoveDirection();
  if (dir.lengthSq() === 0) dir.set(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y)).normalize();
  player.position.addScaledVector(dir, 3);
  sfx(150, .08, 'triangle');
}

function attack(heavy) {
  if (!playing || paused || attackCooldown > 0) return;
  if (heavy && stamina < 32) return;
  if (!heavy && stamina < 8) return;
  stamina -= heavy ? 32 : 8;
  attackCooldown = heavy ? .85 : .38;
  ensureAudio();
  sfx(heavy ? 75 : 110, heavy ? .16 : .09, 'sawtooth');

  const range = heavy ? 4.2 : 3.2;
  const targets = [...enemies, boss].filter(e => e.visible && e.userData.hp > 0);
  let hit = false;
  for (const target of targets) {
    if (target.position.distanceTo(player.position) < range) {
      const toTarget = target.position.clone().sub(player.position).normalize();
      const forward = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
      if (forward.dot(toTarget) > .05 || target === lockedTarget) {
        const damage = heavy ? 34 : 18;
        target.userData.hp -= damage;
        target.userData.hitTime = .18;
        hit = true;
        createHitEffect(target.position.clone().add(new THREE.Vector3(0, target === boss ? 4 : 1.8, 0)));
        if (target.userData.hp <= 0) defeatEntity(target);
      }
    }
  }
  animateSword(heavy);
  if (!hit) sfx(80, .05, 'sawtooth');
}

function animateSword(heavy) {
  const sword = player.userData.sword;
  sword.rotation.z = heavy ? -.95 : -.45;
  sword.rotation.x = .2;
  setTimeout(() => { if (sword) { sword.rotation.z = -.45; sword.rotation.x = 0; } }, heavy ? 420 : 180);
}

function magic() {
  if (!playing || paused || stamina < 38) return;
  stamina -= 38;
  ensureAudio();
  sfx(220, .4, 'sine');
  const origin = player.position.clone().add(new THREE.Vector3(0, 2.2, 0));
  for (let i = 0; i < 24; i++) {
    const angle = i / 24 * Math.PI * 2;
    particles.push({
      mesh: addMesh(scene, new THREE.SphereGeometry(.09, 5, 4), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x65aaff : 0xb5e4ff }), [
        origin.x + Math.cos(angle) * 1.5, origin.y, origin.z + Math.sin(angle) * 1.5
      ], false),
      velocity: new THREE.Vector3(Math.cos(angle) * 5, 2 + Math.random() * 3, Math.sin(angle) * 5),
      life: 1
    });
  }
  const targets = [...enemies, boss].filter(e => e.visible && e.userData.hp > 0 && e.position.distanceTo(player.position) < 12);
  for (const target of targets) {
    target.userData.hp -= 28;
    target.userData.hitTime = .25;
    createHitEffect(target.position.clone().add(new THREE.Vector3(0, target === boss ? 4 : 2, 0)), 0x62adff);
    if (target.userData.hp <= 0) defeatEntity(target);
  }
}

function createHitEffect(pos, color = 0xe4a650) {
  for (let i = 0; i < 8; i++) {
    particles.push({
      mesh: addMesh(scene, new THREE.SphereGeometry(.08, 5, 4), new THREE.MeshBasicMaterial({ color }), [pos.x, pos.y, pos.z], false),
      velocity: new THREE.Vector3((Math.random()-.5)*5, 2+Math.random()*4, (Math.random()-.5)*5),
      life: .5 + Math.random() * .35
    });
  }
}

function defeatEntity(entity) {
  entity.userData.dead = true;
  entity.visible = false;
  xp += entity === boss ? 100 : 28;
  coins += entity === boss ? 250 : 35;
  if (entity === boss) winGame();
  else if (xp >= level * 80) { level++; hp = 100; showStatus(`ارتفع المستوى إلى ${level}`, 1800); }
  if (lockedTarget === entity) lockedTarget = null;
  updateHUD();
}

function winGame() {
  bossDefeated = true;
  showStatus('سقطت عتمة القلعة', 3000);
  document.getElementById('questText').textContent = 'المملكة محررة – أتمت مهمتك';
  setTimeout(() => openPanel('نهاية المعركة', `
    <div class="stats">
      <div class="stat"><strong>النصر</strong>هزم المحارب حارس أرغور وأنقذ بوابة المملكة.</div>
      <div class="stat"><strong>المكافأة</strong>250 عملة · سيف الليل الأسطوري · 100 XP</div>
    </div>
  `, true), 2800);
}

function getMoveDirection() {
  let x = moveInput.x + (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  let y = moveInput.y + (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  const input = new THREE.Vector2(x, -y);
  if (input.lengthSq() > 1) input.normalize();
  const dir = new THREE.Vector3();
  dir.x = input.x * Math.cos(cameraYaw) + input.y * Math.sin(cameraYaw);
  dir.z = input.y * Math.cos(cameraYaw) - input.x * Math.sin(cameraYaw);
  return dir;
}

function updatePlayer(dt) {
  if (!playing || paused) return;
  attackCooldown = Math.max(0, attackCooldown - dt);
  dodgeTime = Math.max(0, dodgeTime - dt);
  invulnerable = Math.max(0, invulnerable - dt);
  stamina = Math.min(100, stamina + dt * (dodgeTime > 0 ? 12 : 19));

  const dir = getMoveDirection();
  const moving = dir.lengthSq() > .01;
  if (moving) {
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const speed = sprint && stamina > 0 ? 8.5 : 5.2;
    if (sprint) stamina = Math.max(0, stamina - dt * 9);
    player.position.addScaledVector(dir, speed * dt);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -118, 118);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -112, 112);
    const targetRot = Math.atan2(dir.x, dir.z);
    let diff = ((targetRot - player.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
    player.rotation.y += diff * Math.min(1, dt * 12);
  }
  if (!grounded) {
    jumpVelocity -= 18 * dt;
    player.position.y += jumpVelocity * dt;
    if (player.position.y <= 0) { player.position.y = 0; jumpVelocity = 0; grounded = true; }
  }

  const runCycle = clock.elapsedTime * (moving ? 9 : 3);
  player.userData.leftLeg.rotation.x = moving ? Math.sin(runCycle) * .55 : 0;
  player.userData.rightLeg.rotation.x = moving ? -Math.sin(runCycle) * .55 : 0;
  player.userData.leftArm.rotation.x = moving ? -Math.sin(runCycle) * .35 : 0;
  player.userData.rightArm.rotation.x = moving ? Math.sin(runCycle) * .25 : 0;
  updateHUD();
}

function updateCamera(dt) {
  if (!player) return;
  if (lockedTarget && lockedTarget.visible) {
    const flatTarget = lockedTarget.position.clone().setY(player.position.y + 2);
    cameraYaw = Math.atan2(player.position.x - lockedTarget.position.x, player.position.z - lockedTarget.position.z);
  }
  const distance = 9;
  const target = player.position.clone().add(new THREE.Vector3(0, 3.1, 0));
  const offset = new THREE.Vector3(
    Math.sin(cameraYaw) * Math.cos(cameraPitch),
    2.7 + Math.sin(cameraPitch) * 5,
    Math.cos(cameraYaw) * Math.cos(cameraPitch)
  ).multiplyScalar(distance);
  const desired = target.clone().add(offset);
  camera.position.lerp(desired, 1 - Math.pow(.001, dt));
  camera.lookAt(target);
}

function updateEnemies(dt) {
  for (const enemy of enemies) {
    if (!enemy.visible) continue;
    const d = enemy.position.distanceTo(player.position);
    enemy.userData.attackTimer -= dt;
    if (d < 15) {
      const dir = player.position.clone().sub(enemy.position); dir.y = 0;
      if (dir.lengthSq() > 2.2) {
        dir.normalize();
        enemy.position.addScaledVector(dir, enemy.userData.speed * dt);
        enemy.rotation.y = Math.atan2(dir.x, dir.z);
      } else if (enemy.userData.attackTimer <= 0) {
        enemyAttack(enemy, 10);
        enemy.userData.attackTimer = 1.6 + Math.random();
      }
    }
    enemy.userData.hitTime = Math.max(0, enemy.userData.hitTime - dt);
  }
  updateBoss(dt);
}

function updateBoss(dt) {
  if (!boss.visible) return;
  const d = boss.position.distanceTo(player.position);
  boss.userData.attackTimer -= dt;
  if (boss.userData.hp < boss.userData.maxHp * .5) boss.userData.phase = 2;
  if (d < 40) {
    document.getElementById('bossHud').classList.add('show');
    const dir = player.position.clone().sub(boss.position); dir.y = 0;
    if (dir.lengthSq() > 5.5) {
      dir.normalize();
      boss.position.addScaledVector(dir, boss.userData.speed * (boss.userData.phase === 2 ? 1.25 : 1) * dt);
    }
    boss.rotation.y = Math.atan2(dir.x, dir.z);
    if (d < 7 && boss.userData.attackTimer <= 0) {
      enemyAttack(boss, boss.userData.phase === 2 ? 28 : 20);
      boss.userData.attackTimer = boss.userData.phase === 2 ? 1.15 : 1.8;
    }
  } else {
    document.getElementById('bossHud').classList.remove('show');
  }
  boss.userData.hitTime = Math.max(0, boss.userData.hitTime - dt);
  document.getElementById('bossFill').style.width = `${Math.max(0, boss.userData.hp / boss.userData.maxHp * 100)}%`;
}

function enemyAttack(enemy, damage) {
  if (invulnerable > 0) return;
  hp -= damage;
  invulnerable = .5;
  sfx(55, .15, 'square');
  createHitEffect(player.position.clone().add(new THREE.Vector3(0, 2, 0)), 0xb93838);
  if (hp <= 0) loseGame();
  updateHUD();
}

function loseGame() {
  hp = 0;
  paused = true;
  showStatus('سقط المحارب', 2000);
  openPanel('لقد هُزمت', `
    <div class="stats">
      <div class="stat"><strong>المهمة فشلت</strong>استعد للحياة وأعد محاولتك.</div>
    </div>
    <button id="retry" class="primary" style="margin:18px auto 0;display:block">إعادة المحاولة</button>
  `);
  setTimeout(() => document.getElementById('retry')?.addEventListener('click', retryGame), 50);
}

function retryGame() {
  hp = 100; stamina = 100; paused = false; playing = true;
  player.position.set(0, 0, 38);
  for (const enemy of enemies) {
    enemy.visible = true; enemy.userData.hp = enemy.userData.maxHp; enemy.userData.dead = false;
  }
  boss.visible = true; boss.userData.hp = boss.userData.maxHp; boss.userData.dead = false;
  boss.position.set(0, 0, -38);
  closePanel();
  updateHUD();
}

function updateParticles(dt) {
  weatherTime += dt;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.velocity.y -= 5 * dt;
    p.mesh.position.addScaledVector(p.velocity, dt);
    p.mesh.material.opacity = Math.max(0, p.life);
    if (p.mesh.material.transparent == null) p.mesh.material.transparent = true;
    if (p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1); }
  }
  const pulse = 1.08 + Math.sin(weatherTime * .35) * .08;
  renderer.toneMappingExposure = pulse;
  if (sunLight) {
    const dayAngle = weatherTime * .012;
    sunLight.position.set(Math.cos(dayAngle) * 100, 80 + Math.sin(dayAngle) * 50, 50);
  }
}

function updateHUD() {
  document.getElementById('healthFill').style.width = `${Math.max(0, hp)}%`;
  document.getElementById('staminaFill').style.width = `${Math.max(0, stamina)}%`;
}

function openInventory() {
  if (!playing) return;
  paused = true;
  openPanel('مخزن المحارب', `
    <div class="stats">
      <div class="stat"><strong>المستوى ${level}</strong>${xp} خبرة · ${coins} عملة</div>
      <div class="stat"><strong>السيف المزود</strong>سيف رماد المحارب · ضرر 18</div>
    </div>
    <div class="inventory">
      <div class="item active">⚔<br><strong>سيف رماد المحارب</strong></div>
      <div class="item">✦<br><strong>نصل التنين</strong><br>أسطوري</div>
      <div class="item">🛡<br><strong>درع الحارس</strong></div>
      <div class="item">♜<br><strong>سحر العاصفة</strong></div>
      <div class="item">🧪<br><strong>جرعات الندى</strong><br>×3</div>
      <div class="item">🔑<br><strong>مفتاح القلعة</strong></div>
    </div>
  `);
}

function openSettings() {
  if (!playing) return;
  paused = true;
  openPanel('الإعدادات', `
    <div class="stats">
      <div class="stat"><strong>جودة الرسومات</strong>
        <button class="close" data-quality="low">مخفضة</button>
        <button class="close" data-quality="medium">متوسطة</button>
        <button class="close" data-quality="high">عالية</button>
      </div>
      <div class="stat"><strong>الصوت</strong><button id="soundToggle" class="close">تشغيل</button></div>
    </div>
  `);
  panel.querySelectorAll('[data-quality]').forEach(btn => btn.addEventListener('click', () => setQuality(btn.dataset.quality)));
  document.getElementById('soundToggle')?.addEventListener('click', () => toggleAudio());
}

function openPanel(title, body, keepPaused = false) {
  panelTitle.textContent = title;
  panelBody.innerHTML = body;
  panel.classList.add('show');
  paused = !keepPaused ? true : paused;
}

function closePanel() {
  panel.classList.remove('show');
  paused = false;
}

function setQuality(q) {
  if (q === 'low') renderer.setPixelRatio(1);
  else if (q === 'medium') renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  else renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  showStatus(`الجودة: ${q === 'low' ? 'منخفضة' : q === 'medium' ? 'متوسطة' : 'عالية'}`, 900);
}

let audioCtx, audioEnabled = true;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
}
function toggleAudio() {
  audioEnabled = !audioEnabled;
  const btn = document.getElementById('soundToggle');
  if (btn) btn.textContent = audioEnabled ? 'تشغيل' : 'إيقاف';
}
function sfx(freq, duration, type) {
  if (!audioEnabled || !audioCtx) return;
  const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * .55), audioCtx.currentTime + duration);
  gain.gain.setValueAtTime(.05, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + duration);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime + duration);
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(.033, clock.getDelta());
  updatePlayer(dt);
  updateEnemies(dt);
  updateParticles(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
}

createWorld();
