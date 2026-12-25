"use strict";
/* ============================================================
   Silver City Drive — an original top-down open-world driving
   mini-game. Everything is drawn with Canvas code: no images,
   no libraries, no external assets.

   HOW IT WORKS (beginner map):
   - The city is a big world (WORLD_W x WORLD_H). The camera
     follows your car, so only part of the city is on screen.
   - Roads form a grid. Buildings sit in the blocks between
     roads. Cars drive on the roads.
   - requestAnimationFrame runs update() then draw() ~60x/sec.
   ============================================================ */

// ---------- Canvas & HUD elements ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const hud = {
  score: document.getElementById("hud-score"),
  coins: document.getElementById("hud-coins"),
  speed: document.getElementById("hud-speed"),
  health: document.getElementById("hud-health"),
  wanted: document.getElementById("hud-wanted"),
  mission: document.getElementById("mission-bar"),
};
const overlay = document.getElementById("overlay");
const overlayNote = document.getElementById("overlay-note");
const btnStart = document.getElementById("btn-start");

// ---------- World constants ----------
const WORLD_W = 2400;          // city width in pixels
const WORLD_H = 1800;          // city height in pixels
const BLOCK = 300;             // distance between road centres
const ROAD_W = 110;            // road width
const CAR_W = 26, CAR_H = 46;  // car size (width, length)

// ---------- Game state ----------
let state;        // everything that resets on restart lives here
let running = false;   // is the loop actively playing?
let paused = false;
let night = false;
let lastTime = 0;

const keys = { up: false, down: false, left: false, right: false, brake: false };

// Small helpers -------------------------------------------------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Is point (x,y) on a road? Roads are vertical/horizontal bands.
function onRoad(x, y) {
  const mx = ((x % BLOCK) + BLOCK) % BLOCK;
  const my = ((y % BLOCK) + BLOCK) % BLOCK;
  return mx < ROAD_W || my < ROAD_W;
}
// Nearest road-centre coordinate for a given position.
const roadCentre = (v) => Math.round((v - ROAD_W / 2) / BLOCK) * BLOCK + ROAD_W / 2;

// ---------- City generation ----------
let buildings = [];
let trees = [];
function buildCity() {
  buildings = []; trees = [];
  const palette = ["#c96f4a", "#7a8fb0", "#b0a07a", "#8a6fb0", "#5f9ea0", "#c2c2c2", "#a05f6f"];
  for (let bx = 0; bx < WORLD_W / BLOCK; bx++) {
    for (let by = 0; by < WORLD_H / BLOCK; by++) {
      // Each block (between roads) gets 1 big building or 4 small ones.
      const x0 = bx * BLOCK + ROAD_W + 14, y0 = by * BLOCK + ROAD_W + 14;
      const size = BLOCK - ROAD_W - 28;
      if (Math.random() < 0.5) {
        buildings.push({ x: x0, y: y0, w: size, h: size, c: palette[(bx * 7 + by * 3) % palette.length] });
      } else {
        const s = size / 2 - 6;
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++)
          buildings.push({ x: x0 + i * (s + 12), y: y0 + j * (s + 12), w: s, h: s, c: palette[(bx + by + i + j) % palette.length] });
      }
      // A few trees on the grass corners of the block.
      for (let t = 0; t < 3; t++)
        trees.push({ x: bx * BLOCK + ROAD_W + rand(4, BLOCK - ROAD_W - 4), y: by * BLOCK + ROAD_W + rand(4, BLOCK - ROAD_W - 4), r: rand(8, 14) });
    }
  }
}

// ---------- Spawning things on roads ----------
function randomRoadPoint() {
  // Pick a random road band, then a random spot along it.
  if (Math.random() < 0.5) {
    const col = Math.floor(rand(0, WORLD_W / BLOCK));
    return { x: col * BLOCK + ROAD_W / 2 + rand(-28, 28), y: rand(60, WORLD_H - 60) };
  }
  const row = Math.floor(rand(0, WORLD_H / BLOCK));
  return { x: rand(60, WORLD_W - 60), y: row * BLOCK + ROAD_W / 2 + rand(-28, 28) };
}

