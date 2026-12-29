"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const overlay = document.querySelector("#game-overlay");
const startButton = document.querySelector("#start-button");
const scoreDisplay = document.querySelector("#score");
const shieldsDisplay = document.querySelector("#shields");
const networkHealthDisplay = document.querySelector("#network-health");
const missionTimerDisplay = document.querySelector("#mission-timer");
const debrisCountdownDisplay = document.querySelector("#debris-countdown");
const overlayEyebrow = document.querySelector("#overlay-eyebrow");
const overlayTitle = document.querySelector("#overlay-title");
const overlayMessage = document.querySelector("#overlay-message");
const shieldButton = document.querySelector("#shield-button");
const aimSpeed = 280;
const levelDuration = 60;
const shieldDuration = 3;
const shieldCooldown = 10;
const shieldRadius = 34;
const satelliteShieldBuffer = 6;
const satelliteShieldCooldown = 5;

const debrisTypes = {
  small: {
    radius: 5,
    speed: 82,
    hitPoints: 1,
    score: 150,
    fill: "#71d9f3",
    stroke: "#d8fbff",
    glow: "#54d5ff",
    vertices: [[0, -1.5], [0.28, -0.32], [1, -0.05], [0.12, 0.22], [-0.38, 1], [-0.3, 0.15], [-0.92, -0.18]],
  },
  medium: {
    radius: 9,
    speed: 54,
    hitPoints: 1,
    score: 100,
    fill: "#e9a37a",
    stroke: "#ffd0a9",
    glow: "#ff9b68",
    vertices: [[0, -1], [0.65, -0.75], [1, -0.15], [0.72, 0.35], [0.9, 0.82], [0.08, 0.7], [-0.4, 1], [-0.72, 0.28], [-1, -0.04], [-0.55, -0.66]],
  },
  large: {
    radius: 14,
    speed: 36,
    hitPoints: 2,
    score: 250,
    fill: "#9972cf",
    stroke: "#d7c2ff",
    glow: "#a77cff",
    vertices: [[-0.2, -1], [0.5, -0.94], [0.8, -0.42], [1, 0.08], [0.62, 0.38], [0.9, 0.8], [0.1, 0.92], [-0.28, 0.66], [-0.82, 0.9], [-0.95, 0.12], [-0.61, -0.43]],
  },
};

const game = {
  active: false,
  score: 0,
  lastFrame: 0,
  spawnTimer: 0,
  elapsedTime: 0,
  width: 0,
  height: 0,
  asteroids: [],
  interceptors: [],
  stars: [],
  aim: { x: 0, y: 0, visible: false },
  keys: new Set(),
  shield: { active: false, remaining: 0, cooldownRemaining: 0 },
  shieldImpacts: [],
  satellites: [
    { id: "aegis", name: "AEGIS", kind: "hub", x: 0, y: 0, collisionRadius: 26, health: 3, maxHealth: 3, shieldRechargeRemaining: 0 },
    { id: "relay", name: "RELAY", kind: "relay", x: 0, y: 0, collisionRadius: 24, health: 3, maxHealth: 3, shieldRechargeRemaining: 0 },
    { id: "scout", name: "SCOUT", kind: "scout", x: 0, y: 0, collisionRadius: 20, health: 3, maxHealth: 3, shieldRechargeRemaining: 0 },
  ],
};

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  if (bounds.width === 0 || bounds.height === 0) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const previousWidth = game.width;
  const previousHeight = game.height;
  game.width = bounds.width;
  game.height = bounds.height;
  game.aim.x = previousWidth ? game.aim.x * game.width / previousWidth : game.width * 0.5;
  game.aim.y = previousHeight ? game.aim.y * game.height / previousHeight : game.height * 0.5;
  canvas.width = Math.round(bounds.width * ratio);
  canvas.height = Math.round(bounds.height * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  game.satellites[0].x = game.width * 0.5;
  game.satellites[0].y = game.height * 0.76;
  game.satellites[1].x = game.width * 0.2;
  game.satellites[1].y = game.height * 0.58;
  game.satellites[2].x = game.width * 0.8;
  game.satellites[2].y = game.height * 0.58;
  game.stars = Array.from({ length: Math.max(35, Math.floor(game.width / 9)) }, () => ({
    x: Math.random() * game.width,
    y: Math.random() * game.height,
    radius: Math.random() * 1.2 + 0.3,
    alpha: Math.random() * 0.55 + 0.2,
    phase: Math.random() * Math.PI * 2,
    twinkleSpeed: 0.7 + Math.random() * 1.3,
    color: Math.random() < 0.25 ? "#b8b8ff" : "#d7e8ff",
  }));
  draw();
}

