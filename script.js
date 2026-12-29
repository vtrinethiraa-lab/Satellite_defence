"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const overlay = document.querySelector("#game-overlay");
const startButton = document.querySelector("#start-button");
const scoreDisplay = document.querySelector("#score");
const shieldsDisplay = document.querySelector("#shields");
const overlayEyebrow = document.querySelector("#overlay-eyebrow");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");

const game = {
  active: false,
  score: 0,
  shields: 3,
  lastFrame: 0,
  spawnTimer: 0,
  width: 0,
  height: 0,
  asteroids: [],
  interceptors: [],
  stars: [],
  satellite: { x: 0, y: 0 },
};

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  game.width = bounds.width;
  game.height = bounds.height;
  canvas.width = Math.round(bounds.width * ratio);
  canvas.height = Math.round(bounds.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  game.satellite = { x: game.width / 2, y: game.height * 0.78 };
  game.stars = Array.from({ length: Math.max(35, Math.floor(game.width / 9)) }, () => ({
    x: Math.random() * game.width,
    y: Math.random() * game.height,
    radius: Math.random() * 1.2 + 0.3,
    alpha: Math.random() * 0.55 + 0.2,
    color: Math.random() < 0.25 ? "#b8b8ff" : "#d7e8ff",
  }));
  draw();
}

function updateHud() {
  scoreDisplay.textContent = String(game.score).padStart(4, "0");
  shieldsDisplay.textContent = String(game.shields).padStart(2, "0");
}

function startMission() {
  game.active = true;
  game.score = 0;
  game.shields = 3;
  game.lastFrame = 0;
  game.spawnTimer = 0;
  game.asteroids = [];
  game.interceptors = [];
  overlay.hidden = true;
  updateHud();
  requestAnimationFrame(tick);
}

function endMission() {
  game.active = false;
  overlay.hidden = false;
  overlayEyebrow.textContent = "MISSION COMPLETE";
  overlayTitle.textContent = "Satellite lost.";
  overlayMessage.textContent = `You cleared ${game.score} pieces of debris. Ready to try again?`;
  startButton.innerHTML = 'Restart Game <span aria-hidden="true">→</span>';
}

function spawnAsteroid() {
  const margin = 24;
  const startX = margin + Math.random() * Math.max(1, game.width - margin * 2);
  const startY = -18;
  const targetX = game.satellite.x + (Math.random() - 0.5) * game.width * 0.65;
  const targetY = game.satellite.y;
  const angle = Math.atan2(targetY - startY, targetX - startX);
  const speed = 38 + Math.random() * 23 + Math.min(game.score, 500) * 0.025;
  game.asteroids.push({
    x: startX,
    y: startY,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 5 + Math.random() * 4,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 2,
    sides: 6 + Math.floor(Math.random() * 3),
  });
}

function fireInterceptor(event) {
  if (!game.active) return;
  const bounds = canvas.getBoundingClientRect();
  const targetX = event.clientX - bounds.left;
  const targetY = event.clientY - bounds.top;
  game.interceptors.push({
    x: game.satellite.x,
    y: game.satellite.y,
    targetX,
    targetY,
    progress: 0,
    radius: 0,
    phase: "travel",
  });
}

function update(delta) {
  game.spawnTimer += delta;
  const spawnInterval = Math.max(0.48, 1.35 - game.score * 0.0015);
  if (game.spawnTimer >= spawnInterval) {
    game.spawnTimer = 0;
    spawnAsteroid();
  }

  game.asteroids = game.asteroids.filter((asteroid) => {
    asteroid.x += asteroid.vx * delta;
    asteroid.y += asteroid.vy * delta;
    asteroid.rotation += asteroid.spin * delta;

    if (Math.hypot(asteroid.x - game.satellite.x, asteroid.y - game.satellite.y) < asteroid.radius + 18) {
      game.shields -= 1;
      updateHud();
      if (game.shields <= 0) endMission();
      return false;
    }
    return asteroid.y < game.height + 20 && asteroid.x > -30 && asteroid.x < game.width + 30;
  });

  game.interceptors = game.interceptors.filter((interceptor) => {
    if (interceptor.phase === "travel") {
      interceptor.progress = Math.min(1, interceptor.progress + delta * 2.5);
      if (interceptor.progress >= 1) interceptor.phase = "burst";
    } else {
      interceptor.radius += delta * 90;
      if (interceptor.radius >= 48) return false;

      game.asteroids = game.asteroids.filter((asteroid) => {
        if (Math.hypot(asteroid.x - interceptor.targetX, asteroid.y - interceptor.targetY) < interceptor.radius + asteroid.radius) {
          game.score += 100;
          updateHud();
          return false;
        }
        return true;
      });
    }
    return true;
  });
}

function drawSatellite() {
  const { x, y } = game.satellite;
  context.save();
  context.translate(x, y);
  context.strokeStyle = "#66e2d1";
  context.fillStyle = "#b8fff4";
  context.lineWidth = 2;
  context.shadowColor = "#66e2d1";
  context.shadowBlur = 14;
  context.beginPath();
  context.moveTo(-9, -8);
  context.lineTo(0, 0);
  context.lineTo(9, -8);
  context.moveTo(0, 0);
  context.lineTo(0, 10);
  context.stroke();
  context.fillRect(-23, -7, 10, 14);
  context.fillRect(13, -7, 10, 14);
  context.strokeStyle = "rgba(102, 226, 209, 0.55)";
  context.strokeRect(-23, -7, 10, 14);
  context.strokeRect(13, -7, 10, 14);
  context.restore();
}