function spawnTraffic(n) {
  const colours = ["#e74c3c", "#3498db", "#f1c40f", "#9b59b6", "#ecf0f1", "#e67e22", "#1abc9c"];
  const cars = [];
  for (let i = 0; i < n; i++) {
    const vertical = Math.random() < 0.5;
    const lane = Math.random() < 0.5 ? -26 : 26;         // drive on one side of the road
    const dir = lane < 0 ? 1 : -1;                        // direction matches the lane
    const band = vertical
      ? Math.floor(rand(0, WORLD_W / BLOCK)) * BLOCK + ROAD_W / 2
      : Math.floor(rand(0, WORLD_H / BLOCK)) * BLOCK + ROAD_W / 2;
    cars.push({
      x: vertical ? band + lane : rand(80, WORLD_W - 80),
      y: vertical ? rand(80, WORLD_H - 80) : band + lane,
      angle: vertical ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? 0 : Math.PI),
      speed: rand(70, 130), vertical, dir, band, lane,
      colour: colours[i % colours.length], hitCooldown: 0,
    });
  }
  return cars;
}

function spawnCoins(n) {
  const coins = [];
  for (let i = 0; i < n; i++) { const p = randomRoadPoint(); coins.push({ x: p.x, y: p.y, taken: false }); }
  return coins;
}

// ---------- New game / restart ----------
function newGame() {
  buildCity();
  state = {
    player: { x: ROAD_W / 2, y: ROAD_W / 2, angle: 0, speed: 0, health: 100 },
    traffic: spawnTraffic(14),
    police: [],                 // police appear as wanted stars rise
    coins: spawnCoins(40),
    score: 0, coinsCollected: 0, wanted: 0,
    mission: null,              // {stage:"pickup"|"deliver", x, y, reward}
    deliveries: 0,
    wantedTimer: 0,             // time since last offence (stars decay)
    message: "", messageTimer: 0,
    over: false, overReason: "",
  };
  nextMission();
  updateHud();
}

function nextMission() {
  const p = randomRoadPoint();
  state.mission = { stage: "pickup", x: p.x, y: p.y, reward: 150 + state.deliveries * 50 };
  hud.mission.textContent = "📦 Mission: pick up the package (follow the yellow arrow)";
}

function showMessage(text) { state.message = text; state.messageTimer = 2.2; }

// ---------- Input: keyboard ----------
const KEYMAP = {
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  Space: "brake",
};
window.addEventListener("keydown", (e) => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === "KeyN") toggleDayNight();
  if (e.code === "KeyP" || e.code === "Escape") togglePause();
  if (e.code === "KeyR") restart();
  if ((e.code === "Enter" || e.code === "Space") && !running) startGame();
});
window.addEventListener("keyup", (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });

// ---------- Input: mobile touch buttons ----------
document.querySelectorAll("#touch-controls button").forEach((btn) => {
  const key = btn.dataset.key;
  const press = (e) => { e.preventDefault(); keys[key] = true; btn.classList.add("active"); if (!running) startGame(); };
  const release = (e) => { e.preventDefault(); keys[key] = false; btn.classList.remove("active"); };
  btn.addEventListener("pointerdown", press);
  btn.addEventListener("pointerup", release);
  btn.addEventListener("pointerleave", release);
  btn.addEventListener("pointercancel", release);
});

// ---------- Buttons ----------
document.getElementById("btn-daynight").addEventListener("click", toggleDayNight);
document.getElementById("btn-pause").addEventListener("click", togglePause);
document.getElementById("btn-restart").addEventListener("click", restart);
btnStart.addEventListener("click", startGame);

