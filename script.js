/* 琥珀迴廊 — 直接由 index.html 載入，依賴同層 vendor/three.js */
(function () {
  const COLS = 11;
  const ROWS = 11;
  const CELL = 4;
  const WALL_T = 0.36;
  const WALL_H = 2.72;
  const CAP_H = 0.16;
  const PLAYER_R = 0.32;
  const EYE = 1.58;
  const GEM_COUNT = 8;
  const WALK = 4.55;
  const SPRINT = 7.15;
  const BEST_KEY = "amber-corridor-best-ms-v1";
  const LOOK_SENS = 0.00215;
  const PLASTER = ["#f7f1e6", "#f3eadc", "#efe4d2", "#f6eee3"];
  const FLOOR = ["#e7d6bc", "#dcc9ab"];
  const GROUT = "#cbb892";
  const CAP = "#c4553a";
  const HAZE = "#f3e7d6";
  const INK = "#1c1612";
  const GOLD = "#e08a1e";
  const PAPER = "#f6f0e6";

  const $ = (id) => document.getElementById(id);
  const canvas = $("view");
  const map = $("map");
  const timeEl = $("time");
  const gemEl = $("gems");
  const flashEl = $("flash");
  const startBtn = $("start");
  const bootError = $("boot-error");

  function fail(message) {
    bootError.hidden = false;
    bootError.textContent = message;
    startBtn.disabled = true;
  }

  if (!canvas || !map || typeof THREE === "undefined") {
    fail("Three.js 沒有載入，請確認 vendor/three.js 跟這頁在一起。");
    return;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function neighbors(maze, c, r) {
    const out = [];
    if (r > 0 && !maze.hWall[r][c]) out.push({ c, r: r - 1 });
    if (r < maze.rows - 1 && !maze.hWall[r + 1][c]) out.push({ c, r: r + 1 });
    if (c > 0 && !maze.vWall[r][c]) out.push({ c: c - 1, r });
    if (c < maze.cols - 1 && !maze.vWall[r][c + 1]) out.push({ c: c + 1, r });
    return out;
  }

  function farthest(maze, origin) {
    const key = (c, r) => r * maze.cols + c;
    const dist = new Map();
    const queue = [origin];
    dist.set(key(origin.c, origin.r), 0);
    let best = origin;
    let bestD = 0;
    while (queue.length) {
      const cur = queue.shift();
      const d = dist.get(key(cur.c, cur.r)) ?? 0;
      if (d > bestD) {
        bestD = d;
        best = cur;
      }
      for (const next of neighbors(maze, cur.c, cur.r)) {
        const k = key(next.c, next.r);
        if (dist.has(k)) continue;
        dist.set(k, d + 1);
        queue.push(next);
      }
    }
    return best;
  }

  function shuffle(items, rand) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  function generateMaze(seed) {
    const rand = mulberry32(seed);
    const hWall = Array.from({ length: ROWS + 1 }, () => Array(COLS).fill(true));
    const vWall = Array.from({ length: ROWS }, () => Array(COLS + 1).fill(true));
    const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
    const stack = [{ c: 0, r: 0 }];
    seen[0][0] = true;
    while (stack.length) {
      const cur = stack[stack.length - 1];
      const opts = [];
      if (cur.r > 0 && !seen[cur.r - 1][cur.c]) opts.push({ dc: 0, dr: -1 });
      if (cur.c < COLS - 1 && !seen[cur.r][cur.c + 1]) opts.push({ dc: 1, dr: 0 });
      if (cur.r < ROWS - 1 && !seen[cur.r + 1][cur.c]) opts.push({ dc: 0, dr: 1 });
      if (cur.c > 0 && !seen[cur.r][cur.c - 1]) opts.push({ dc: -1, dr: 0 });
      if (!opts.length) {
        stack.pop();
        continue;
      }
      const step = opts[Math.floor(rand() * opts.length)];
      if (step.dr === -1) hWall[cur.r][cur.c] = false;
      else if (step.dr === 1) hWall[cur.r + 1][cur.c] = false;
      else if (step.dc === 1) vWall[cur.r][cur.c + 1] = false;
      else vWall[cur.r][cur.c] = false;
      const nc = cur.c + step.dc;
      const nr = cur.r + step.dr;
      seen[nr][nc] = true;
      stack.push({ c: nc, r: nr });
    }
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (c < COLS - 1 && vWall[r][c + 1] && rand() < 0.1) vWall[r][c + 1] = false;
        if (r < ROWS - 1 && hWall[r + 1][c] && rand() < 0.1) hWall[r + 1][c] = false;
      }
    }
    const maze = { cols: COLS, rows: ROWS, hWall, vWall, start: { c: 0, r: 0 } };
    maze.exit = farthest(maze, maze.start);
    const dead = [];
    const other = [];
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if ((c === maze.start.c && r === maze.start.r) || (c === maze.exit.c && r === maze.exit.r)) continue;
        const cell = { c, r };
        if (neighbors(maze, c, r).length <= 1) dead.push(cell);
        else other.push(cell);
      }
    }
    maze.gems = shuffle(dead, rand).concat(shuffle(other, rand)).slice(0, GEM_COUNT);
    return maze;
  }

  function cellCenter(c, r) {
    return { x: (c + 0.5) * CELL, z: (r + 0.5) * CELL };
  }

  function openYaw(maze, c, r) {
    if (r < maze.rows - 1 && !maze.hWall[r + 1][c]) return Math.PI;
    if (c < maze.cols - 1 && !maze.vWall[r][c + 1]) return -Math.PI / 2;
    if (r > 0 && !maze.hWall[r][c]) return 0;
    if (c > 0 && !maze.vWall[r][c]) return Math.PI / 2;
    return Math.PI;
  }

  function revealAround(maze, explored, c, r) {
    const mark = (cc, rr) => {
      if (cc >= 0 && rr >= 0 && cc < maze.cols && rr < maze.rows) explored[rr][cc] = true;
    };
    if (c < 0 || r < 0 || c >= maze.cols || r >= maze.rows) return;
    mark(c, r);
    if (!maze.hWall[r][c]) mark(c, r - 1);
    if (!maze.hWall[r + 1][c]) mark(c, r + 1);
    if (!maze.vWall[r][c]) mark(c - 1, r);
    if (!maze.vWall[r][c + 1]) mark(c + 1, r);
  }

  function wallSegments(maze) {
    const body = [];
    const cap = [];
    const bodyH = WALL_H - CAP_H;
    const push = (x, z, sx, sz) => {
      body.push({ x, y: bodyH / 2, z, sx, sy: bodyH, sz });
      cap.push({ x, y: WALL_H - CAP_H / 2, z, sx, sy: CAP_H, sz });
    };
    for (let r = 0; r <= maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        if (!maze.hWall[r][c]) continue;
        push((c + 0.5) * CELL, r * CELL, CELL - WALL_T, WALL_T);
      }
    }
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c <= maze.cols; c++) {
        if (!maze.vWall[r][c]) continue;
        push(c * CELL, (r + 0.5) * CELL, WALL_T, CELL - WALL_T);
      }
    }
    for (let r = 0; r <= maze.rows; r++) {
      for (let c = 0; c <= maze.cols; c++) {
        const east = c < maze.cols && maze.hWall[r][c];
        const west = c > 0 && maze.hWall[r][c - 1];
        const south = r < maze.rows && maze.vWall[r][c];
        const north = r > 0 && maze.vWall[r - 1][c];
        if (east || west || south || north) push(c * CELL, r * CELL, WALL_T, WALL_T);
      }
    }
    return { body, cap };
  }

  function segmentBoxes(segs) {
    return segs.map((seg) => ({
      minX: seg.x - seg.sx / 2,
      maxX: seg.x + seg.sx / 2,
      minZ: seg.z - seg.sz / 2,
      maxZ: seg.z + seg.sz / 2,
    }));
  }

  function heading(yaw) {
    return {
      forward: { x: -Math.sin(yaw), z: -Math.cos(yaw) },
      right: { x: Math.cos(yaw), z: -Math.sin(yaw) },
    };
  }

  const FORWARD = ["KeyW", "ArrowUp"];
  const BACK = ["KeyS", "ArrowDown"];
  const LEFT = ["KeyA", "ArrowLeft"];
  const RIGHT = ["KeyD", "ArrowRight"];

  function heldCode(keys, codes) {
    for (const code of codes) if (keys.has(code)) return true;
    return false;
  }

  function wishVector(yaw, keys, joyX, joyY) {
    const { forward, right } = heading(yaw);
    let x = right.x * joyX + forward.x * joyY;
    let z = right.z * joyX + forward.z * joyY;
    if (heldCode(keys, FORWARD)) {
      x += forward.x;
      z += forward.z;
    }
    if (heldCode(keys, BACK)) {
      x -= forward.x;
      z -= forward.z;
    }
    if (heldCode(keys, RIGHT)) {
      x += right.x;
      z += right.z;
    }
    if (heldCode(keys, LEFT)) {
      x -= right.x;
      z -= right.z;
    }
    const mag = Math.hypot(x, z);
    if (mag < 1e-6) return { x: 0, z: 0 };
    return { x: x / mag, z: z / mag };
  }

  function circleHits(x, z, radius, box) {
    const cx = Math.max(box.minX, Math.min(x, box.maxX));
    const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
    const dx = x - cx;
    const dz = z - cz;
    const skin = Math.max(0, radius - 0.001);
    return dx * dx + dz * dz < skin * skin;
  }

  function slideOnce(x, z, dx, dz, radius, boxes) {
    let hitX = false;
    let hitZ = false;
    if (dx !== 0) {
      if (!boxes.some((box) => circleHits(x + dx, z, radius, box))) x += dx;
      else {
        hitX = true;
        let lo = 0;
        let hi = dx;
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (boxes.some((box) => circleHits(x + mid, z, radius, box))) hi = mid;
          else lo = mid;
        }
        x += lo;
      }
    }
    if (dz !== 0) {
      if (!boxes.some((box) => circleHits(x, z + dz, radius, box))) z += dz;
      else {
        hitZ = true;
        let lo = 0;
        let hi = dz;
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (boxes.some((box) => circleHits(x, z + mid, radius, box))) hi = mid;
          else lo = mid;
        }
        z += lo;
      }
    }
    return { x, z, hitX, hitZ };
  }

  function moveWithSlide(x, z, dx, dz, radius, boxes) {
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.12));
    const sx = dx / steps;
    const sz = dz / steps;
    let hitX = false;
    let hitZ = false;
    for (let i = 0; i < steps; i++) {
      const part = slideOnce(x, z, sx, sz, radius, boxes);
      x = part.x;
      z = part.z;
      hitX = hitX || part.hitX;
      hitZ = hitZ || part.hitZ;
    }
    return { x, z, hitX, hitZ };
  }

  function depenetrate(x, z, radius, boxes) {
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const box of boxes) {
        const cx = Math.max(box.minX, Math.min(x, box.maxX));
        const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
        let dx = x - cx;
        let dz = z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        moved = true;
        if (d2 < 1e-10) {
          const left = x - box.minX;
          const right = box.maxX - x;
          const near = z - box.minZ;
          const far = box.maxZ - z;
          const min = Math.min(left, right, near, far);
          if (min === left) x = box.minX - radius;
          else if (min === right) x = box.maxX + radius;
          else if (min === near) z = box.minZ - radius;
          else z = box.maxZ + radius;
        } else {
          const dist = Math.sqrt(d2);
          const push = radius - dist + 1e-4;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        }
      }
      if (!moved) break;
    }
    return { x, z };
  }

  function formatTime(ms) {
    const total = Math.max(0, ms) / 1000;
    const minutes = Math.floor(total / 60);
    const seconds = total - minutes * 60;
    const whole = Math.floor(seconds);
    const tenth = Math.min(9, Math.floor((seconds - whole) * 10));
    return minutes + ":" + String(whole).padStart(2, "0") + "." + tenth;
  }

  function readBest() {
    try {
      const value = Number(localStorage.getItem(BEST_KEY));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  }

  function writeBest(ms) {
    try {
      localStorage.setItem(BEST_KEY, String(Math.round(ms)));
    } catch {
      /* private mode */
    }
  }

  const sfx = {
    ctx: null,
    unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state === "suspended") void this.ctx.resume();
    },
    tone(freq, dur, type, gain, delay) {
      if (!this.ctx) return;
      const start = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const amp = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(amp);
      amp.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    },
    pickup() {
      this.unlock();
      this.tone(640, 0.1, "triangle", 0.05);
      this.tone(920, 0.14, "sine", 0.035, 0.06);
    },
    win() {
      this.unlock();
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
        this.tone(freq, 0.28, "triangle", 0.045, index * 0.08);
      });
    },
    bump() {
      this.unlock();
      this.tone(78, 0.07, "sine", 0.04);
    },
  };

  function hash01(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function paintInstances(mesh, segs, colors) {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    segs.forEach((seg, index) => {
      dummy.position.set(seg.x, seg.y, seg.z);
      dummy.scale.set(seg.sx, seg.sy, seg.sz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      color.set(colors[index % colors.length] || colors[0]);
      if (colors.length > 1) color.multiplyScalar(0.96 + hash01(index * 13 + seg.x * 3 + seg.z) * 0.08);
      mesh.setColorAt(index, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }

  function buildWorld(seed) {
    const maze = generateMaze(seed);
    const group = new THREE.Group();
    const segs = wallSegments(maze);
    const boxes = segmentBoxes(segs.body);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const plaster = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    const clay = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    const walls = new THREE.InstancedMesh(unit, plaster, segs.body.length);
    const caps = new THREE.InstancedMesh(unit.clone(), clay, segs.cap.length);
    paintInstances(walls, segs.body, PLASTER);
    paintInstances(caps, segs.cap, [CAP]);
    group.add(walls, caps);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(maze.cols * CELL + 6, maze.rows * CELL + 6),
      new THREE.MeshLambertMaterial({ color: GROUT }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((maze.cols * CELL) / 2, 0, (maze.rows * CELL) / 2);
    ground.receiveShadow = true;
    group.add(ground);

    const tileGeo = new THREE.BoxGeometry(CELL - 0.52, 0.08, CELL - 0.52);
    const tileMat = new THREE.MeshLambertMaterial({ color: "#ffffff" });
    const tiles = new THREE.InstancedMesh(tileGeo, tileMat, maze.cols * maze.rows);
    const dummy = new THREE.Object3D();
    const tileColor = new THREE.Color();
    let tileIndex = 0;
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        const center = cellCenter(c, r);
        dummy.position.set(center.x, 0.04, center.z);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        tiles.setMatrixAt(tileIndex, dummy.matrix);
        tileColor.set(FLOOR[(c + r) % FLOOR.length]);
        tiles.setColorAt(tileIndex, tileColor);
        tileIndex += 1;
      }
    }
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    tiles.receiveShadow = true;
    group.add(tiles);

    const gemGeo = new THREE.OctahedronGeometry(0.28, 0);
    const gemMat = new THREE.MeshLambertMaterial({
      color: "#ffd78a",
      emissive: GOLD,
      emissiveIntensity: 0.65,
    });
    const gems = maze.gems.map((cell, index) => {
      const center = cellCenter(cell.c, cell.r);
      const mesh = new THREE.Mesh(gemGeo, gemMat);
      mesh.position.set(center.x, 0.86, center.z);
      mesh.castShadow = true;
      group.add(mesh);
      return { mesh, x: center.x, z: center.z, c: cell.c, r: cell.r, taken: false, spin: index * 0.7 };
    });

    const exitCenter = cellCenter(maze.exit.c, maze.exit.r);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.34, 2.15, 6),
      new THREE.MeshLambertMaterial({ color: PAPER, emissive: CAP, emissiveIntensity: 0.45 }),
    );
    beacon.position.set(exitCenter.x, 1.12, exitCenter.z);
    beacon.castShadow = true;
    const crown = new THREE.Mesh(gemGeo, gemMat);
    crown.position.set(exitCenter.x, 2.42, exitCenter.z);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 0.05, 8),
      new THREE.MeshLambertMaterial({ color: "#f3ddb0", emissive: GOLD, emissiveIntensity: 0.55 }),
    );
    pad.position.set(exitCenter.x, 0.1, exitCenter.z);
    pad.receiveShadow = true;
    const light = new THREE.PointLight(GOLD, 1.6, 9, 2);
    light.position.set(exitCenter.x, 1.7, exitCenter.z);
    group.add(beacon, crown, pad, light);
    boxes.push({
      minX: exitCenter.x - 0.34,
      maxX: exitCenter.x + 0.34,
      minZ: exitCenter.z - 0.34,
      maxZ: exitCenter.z + 0.34,
    });

    const explored = Array.from({ length: maze.rows }, () => Array(maze.cols).fill(false));
    revealAround(maze, explored, maze.start.c, maze.start.r);

    return {
      maze,
      group,
      boxes,
      gems,
      explored,
      exit: { x: exitCenter.x, z: exitCenter.z, gem: crown, light },
      dispose() {
        group.removeFromParent();
        const geos = new Set();
        const mats = new Set();
        group.traverse((obj) => {
          if (obj.geometry) geos.add(obj.geometry);
          const material = obj.material;
          if (Array.isArray(material)) material.forEach((entry) => mats.add(entry));
          else if (material) mats.add(material);
        });
        geos.forEach((geo) => geo.dispose());
        mats.forEach((material) => material.dispose());
      },
    };
  }

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const touchPrimary = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  if (touchPrimary) document.body.classList.add("touch");

  const input = { joyX: 0, joyY: 0, sprint: false };
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.setClearColor(HAZE, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(HAZE);
  scene.fog = new THREE.Fog(HAZE, 10, 36);
  const camera = new THREE.PerspectiveCamera(74, 1, 0.08, 80);
  camera.rotation.order = "YXZ";
  scene.add(new THREE.HemisphereLight("#fff6ea", "#cbb892", 0.72));
  scene.add(new THREE.AmbientLight("#fff8ef", 0.28));
  const sun = new THREE.DirectionalLight("#ffe4bf", 1.15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.035;
  const span = Math.max(CELL * 11, 40);
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  scene.add(sun, sun.target);

  let world = buildWorld((Math.random() * 1e9) | 0);
  scene.add(world.group);
  const startPos = cellCenter(world.maze.start.c, world.maze.start.r);
  let px = startPos.x;
  let pz = startPos.z;
  let vx = 0;
  let vz = 0;
  let yaw = openYaw(world.maze, world.maze.start.c, world.maze.start.r);
  let pitch = 0;
  let menuYaw = yaw;
  let phase = "menu";
  let time = 0;
  let shake = 0;
  let bob = 0;
  let bumpCd = 0;
  let tickAcc = 0;
  let qa = false;
  let wasLocked = false;
  let dragging = false;
  let best = readBest();
  const held = new Set();

  function placeSun() {
    const cx = (world.maze.cols * CELL) / 2;
    const cz = (world.maze.rows * CELL) / 2;
    sun.position.set(cx - 10, 22, cz - 6);
    sun.target.position.set(cx, 0, cz);
    sun.target.updateMatrixWorld();
  }
  placeSun();

  function takenCount() {
    return world.gems.reduce((sum, gem) => sum + (gem.taken ? 1 : 0), 0);
  }

  function publishTick(force) {
    if (!force && tickAcc < 0.1) return;
    tickAcc = 0;
    timeEl.textContent = formatTime(time * 1000);
    gemEl.textContent = takenCount() + "/" + world.gems.length;
  }

  function show(id, on) {
    $(id).hidden = !on;
  }

  function setPhase(next) {
    phase = next;
    document.body.classList.remove("phase-menu", "phase-play", "phase-pause", "phase-win");
    document.body.classList.add("phase-" + next);
    show("menu", next === "menu");
    show("pause", next === "pause");
    show("win", next === "win");
    if (next !== "play") {
      input.sprint = false;
      input.joyX = 0;
      input.joyY = 0;
      $("sprint").setAttribute("aria-pressed", "false");
      $("joy-knob").style.transform = "translate(-50%, -50%)";
    }
    publishTick(true);
  }

  const menuBest = $("menu-best");
  if (best != null) {
    menuBest.hidden = false;
    menuBest.textContent = "最佳紀錄 " + formatTime(best);
  }
  setPhase("menu");

  function resize() {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    if (width < 2 || height < 2) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setSize(width, height, false);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const mapW = map.clientWidth || 128;
    const mapH = map.clientHeight || 128;
    map.width = Math.max(1, Math.round(mapW * dpr));
    map.height = Math.max(1, Math.round(mapH * dpr));
  }
  resize();
  const observer = new ResizeObserver(() => resize());
  observer.observe(canvas);
  observer.observe(map);

  function tryLock() {
    if (touchPrimary || qa || !canvas.requestPointerLock) return;
    const request = canvas.requestPointerLock.bind(canvas);
    try {
      const pending = request({ unadjustedMovement: true });
      if (pending && typeof pending.catch === "function") {
        pending.catch(() => {
          try {
            canvas.requestPointerLock();
          } catch {
            /* iframe may refuse */
          }
        });
      }
    } catch {
      try {
        canvas.requestPointerLock();
      } catch {
        /* drag-look still works */
      }
    }
  }

  function resetPlayer() {
    const origin = cellCenter(world.maze.start.c, world.maze.start.r);
    px = origin.x;
    pz = origin.z;
    vx = 0;
    vz = 0;
    yaw = openYaw(world.maze, world.maze.start.c, world.maze.start.r);
    pitch = 0;
    time = 0;
    shake = 0;
    bob = 0;
  }

  function rebuild() {
    world.dispose();
    world = buildWorld((Math.random() * 1e9) | 0);
    scene.add(world.group);
    placeSun();
    resetPlayer();
  }

  function start() {
    sfx.unlock();
    resetPlayer();
    setPhase("play");
    tryLock();
  }

  function restart() {
    sfx.unlock();
    rebuild();
    setPhase("play");
    tryLock();
  }

  function pause() {
    if (phase !== "play") return;
    setPhase("pause");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  function resume() {
    if (phase !== "pause") return;
    setPhase("play");
    tryLock();
  }

  function finish(ms) {
    const previous = best;
    const isNewBest = previous == null || ms < previous;
    if (isNewBest) {
      best = ms;
      writeBest(ms);
      menuBest.hidden = false;
      menuBest.textContent = "最佳紀錄 " + formatTime(ms);
    }
    $("win-time").textContent = formatTime(ms);
    $("win-gems").textContent = takenCount() + "/" + world.gems.length;
    $("win-best").textContent = formatTime(best ?? ms);
    $("win-new").hidden = !isNewBest;
    sfx.win();
    setPhase("win");
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }

  window.addEventListener("keydown", (event) => {
    if (qa && event.isTrusted === false) return;
    held.add(event.code);
    if (
      phase === "play" &&
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD", "Space"].includes(event.code)
    ) {
      event.preventDefault();
    }
    if (event.code === "Escape") pause();
  });
  window.addEventListener("keyup", (event) => held.delete(event.code));
  const clearHeld = () => {
    if (!qa) held.clear();
  };
  window.addEventListener("blur", clearHeld);
  document.addEventListener("visibilitychange", clearHeld);
  document.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement !== canvas || phase !== "play") return;
    yaw -= event.movementX * LOOK_SENS;
    pitch -= event.movementY * LOOK_SENS;
    const limit = Math.PI / 2 - 0.08;
    pitch = Math.max(-limit, Math.min(limit, pitch));
  });
  document.addEventListener("pointerlockchange", () => {
    const locked = document.pointerLockElement === canvas;
    if (!locked && wasLocked && phase === "play" && !qa && !touchPrimary) pause();
    wasLocked = locked;
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (phase !== "play" || event.button !== 0) return;
    dragging = true;
    if (!touchPrimary && document.pointerLockElement !== canvas) tryLock();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging || phase !== "play") return;
    if (document.pointerLockElement === canvas) return;
    if (event.pointerType !== "touch" && event.buttons === 0) return;
    const sens = event.pointerType === "touch" ? 0.0042 : LOOK_SENS;
    yaw -= event.movementX * sens;
    pitch -= event.movementY * sens;
    const limit = Math.PI / 2 - 0.08;
    pitch = Math.max(-limit, Math.min(limit, pitch));
  });
  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  startBtn.addEventListener("click", start);
  $("pause-btn").addEventListener("click", pause);
  $("resume").addEventListener("click", resume);
  $("swap").addEventListener("click", restart);
  $("again").addEventListener("click", restart);

  const joy = $("joy");
  const knob = $("joy-knob");
  let joyId = null;
  function joyUpdate(event) {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const max = rect.width / 2;
    const mag = Math.hypot(dx, dy);
    if (mag > max && mag > 0) {
      dx = (dx / mag) * max;
      dy = (dy / mag) * max;
    }
    knob.style.transform = "translate(calc(-50% + " + dx + "px), calc(-50% + " + dy + "px))";
    input.joyX = max > 0 ? dx / max : 0;
    input.joyY = max > 0 ? -dy / max : 0;
  }
  joy.addEventListener("pointerdown", (event) => {
    joyId = event.pointerId;
    joy.setPointerCapture(event.pointerId);
    joyUpdate(event);
  });
  joy.addEventListener("pointermove", (event) => {
    if (joyId === event.pointerId) joyUpdate(event);
  });
  const joyEnd = (event) => {
    if (joyId !== event.pointerId) return;
    joyId = null;
    knob.style.transform = "translate(-50%, -50%)";
    input.joyX = 0;
    input.joyY = 0;
  };
  joy.addEventListener("pointerup", joyEnd);
  joy.addEventListener("pointercancel", joyEnd);
  $("sprint").addEventListener("click", () => {
    input.sprint = !input.sprint;
    $("sprint").setAttribute("aria-pressed", input.sprint ? "true" : "false");
  });

  const mapCtx = map.getContext("2d");
  function drawMap() {
    if (!mapCtx) return;
    const dpr = map.width / Math.max(1, map.clientWidth || 1);
    const cssW = map.width / dpr;
    const cssH = map.height / dpr;
    if (cssW < 8 || cssH < 8) return;
    mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mapCtx.clearRect(0, 0, cssW, cssH);
    mapCtx.fillStyle = INK;
    mapCtx.fillRect(0, 0, cssW, cssH);
    const padX = 10;
    const padTop = 18;
    const padBottom = 10;
    const cellW = (cssW - padX * 2) / world.maze.cols;
    const cellH = (cssH - padTop - padBottom) / world.maze.rows;
    mapCtx.font = "600 11px sans-serif";
    mapCtx.fillStyle = "#e7d7c2";
    mapCtx.textAlign = "center";
    mapCtx.textBaseline = "top";
    mapCtx.fillText("北", cssW / 2, 3);
    for (let r = 0; r < world.maze.rows; r++) {
      for (let c = 0; c < world.maze.cols; c++) {
        if (!world.explored[r][c]) continue;
        const x = padX + c * cellW;
        const y = padTop + r * cellH;
        const exitCell = world.maze.exit.c === c && world.maze.exit.r === r;
        mapCtx.fillStyle = exitCell ? "#e7c27a" : "#e6d5bb";
        mapCtx.fillRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);
        mapCtx.strokeStyle = "#3c322a";
        mapCtx.lineWidth = 1.5;
        mapCtx.beginPath();
        if (world.maze.hWall[r][c]) {
          mapCtx.moveTo(x, y);
          mapCtx.lineTo(x + cellW, y);
        }
        if (world.maze.hWall[r + 1][c]) {
          mapCtx.moveTo(x, y + cellH);
          mapCtx.lineTo(x + cellW, y + cellH);
        }
        if (world.maze.vWall[r][c]) {
          mapCtx.moveTo(x, y);
          mapCtx.lineTo(x, y + cellH);
        }
        if (world.maze.vWall[r][c + 1]) {
          mapCtx.moveTo(x + cellW, y);
          mapCtx.lineTo(x + cellW, y + cellH);
        }
        mapCtx.stroke();
      }
    }
    for (const gem of world.gems) {
      if (gem.taken || !world.explored[gem.r][gem.c]) continue;
      mapCtx.fillStyle = GOLD;
      mapCtx.beginPath();
      mapCtx.arc(padX + (gem.c + 0.5) * cellW, padTop + (gem.r + 0.5) * cellH, Math.max(2, cellW * 0.12), 0, Math.PI * 2);
      mapCtx.fill();
    }
    const { forward } = heading(yaw);
    const mx = padX + (px / CELL) * cellW;
    const my = padTop + (pz / CELL) * cellH;
    mapCtx.save();
    mapCtx.translate(mx, my);
    mapCtx.rotate(Math.atan2(forward.x, -forward.z));
    mapCtx.fillStyle = GOLD;
    mapCtx.beginPath();
    mapCtx.moveTo(0, -6);
    mapCtx.lineTo(4.2, 5);
    mapCtx.lineTo(-4.2, 5);
    mapCtx.closePath();
    mapCtx.fill();
    mapCtx.restore();
  }

  function flashPickup() {
    if (reduced || !flashEl.animate) return;
    flashEl.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 280, easing: "ease-out" });
  }

  let last = -1;
  function frame(stamp) {
    if (last < 0) last = stamp;
    const dt = Math.min(0.05, Math.max(0, (stamp - last) / 1000));
    last = stamp;
    tickAcc += dt;
    if (bumpCd > 0) bumpCd -= dt;
    const now = stamp * 0.001;
    for (const gem of world.gems) {
      if (!gem.taken) {
        gem.mesh.rotation.y += dt * (reduced ? 0 : 1.3);
        gem.mesh.position.y = 0.82 + Math.sin(now * 2.1 + gem.spin) * (reduced ? 0 : 0.07);
      }
    }
    world.exit.gem.rotation.y += dt * (reduced ? 0.2 : 1.1);
    world.exit.gem.position.y = 2.38 + Math.sin(now * 2.4) * (reduced ? 0 : 0.06);
    world.exit.light.intensity = 1.35 + Math.sin(now * 3) * 0.35;

    if (phase === "menu") {
      if (!reduced) menuYaw += dt * 0.16;
      camera.position.set(px, EYE, pz);
      camera.rotation.y = menuYaw;
      camera.rotation.x = -0.08;
    } else if (phase === "play") {
      const wish = wishVector(yaw, held, input.joyX, input.joyY);
      const maxSpeed = input.sprint || held.has("ShiftLeft") || held.has("ShiftRight") ? SPRINT : WALK;
      const rate = 1 - Math.exp(-14 * dt);
      if (wish.x !== 0 || wish.z !== 0) {
        vx += (wish.x * maxSpeed - vx) * rate;
        vz += (wish.z * maxSpeed - vz) * rate;
      } else {
        const damp = Math.exp(-18 * dt);
        vx *= damp;
        vz *= damp;
        if (Math.hypot(vx, vz) < 0.04) {
          vx = 0;
          vz = 0;
        }
      }
      const freed = depenetrate(px, pz, PLAYER_R, world.boxes);
      px = freed.x;
      pz = freed.z;
      const moved = moveWithSlide(px, pz, vx * dt, vz * dt, PLAYER_R, world.boxes);
      const impactX = moved.hitX && Math.abs(vx) > 2.35;
      const impactZ = moved.hitZ && Math.abs(vz) > 2.35;
      px = moved.x;
      pz = moved.z;
      if (moved.hitX) vx = 0;
      if (moved.hitZ) vz = 0;
      if ((impactX || impactZ) && bumpCd <= 0) {
        shake = Math.min(0.04, shake + 0.018);
        bumpCd = 0.24;
        sfx.bump();
      }
      const speed = Math.hypot(vx, vz);
      if (!reduced && speed > 0.35) bob += dt * speed * 1.85;
      time += dt;
      revealAround(world.maze, world.explored, Math.floor(px / CELL), Math.floor(pz / CELL));
      for (const gem of world.gems) {
        if (gem.taken) continue;
        const dx = gem.x - px;
        const dz = gem.z - pz;
        if (dx * dx + dz * dz < 0.82 * 0.82) {
          gem.taken = true;
          gem.mesh.visible = false;
          sfx.pickup();
          flashPickup();
          publishTick(true);
        }
      }
      const exitDx = world.exit.x - px;
      const exitDz = world.exit.z - pz;
      if (exitDx * exitDx + exitDz * exitDz < 1.2 * 1.2) finish(time * 1000);
      shake *= Math.exp(-7 * dt);
      const { right } = heading(yaw);
      const bobY = reduced ? 0 : Math.sin(bob) * 0.028 * Math.min(1, speed / WALK);
      const sway = reduced ? 0 : Math.cos(bob * 0.5) * 0.012 * Math.min(1, speed / WALK);
      camera.position.set(px + right.x * (sway + shake), EYE + bobY, pz + right.z * (sway + shake));
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    } else {
      shake *= Math.exp(-7 * dt);
      const { right } = heading(yaw);
      camera.position.set(px + right.x * shake, EYE, pz + right.z * shake);
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
    }

    if (phase !== "menu") drawMap();
    publishTick(false);
    renderer.render(scene, camera);
  }
  renderer.setAnimationLoop(frame);

  const api = { start, restart, pause, resume };
  window.__controlsTest = {
    getYaw: () => yaw,
    getSpeed: () => Math.hypot(vx, vz),
    getPos: () => ({ x: px, z: pz }),
    setYaw: (next) => {
      yaw = next;
    },
    setKeys: (codes) => {
      qa = true;
      held.clear();
      for (const code of codes) held.add(code);
      if (phase === "menu") start();
      else if (phase === "pause") resume();
    },
    wish: (sampleYaw, codes) => wishVector(sampleYaw, new Set(codes), 0, 0),
  };
  window.__mazeReady = true;
  window.__mazeApi = api;
  startBtn.disabled = false;
})();