function updateHud() {
  scoreDisplay.textContent = String(game.score).padStart(4, "0");
  shieldsDisplay.textContent = String(game.satellites.filter((satellite) => satellite.health > 0).length).padStart(2, "0");
  const totalHealth = game.satellites.reduce((total, satellite) => total + satellite.health, 0);
  const maxHealth = game.satellites.reduce((total, satellite) => total + satellite.maxHealth, 0);
  networkHealthDisplay.textContent = `${String(totalHealth).padStart(2, "0")}/${String(maxHealth).padStart(2, "0")}`;
}

function formatMissionTime(seconds) {
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function updateTimerHud(spawnInterval = Math.max(0.48, 1.35 - game.score * 0.0015)) {
  missionTimerDisplay.textContent = formatMissionTime(game.elapsedTime);
  debrisCountdownDisplay.textContent = game.active
    ? `${Math.ceil(Math.max(0, spawnInterval - game.spawnTimer))}s`
    : "--";
}

function awardDebrisScore(asteroid) {
  game.score += debrisTypes[asteroid.type].score;
  updateHud();
}

function updateShieldHud() {
  let label = "ACTIVATE SHIELD · S";
  if (!game.active) {
    label = "SHIELD · S";
  } else if (game.shield.active) {
    label = `SHIELD ACTIVE · ${Math.ceil(game.shield.remaining)}s`;
  } else if (game.shield.cooldownRemaining > 0) {
    label = `SHIELD RECHARGING · ${Math.ceil(game.shield.cooldownRemaining)}s`;
  }
  const disabled = !game.active || game.shield.active || game.shield.cooldownRemaining > 0;
  if (shieldButton.disabled !== disabled) shieldButton.disabled = disabled;
  if (shieldButton.textContent !== label) shieldButton.textContent = label;
}

function activateShield() {
  if (!game.active || game.shield.active || game.shield.cooldownRemaining > 0) return;
  game.shield.active = true;
  game.shield.remaining = shieldDuration;
  game.shield.cooldownRemaining = shieldCooldown;
  updateShieldHud();
}

function startMission() {
  game.active = true;
  game.score = 0;
  game.lastFrame = 0;
  game.spawnTimer = 0;
  game.elapsedTime = 0;
  game.asteroids = [];
  game.interceptors = [];
  game.shield.active = false;
  game.shield.remaining = 0;
  game.shield.cooldownRemaining = 0;
  game.shieldImpacts = [];
  for (const satellite of game.satellites) {
    satellite.health = satellite.maxHealth;
    satellite.shieldRechargeRemaining = 0;
  }
  overlay.hidden = true;
  updateHud();
  updateShieldHud();
  updateTimerHud();
  canvas.focus();
}

function finishMission(completed, destroyedSatellite) {
  if (!game.active) return;
  game.active = false;
  game.shield.active = false;
  game.shield.remaining = 0;
  if (completed) game.elapsedTime = levelDuration;
  game.shieldImpacts = [];
  game.asteroids = [];
  game.interceptors = [];
  game.keys.clear();
  updateShieldHud();
  updateTimerHud();
  overlay.hidden = false;
  overlayEyebrow.textContent = completed ? "LEVEL 1 COMPLETE" : "MISSION FAILED";
  overlayTitle.textContent = completed
    ? "Level 1 clear!"
    : destroyedSatellite
      ? `${destroyedSatellite.name} lost.`
      : "Network offline.";
  overlayMessage.textContent = completed
    ? `All three satellites survived. Survival time: ${formatMissionTime(game.elapsedTime)}. Final score: ${game.score}.`
    : `Survival time: ${formatMissionTime(game.elapsedTime)}. Final score: ${game.score}. Ready to try again?`;
  startButton.innerHTML = completed
    ? 'Play Again <span aria-hidden="true">→</span>'
    : 'Retry Mission <span aria-hidden="true">→</span>';
}

function endMission(destroyedSatellite) {
  finishMission(false, destroyedSatellite);
}

function completeLevel() {
  const destroyedSatellite = game.satellites.find((satellite) => satellite.health <= 0);
  if (destroyedSatellite) {
    endMission(destroyedSatellite);
    return;
  }
  finishMission(true);
}

function spawnAsteroid() {
  const availableSatellites = game.satellites.filter((satellite) => satellite.health > 0);
  if (availableSatellites.length === 0) {
    endMission();
    return;
  }
  const target = availableSatellites[Math.floor(Math.random() * availableSatellites.length)];
  const largeChance = Math.min(0.3, 0.1 + game.score / 5000);
  const roll = Math.random();
  const type = roll < 0.42 ? "small" : roll > 1 - largeChance ? "large" : "medium";
  const profile = debrisTypes[type];
  const margin = profile.radius * 2 + 6;
  const edge = Math.floor(Math.random() * 4);
  let startX;
  let startY;
  if (edge === 0) {
    startX = Math.random() * game.width;
    startY = -margin;
  } else if (edge === 1) {
    startX = game.width + margin;
    startY = Math.random() * game.height;
  } else if (edge === 2) {
    startX = Math.random() * game.width;
    startY = game.height + margin;
  } else {
    startX = -margin;
    startY = Math.random() * game.height;
  }
  const targetX = target.x;
  const targetY = target.y;
  const angle = Math.atan2(targetY - startY, targetX - startX);
  const speed = (profile.speed + Math.random() * profile.speed * 0.2) + Math.min(game.score, 500) * 0.025;
  game.asteroids.push({
    x: startX,
    y: startY,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    type,
    radius: profile.radius * (0.85 + Math.random() * 0.3),
    hitPoints: profile.hitPoints,
    maxHitPoints: profile.hitPoints,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 2.5,
    targetId: target.id,
  });
}

function updateAimFromPointer(event) {
  const bounds = canvas.getBoundingClientRect();
  game.aim.x = event.clientX - bounds.left;
  game.aim.y = event.clientY - bounds.top;
  game.aim.visible = true;
}

function fireInterceptorAt(targetX, targetY) {
  if (!game.active) return;
  const launchers = game.satellites.filter((satellite) => satellite.health > 0);
  if (launchers.length === 0) return;
  const launcher = launchers.reduce((nearest, satellite) => (
    Math.hypot(satellite.x - targetX, satellite.y - targetY)
      < Math.hypot(nearest.x - targetX, nearest.y - targetY)
      ? satellite
      : nearest
  ));
  game.interceptors.push({
    x: launcher.x,
    y: launcher.y,
    targetX,
    targetY,
    progress: 0,
    radius: 0,
    phase: "travel",
  });
}

function handlePointerDown(event) {
  canvas.focus();
  updateAimFromPointer(event);
  fireInterceptorAt(game.aim.x, game.aim.y);
}

function handleKeyDown(event) {
  if (!game.active) return;
  if (event.code === "Space" && event.target === shieldButton) return;
  if (event.code === "KeyS") {
    event.preventDefault();
    if (!event.repeat) activateShield();
    return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    game.keys.add(event.key);
    return;
  }
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat) fireInterceptorAt(game.aim.x, game.aim.y);
  }
}