function toggleDayNight() {
  night = !night;
  document.getElementById("btn-daynight").textContent = night ? "☀️ Day" : "🌙 Night";
}
function togglePause() {
  if (!running || state.over) return;
  paused = !paused;
  document.getElementById("btn-pause").textContent = paused ? "▶ Resume" : "⏸ Pause";
  if (paused) { overlay.querySelector("h1").textContent = "⏸ Paused"; btnStart.textContent = "▶ Resume"; overlay.classList.remove("hidden"); }
  else overlay.classList.add("hidden");
}
function restart() { newGame(); paused = false; startGame(); }
function startGame() {
  if (state.over) newGame();
  running = true; paused = false;
  overlay.classList.add("hidden");
  document.getElementById("btn-pause").textContent = "⏸ Pause";
}

// ---------- Wanted level / police ----------
function addWanted(amount, why) {
  const before = state.wanted;
  state.wanted = clamp(state.wanted + amount, 0, 5);
  state.wantedTimer = 0;
  if (state.wanted > before) showMessage(`⭐ Wanted level ${state.wanted}! ${why}`);
  syncPolice();
}
function syncPolice() {
  // One police car per wanted star (max 5), spawning away from the player.
  while (state.police.length < state.wanted) {
    let p = randomRoadPoint();
    if (dist(p, state.player) < 500) p = { x: clamp(state.player.x + 600, 60, WORLD_W - 60), y: clamp(state.player.y + 400, 60, WORLD_H - 60) };
    state.police.push({ x: p.x, y: p.y, angle: 0, speed: 0, bustTimer: 0 });
  }
  while (state.police.length > state.wanted) state.police.pop();
}