function drawPlanet(x, y, radius, colors, hasRings) {
  context.save();
  context.translate(x, y);

  if (hasRings) {
    context.rotate(-0.28);
    context.strokeStyle = "rgba(171, 174, 236, 0.38)";
    context.lineWidth = Math.max(1, radius * 0.035);
    context.beginPath();
    context.ellipse(0, 0, radius * 1.55, radius * 0.36, 0, 0, Math.PI * 2);
    context.stroke();
    context.rotate(0.28);
  }

  const surface = context.createRadialGradient(
    -radius * 0.34,
    -radius * 0.38,
    radius * 0.04,
    0,
    0,
    radius * 1.2,
  );
  surface.addColorStop(0, colors[0]);
  surface.addColorStop(0.32, colors[1]);
  surface.addColorStop(0.72, colors[2]);
  surface.addColorStop(1, colors[3]);

  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = surface;
  context.shadowColor = colors[1];
  context.shadowBlur = radius * 0.35;
  context.fill();
  context.restore();
}

function drawSpaceBackground() {
  const background = context.createLinearGradient(0, 0, game.width, game.height);
  background.addColorStop(0, "#050611");
  background.addColorStop(0.48, "#11102d");
  background.addColorStop(0.78, "#102445");
  background.addColorStop(1, "#060d1c");
  context.fillStyle = background;
  context.fillRect(0, 0, game.width, game.height);

  const glowRadius = Math.max(game.width, game.height) * 0.58;
  const purpleGlow = context.createRadialGradient(
    game.width * 0.72,
    game.height * 0.3,
    0,
    game.width * 0.72,
    game.height * 0.3,
    glowRadius,
  );
  purpleGlow.addColorStop(0, "rgba(105, 67, 170, 0.3)");
  purpleGlow.addColorStop(0.45, "rgba(65, 58, 133, 0.15)");
  purpleGlow.addColorStop(1, "rgba(65, 58, 133, 0)");
  context.fillStyle = purpleGlow;
  context.fillRect(0, 0, game.width, game.height);

  const blueGlow = context.createRadialGradient(
    game.width * 0.18,
    game.height * 0.78,
    0,
    game.width * 0.18,
    game.height * 0.78,
    glowRadius * 0.8,
  );
  blueGlow.addColorStop(0, "rgba(35, 95, 150, 0.19)");
  blueGlow.addColorStop(1, "rgba(35, 95, 150, 0)");
  context.fillStyle = blueGlow;
  context.fillRect(0, 0, game.width, game.height);

  for (const star of game.stars) {
    context.globalAlpha = star.alpha;
    context.fillStyle = star.color;
    context.beginPath();
    context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 1;

  const planetScale = Math.min(game.width, game.height);
  drawPlanet(
    game.width * 0.78,
    game.height * 0.29,
    planetScale * 0.17,
    ["#d3c5f0", "#8479bd", "#494374", "#191a38"],
    true,
  );
  drawPlanet(
    game.width * 0.14,
    game.height * 0.63,
    planetScale * 0.055,
    ["#d3eaff", "#729bc4", "#385477", "#17243f"],
    false,
  );
}

function draw() {
  context.clearRect(0, 0, game.width, game.height);
  drawSpaceBackground();

  context.strokeStyle = "rgba(102, 226, 209, 0.09)";
  context.setLineDash([4, 8]);
  context.beginPath();
  context.ellipse(game.satellite.x, game.satellite.y, game.width * 0.42, game.height * 0.21, 0, Math.PI, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  for (const asteroid of game.asteroids) {
    context.save();
    context.translate(asteroid.x, asteroid.y);
    context.rotate(asteroid.rotation);
    context.fillStyle = "#e9a37a";
    context.strokeStyle = "#ffd0a9";
    context.lineWidth = 1;
    context.beginPath();
    for (let side = 0; side < asteroid.sides; side += 1) {
      const angle = (side / asteroid.sides) * Math.PI * 2;
      const variation = side % 2 === 0 ? 1 : 0.72;
      const x = Math.cos(angle) * asteroid.radius * variation;
      const y = Math.sin(angle) * asteroid.radius * variation;
      if (side === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  }

  for (const interceptor of game.interceptors) {
    let x = interceptor.targetX;
    let y = interceptor.targetY;
    if (interceptor.phase === "travel") {
      x = interceptor.x + (interceptor.targetX - interceptor.x) * interceptor.progress;
      y = interceptor.y + (interceptor.targetY - interceptor.y) * interceptor.progress;
    }
    context.strokeStyle = "rgba(102, 226, 209, 0.75)";
    context.fillStyle = "#b8fff4";
    context.shadowColor = "#66e2d1";
    context.shadowBlur = 10;
    context.beginPath();
    context.arc(x, y, interceptor.phase === "travel" ? 2.5 : interceptor.radius, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(x, y, 2, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
  }

  drawSatellite();
}

function tick(timestamp) {
  if (!game.active) return;
  const delta = Math.min((timestamp - (game.lastFrame || timestamp)) / 1000, 0.05);
  game.lastFrame = timestamp;
  update(delta);
  draw();
  if (game.active) requestAnimationFrame(tick);
}

startButton.addEventListener("click", startMission);
canvas.addEventListener("pointerdown", fireInterceptor);
window.addEventListener("resize", resizeCanvas);
resizeCanvas();
updateHud();