function handleKeyUp(event) {
  game.keys.delete(event.key);
}

function clearKeys() {
  game.keys.clear();
}

function findSweptCircleImpact(startX, startY, endX, endY, centerX, centerY, radius) {
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const segmentLengthSquared = segmentX * segmentX + segmentY * segmentY;
  const projection = segmentLengthSquared === 0
    ? 0
    : Math.max(0, Math.min(1, ((centerX - startX) * segmentX + (centerY - startY) * segmentY) / segmentLengthSquared));
  const closestX = startX + segmentX * projection;
  const closestY = startY + segmentY * projection;
  const offsetX = centerX - closestX;
  const offsetY = centerY - closestY;
  const distanceSquared = offsetX * offsetX + offsetY * offsetY;
  const radiusSquared = radius * radius;
  if (distanceSquared >= radiusSquared) return null;

  const segmentLength = Math.sqrt(segmentLengthSquared);
  const entryProgress = segmentLength === 0
    ? 0
    : Math.max(0, projection - Math.sqrt(radiusSquared - distanceSquared) / segmentLength);
  return {
    x: startX + segmentX * entryProgress,
    y: startY + segmentY * entryProgress,
  };
}

function update(delta) {
  game.elapsedTime += delta;
  game.shield.remaining = Math.max(0, game.shield.remaining - delta);
  game.shield.cooldownRemaining = Math.max(0, game.shield.cooldownRemaining - delta);
  game.shield.active = game.shield.remaining > 0;
  updateShieldHud();
  for (const satellite of game.satellites) {
    satellite.shieldRechargeRemaining = Math.max(0, satellite.shieldRechargeRemaining - delta);
  }

  const horizontal = Number(game.keys.has("ArrowRight")) - Number(game.keys.has("ArrowLeft"));
  const vertical = Number(game.keys.has("ArrowDown")) - Number(game.keys.has("ArrowUp"));
  if (horizontal !== 0 || vertical !== 0) {
    const distance = aimSpeed * delta / Math.hypot(horizontal, vertical);
    game.aim.x = Math.max(0, Math.min(game.width, game.aim.x + horizontal * distance));
    game.aim.y = Math.max(0, Math.min(game.height, game.aim.y + vertical * distance));
    game.aim.visible = true;
  }

  game.spawnTimer += delta;
  const spawnInterval = Math.max(0.48, 1.35 - game.score * 0.0015);
  if (game.spawnTimer >= spawnInterval) {
    game.spawnTimer = 0;
    spawnAsteroid();
  }

  game.asteroids = game.asteroids.filter((asteroid) => {
    if (!game.active) return false;
    const previousX = asteroid.x;
    const previousY = asteroid.y;
    asteroid.x += asteroid.vx * delta;
    asteroid.y += asteroid.vy * delta;
    asteroid.rotation += asteroid.spin * delta;

    let shieldImpact = null;
    if (game.shield.active) {
      for (const satellite of game.satellites) {
        if (satellite.health <= 0) continue;
        shieldImpact = findSweptCircleImpact(
          previousX,
          previousY,
          asteroid.x,
          asteroid.y,
          satellite.x,
          satellite.y,
          asteroid.radius + shieldRadius,
        );
        if (shieldImpact) break;
      }
      if (shieldImpact) {
        game.shieldImpacts.push({ ...shieldImpact, age: 0, duration: 0.45 });
        awardDebrisScore(asteroid);
        return false;
      }
    }

    let satelliteShieldImpact = null;
    let protectedSatellite = null;
    for (const satellite of game.satellites) {
      if (satellite.health <= 0 || satellite.shieldRechargeRemaining > 0) continue;
      satelliteShieldImpact = findSweptCircleImpact(
        previousX,
        previousY,
        asteroid.x,
        asteroid.y,
        satellite.x,
        satellite.y,
        asteroid.radius + satellite.collisionRadius + satelliteShieldBuffer,
      );
      if (satelliteShieldImpact) {
        protectedSatellite = satellite;
        break;
      }
    }
    if (protectedSatellite && satelliteShieldImpact) {
      protectedSatellite.shieldRechargeRemaining = satelliteShieldCooldown;
      game.shieldImpacts.push({ ...satelliteShieldImpact, age: 0, duration: 0.45 });
      awardDebrisScore(asteroid);
      return false;
    }

    const target = game.satellites.find((satellite) => satellite.id === asteroid.targetId);
    const satelliteImpact = target && target.health > 0
      ? findSweptCircleImpact(
        previousX,
        previousY,
        asteroid.x,
        asteroid.y,
        target.x,
        target.y,
        asteroid.radius + target.collisionRadius,
      )
      : null;
    if (satelliteImpact) {
      target.health -= 1;
      updateHud();
      if (target.health <= 0) endMission(target);
      return false;
    }
    const margin = asteroid.radius * 4 + 8;
    return asteroid.y > -margin
      && asteroid.y < game.height + margin
      && asteroid.x > -margin
      && asteroid.x < game.width + margin;
  });

  game.shieldImpacts = game.shieldImpacts.filter((impact) => {
    impact.age += delta;
    return impact.age < impact.duration;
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
          asteroid.hitPoints -= 1;
          if (asteroid.hitPoints <= 0) {
            awardDebrisScore(asteroid);
            return false;
          }
        }
        return true;
      });
    }
    return true;
  });
  if (game.active && game.elapsedTime >= levelDuration) completeLevel();
  updateTimerHud(spawnInterval);
}

