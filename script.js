(() => {
  // ==========================================
  // 1. PROCEDURAL WEB AUDIO ENGINE
  // ==========================================
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.engineOsc = null;
      this.engineGain = null;
    }
    init() {
      if (this.ctx) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineGain.gain.value = 0.04;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;

      this.engineOsc.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    }
    updateEngine(throttle, speedRatio) {
      if (!this.ctx) return;
      this.engineOsc.frequency.setTargetAtTime(45 + throttle * 75 + speedRatio * 40, this.ctx.currentTime, 0.08);
      this.engineGain.gain.setTargetAtTime(0.03 + throttle * 0.06, this.ctx.currentTime, 0.08);
    }
    playGun() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(45, this.ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.06);
    }
    playMissile() {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(920, this.ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.11, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.4);
    }
    playExplosion() {
      if (!this.ctx) return;
      const bufferSize = this.ctx.sampleRate * 0.5;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.28, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      noise.start();
    }
  }
  const sfx = new SoundEngine();

  // ==========================================
  // 2. AIRCRAFT CONFIGURATIONS
  // ==========================================
  const AIRCRAFT_SPECS = {
    f22: {
      name: 'Falcon F-22', maxSpeed: 240, minSpeed: 55, accel: 65,
      turnRate: 1.55, rollRate: 2.6, liftFactor: 1.0,
      missiles: 8, bombs: 4, hasGun: true, color: 0x607080, accent: 0x2b333b
    },
    b52: {
      name: 'B-52 Sky Fortress', maxSpeed: 165, minSpeed: 48, accel: 32,
      turnRate: 0.72, rollRate: 1.05, liftFactor: 1.25,
      missiles: 4, bombs: 24, hasGun: true, color: 0x4b5548, accent: 0x262b24
    },
    scout: {
      name: 'Aerobatic Scout', maxSpeed: 140, minSpeed: 32, accel: 55,
      turnRate: 2.1, rollRate: 3.4, liftFactor: 1.15,
      missiles: 0, bombs: 0, hasGun: false, color: 0xd93829, accent: 0xf7f7f7
    },
    darkstar: {
      name: 'Darkstar Stealth', maxSpeed: 340, minSpeed: 75, accel: 95,
      turnRate: 1.35, rollRate: 2.4, liftFactor: 0.92,
      missiles: 12, bombs: 6, hasGun: true, color: 0x1b1e26, accent: 0x00d4ff
    }
  };

  // ==========================================
  // 3. SCENE, LIGHTING & BIOMES
  // ==========================================
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 16000);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);

  const hemiLight = new THREE.HemisphereLight(0xddeeff, 0x334422, 0.85);
  scene.add(hemiLight);
  const sunLight = new THREE.DirectionalLight(0xffffff, 1.15);
  sunLight.position.set(1200, 2400, 900);
  scene.add(sunLight);

  let terrainMesh = null;
  let waterMesh = null;
  const propsGroup = new THREE.Group();
  scene.add(propsGroup);

  const BIOMES = {
    alpine: { label: 'Alpine Peaks', ground: 0x3b6e3c, peak: 0xeef4f8, water: 0x1b5e8a, heightScale: 420, waterLevel: 15 },
    archipelago: { label: 'Tropical Archipelago', ground: 0xd8c37a, peak: 0x2e8b57, water: 0x0099bb, heightScale: 240, waterLevel: 55 },
    canyon: { label: 'Red Rock Canyon', ground: 0xb8532a, peak: 0xe08a4f, water: 0x2d6a73, heightScale: 380, waterLevel: 5 },
    arctic: { label: 'Arctic Tundra', ground: 0xdce8f2, peak: 0xffffff, water: 0x1a3b5c, heightScale: 290, waterLevel: 20 }
  };

  let currentBiomeKey = 'alpine';

  function terrainHeightAt(x, z, biomeKey = currentBiomeKey) {
    const b = BIOMES[biomeKey];
    const n1 = Math.sin(x * 0.0009) * Math.cos(z * 0.0009);
    const n2 = Math.sin(x * 0.0023 + 1.4) * Math.sin(z * 0.0021 + 0.7) * 0.45;
    const n3 = Math.cos((x + z) * 0.005) * 0.15;
    const raw = Math.max(0, (n1 + n2 + n3 + 0.85) * 0.55);
    return Math.pow(raw, 1.5) * b.heightScale;
  }

  function buildBiome(biomeKey) {
    currentBiomeKey = biomeKey;
    const b = BIOMES[biomeKey];
    document.getElementById('hud-biome').textContent = b.label;

    if (terrainMesh) {
      scene.remove(terrainMesh);
      terrainMesh.geometry.dispose();
    }
    if (waterMesh) {
      scene.remove(waterMesh);
      waterMesh.geometry.dispose();
    }
    while (propsGroup.children.length) {
      propsGroup.remove(propsGroup.children[0]);
    }

    const size = 16000;
    const segs = 140;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];
    const cLow = new THREE.Color(b.ground);
    const cHigh = new THREE.Color(b.peak);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeightAt(x, z, biomeKey);
      pos.setY(i, y);

      const t = Math.min(1, y / (b.heightScale * 0.75));
      const c = cLow.clone().lerp(cHigh, t);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    terrainMesh = new THREE.Mesh(geo, mat);
    scene.add(terrainMesh);

    const waterGeo = new THREE.PlaneGeometry(size, size);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhongMaterial({
      color: b.water,
      transparent: true,
      opacity: 0.78,
      shininess: 80
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = b.waterLevel;
    scene.add(waterMesh);

    // Add Ground Targets
    const targetMat = new THREE.MeshLambertMaterial({ color: 0xcc3333 });
    for (let i = 0; i < 14; i++) {
      const tx = (Math.random() - 0.5) * 9000;
      const tz = (Math.random() - 0.5) * 9000;
      const ty = Math.max(terrainHeightAt(tx, tz, biomeKey), b.waterLevel);
      const base = new THREE.Mesh(new THREE.BoxGeometry(45, 24, 45), targetMat);
      base.position.set(tx, ty + 12, tz);
      base.userData = { isGroundTarget: true, hp: 1 };
      propsGroup.add(base);
    }
  }

  function applyTimeOfDay(timeKey) {
    if (timeKey === 'day') {
      scene.background = new THREE.Color(0x7cc4ff);
      scene.fog = new THREE.FogExp2(0x7cc4ff, 0.00011);
      hemiLight.color.setHex(0xeef6ff);
      hemiLight.intensity = 0.9;
      sunLight.color.setHex(0xffffff);
      sunLight.intensity = 1.15;
    } else if (timeKey === 'sunset') {
      scene.background = new THREE.Color(0xe87a48);
      scene.fog = new THREE.FogExp2(0xd96b43, 0.00013);
      hemiLight.color.setHex(0xffb480);
      hemiLight.intensity = 0.75;
      sunLight.color.setHex(0xff8c42);
      sunLight.intensity = 1.25;
    } else {
      scene.background = new THREE.Color(0x070d1c);
      scene.fog = new THREE.FogExp2(0x070d1c, 0.00014);
      hemiLight.color.setHex(0x283c63);
      hemiLight.intensity = 0.45;
      sunLight.color.setHex(0x6688cc);
      sunLight.intensity = 0.55;
    }
  }

  // ==========================================
  // 4. 3D AIRCRAFT MESH BUILDER
  // ==========================================
  function createAircraftMesh(typeKey, overrideColor = null) {
    const spec = AIRCRAFT_SPECS[typeKey] || AIRCRAFT_SPECS.f22;
    const baseColor = overrideColor || spec.color;
    const group = new THREE.Group();
    const mainMat = new THREE.MeshPhongMaterial({ color: baseColor, shininess: 60 });
    const accMat = new THREE.MeshPhongMaterial({ color: spec.accent, shininess: 90 });
    const glassMat = new THREE.MeshPhongMaterial({ color: 0x112233, emissive: 0x082233, shininess: 120 });

    if (typeKey === 'b52') {
      const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 24, 12), mainMat);
      fuselage.rotation.x = Math.PI / 2;
      group.add(fuselage);

      const wings = new THREE.Mesh(new THREE.BoxGeometry(34, 0.45, 4.2), mainMat);
      wings.position.set(0, 0.6, 1.5);
      group.add(wings);

      [-11, -5.5, 5.5, 11].forEach(x => {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3.6, 8), accMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(x, -0.3, 2.6);
        group.add(pod);
      });

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 3.2), accMat);
      tail.position.set(0, 2.8, -10);
      group.add(tail);
    } else if (typeKey === 'scout') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.45, 9.5, 10), mainMat);
      body.rotation.x = Math.PI / 2;
      group.add(body);

      const wing = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.25, 2.1), accMat);
      wing.position.set(0, 0.1, 1);
      group.add(wing);

      const prop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.1), accMat);
      prop.position.set(0, 0, 5.0);
      prop.name = 'propeller';
      group.add(prop);
    } else {
      const span = typeKey === 'darkstar' ? 16 : 13.5;
      const len = typeKey === 'darkstar' ? 17 : 14.5;

      const fuse = new THREE.Mesh(new THREE.ConeGeometry(1.4, len, 6), mainMat);
      fuse.rotation.x = Math.PI / 2;
      group.add(fuse);

      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), glassMat);
      canopy.scale.set(0.75, 0.65, 2.2);
      canopy.position.set(0, 0.75, 2.2);
      group.add(canopy);

      const wingShape = new THREE.BufferGeometry();
      const verts = new Float32Array([
        0, 0, 3.5,   -span / 2, 0, -3.5,   0, 0, -4.5,
        0, 0, 3.5,    0, 0, -4.5,         span / 2, 0, -3.5
      ]);
      wingShape.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      wingShape.computeVertexNormals();
      const wingMat = new THREE.MeshPhongMaterial({ color: baseColor, side: THREE.DoubleSide });
      group.add(new THREE.Mesh(wingShape, wingMat));

      [-1.3, 1.3].forEach(x => {
        const stab = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 2.2), accMat);
        stab.position.set(x, 1.1, -4.8);
        stab.rotation.z = x > 0 ? -0.35 : 0.35;
        group.add(stab);
      });
    }
    return group;
  }

  // ==========================================
  // 5. PLAYER STATE & INPUTS
  // ==========================================
  const player = {
    type: 'f22',
    mesh: null,
    pos: new THREE.Vector3(0, 650, 0),
    quat: new THREE.Quaternion(),
    speed: 135,
    throttle: 0.65,
    missiles: 8,
    bombs: 4,
    score: 0,
    cockpitView: false,
    gunCooldown: 0
  };

  function setPlayerAircraft(typeKey) {
    if (player.mesh) scene.remove(player.mesh);
    player.type = typeKey;
    const spec = AIRCRAFT_SPECS[typeKey];
    player.mesh = createAircraftMesh(typeKey);
    player.mesh.position.copy(player.pos);
    player.mesh.quaternion.copy(player.quat);
    player.mesh.visible = !player.cockpitView;
    scene.add(player.mesh);

    player.missiles = spec.missiles;
    player.bombs = spec.bombs;
    player.speed = Math.max(player.speed, spec.minSpeed + 25);
    document.getElementById('hud-plane').textContent = spec.name;
    showBanner(`AIRCRAFT SELECTED: ${spec.name.toUpperCase()}`);
  }

  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyC') toggleCamera();
    if (e.code === 'KeyM') fireMissile();
    if (e.code === 'KeyB') dropBomb();
    if (e.code === 'KeyR') spawnSquadron(4);
  });
  window.addEventListener('keyup', e => {
    keys[e.code] = false;
  });

  function toggleCamera() {
    player.cockpitView = !player.cockpitView;
    document.getElementById('hud-cam').textContent = player.cockpitView ? 'COCKPIT' : 'CHASE';
    if (player.mesh) player.mesh.visible = !player.cockpitView;
  }

  function showBanner(text) {
    const el = document.getElementById('banner');
    el.textContent = text;
    el.style.opacity = 1;
    clearTimeout(el._timer);
    el._timer = setTimeout(() => {
      el.style.opacity = 0;
    }, 2200);
  }

  // ==========================================
  // 6. WEAPONS, PROJECTILES & ENEMY AI
  // ==========================================
  const bullets = [];
  const missiles = [];
  const bombs = [];
  const explosions = [];
  const enemies = [];
  let lockedTarget = null;

  function spawnSquadron(count = 4) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random();
      const dist = 1200 + Math.random() * 1400;
      const ex = player.pos.x + Math.cos(angle) * dist;
      const ez = player.pos.z + Math.sin(angle) * dist;
      const ey = Math.max(terrainHeightAt(ex, ez) + 350, 550 + Math.random() * 400);

      const mesh = createAircraftMesh('f22', 0xb82929);
      mesh.position.set(ex, ey, ez);
      scene.add(mesh);

      enemies.push({
        mesh,
        pos: mesh.position,
        quat: new THREE.Quaternion(),
        speed: 115 + Math.random() * 35,
        hp: 3,
        aiTimer: Math.random() * 5
      });
    }
    showBanner(`${count} HOSTILE FIGHTERS INBOUND`);
  }

  function fireCannon() {
    const spec = AIRCRAFT_SPECS[player.type];
    if (!spec.hasGun || player.gunCooldown > 0) return;
    player.gunCooldown = 0.09;
    sfx.playGun();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const geo = new THREE.SphereGeometry(0.45, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffee55 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(player.pos).addScaledVector(forward, 10);
    scene.add(mesh);

    bullets.push({
      mesh,
      vel: forward.multiplyScalar(player.speed + 420),
      life: 2.2
    });
  }

  function fireMissile() {
    if (player.missiles <= 0) {
      showBanner('NO MISSILES REMAINING');
      return;
    }
    player.missiles--;
    sfx.playMissile();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 3.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5522 })
    );
    mesh.rotation.x = Math.PI / 2;
    const holder = new THREE.Group();
    holder.add(mesh);
    holder.position.copy(player.pos).addScaledVector(forward, 12);
    holder.quaternion.copy(player.quat);
    scene.add(holder);

    missiles.push({
      mesh: holder,
      vel: forward.multiplyScalar(player.speed + 260),
      target: lockedTarget,
      life: 6.5
    });
    showBanner(lockedTarget ? 'FOX-2 // HOMING MISSILE AWAY' : 'MISSILE LAUNCHED (UNGUIDED)');
  }

  function dropBomb() {
    if (player.bombs <= 0) {
      showBanner('BOMB BAY EMPTY');
      return;
    }
    player.bombs--;
    sfx.playMissile();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.85, 8, 8),
      new THREE.MeshPhongMaterial({ color: 0x222222 })
    );
    mesh.scale.set(0.8, 0.8, 2.2);
    mesh.position.copy(player.pos).add(new THREE.Vector3(0, -3, 0));
    scene.add(mesh);

    bombs.push({
      mesh,
      vel: forward.multiplyScalar(player.speed * 0.95),
      life: 14
    });
    showBanner('ORDNANCE RELEASED');
  }

  function createExplosion(pos, scale = 1) {
    sfx.playExplosion();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(6 * scale, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff7711, transparent: true, opacity: 0.95 })
    );
    mesh.position.copy(pos);
    scene.add(mesh);
    explosions.push({ mesh, age: 0, maxAge: 0.65, scale });
  }

  // ==========================================
  // 7. TARGET LOCK & BOMB IMPACT PREDICTION
  // ==========================================
  const lockBox = document.getElementById('lock-box');
  const bombReticle = document.getElementById('bomb-reticle');

  function updateTargeting() {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    let bestEnemy = null;
    let bestScore = 0.88;

    for (const enemy of enemies) {
      const toEnemy = enemy.pos.clone().sub(player.pos);
      const dist = toEnemy.length();
      if (dist > 3500) continue;
      const align = forward.dot(toEnemy.normalize());
      if (align > bestScore) {
        bestScore = align;
        bestEnemy = enemy;
      }
    }
    lockedTarget = bestEnemy;

    if (lockedTarget && AIRCRAFT_SPECS[player.type].missiles > 0) {
      const proj = lockedTarget.pos.clone().project(camera);
      if (proj.z < 1) {
        lockBox.style.display = 'block';
        lockBox.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        lockBox.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
      } else {
        lockBox.style.display = 'none';
      }
    } else {
      lockBox.style.display = 'none';
    }

    if (player.bombs > 0) {
      const groundY = Math.max(terrainHeightAt(player.pos.x, player.pos.z), BIOMES[currentBiomeKey].waterLevel);
      const h = Math.max(5, player.pos.y - groundY);
      const g = 38;
      const tFall = Math.sqrt((2 * h) / g);
      const impact = player.pos.clone().addScaledVector(forward, player.speed * 0.95 * tFall);
      impact.y = groundY;

      const proj = impact.project(camera);
      if (proj.z < 1) {
        bombReticle.style.display = 'block';
        bombReticle.style.left = `${(proj.x * 0.5 + 0.5) * window.innerWidth}px`;
        bombReticle.style.top = `${(-proj.y * 0.5 + 0.5) * window.innerHeight}px`;
      } else {
        bombReticle.style.display = 'none';
      }
    } else {
      bombReticle.style.display = 'none';
    }
  }

  // ==========================================
  // 8. RADAR & HUD RENDERING
  // ==========================================
  const radarCanvas = document.getElementById('radar-canvas');
  const rCtx = radarCanvas.getContext('2d');

  function drawRadar() {
    rCtx.clearRect(0, 0, 150, 150);
    rCtx.strokeStyle = 'rgba(57, 255, 136, 0.25)';
    rCtx.beginPath();
    rCtx.arc(75, 75, 35, 0, Math.PI * 2);
    rCtx.arc(75, 75, 68, 0, Math.PI * 2);
    rCtx.moveTo(75, 0);
    rCtx.lineTo(75, 150);
    rCtx.moveTo(0, 75);
    rCtx.lineTo(150, 75);
    rCtx.stroke();

    rCtx.fillStyle = '#39ff88';
    rCtx.beginPath();
    rCtx.moveTo(75, 69);
    rCtx.lineTo(70, 80);
    rCtx.lineTo(80, 80);
    rCtx.fill();

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const yaw = Math.atan2(forward.x, forward.z);

    for (const enemy of enemies) {
      const dx = enemy.pos.x - player.pos.x;
      const dz = enemy.pos.z - player.pos.z;
      const scale = 70 / 3500;
      const rx = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * scale;
      const rz = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * scale;
      if (Math.hypot(rx, rz) < 70) {
        rCtx.fillStyle = enemy === lockedTarget ? '#ffbe2e' : '#ff3b3b';
        rCtx.beginPath();
        rCtx.arc(75 - rx, 75 - rz, 3.5, 0, Math.PI * 2);
        rCtx.fill();
      }
    }
  }

  // ==========================================
  // 9. MAIN FLIGHT PHYSICS & SIMULATION LOOP
  // ==========================================
  const clock = new THREE.Clock();

  function updateSimulation(dt) {
    const spec = AIRCRAFT_SPECS[player.type];

    if (keys['ShiftLeft'] || keys['ShiftRight']) player.throttle = Math.min(1, player.throttle + dt * 0.45);
    if (keys['ControlLeft'] || keys['ControlRight']) player.throttle = Math.max(0.1, player.throttle - dt * 0.45);

    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(player.quat);
    const pitchFactor = -forward.y;
    const targetSpeed = spec.minSpeed + player.throttle * (spec.maxSpeed - spec.minSpeed);
    player.speed += ((targetSpeed - player.speed) * 0.8 + pitchFactor * 38) * dt;
    player.speed = Math.max(25, Math.min(spec.maxSpeed * 1.15, player.speed));

    let pitchInput = 0, rollInput = 0, yawInput = 0;
    if (keys['KeyW'] || keys['ArrowUp']) pitchInput = 1;
    if (keys['KeyS'] || keys['ArrowDown']) pitchInput = -1;
    if (keys['KeyA'] || keys['ArrowLeft']) rollInput = -1;
    if (keys['KeyD'] || keys['ArrowRight']) rollInput = 1;
    if (keys['KeyQ']) yawInput = 1;
    if (keys['KeyE']) yawInput = -1;

    const rotQuat = new THREE.Quaternion();
    const euler = new THREE.Euler(
      pitchInput * spec.turnRate * dt,
      yawInput * (spec.turnRate * 0.55) * dt,
      rollInput * spec.rollRate * dt,
      'YXZ'
    );
    rotQuat.setFromEuler(euler);
    player.quat.multiply(rotQuat).normalize();

    const isStalling = player.speed < spec.minSpeed * 0.92;
    const lift = Math.min(1, (player.speed / spec.minSpeed) * spec.liftFactor);
    const gravitySink = (1 - lift) * 28;

    player.pos.addScaledVector(forward, player.speed * dt);
    player.pos.y -= gravitySink * dt;

    const floorY = Math.max(terrainHeightAt(player.pos.x, player.pos.z), BIOMES[currentBiomeKey].waterLevel) + 4;
    if (player.pos.y < floorY) {
      player.pos.y = floorY;
      createExplosion(player.pos, 1.5);
      player.pos.y += 260;
      showBanner('TERRAIN IMPACT // AUTO-RECOVERY ENGAGED');
    }

    player.mesh.position.copy(player.pos);
    player.mesh.quaternion.copy(player.quat);

    const prop = player.mesh.getObjectByName('propeller');
    if (prop) prop.rotation.z += dt * 45;

    if (player.cockpitView) {
      const eyeOffset = new THREE.Vector3(0, 1.2, 2.8).applyQuaternion(player.quat);
      camera.position.copy(player.pos).add(eyeOffset);
      const lookTarget = player.pos.clone().addScaledVector(forward, 120);
      camera.up.set(0, 1, 0).applyQuaternion(player.quat);
      camera.lookAt(lookTarget);
    } else {
      const chaseOffset = new THREE.Vector3(0, 5.5, -24).applyQuaternion(player.quat);
      camera.position.lerp(player.pos.clone().add(chaseOffset), Math.min(1, dt * 10));
      camera.up.set(0, 1, 0).applyQuaternion(player.quat);
      camera.lookAt(player.pos.clone().addScaledVector(forward, 30));
    }

    if (player.gunCooldown > 0) player.gunCooldown -= dt;
    if (keys['Space']) fireCannon();

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (b.mesh.position.distanceTo(enemies[j].pos) < 16) {
          enemies[j].hp--;
          hit = true;
          if (enemies[j].hp <= 0) {
            createExplosion(enemies[j].pos, 1.8);
            scene.remove(enemies[j].mesh);
            enemies.splice(j, 1);
            player.score += 250;
            showBanner('HOSTILE DESTROYED +250');
          }
          break;
        }
      }
      if (hit || b.life <= 0) {
        scene.remove(b.mesh);
        bullets.splice(i, 1);
      }
    }

    // Update Homing Missiles
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.life -= dt;
      if (m.target && enemies.includes(m.target)) {
        const desired = m.target.pos.clone().sub(m.mesh.position).normalize().multiplyScalar(m.vel.length());
        m.vel.lerp(desired, Math.min(1, dt * 4.5));
      }
      m.mesh.position.addScaledVector(m.vel, dt);
      m.mesh.lookAt(m.mesh.position.clone().add(m.vel));

      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        if (m.mesh.position.distanceTo(enemies[j].pos) < 22) {
          createExplosion(enemies[j].pos, 2.2);
          scene.remove(enemies[j].mesh);
          enemies.splice(j, 1);
          player.score += 500;
          showBanner('SPLASH ONE // MISSILE HIT +500');
          hit = true;
          break;
        }
      }
      if (hit || m.life <= 0) {
        scene.remove(m.mesh);
        missiles.splice(i, 1);
      }
    }

    // Update Bombs
    for (let i = bombs.length - 1; i >= 0; i--) {
      const b = bombs[i];
      b.life -= dt;
      b.vel.y -= 38 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      const groundY = Math.max(terrainHeightAt(b.mesh.position.x, b.mesh.position.z), BIOMES[currentBiomeKey].waterLevel);
      if (b.mesh.position.y <= groundY || b.life <= 0) {
        createExplosion(b.mesh.position, 3.2);
        for (let k = propsGroup.children.length - 1; k >= 0; k--) {
          const obj = propsGroup.children[k];
          if (obj.position.distanceTo(b.mesh.position) < 95) {
            propsGroup.remove(obj);
            player.score += 400;
            showBanner('GROUND TARGET OBLITERATED +400');
          }
        }
        scene.remove(b.mesh);
        bombs.splice(i, 1);
      }
    }

    // Update Enemy Fighters
    for (const enemy of enemies) {
      enemy.aiTimer += dt;
      const toPlayer = player.pos.clone().sub(enemy.pos);
      const dist = toPlayer.length();
      const desiredDir = dist > 500
        ? toPlayer.normalize()
        : new THREE.Vector3(Math.sin(enemy.aiTimer * 0.7), 0.05, Math.cos(enemy.aiTimer * 0.7)).normalize();

      const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), desiredDir);
      enemy.quat.slerp(targetQuat, dt * 1.1);
      const eFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(enemy.quat);
      enemy.pos.addScaledVector(eFwd, enemy.speed * dt);
      enemy.pos.y = Math.max(enemy.pos.y, terrainHeightAt(enemy.pos.x, enemy.pos.z) + 120);
      enemy.mesh.quaternion.copy(enemy.quat);
    }

    // Update Explosions
    for (let i = explosions.length - 1; i >= 0; i--) {
      const ex = explosions[i];
      ex.age += dt;
      const s = 1 + (ex.age / ex.maxAge) * 4;
      ex.mesh.scale.set(s, s, s);
      ex.mesh.material.opacity = 1 - ex.age / ex.maxAge;
      if (ex.age >= ex.maxAge) {
        scene.remove(ex.mesh);
        explosions.splice(i, 1);
      }
    }

    // Update Telemetry & Audio
    sfx.updateEngine(player.throttle, player.speed / spec.maxSpeed);
    const heading = (Math.round((Math.atan2(forward.x, forward.z) * 180) / Math.PI) + 360) % 360;
    document.getElementById('hud-speed').textContent = `${Math.round(player.speed * 3.1)} KTS`;
    document.getElementById('hud-alt').textContent = `${Math.round(player.pos.y * 12)} FT`;
    document.getElementById('hud-thr').textContent = `${Math.round(player.throttle * 100)}%`;
    document.getElementById('hud-hdg').textContent = `${String(heading).padStart(3, '0')}°`;
    document.getElementById('hud-stall').textContent = isStalling ? 'STALL WARN' : 'NOMINAL';
    document.getElementById('hud-stall').style.color = isStalling ? '#ff3b3b' : '#ffffff';
    document.getElementById('hud-gun').textContent = spec.hasGun ? 'READY' : 'N/A';
    document.getElementById('hud-msl').textContent = player.missiles;
    document.getElementById('hud-bomb').textContent = player.bombs;
    document.getElementById('hud-enemies').textContent = enemies.length;
    document.getElementById('hud-score').textContent = player.score;

    updateTargeting();
    drawRadar();
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    updateSimulation(dt);
    renderer.render(scene, camera);
  }

  // ==========================================
  // 10. UI EVENT BINDINGS & BOOTSTRAP
  // ==========================================
  document.getElementById('plane-select').addEventListener('change', e => setPlayerAircraft(e.target.value));
  document.getElementById('biome-select').addEventListener('change', e => buildBiome(e.target.value));
  document.getElementById('time-select').addEventListener('change', e => applyTimeOfDay(e.target.value));
  document.getElementById('cam-btn').addEventListener('click', toggleCamera);
  document.getElementById('respawn-btn').addEventListener('click', () => spawnSquadron(4));

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  document.getElementById('start-btn').addEventListener('click', () => {
    sfx.init();
    document.getElementById('start-overlay').style.display = 'none';
    buildBiome('alpine');
    applyTimeOfDay('day');
    setPlayerAircraft('f22');
    spawnSquadron(4);
    clock.start();
    animate();
  });
})();