// ---------- Collision helpers ----------
// Circle-vs-rectangle test (good enough for top-down cars/buildings).
function circleHitsRect(cx, cy, r, rect) {
  const nx = clamp(cx, rect.x, rect.x + rect.w);
  const ny = clamp(cy, rect.y, rect.y + rect.h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
function hitsBuilding(x, y, r) {
  return buildings.some((b) => circleHitsRect(x, y, r, b));
}

// ---------- Update (game logic) ----------
function update(dt) {
  const p = state.player;

  // --- Player driving physics ---
  const MAX_SPEED = 340, MAX_REVERSE = -120;
  if (keys.up) p.speed += 260 * dt;
  else if (keys.down) p.speed -= (p.speed > 0 ? 420 : 180) * dt; // brake, then reverse
  else p.speed -= p.speed * 0.9 * dt;                              // natural slow-down
  if (keys.brake) p.speed -= p.speed * 3.2 * dt;                   // handbrake
  p.speed = clamp(p.speed, MAX_REVERSE, MAX_SPEED);
  if (Math.abs(p.speed) < 2 && !keys.up && !keys.down) p.speed = 0;

  // Steering only works while moving; faster = wider turns.
  const steer = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
  if (steer && p.speed !== 0)
    p.angle += steer * 2.4 * dt * Math.sign(p.speed) * clamp(Math.abs(p.speed) / 120, 0.25, 1);

  const nextX = clamp(p.x + Math.cos(p.angle) * p.speed * dt, 24, WORLD_W - 24);
  const nextY = clamp(p.y + Math.sin(p.angle) * p.speed * dt, 24, WORLD_H - 24);
  if (!hitsBuilding(nextX, nextY, 20)) { p.x = nextX; p.y = nextY; }
  else if (Math.abs(p.speed) > 140) {           // hard crash into a building
    p.health -= 8; p.speed = -p.speed * 0.35; showMessage("💥 Crash! Watch the buildings.");
  } else p.speed = 0;

  // --- Traffic: drive straight, wrap around the world edges ---
  for (const car of state.traffic) {
    car.hitCooldown = Math.max(0, car.hitCooldown - dt);
    if (car.vertical) {
      car.y += car.dir * car.speed * dt;
      if (car.y < -60) car.y = WORLD_H + 60;
      if (car.y > WORLD_H + 60) car.y = -60;
    } else {
      car.x += car.dir * car.speed * dt;
      if (car.x < -60) car.x = WORLD_W + 60;
      if (car.x > WORLD_W + 60) car.x = -60;
    }
    // Player hits traffic?
    if (dist(p, car) < 38 && car.hitCooldown === 0) {
      car.hitCooldown = 1.2;
      const hard = Math.abs(p.speed) > 150;
      p.health -= hard ? 10 : 4;
      p.speed *= 0.35;
      addWanted(1, "You hit traffic!");
    }
  }

  // --- Police chase ---
  for (const cop of state.police) {
    const targetAngle = Math.atan2(p.y - cop.y, p.x - cop.x);
    // Turn smoothly toward the player (shortest way round).
    let diff = targetAngle - cop.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    cop.angle += clamp(diff, -2.2 * dt, 2.2 * dt);
    const topSpeed = 250 + state.wanted * 22;   // more stars = faster police
    cop.speed = clamp(cop.speed + 240 * dt, 0, topSpeed);
    const cx = cop.x + Math.cos(cop.angle) * cop.speed * dt;
    const cy = cop.y + Math.sin(cop.angle) * cop.speed * dt;
    if (!hitsBuilding(cx, cy, 20)) { cop.x = cx; cop.y = cy; } else cop.speed *= 0.4;

    // Busted: police touching you while you are (nearly) stopped.
    if (dist(p, cop) < 44 && Math.abs(p.speed) < 45) {
      cop.bustTimer += dt;
      showMessage(`🚔 Busted in ${(2.5 - cop.bustTimer).toFixed(1)}s — MOVE!`);
      if (cop.bustTimer >= 2.5) return gameOver("🚔 Busted! The Silver City police caught you.");
    } else cop.bustTimer = Math.max(0, cop.bustTimer - dt);
  }

  // --- Wanted stars decay if you behave ---
  state.wantedTimer += dt;
  if (state.wanted > 0 && state.wantedTimer > 18) {
    state.wanted--; state.wantedTimer = 0; syncPolice();
    showMessage(state.wanted === 0 ? "😎 You lost the police!" : `⭐ Wanted level down to ${state.wanted}`);
  }

  // --- Coins ---
  for (const coin of state.coins) {
    if (!coin.taken && dist(p, coin) < 34) {
      coin.taken = true; state.coinsCollected++; state.score += 25;
      showMessage("🪙 +25");
      // Respawn the coin somewhere else so the city never runs dry.
      const np = randomRoadPoint(); coin.x = np.x; coin.y = np.y; coin.taken = false;
    }
  }

  // --- Delivery mission ---
  const m = state.mission;
  if (m && dist(p, m) < 52) {
    if (m.stage === "pickup") {
      const drop = randomRoadPoint();
      state.mission = { stage: "deliver", x: drop.x, y: drop.y, reward: m.reward };
      hud.mission.textContent = `📦 Package collected! Deliver it for ${m.reward} points (green marker)`;
      showMessage("📦 Package picked up!");
    } else {
      state.score += m.reward; state.deliveries++;
      showMessage(`✅ Delivered! +${m.reward} points`);
      if (state.wanted > 0 && Math.random() < 0.5) { state.wanted--; syncPolice(); }
      nextMission();
    }
  }

  // --- Survival score + health ---
  if (Math.abs(p.speed) > 60) state.score += dt * 2;   // points for driving
  p.health = clamp(p.health, 0, 100);
  if (p.health <= 0) return gameOver("🔥 Your car is wrecked!");
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  updateHud();
}

function gameOver(reason) {
  state.over = true; running = false;
  overlay.querySelector("h1").textContent = "Game Over";
  overlayNote.textContent = `${reason} Final score: ${Math.floor(state.score)} · Coins: ${state.coinsCollected} · Deliveries: ${state.deliveries}`;
  btnStart.textContent = "↻ Play again";
  overlay.classList.remove("hidden");
}

function updateHud() {
  hud.score.textContent = Math.floor(state.score);
  hud.coins.textContent = state.coinsCollected;
  hud.speed.textContent = `${Math.round(Math.abs(state.player.speed) * 0.36)} km/h`;
  hud.health.textContent = Math.ceil(state.player.health);
  hud.wanted.textContent = "★".repeat(state.wanted) + "☆".repeat(5 - state.wanted);
  hud.wanted.setAttribute("aria-label", `${state.wanted} wanted stars`);
}

// ---------- Drawing ----------
function drawCar(x, y, angle, colour, isPolice) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2); // car art is drawn pointing up
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.fillRect(-CAR_W / 2 + 2, -CAR_H / 2 + 3, CAR_W, CAR_H);       // shadow
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(-CAR_W / 2, -CAR_H / 2, CAR_W, CAR_H, 7); ctx.fill();
  ctx.fillStyle = "#1c2438";                                        // windows
  ctx.fillRect(-CAR_W / 2 + 4, -CAR_H / 2 + 9, CAR_W - 8, 10);
  ctx.fillRect(-CAR_W / 2 + 4, CAR_H / 2 - 16, CAR_W - 8, 8);
  ctx.fillStyle = "#111";                                           // wheels
  [[-CAR_W / 2 - 2, -CAR_H / 2 + 6], [CAR_W / 2 - 3, -CAR_H / 2 + 6],
   [-CAR_W / 2 - 2, CAR_H / 2 - 14], [CAR_W / 2 - 3, CAR_H / 2 - 14]]
    .forEach(([wx, wy]) => ctx.fillRect(wx, wy, 5, 9));
  ctx.fillStyle = "#fff8c9";                                        // headlights
  ctx.fillRect(-CAR_W / 2 + 3, -CAR_H / 2, 6, 4);
  ctx.fillRect(CAR_W / 2 - 9, -CAR_H / 2, 6, 4);
  if (isPolice) {
    const flash = Math.floor(performance.now() / 220) % 2 === 0;
    ctx.fillStyle = flash ? "#e74c3c" : "#7a1f16";
    ctx.fillRect(-CAR_W / 2 + 3, -5, 9, 7);
    ctx.fillStyle = flash ? "#1f3a7a" : "#3498db";
    ctx.fillRect(2, -5, 9, 7);
    ctx.fillStyle = "#fff"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("POLICE", 0, 14);
  }
  ctx.restore();
}