function drawSatellite(satellite) {
  const { x, y, health, maxHealth, kind } = satellite;
  const active = health > 0;
  const color = kind === "scout" ? "#b59cff" : kind === "relay" ? "#71c9ff" : "#66e2d1";
  context.save();
  context.translate(x, y);
  context.globalAlpha = active ? 1 : 0.3;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2;
  context.shadowColor = color;
  context.shadowBlur = active ? 17 : 0;

  if (kind === "hub") {
    context.fillRect(-25, -8, 15, 16);
    context.fillRect(10, -8, 15, 16);
    context.strokeRect(-25, -8, 15, 16);
    context.strokeRect(10, -8, 15, 16);
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(10, 0);
    context.lineTo(0, 12);
    context.lineTo(-10, 0);
    context.closePath();
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-18, -5);
    context.lineTo(-18, 5);
    context.moveTo(18, -5);
    context.lineTo(18, 5);
    context.stroke();
  } else if (kind === "relay") {
    context.beginPath();
    context.arc(0, 0, 9, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(-7, 5);
    context.lineTo(0, -10);
    context.lineTo(7, 5);
    context.closePath();
    context.fill();
    context.fillRect(-23, -3, 9, 6);
    context.fillRect(14, -3, 9, 6);
    context.beginPath();
    context.moveTo(0, -10);
    context.lineTo(0, -17);
    context.arc(0, -17, 3, Math.PI, 0);
    context.stroke();
  } else {
    context.beginPath();
    context.moveTo(0, -14);
    context.lineTo(11, 10);
    context.lineTo(0, 5);
    context.lineTo(-11, 10);
    context.closePath();
    context.fill();
    context.stroke();
    context.beginPath();
    context.moveTo(-18, 7);
    context.lineTo(-9, 2);
    context.moveTo(18, 7);
    context.lineTo(9, 2);
    context.moveTo(0, 5);
    context.lineTo(0, 15);
    context.stroke();
  }
  context.restore();

  context.save();
  context.textAlign = "center";
  context.font = '9px "DM Mono", Consolas, monospace';
  context.fillStyle = active ? "#e4edff" : "#7c879d";
  context.fillText(satellite.name, x, y - 25);
  const pipWidth = 6;
  const pipGap = 4;
  const pipStart = x - (maxHealth * pipWidth + (maxHealth - 1) * pipGap) / 2;
  for (let index = 0; index < maxHealth; index += 1) {
    context.fillStyle = index < health ? color : "rgba(160, 174, 199, 0.25)";
    context.shadowColor = index < health ? color : "transparent";
    context.shadowBlur = index < health ? 7 : 0;
    context.fillRect(pipStart + index * (pipWidth + pipGap), y + 18, pipWidth, 3);
  }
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

function drawSpaceBackground(timestamp) {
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
    const twinkle = 0.78 + Math.sin(timestamp * 0.001 * star.twinkleSpeed + star.phase) * 0.22;
    context.globalAlpha = star.alpha * twinkle;
    context.fillStyle = star.color;
    context.beginPath();
    context.arc(
      star.x + Math.sin(timestamp * 0.00012 + star.phase) * 1.5,
      star.y + Math.cos(timestamp * 0.0001 + star.phase) * 1.5,
      star.radius,
      0,
      Math.PI * 2,
    );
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

function draw(timestamp = 0) {
  context.clearRect(0, 0, game.width, game.height);
  drawSpaceBackground(timestamp);

  context.strokeStyle = "rgba(148, 139, 220, 0.12)";
  context.setLineDash([4, 8]);
  context.beginPath();
  context.ellipse(game.width * 0.5, game.height * 0.65, game.width * 0.47, game.height * 0.34, 0, Math.PI, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  const hub = game.satellites.find((satellite) => satellite.kind === "hub");
  if (hub) {
    context.strokeStyle = "rgba(102, 226, 209, 0.28)";
    context.lineWidth = 1;
    context.setLineDash([3, 7]);
    for (const satellite of game.satellites) {
      if (satellite === hub) continue;
      context.beginPath();
      context.moveTo(hub.x, hub.y);
      context.lineTo(satellite.x, satellite.y);
      context.stroke();
    }
    context.setLineDash([]);
  }

  for (const asteroid of game.asteroids) drawAsteroid(asteroid);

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

  for (const satellite of game.satellites) drawSatellite(satellite);
  drawShieldEffects(timestamp);
  drawAimReticle();
}

function drawShieldEffects(timestamp) {
  for (const satellite of game.satellites) {
    if (satellite.health <= 0) continue;
    const rechargeProgress = 1 - satellite.shieldRechargeRemaining / satelliteShieldCooldown;
    const charged = satellite.shieldRechargeRemaining === 0;
    context.save();
    context.globalAlpha = charged ? 0.6 : 0.75;
    context.strokeStyle = charged ? "rgba(102, 226, 209, 0.8)" : "rgba(143, 166, 207, 0.75)";
    context.lineWidth = charged ? 1 : 1.5;
    context.setLineDash(charged ? [2, 5] : []);
    context.shadowColor = charged ? "#66e2d1" : "#8fa6cf";
    context.shadowBlur = charged ? 7 : 3;
    context.beginPath();
    context.arc(
      satellite.x,
      satellite.y,
      satellite.collisionRadius + satelliteShieldBuffer,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * rechargeProgress,
    );
    context.stroke();
    context.restore();
  }

  if (game.shield.active) {
    const pulse = 0.75 + Math.sin(timestamp * 0.008) * 0.1;
    for (const satellite of game.satellites) {
      if (satellite.health <= 0) continue;
      context.save();
      context.globalAlpha = pulse;
      context.fillStyle = "rgba(102, 226, 209, 0.08)";
      context.strokeStyle = "rgba(157, 255, 239, 0.8)";
      context.lineWidth = 1.5;
      context.shadowColor = "#66e2d1";
      context.shadowBlur = 14;
      context.beginPath();
      context.arc(satellite.x, satellite.y, shieldRadius, 0, Math.PI * 2);
      context.fill();
      context.setLineDash([6, 5]);
      context.lineDashOffset = -timestamp * 0.025;
      context.stroke();
      context.setLineDash([]);
      context.restore();
    }
  }

  for (const impact of game.shieldImpacts) {
    const progress = impact.age / impact.duration;
    context.save();
    context.globalAlpha = 1 - progress;
    context.strokeStyle = "#b8fff4";
    context.lineWidth = 2;
    context.shadowColor = "#66e2d1";
    context.shadowBlur = 12;
    context.beginPath();
    context.arc(impact.x, impact.y, 4 + progress * 22, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }
}

function drawAimReticle() {
  if (!game.active || !game.aim.visible) return;
  context.save();
  context.strokeStyle = "rgba(184, 255, 244, 0.9)";
  context.lineWidth = 1;
  context.shadowColor = "#66e2d1";
  context.shadowBlur = 8;
  context.beginPath();
  context.arc(game.aim.x, game.aim.y, 9, 0, Math.PI * 2);
  context.moveTo(game.aim.x - 14, game.aim.y);
  context.lineTo(game.aim.x - 5, game.aim.y);
  context.moveTo(game.aim.x + 5, game.aim.y);
  context.lineTo(game.aim.x + 14, game.aim.y);
  context.moveTo(game.aim.x, game.aim.y - 14);
  context.lineTo(game.aim.x, game.aim.y - 5);
  context.moveTo(game.aim.x, game.aim.y + 5);
  context.lineTo(game.aim.x, game.aim.y + 14);
  context.stroke();
  context.restore();
}

function drawAsteroid(asteroid) {
  const profile = debrisTypes[asteroid.type];
  context.save();
  context.translate(asteroid.x, asteroid.y);
  context.rotate(asteroid.rotation);
  context.fillStyle = profile.fill;
  context.strokeStyle = profile.stroke;
  context.lineWidth = asteroid.type === "small" ? 1.2 : 1;
  context.shadowColor = profile.glow;
  context.shadowBlur = asteroid.type === "large" ? 12 : 7;
  context.beginPath();
  profile.vertices.forEach(([x, y], index) => {
    const pointX = x * asteroid.radius;
    const pointY = y * asteroid.radius;
    if (index === 0) context.moveTo(pointX, pointY);
    else context.lineTo(pointX, pointY);
  });
  context.closePath();
  context.fill();
  context.stroke();

  context.shadowBlur = 0;
  if (asteroid.type === "small") {
    context.strokeStyle = "rgba(255, 255, 255, 0.72)";
    context.beginPath();
    context.moveTo(-asteroid.radius * 0.35, asteroid.radius * 0.18);
    context.lineTo(asteroid.radius * 0.45, -asteroid.radius * 0.42);
    context.stroke();
  } else if (asteroid.type === "medium") {
    context.fillStyle = "rgba(79, 41, 39, 0.38)";
    context.beginPath();
    context.arc(-asteroid.radius * 0.25, -asteroid.radius * 0.12, asteroid.radius * 0.2, 0, Math.PI * 2);
    context.arc(asteroid.radius * 0.38, asteroid.radius * 0.32, asteroid.radius * 0.13, 0, Math.PI * 2);
    context.fill();
  } else {
    context.strokeStyle = "rgba(241, 219, 255, 0.78)";
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(-asteroid.radius * 0.12, -asteroid.radius * 0.35);
    context.lineTo(asteroid.radius * 0.08, 0);
    context.lineTo(-asteroid.radius * 0.22, asteroid.radius * 0.3);
    context.stroke();
    for (let index = 0; index < asteroid.hitPoints; index += 1) {
      context.fillStyle = "#f0ddff";
      context.beginPath();
      context.arc((index - 0.5) * 5, asteroid.radius + 4, 1.5, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
}

function tick(timestamp) {
  const delta = Math.min((timestamp - (game.lastFrame || timestamp)) / 1000, 0.05);
  game.lastFrame = timestamp;
  if (game.active) update(delta);
  draw(timestamp);
  requestAnimationFrame(tick);
}

startButton.addEventListener("click", startMission);
shieldButton.addEventListener("click", activateShield);
canvas.addEventListener("pointermove", updateAimFromPointer);
canvas.addEventListener("pointerdown", handlePointerDown);
window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
canvas.addEventListener("focus", () => {
  game.aim.visible = true;
});
canvas.addEventListener("blur", clearKeys);
window.addEventListener("blur", clearKeys);
const canvasResizeObserver = new ResizeObserver(resizeCanvas);
canvasResizeObserver.observe(canvas);
resizeCanvas();
updateHud();
updateShieldHud();
updateTimerHud();
requestAnimationFrame(tick);
