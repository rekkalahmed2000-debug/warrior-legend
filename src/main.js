import * as THREE from 'three';
import './style.css';

const root = document.querySelector('#app');
root.innerHTML = `
  <div id="game"></div>
  <section id="start" class="screen">
    <div class="title-card">
      <div class="crest">⚔</div>
      <p class="eyebrow">مغامرة ثلاثية الأبعاد</p>
      <h1>أسطورة المحارب</h1>
      <p class="subtitle">قاتل الحراس، ثم واجه زعيم الغابة</p>
      <button id="play" class="primary">ابدأ اللعب</button>
    </div>
  </section>
  <header class="hud">
    <div class="meters">
      <div class="meter"><span>الصحة</span><div class="track"><i id="health"></i></div></div>
      <div class="meter"><span>الطاقة</span><div class="track"><i id="energy"></i></div></div>
    </div>
    <div id="mission" class="mission">اهزم الحراس: <b id="count">0 / 3</b></div>
    <div id="boss-meter" class="boss-meter"><strong>حارس الغابة</strong><div class="track"><i id="boss-health"></i></div></div>
    <div id="message" class="message"></div>
  </header>
  <div class="touch-ui">
    <div id="stick" class="stick"><div id="knob" class="knob"></div></div>
    <div class="actions">
      <button id="dodge" class="action dodge" aria-label="تفادي">↗</button>
      <button id="magic" class="action magic" aria-label="سحر">✧</button>
      <button id="attack" class="action attack" aria-label="هجوم بالسيف">⚔</button>
    </div>
    <p class="hint">حرّك العصا للمشي · اسحب الشاشة لتدوير الكاميرا</p>
  </div>
`;

const gameRoot = document.querySelector('#game');
const startScreen = document.querySelector('#start');
const message = document.querySelector('#message');
const healthBar = document.querySelector('#health');
const energyBar = document.querySelector('#energy');
let defeatedCounter = document.querySelector('#count');
const bossMeter = document.querySelector('#boss-meter');
const bossHealthBar = document.querySelector('#boss-health');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x6f7f77);
scene.fog = new THREE.FogExp2(0x718078, .018);

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(115, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x20333d) },
      horizonColor: { value: new THREE.Color(0x9aa69a) },
      bottomColor: { value: new THREE.Color(0x2d342b) }
    },
    vertexShader: 'varying vec3 vWorldPosition; void main(){ vec4 worldPosition=modelMatrix*vec4(position,1.0); vWorldPosition=worldPosition.xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 bottomColor; varying vec3 vWorldPosition; void main(){ float h=normalize(vWorldPosition).y; vec3 c=mix(horizonColor,topColor,smoothstep(.0,.65,h)); c=mix(bottomColor,c,smoothstep(-.25,.12,h)); gl_FragColor=vec4(c,1.0); }'
  })
);
scene.add(sky);