function draw() {
  const p = state.player;
  // Camera: keep the player centred, clamped to the world.
  const camX = clamp(p.x - canvas.width / 2, 0, Math.max(0, WORLD_W - canvas.width));
  const camY = clamp(p.y - canvas.height / 2, 0, Math.max(0, WORLD_H - canvas.height));

  // Grass / ground
  ctx.fillStyle = night ? "#1d3a24" : "#4c8a44";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(-camX, -camY);

  // Roads (vertical + horizontal bands) with centre dashes
  ctx.fillStyle = night ? "#2b2f3a" : "#3d4250";
  for (let x = 0; x < WORLD_W; x += BLOCK) ctx.fillRect(x, 0, ROAD_W, WORLD_H);
  for (let y = 0; y < WORLD_H; y += BLOCK) ctx.fillRect(0, y, WORLD_W, ROAD_W);
  ctx.strokeStyle = night ? "#c9b458" : "#f5d76e";
  ctx.lineWidth = 3; ctx.setLineDash([22, 20]);
  for (let x = ROAD_W / 2; x < WORLD_W; x += BLOCK) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, WORLD_H); ctx.stroke(); }
  for (let y = ROAD_W / 2; y < WORLD_H; y += BLOCK) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); ctx.stroke(); }
  ctx.setLineDash([]);

  // Buildings (only those near the screen — simple culling)
  for (const b of buildings) {
    if (b.x + b.w < camX || b.y + b.h < camY || b.x > camX + canvas.width || b.y > camY + canvas.height) continue;
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(b.x + 6, b.y + 8, b.w, b.h);
    ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.strokeRect(b.x, b.y, b.w, b.h);
    // Windows — lit at night
    ctx.fillStyle = night ? "#ffe9a8" : "rgba(255,255,255,.55)";
    for (let wx = b.x + 12; wx < b.x + b.w - 14; wx += 26)
      for (let wy = b.y + 12; wy < b.y + b.h - 14; wy += 26)
        if ((wx * 31 + wy * 17) % 5 !== 0) ctx.fillRect(wx, wy, 12, 12);
  }

  // Trees
  for (const t of trees) {
    ctx.fillStyle = night ? "#173d22" : "#2e6b30";
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
  }

  // Coins (spinning gold circles)
  const spin = Math.abs(Math.sin(performance.now() / 300));
  for (const coin of state.coins) {
    if (coin.taken) continue;
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y, 4 + 8 * spin, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#b8860b"; ctx.stroke();
  }

  // Mission marker (pulsing ring + emoji)
  const m = state.mission;
  if (m) {
    const pulse = 30 + Math.sin(performance.now() / 250) * 7;
    ctx.strokeStyle = m.stage === "pickup" ? "#ffd23f" : "#2ecc71";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(m.x, m.y, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.font = "30px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(m.stage === "pickup" ? "📦" : "🏁", m.x, m.y + 10);
  }

  // Traffic, police, player
  for (const car of state.traffic) drawCar(car.x, car.y, car.angle, car.colour, false);
  for (const cop of state.police) drawCar(cop.x, cop.y, cop.angle, "#f4f6fb", true);
  drawCar(p.x, p.y, p.angle, "#c0c8d8", false); // silver car, of course

  ctx.restore();

  // Night overlay + headlight glow
  if (night) {
    ctx.fillStyle = "rgba(6,10,34,.42)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const px = p.x - camX, py = p.y - camY;
    const glow = ctx.createRadialGradient(px, py, 20, px, py, 190);
    glow.addColorStop(0, "rgba(255,240,180,.35)");
    glow.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(px, py, 190, 0, Math.PI * 2); ctx.fill();
  }

  // Arrow pointing to the mission when it is off-screen
  if (m) {
    const mx = m.x - camX, my = m.y - camY;
    if (mx < 0 || my < 0 || mx > canvas.width || my > canvas.height) {
      const px = p.x - camX, py = p.y - camY;
      const ang = Math.atan2(my - py, mx - px);
      const ax = px + Math.cos(ang) * 84, ay = py + Math.sin(ang) * 84;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = m.stage === "pickup" ? "#ffd23f" : "#2ecc71";
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${Math.round(dist(p, m) / 10)}m`, ax, ay + 30);
    }
  }

  drawMinimap(camX, camY);

  // Centre message (coin, crash, wanted…)
  if (state.messageTimer > 0 && state.message) {
    ctx.font = "bold 26px sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,.55)";
    const w = ctx.measureText(state.message).width + 36;
    ctx.beginPath(); ctx.roundRect(canvas.width / 2 - w / 2, 18, w, 44, 12); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillText(state.message, canvas.width / 2, 49);
  }
}

function drawMinimap() {
  const MW = 168, MH = 126, MX = canvas.width - MW - 12, MY = 12;
  const sx = MW / WORLD_W, sy = MH / WORLD_H;
  ctx.fillStyle = "rgba(12,16,28,.78)";
  ctx.beginPath(); ctx.roundRect(MX, MY, MW, MH, 10); ctx.fill();
  ctx.strokeStyle = "#3a4568"; ctx.stroke();
  ctx.fillStyle = "#454d66"; // roads
  for (let x = 0; x < WORLD_W; x += BLOCK) ctx.fillRect(MX + x * sx, MY, ROAD_W * sx, MH);
  for (let y = 0; y < WORLD_H; y += BLOCK) ctx.fillRect(MX, MY + y * sy, MW, ROAD_W * sy);
  const dot = (x, y, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(MX + x * sx, MY + y * sy, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const coin of state.coins) if (!coin.taken) dot(coin.x, coin.y, "#ffd23f", 1.6);
  if (state.mission) dot(state.mission.x, state.mission.y, state.mission.stage === "pickup" ? "#ffd23f" : "#2ecc71", 4);
  for (const cop of state.police) dot(cop.x, cop.y, "#e74c3c", 3);
  dot(state.player.x, state.player.y, "#ffffff", 4); // you
}

// ---------- Main loop ----------
function loop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.05); // cap big frame gaps
  lastTime = timestamp;
  if (running && !paused && !state.over) update(dt);
  draw();
  requestAnimationFrame(loop);
}

// ---------- Boot ----------
newGame();
requestAnimationFrame(loop);