const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, .1, 150);
const renderer = new THREE.WebGLRenderer({ antialias: innerWidth > 700, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
gameRoot.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xaec3ba, 0x27301f, 2.35));
const sun = new THREE.DirectionalLight(0xffe1a7, 3.5);
sun.position.set(-18, 28, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -32;
sun.shadow.camera.right = 32;
sun.shadow.camera.top = 32;
sun.shadow.camera.bottom = -32;
sun.shadow.bias = -.00018;
scene.add(sun);

const rimLight = new THREE.DirectionalLight(0x7bb5cf, 1.7);
rimLight.position.set(18, 14, -22);
scene.add(rimLight);

const mat = (color, roughness = .8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

function canvasTexture(draw, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

const groundTexture = canvasTexture((ctx, size) => {
  ctx.fillStyle = '#485a42';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 700; i++) {
    const green = 58 + Math.random() * 35;
    ctx.fillStyle = `rgb(${35 + Math.random()*20},${green},${32 + Math.random()*18})`;
    ctx.fillRect(Math.random()*size, Math.random()*size, 1 + Math.random()*2, 1 + Math.random()*3);
  }
  for (let i = 0; i < 45; i++) {
    ctx.strokeStyle = `rgba(${95+Math.random()*40},${85+Math.random()*25},55,.28)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.random()*size, Math.random()*size);
    ctx.lineTo(Math.random()*size, Math.random()*size);
    ctx.stroke();
  }
}, 128);

function box(parent, size, color, position, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat(color, options.roughness, options.metalness));
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function sphere(parent, radius, color, position, scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 8), mat(color));
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(27, 64),
  new THREE.MeshStandardMaterial({ map: groundTexture, roughness: .96, metalness: 0 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -.08;
floor.receiveShadow = true;
scene.add(floor);

const platform = new THREE.Mesh(new THREE.CylinderGeometry(27, 28.4, 1.1, 64), mat(0x4a4f45, .86));
platform.position.y = -.62;
platform.receiveShadow = true;
scene.add(platform);

for (let i = 0; i < 22; i++) {
  const angle = i / 22 * Math.PI * 2;
  const ring = new THREE.Mesh(
    new THREE.BoxGeometry(.12, .18, 2.2),
    mat(i % 2 ? 0x69715a : 0x59644e, .9)
  );
  ring.position.set(Math.cos(angle)*26.4, .02, Math.sin(angle)*26.4);
  ring.rotation.y = -angle;
  ring.receiveShadow = true;
  scene.add(ring);
}

for (let i = 0; i < 58; i++) {
  const angle = i * 2.4;
  const distance = 16 + (i % 7) * 1.35;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .48, 4.2, 7), mat(0x3d2e22, .95));
  trunk.position.y = 2.1;
  trunk.castShadow = true;
  tree.add(trunk);
  for (let layer = 0; layer < 4; layer++) {
    const leaves = new THREE.Mesh(
      new THREE.ConeGeometry(1.95 - layer * .28, 2.8, 8),
      mat(layer % 2 ? 0x1f3a29 : 0x31533a, .92)
    );
    leaves.position.y = 3.7 + layer * 1.25;
    leaves.rotation.y = i + layer;
    leaves.castShadow = true;
    tree.add(leaves);
  }
  tree.position.set(Math.cos(angle) * distance, 0, Math.sin(angle) * distance);
  tree.rotation.z = (i % 5 - 2) * .018;
  tree.scale.setScalar(.82 + (i % 4) * .12);
  scene.add(tree);
}

for (let i = 0; i < 18; i++) {
  const angle = i / 18 * Math.PI * 2 + .18;
  const mountain = new THREE.Mesh(
    new THREE.ConeGeometry(7 + (i % 4), 12 + (i % 3)*3, 7),
    mat(i % 2 ? 0x4c554f : 0x596156, 1)
  );
  mountain.position.set(Math.cos(angle)*48, 4, Math.sin(angle)*48);
  mountain.rotation.y = angle;
  mountain.receiveShadow = true;
  scene.add(mountain);
}

const ruins = new THREE.Group();
const ruinStone = mat(0x60645b, .92);
for (let i = -3; i <= 3; i++) {
  const column = new THREE.Mesh(new THREE.CylinderGeometry(.38, .52, 5.8, 7), ruinStone);
  column.position.set(i * 2.25, 2.9, -25);
  column.rotation.z = i % 2 ? .035 : -.025;
  column.castShadow = column.receiveShadow = true;
  ruins.add(column);
  const capital = new THREE.Mesh(new THREE.BoxGeometry(1.15, .28, 1.15), ruinStone);
  capital.position.set(i * 2.25, 5.85, -25);
  capital.castShadow = true;
  ruins.add(capital);
}
const arch = new THREE.Mesh(new THREE.BoxGeometry(14.5, .8, 1.7), ruinStone);
arch.position.set(0, 6.25, -25);
arch.castShadow = true;
ruins.add(arch);
for (const x of [-7.2, 7.2]) {
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 9.5, 8), mat(0x555b53, .88));
  tower.position.set(x, 4.75, -26);
  tower.castShadow = tower.receiveShadow = true;
  ruins.add(tower);
  const battlement = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, .7, 8), mat(0x65695f, .9));
  battlement.position.set(x, 9.65, -26);
  battlement.castShadow = true;
  ruins.add(battlement);
}
scene.add(ruins);

for (let i = 0; i < 18; i++) {
  const ray = new THREE.Mesh(
    new THREE.PlaneGeometry(4 + i*.45, 34),
    new THREE.MeshBasicMaterial({
      color: 0xffdca2,
      transparent: true,
      opacity: .018,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    })
  );
  ray.position.set(-15 + i*1.15, 12, -28 + i*.38);
  ray.rotation.z = -.42 + i*.012;
  ray.rotation.x = -.08;
  scene.add(ray);
}

for (let i = 0; i < 7; i++) {
  const cloud = new THREE.Group();
  for (let j = 0; j < 5; j++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(2.3 + (j%3)*.45, 10, 6),
      new THREE.MeshLambertMaterial({ color: 0x9aa59f, transparent: true, opacity: .32, depthWrite: false })
    );
    puff.position.set(j*2.4, Math.sin(j)*.55, (j%2)*.7);
    cloud.add(puff);
  }
  cloud.position.set(-38+i*13, 22+(i%3)*3, -46-i*2);
  cloud.scale.setScalar(.8+(i%3)*.25);
  scene.add(cloud);
}

const fireflies = new THREE.Group();
const fireflyMaterial = new THREE.MeshBasicMaterial({ color: 0xc6df78, transparent: true, opacity: .7 });
for (let i = 0; i < 46; i++) {
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.035, 4, 4), fireflyMaterial);
  glow.position.set((Math.random()-.5)*36, .8+Math.random()*4, (Math.random()-.5)*36);
  glow.userData.seed = Math.random()*Math.PI*2;
  fireflies.add(glow);
}
scene.add(fireflies);

for (let i = 0; i < 170; i++) {
  const blade = new THREE.Mesh(
    new THREE.ConeGeometry(.025, .28 + Math.random()*.25, 3),
    mat(i % 3 ? 0x566d43 : 0x6d7e55, .9)
  );
  const angle = Math.random()*Math.PI*2;
  const radius = 3 + Math.sqrt(Math.random())*23;
  blade.position.set(Math.cos(angle)*radius, .12, Math.sin(angle)*radius);
  blade.rotation.z = (Math.random()-.5)*.25;
  blade.rotation.y = Math.random()*Math.PI;
  blade.receiveShadow = true;
  scene.add(blade);
}

for (let i = 0; i < 16; i++) {
  const a = i / 16 * Math.PI * 2;
  const x = Math.cos(a) * 13.5, z = Math.sin(a) * 13.5;
  const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(.65 + i % 3 * .15), mat(0x727368));
  stone.position.set(x, .35, z);
  stone.rotation.set(i, i * .8, i * .25);
  stone.castShadow = true;
  scene.add(stone);
}

const player = makeWarrior(false);
player.position.set(0, 0, 8);
player.rotation.y = Math.PI;
scene.add(player);

let normalEnemies = [
  makeWarrior(true, false),
  makeWarrior(true, false),
  makeWarrior(true, false)
];
normalEnemies.forEach((enemy, i) => {
  const angle = i * Math.PI * 2 / 3;
  enemy.position.set(Math.cos(angle) * 8, 0, Math.sin(angle) * 8 - 3);
  scene.add(enemy);
});
const boss = makeWarrior(true, true);
boss.visible = false;
boss.position.set(0, 0, -13);
scene.add(boss);

function makeWarrior(enemy, isBoss = false) {
  const model = new THREE.Group();
  const scale = isBoss ? 1.7 : 1;
  model.scale.setScalar(scale);
  const armor = mat(isBoss ? 0x633d30 : enemy ? 0x543a32 : 0x34495a, .55, .25);
  const skin = mat(isBoss ? 0x90785c : 0xc3a17c);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.43, .9, 4, 8), armor);
  torso.position.y = 1.45;
  torso.castShadow = true;
  model.add(torso);
  sphere(model, .36, skin, [0, 2.42, 0]);
  const helmet = new THREE.Mesh(new THREE.ConeGeometry(.46, .72, 6), mat(enemy ? 0x242729 : 0x252a2e, .5, .4));
  helmet.position.y = 2.8;
  helmet.castShadow = true;
  model.add(helmet);

  const face = new THREE.Mesh(
    new THREE.SphereGeometry(.292, 16, 10),
    new THREE.MeshStandardMaterial({ color: isBoss ? 0x806c55 : 0xb89775, roughness: .78 })
  );
  face.position.set(0, 2.42, -.1);
  face.scale.set(.82, 1, .66);
  face.castShadow = true;
  model.add(face);

  if (enemy) {
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(.035, 6, 4),
        new THREE.MeshBasicMaterial({ color: isBoss ? 0xff4e35 : 0xdbe69d })
      );
      eye.position.set(side*.105, 2.46, -.36);
      model.add(eye);
    }
  }

  const cape = new THREE.Mesh(
    new THREE.PlaneGeometry(isBoss ? 1.6 : 1.12, isBoss ? 2.1 : 1.55, 5, 5),
    new THREE.MeshStandardMaterial({
      color: isBoss ? 0x742f31 : enemy ? 0x4b332f : 0x26394a,
      side: THREE.DoubleSide,
      roughness: .86
    })
  );
  cape.position.set(0, isBoss ? 1.45 : 1.36, -.54);
  cape.rotation.x = -.12;
  cape.castShadow = true;
  model.add(cape);
  model.userData.cape = cape;

  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(
      new THREE.SphereGeometry(isBoss ? .44 : .33, 8, 5),
      mat(isBoss ? 0x55443b : enemy ? 0x4b3b35 : 0x526875, .48, .22)
    );
    shoulder.position.set(side*(isBoss ? .88 : .62), isBoss ? 1.95 : 1.88, 0);
    shoulder.scale.set(1.35, .72, 1);
    shoulder.castShadow = true;
    model.add(shoulder);
    const boot = new THREE.Mesh(
      new THREE.BoxGeometry(.38, .22, .58),
      mat(0x292e2c, .72)
    );
    boot.position.set(side*.25, .12, .16);
    boot.castShadow = true;
    model.add(boot);
  }

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(.46, .46, .18, 10),
    mat(isBoss ? 0x5f4732 : 0x75603d, .55, .24)
  );
  belt.position.y = .93;
  belt.castShadow = true;
  model.add(belt);

  if (!enemy) {
    const crest = new THREE.Mesh(
      new THREE.ConeGeometry(.16, .48, 4),
      mat(0xd0aa62, .38, .7)
    );
    crest.position.set(0, 1.98, .48);
    crest.rotation.x = Math.PI;
    crest.castShadow = true;
    model.add(crest);
  }
  if (isBoss) {
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(.24, 1.15, 7),
        mat(0xbda06c, .65)
      );
      horn.position.set(side*.72, 3.18, -.05);
      horn.rotation.z = side*-.48;
      horn.rotation.x = -.18;
      horn.castShadow = true;
      model.add(horn);
    }
  }

  const leftArm = new THREE.Group();
  leftArm.position.set(-.58, 1.85, 0);
  const armL = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .66, 3, 6), armor);
  armL.position.y = -.28;
  leftArm.add(armL);
  model.add(leftArm);
  const rightArm = new THREE.Group();
  rightArm.position.set(.58, 1.85, 0);
  const armR = new THREE.Mesh(new THREE.CapsuleGeometry(.13, .66, 3, 6), armor);
  armR.position.y = -.28;
  rightArm.add(armR);
  const blade = box(rightArm, [.1, 1.1, .08], 0xe8edf0, [0, -.92, .16], { metalness: .92, roughness: .12 });
  blade.geometry = new THREE.BoxGeometry(.13, 1.18, .055);
  blade.rotation.z = -.12;
  box(rightArm, [.4, .12, .12], 0x917143, [0, -1.35, .16]);
  model.add(rightArm);

  const legs = [];
  for (const x of [-.25, .25]) {
    const leg = new THREE.Group();
    leg.position.set(x, .76, 0);
    const part = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .66, 3, 6), mat(0x303334));
    part.position.y = -.3;
    leg.add(part);
    model.add(leg);
    legs.push(leg);
  }
  model.userData = {
    enemy, isBoss, hp: isBoss ? 260 : 65, maxHp: isBoss ? 260 : 65,
    speed: isBoss ? 1.7 : 2.15, attackTimer: 1 + Math.random(),
    torso, leftArm, rightArm, legs, dead: false, hitFlash: 0, attacking: 0
  };
  return model;
}

let started = false, gameOver = false, victory = false;
let health = 100, energy = 100, defeated = 0;
let move = new THREE.Vector2(), cameraYaw = 0, cameraPitch = .27;
let attackCooldown = 0, invincible = 0, dodgeTime = 0, swing = 0, magicCast = 0;
let particles = [], audioContext;
const heldKeys = new Set();
const clock = new THREE.Clock();

function showMessage(text) {
  message.textContent = text;
  message.classList.add('visible');
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => message.classList.remove('visible'), 1800);
}

function updateBars() {
  healthBar.style.width = `${Math.max(0, health)}%`;
  energyBar.style.width = `${Math.max(0, energy)}%`;
  defeatedCounter.textContent = `${defeated} / 3`;
  bossHealthBar.style.width = `${Math.max(0, boss.userData.hp / boss.userData.maxHp * 100)}%`;
}

function playTone(frequency, length = .1, type = 'triangle') {
  try {
    audioContext ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.055, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, audioContext.currentTime + length);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + length);
  } catch {
    // Audio is optional; the game remains playable when browser audio is unavailable.
  }
}

function attack() {
  if (!started || gameOver || victory || attackCooldown > 0) return;
  attackCooldown = .42;
  swing = .32;
  playTone(105, .12, 'sawtooth');
  const targets = [...normalEnemies.filter(e => e.visible), ...(boss.visible ? [boss] : [])];
  for (const target of targets) {
    const delta = target.position.clone().sub(player.position);
    const distance = delta.length();
    if (distance > (target.userData.isBoss ? 4.4 : 3.5)) continue;
    delta.y = 0;
    delta.normalize();
    const forward = new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
    if (forward.dot(delta) < .05) continue;
    target.userData.hp -= target.userData.isBoss ? 20 : 34;
    target.userData.hitFlash = .18;
    burst(target.position.clone().add(new THREE.Vector3(0, 1.7, 0)), 0xffc15e);
    playTone(220, .07, 'square');
    if (target.userData.hp <= 0) defeatEnemy(target);
    break;
  }
  updateBars();
}

function castMagic() {
  if (!started || gameOver || victory || energy < 35) return;
  energy -= 35;
  magicCast = .48;
  playTone(320, .22, 'sine');
  const targets = [...normalEnemies.filter(e => e.visible), ...(boss.visible ? [boss] : [])];
  for (const target of targets) {
    if (target.position.distanceTo(player.position) < 9) {
      target.userData.hp -= target.userData.isBoss ? 30 : 45;
      target.userData.hitFlash = .22;
      burst(target.position.clone().add(new THREE.Vector3(0, 1.7, 0)), 0x73caff);
      if (target.userData.hp <= 0) defeatEnemy(target);
    }
  }
  updateBars();
}

function burst(position, color) {
  for (let i = 0; i < 9; i++) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(.09, 5, 4), new THREE.MeshBasicMaterial({ color }));
    particle.position.copy(position);
    scene.add(particle);
    particles.push({
      mesh: particle,
      velocity: new THREE.Vector3((Math.random() - .5) * 5, Math.random() * 4, (Math.random() - .5) * 5),
      life: .45 + Math.random() * .25
    });
  }
}

function defeatEnemy(enemy) {
  enemy.visible = false;
  enemy.userData.dead = true;
  if (enemy.userData.isBoss) {
    victory = true;
    showMessage('انتصرت! تحررت الغابة');
    document.querySelector('#mission').textContent = 'اكتملت المهمة';
  } else {
    defeated++;
    showMessage(defeated === 3 ? 'ظهر حارس الغابة!' : 'هُزم حارس');
    if (defeated === 3) {
      boss.visible = true;
      bossMeter.classList.add('visible');
    }
  }
}

function evade() {
  if (!started || gameOver || victory || energy < 25 || dodgeTime > 0) return;
  energy -= 25;
  dodgeTime = .42;
  invincible = .48;
  const direction = movementDirection();
  if (direction.lengthSq() < .01) direction.set(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  player.position.addScaledVector(direction.normalize(), 3);
  playTone(150, .09, 'triangle');
  updateBars();
}

function movementDirection() {
  const x = move.x + (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') ? 1 : 0) - (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') ? 1 : 0);
  const y = move.y + (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') ? 1 : 0) - (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') ? 1 : 0);
  const input = new THREE.Vector2(x, y).clampLength(0, 1);
  return new THREE.Vector3(
    input.x * Math.cos(cameraYaw) + input.y * Math.sin(cameraYaw),
    0,
    -input.x * Math.sin(cameraYaw) + input.y * Math.cos(cameraYaw)
  );
}

function update(dt) {
  if (!started || gameOver || victory) return;
  attackCooldown = Math.max(0, attackCooldown - dt);
  invincible = Math.max(0, invincible - dt);
  dodgeTime = Math.max(0, dodgeTime - dt);
  swing = Math.max(0, swing - dt);
  magicCast = Math.max(0, magicCast - dt);
  energy = Math.min(100, energy + dt * 13);

  const direction = movementDirection();
  const walking = direction.lengthSq() > .001;
  if (walking) {
    direction.normalize();
    player.position.addScaledVector(direction, (dodgeTime > 0 ? 10 : 4.6) * dt);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -22, 22);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -22, 22);
    const facing = Math.atan2(direction.x, direction.z);
    let rotationDelta = ((facing - player.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    player.rotation.y += rotationDelta * Math.min(1, dt * 12);
  }
  const step = clock.elapsedTime * (walking ? 9 : 2);
  const idleBreath = 1 + Math.sin(clock.elapsedTime * 2.2) * .018;
  player.userData.torso.scale.set(idleBreath, 1 + (idleBreath - 1) * .5, idleBreath);
  if (player.userData.cape) {
    player.userData.cape.rotation.x = -.12 + (walking ? Math.sin(step)*.12 : -.02);
  }
  player.userData.legs[0].rotation.x = walking ? Math.sin(step) * .55 : Math.sin(clock.elapsedTime * 1.4) * .025;
  player.userData.legs[1].rotation.x = walking ? -Math.sin(step) * .55 : -Math.sin(clock.elapsedTime * 1.4) * .025;
  player.userData.leftArm.rotation.x = walking ? -Math.sin(step) * .25 : Math.sin(clock.elapsedTime * 1.8) * .025;

  if (swing > 0) {
    const progress = 1 - swing / .32;
    player.userData.rightArm.rotation.x = -1.95 + Math.sin(progress * Math.PI) * 2.35;
    player.userData.rightArm.rotation.z = -.95 + Math.sin(progress * Math.PI) * 1.15;
  } else if (magicCast > 0) {
    const progress = 1 - magicCast / .48;
    player.userData.rightArm.rotation.x = -.45 - Math.sin(progress * Math.PI) * 1.7;
    player.userData.rightArm.rotation.z = -.15 - Math.sin(progress * Math.PI) * .55;
    player.userData.leftArm.rotation.x = -.45 - Math.sin(progress * Math.PI) * 1.7;
    player.userData.leftArm.rotation.z = .15 + Math.sin(progress * Math.PI) * .55;
  } else {
    player.userData.rightArm.rotation.x = walking ? Math.sin(step) * .2 : Math.sin(clock.elapsedTime * 1.8) * .025;
    player.userData.rightArm.rotation.z = 0;
    player.userData.leftArm.rotation.z = 0;
  }
  player.rotation.z = dodgeTime > 0 ? -.42 : invincible > 0 ? Math.sin(clock.elapsedTime * 35) * .025 : 0;

  for (const enemy of [...normalEnemies.filter(e => e.visible), ...(boss.visible ? [boss] : [])]) {
    const data = enemy.userData;
    const toPlayer = player.position.clone().sub(enemy.position);
    toPlayer.y = 0;
    const distance = toPlayer.length();
    data.attackTimer -= dt;
    data.hitFlash = Math.max(0, data.hitFlash - dt);
    data.attacking = Math.max(0, (data.attacking || 0) - dt);
    const enemyStep = clock.elapsedTime * (distance > (data.isBoss ? 4.1 : 2.25) ? data.speed * 3.8 : 1.8);
    data.legs[0].rotation.x = distance > (data.isBoss ? 4.1 : 2.25) ? Math.sin(enemyStep) * .42 : Math.sin(clock.elapsedTime * 1.7) * .025;
    data.legs[1].rotation.x = distance > (data.isBoss ? 4.1 : 2.25) ? -Math.sin(enemyStep) * .42 : -Math.sin(clock.elapsedTime * 1.7) * .025;
    data.leftArm.rotation.x = data.attacking > 0 ? -1.25 : Math.sin(clock.elapsedTime * 1.9) * .04;
    data.rightArm.rotation.x = data.attacking > 0 ? -1.9 : Math.cos(clock.elapsedTime * 1.9) * .04;
    data.torso.scale.y = 1 + Math.sin(clock.elapsedTime * 2.1) * .012;
    enemy.rotation.z = data.hitFlash > 0 ? Math.sin(clock.elapsedTime * 35) * .12 : 0;
    if (distance > (data.isBoss ? 4.1 : 2.25)) {
      toPlayer.normalize();
      enemy.position.addScaledVector(toPlayer, data.speed * dt);
      enemy.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    } else if (data.attackTimer <= 0) {
      data.attacking = data.isBoss ? .42 : .34;
      if (invincible <= 0) {
        health = Math.max(0, health - (data.isBoss ? 16 : 9));
        invincible = .55;
        burst(player.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xd95146);
        playTone(70, .12, 'square');
        if (health <= 0) {
          gameOver = true;
          showMessage('انتهت اللعبة');
          setTimeout(showRestart, 1100);
        }
      }
      data.attackTimer = data.isBoss ? 1.55 : 1.75;
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const particle = particles[i];
    particle.life -= dt;
    particle.velocity.y -= 5 * dt;
    particle.mesh.position.addScaledVector(particle.velocity, dt);
    if (particle.life <= 0) {
      scene.remove(particle.mesh);
      particle.mesh.geometry.dispose();
      particle.mesh.material.dispose();
      particles.splice(i, 1);
    }
  }

  healthBar.style.width = `${health}%`;
  energyBar.style.width = `${energy}%`;
  bossHealthBar.style.width = `${Math.max(0, boss.userData.hp / boss.userData.maxHp * 100)}%`;
}

function showRestart() {
  startScreen.classList.remove('hidden');
  startScreen.querySelector('.eyebrow').textContent = 'انتهت الجولة';
  startScreen.querySelector('h1').textContent = victory ? 'أحسنت أيها المحارب' : 'حاول مرة أخرى';
  document.querySelector('#play').textContent = 'العب من جديد';
}

function resetGame() {
  health = 100;
  energy = 100;
  defeated = 0;
  gameOver = false;
  victory = false;
  player.position.set(0, 0, 8);
  player.rotation.set(0, Math.PI, 0);
  for (const enemy of normalEnemies) {
    enemy.visible = true;
    enemy.userData.hp = enemy.userData.maxHp;
    enemy.userData.attackTimer = 1 + Math.random();
  }
  boss.visible = false;
  boss.userData.hp = boss.userData.maxHp;
  boss.userData.attackTimer = 1.2;
  bossMeter.classList.remove('visible');
  document.querySelector('#mission').innerHTML = 'اهزم الحراس: <b id="count">0 / 3</b>';
  defeatedCounter = document.querySelector('#count');
  defeatedCounter.textContent = '0 / 3';
  startScreen.querySelector('.eyebrow').textContent = 'مغامرة ثلاثية الأبعاد';
  startScreen.querySelector('h1').textContent = 'أسطورة المحارب';
  document.querySelector('#play').textContent = 'ابدأ اللعب';
  updateBars();
}

document.querySelector('#play').addEventListener('click', () => {
  if (gameOver || victory) resetGame();
  started = true;
  startScreen.classList.add('hidden');
  playTone(240, .1);
});
document.querySelector('#attack').addEventListener('pointerdown', e => { e.preventDefault(); attack(); });
document.querySelector('#magic').addEventListener('pointerdown', e => { e.preventDefault(); castMagic(); });
document.querySelector('#dodge').addEventListener('pointerdown', e => { e.preventDefault(); evade(); });

const stick = document.querySelector('#stick');
const knob = document.querySelector('#knob');
let stickPointer = null;
stick.addEventListener('pointerdown', e => {
  stickPointer = e.pointerId;
  stick.setPointerCapture(e.pointerId);
  updateStick(e);
});
stick.addEventListener('pointermove', e => { if (e.pointerId === stickPointer) updateStick(e); });
function updateStick(e) {
  const bounds = stick.getBoundingClientRect();
  const dx = e.clientX - (bounds.left + bounds.width / 2);
  const dy = e.clientY - (bounds.top + bounds.height / 2);
  const radius = bounds.width * .32;
  const length = Math.min(radius, Math.hypot(dx, dy));
  const angle = Math.atan2(dy, dx);
  knob.style.transform = `translate(${Math.cos(angle) * length}px, ${Math.sin(angle) * length}px)`;
  move.set(dx / radius, dy / radius).clampLength(0, 1);
}
function releaseStick(e) {
  if (e.pointerId !== stickPointer) return;
  stickPointer = null;
  move.set(0, 0);
  knob.style.transform = '';
}
stick.addEventListener('pointerup', releaseStick);
stick.addEventListener('pointercancel', releaseStick);

addEventListener('keydown', e => {
  heldKeys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); attack(); }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') evade();
  if (e.code === 'KeyE') castMagic();
});
addEventListener('keyup', e => heldKeys.delete(e.code));

let lookPointer = null, lastX = 0, lastY = 0;
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  lookPointer = e.pointerId;
  lastX = e.clientX;
  lastY = e.clientY;
});
renderer.domElement.addEventListener('pointermove', e => {
  if (e.pointerId !== lookPointer) return;
  cameraYaw -= (e.clientX - lastX) * .006;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + (e.clientY - lastY) * .004, .05, .72);
  lastX = e.clientX;
  lastY = e.clientY;
});
renderer.domElement.addEventListener('pointerup', e => { if (e.pointerId === lookPointer) lookPointer = null; });

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .04);
  update(dt);
  fireflies.children.forEach((glow, i) => {
    const seed = glow.userData.seed;
    glow.position.y += Math.sin(clock.elapsedTime*1.1 + seed) * dt*.08;
    glow.position.x += Math.cos(clock.elapsedTime*.7 + seed)*dt*.025;
    glow.material.opacity = .35 + Math.sin(clock.elapsedTime*2.5+seed)*.25;
  });
  const target = player.position.clone().add(new THREE.Vector3(0, 1.8, 0));
  const offset = new THREE.Vector3(
    Math.sin(cameraYaw) * Math.cos(cameraPitch) * 8,
    3.5 + cameraPitch * 3,
    Math.cos(cameraYaw) * Math.cos(cameraPitch) * 8
  );
  camera.position.lerp(target.clone().add(offset), .12);
  camera.lookAt(target);
  renderer.render(scene, camera);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
});

updateBars();
frame();
