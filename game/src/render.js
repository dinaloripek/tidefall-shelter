// Everything the player sees: the island, the survivor, the wolves,
// firelight against the dark, rain, and a HUD in the same colours.

import {
  VIEW_W, VIEW_H, TILE, WORLD_W, WORLD_H, DAY_LEN, DUSK_LEN, CYCLE_LEN,
  RECIPES, ITEM_NAMES, FIRE_BURN,
} from './config.js';
import {
  TILE_DEEP, TILE_SHALLOW, TILE_SAND, TILE_GRASS, TILE_FOREST,
  phaseOf, darknessOf, fireLightRadius,
} from './world.js';
import { canAfford, nearShelter } from './player.js';

const INK = '#f3e9d2';
const PANEL = 'rgba(10, 26, 30, 0.78)';
const PANEL_EDGE = 'rgba(244, 183, 97, 0.55)';

export function makeCamera() {
  return { x: 0, y: 0 };
}

export function updateCamera(camera, player) {
  camera.x = clamp(player.x - VIEW_W / 2, 0, Math.max(0, WORLD_W * TILE - VIEW_W));
  camera.y = clamp(player.y - VIEW_H / 2, 0, Math.max(0, WORLD_H * TILE - VIEW_H));
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function tileHash(tx, ty) {
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function drawWorld(ctx, world, player, pack, camera, time) {
  drawTerrain(ctx, world, camera, time);
  drawNodes(ctx, world, camera, time);
  drawBuildings(ctx, world, camera, time);
  for (const wolf of pack.wolves) drawWolf(ctx, wolf, camera, darknessOf(world));
  drawPlayer(ctx, player, camera, time);
  drawDarkness(ctx, world, player, camera);
  if (world.weather === 'rain') drawRain(ctx, time);
}

function drawTerrain(ctx, world, camera, time) {
  const x0 = Math.max(0, Math.floor(camera.x / TILE));
  const y0 = Math.max(0, Math.floor(camera.y / TILE));
  const x1 = Math.min(WORLD_W - 1, Math.ceil((camera.x + VIEW_W) / TILE));
  const y1 = Math.min(WORLD_H - 1, Math.ceil((camera.y + VIEW_H) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const tile = world.tiles[ty][tx];
      const px = tx * TILE - camera.x;
      const py = ty * TILE - camera.y;
      const h = tileHash(tx, ty);
      if (tile === TILE_DEEP) {
        ctx.fillStyle = '#1d5f74';
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        const shimmer = Math.sin(time * 1.6 + h * 20) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(190, 230, 235, ${0.05 + shimmer * 0.08})`;
        ctx.fillRect(px + 4 + h * 12, py + 8 + h * 14, 12, 2);
      } else if (tile === TILE_SHALLOW) {
        ctx.fillStyle = '#4d97a3';
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        ctx.fillStyle = 'rgba(230, 245, 240, 0.16)';
        ctx.fillRect(px + 3 + h * 10, py + 6 + h * 16, 14, 2);
      } else if (tile === TILE_SAND) {
        ctx.fillStyle = h > 0.5 ? '#e6cf9e' : '#dec491';
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        ctx.fillStyle = 'rgba(160, 128, 74, 0.35)';
        ctx.fillRect(px + 6 + h * 18, py + 8 + h * 16, 3, 3);
      } else {
        ctx.fillStyle = tile === TILE_FOREST ? (h > 0.5 ? '#4e7d46' : '#47753f') : (h > 0.5 ? '#6fae5c' : '#67a556');
        ctx.fillRect(px, py, TILE + 1, TILE + 1);
        ctx.strokeStyle = 'rgba(38, 80, 34, 0.5)';
        ctx.lineWidth = 1.4;
        const gx = px + 6 + h * 20;
        const gy = py + 10 + h * 14;
        ctx.beginPath();
        ctx.moveTo(gx, gy + 6);
        ctx.lineTo(gx - 2, gy);
        ctx.moveTo(gx + 4, gy + 6);
        ctx.lineTo(gx + 6, gy - 1);
        ctx.stroke();
      }
    }
  }
}

function drawNodes(ctx, world, camera, time) {
  const sorted = [...world.nodes].sort((a, b) => a.y - b.y);
  for (const node of sorted) {
    const x = node.x - camera.x;
    const y = node.y - camera.y;
    if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) continue;
    const alive = node.hp > 0;
    if (node.kind === 'tree') drawTree(ctx, x, y, alive, time + node.sway);
    else if (node.kind === 'rock') drawRock(ctx, x, y, alive);
    else if (node.kind === 'bush') drawBush(ctx, x, y, alive);
    else if (node.kind === 'tuft') drawTuft(ctx, x, y, alive, time + node.sway);
    else if (node.kind === 'driftwood') drawDriftwood(ctx, x, y, alive);
  }
}

function drawTree(ctx, x, y, alive, t) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!alive) {
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(x - 5, y - 2, 10, 10);
    ctx.fillStyle = '#a3804f';
    ctx.beginPath();
    ctx.ellipse(x, y - 2, 5, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#6e4f2e';
  ctx.fillRect(x - 3, y - 8, 6, 16);
  const sway = Math.sin(t * 1.3) * 1.6;
  const greens = ['#2f6b35', '#3a7d40', '#478f4a'];
  const blobs = [[0, -22, 15], [-11, -14, 11], [11, -15, 12], [0, -12, 12]];
  blobs.forEach(([bx, by, r], i) => {
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.arc(x + bx + sway, y + by, r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(255, 240, 190, 0.25)';
  ctx.beginPath();
  ctx.arc(x - 5 + sway, y - 24, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, x, y, alive) {
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const s = alive ? 1 : 0.55;
  ctx.fillStyle = alive ? '#8d9299' : '#7c8187';
  ctx.beginPath();
  ctx.moveTo(x - 14 * s, y + 7);
  ctx.lineTo(x - 9 * s, y - 7 * s);
  ctx.lineTo(x + 2 * s, y - 12 * s);
  ctx.lineTo(x + 13 * s, y - 4 * s);
  ctx.lineTo(x + 12 * s, y + 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.moveTo(x - 9 * s, y - 7 * s);
  ctx.lineTo(x + 2 * s, y - 12 * s);
  ctx.lineTo(x + 6 * s, y - 3 * s);
  ctx.lineTo(x - 4 * s, y - 1 * s);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, x, y, alive) {
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y + 7, 13, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = alive ? '#3f7d3a' : '#5d7a52';
  ctx.beginPath();
  ctx.arc(x - 7, y, 8, 0, Math.PI * 2);
  ctx.arc(x + 7, y - 1, 8, 0, Math.PI * 2);
  ctx.arc(x, y - 6, 9, 0, Math.PI * 2);
  ctx.fill();
  if (alive) {
    ctx.fillStyle = '#d23c3c';
    const spots = [[-8, -4], [2, -9], [8, -2], [-2, 1], [5, -6]];
    for (const [bx, by] of spots) {
      ctx.beginPath();
      ctx.arc(x + bx, y + by, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTuft(ctx, x, y, alive, t) {
  if (!alive) return;
  const sway = Math.sin(t * 2.1) * 1.4;
  ctx.strokeStyle = '#c9b458';
  ctx.lineWidth = 1.8;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 3, y + 6);
    ctx.quadraticCurveTo(x + i * 3 + sway, y - 2, x + i * 4 + sway * 1.6, y - 9 - Math.abs(i));
    ctx.stroke();
  }
}

function drawDriftwood(ctx, x, y, alive) {
  if (!alive) return;
  ctx.strokeStyle = '#9a7c52';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 4);
  ctx.lineTo(x + 10, y - 3);
  ctx.moveTo(x - 7, y + 7);
  ctx.lineTo(x + 8, y + 3);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function drawBuildings(ctx, world, camera, time) {
  if (world.shelter) drawShelter(ctx, world.shelter.x - camera.x, world.shelter.y - camera.y);
  for (const fire of world.campfires) {
    drawCampfire(ctx, fire.x - camera.x, fire.y - camera.y, fire, time);
  }
}

function drawShelter(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 30, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // two posts and a slanted thatch roof
  ctx.fillStyle = '#6e4f2e';
  ctx.fillRect(x - 22, y - 16, 4, 26);
  ctx.fillRect(x + 18, y - 16, 4, 26);
  ctx.fillStyle = '#a98a4a';
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 14);
  ctx.lineTo(x + 2, y - 34);
  ctx.lineTo(x + 30, y - 14);
  ctx.lineTo(x + 22, y - 10);
  ctx.lineTo(x + 2, y - 26);
  ctx.lineTo(x - 22, y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(90, 66, 28, 0.6)';
  ctx.lineWidth = 1.2;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 7, y - 13 - Math.abs(i) * -1);
    ctx.lineTo(x + 2 + i * 3, y - 27);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(60, 42, 20, 0.85)';
  ctx.fillRect(x - 16, y - 10, 32, 20);
  ctx.fillStyle = '#c9b458';
  ctx.fillRect(x - 12, y + 4, 24, 5); // a bed of dry grass inside
}

function drawCampfire(ctx, x, y, fire, time) {
  const lit = fire.burn > 0;
  if (lit) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 92);
    glow.addColorStop(0, 'rgba(255, 190, 90, 0.34)');
    glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 92, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 16, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7c8187';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 12, y + Math.sin(a) * 6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5d4023';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 3);
  ctx.lineTo(x + 8, y - 2);
  ctx.moveTo(x - 7, y - 3);
  ctx.lineTo(x + 7, y + 3);
  ctx.stroke();
  ctx.lineCap = 'butt';
  if (!lit) {
    ctx.fillStyle = 'rgba(90, 90, 90, 0.8)';
    ctx.beginPath();
    ctx.ellipse(x, y, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const flick = Math.sin(time * 11 + x) * 1.6 + Math.sin(time * 23 + y) * 1.1;
  const strength = Math.min(1, fire.burn / 18);
  const layers = [
    ['#e25822', 13, 22],
    ['#f39c2c', 9, 17],
    ['#ffd95e', 5.5, 11],
  ];
  for (const [color, w, h] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w, y + 2);
    ctx.quadraticCurveTo(x - w * 0.4, y - h * strength, x + flick * 0.4, y - h * strength - 4);
    ctx.quadraticCurveTo(x + w * 0.4, y - h * strength, x + w, y + 2);
    ctx.closePath();
    ctx.fill();
  }
  // sparks drifting up
  ctx.fillStyle = 'rgba(255, 210, 120, 0.9)';
  for (let i = 0; i < 3; i++) {
    const rise = ((time * 26 + i * 17 + x) % 30);
    ctx.fillRect(x + Math.sin(time * 3 + i * 2.2) * 5, y - 8 - rise, 1.8, 1.8);
  }
}

function drawPlayer(ctx, player, camera, time) {
  const x = player.x - camera.x;
  const y = player.y - camera.y;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y + 13, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.sin(time * 7) * 0.8;
  // swing arc first, under the body
  if (player.swingT > 0) {
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, 34, player.facing - 0.9, player.facing + 0.9);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  // spear held toward the facing direction
  if (player.hasSpear) {
    const sx = x + Math.cos(player.facing) * 8;
    const sy = y + Math.sin(player.facing) * 8;
    const ex = x + Math.cos(player.facing) * 34;
    const ey = y + Math.sin(player.facing) * 34;
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - Math.cos(player.facing - 0.5) * 8, ey - Math.sin(player.facing - 0.5) * 8);
    ctx.lineTo(ex - Math.cos(player.facing + 0.5) * 8, ey - Math.sin(player.facing + 0.5) * 8);
    ctx.closePath();
    ctx.fill();
  }

  // body: a rust-red tunic, belt, head with dark hair
  ctx.fillStyle = player.hurtT > 0 ? '#d64545' : '#b4502e';
  ctx.beginPath();
  ctx.ellipse(x, y + 4 + bob * 0.3, 9, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d4023';
  ctx.fillRect(x - 9, y + 7, 18, 3);
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(x, y - 9 + bob * 0.3, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath();
  ctx.arc(x, y - 11 + bob * 0.3, 6.2, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  // a small satchel for gathered things
  ctx.fillStyle = '#8a6a3e';
  ctx.fillRect(x - 13, y + 1, 6, 8);
}

function drawWolf(ctx, wolf, camera, darkness) {
  const x = wolf.x - camera.x;
  const y = wolf.y - camera.y;
  if (x < -60 || y < -60 || x > VIEW_W + 60 || y > VIEW_H + 60) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(wolf.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const legSwing = Math.sin(wolf.gait) * 3;
  ctx.strokeStyle = '#3c4148';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, 4); ctx.lineTo(-8 + legSwing, 10);
  ctx.moveTo(8, 4); ctx.lineTo(8 - legSwing, 10);
  ctx.moveTo(-4, 5); ctx.lineTo(-4 - legSwing, 11);
  ctx.moveTo(12, 4); ctx.lineTo(12 + legSwing, 10);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // tail
  ctx.strokeStyle = '#454b54';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-15, -2);
  ctx.quadraticCurveTo(-22, -6, -24, -1 + Math.sin(wolf.gait * 0.7) * 2);
  ctx.stroke();
  // body, with a pale rim so the shape reads against dark ground
  ctx.fillStyle = wolf.hurtT > 0 ? '#8a4a4a' : '#4d545f';
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(210, 220, 235, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, -1, 17, 9, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(-2, -3, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // head, ears, muzzle
  ctx.fillStyle = wolf.hurtT > 0 ? '#8a4a4a' : '#565e69';
  ctx.beginPath();
  ctx.arc(15, -3, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, -8); ctx.lineTo(12, -13); ctx.lineTo(15, -8);
  ctx.moveTo(16, -8); ctx.lineTo(18, -13); ctx.lineTo(20, -8);
  ctx.fill();
  ctx.fillStyle = '#3c4148';
  ctx.beginPath();
  ctx.ellipse(21, -1, 4.4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1e22';
  ctx.beginPath();
  ctx.arc(24.5, -1.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // eyes that catch the light at night — two red points in the dark
  if (darkness > 0.4) {
    ctx.fillStyle = 'rgba(255, 90, 60, 0.35)';
    ctx.beginPath();
    ctx.arc(17, -4.5, 3.6, 0, Math.PI * 2);
    ctx.arc(19.5, -2, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = darkness > 0.4 ? '#ff5a3c' : '#ffb03a';
  ctx.beginPath();
  ctx.arc(17, -4.5, 1.6, 0, Math.PI * 2);
  ctx.arc(19.5, -2, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let darkCanvas = null;
function drawDarkness(ctx, world, player, camera) {
  const darkness = darknessOf(world);
  const phase = phaseOf(world);
  if (phase === 'dusk') {
    ctx.fillStyle = `rgba(255, 140, 60, ${darkness * 0.14})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (darkness <= 0.02) return;
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW_W;
    darkCanvas.height = VIEW_H;
  }
  const dctx = darkCanvas.getContext('2d');
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, VIEW_W, VIEW_H);
  dctx.fillStyle = `rgba(7, 11, 32, ${darkness * 0.84})`;
  dctx.fillRect(0, 0, VIEW_W, VIEW_H);
  dctx.globalCompositeOperation = 'destination-out';
  const cut = (x, y, r, strength) => {
    const g = dctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(x, y, r, 0, Math.PI * 2);
    dctx.fill();
  };
  for (const fire of world.campfires) {
    if (fire.burn > 0) cut(fire.x - camera.x, fire.y - camera.y, fireLightRadius(world), 0.96);
  }
  cut(player.x - camera.x, player.y - camera.y, 96, 0.55);
  ctx.drawImage(darkCanvas, 0, 0);
}

function drawRain(ctx, time) {
  ctx.fillStyle = 'rgba(70, 100, 140, 0.10)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.strokeStyle = 'rgba(190, 220, 245, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const seedX = (i * 197.3) % VIEW_W;
    const fall = (time * 620 + i * 89.7) % (VIEW_H + 40);
    const x = seedX + fall * 0.12;
    const y = fall - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y + 13);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------- HUD ----

export function craftButtons() {
  const panelX = VIEW_W - 252;
  const panelY = 118;
  return RECIPES.map((recipe, i) => ({
    id: recipe.id,
    x: panelX + 12,
    y: panelY + 40 + i * 76,
    w: 216,
    h: 66,
  }));
}

export function drawHud(ctx, world, player, hint) {
  drawBars(ctx, player);
  drawClock(ctx, world);
  drawInventory(ctx, player);
  drawCraftPanel(ctx, world, player);
  if (hint) drawHint(ctx, hint);
  if (world.banner && world.elapsed < world.banner.until) {
    drawBanner(ctx, world.banner.text);
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function drawBars(ctx, player) {
  panel(ctx, 16, 14, 262, 84);
  bar(ctx, 30, 30, 190, 15, player.hp / 100, '#d64545', 'Health', Math.ceil(player.hp));
  bar(ctx, 30, 60, 190, 15, player.hunger / 100, '#e08a2e', 'Hunger', Math.ceil(player.hunger));
  if (player.hasSpear) {
    ctx.fillStyle = INK;
    ctx.font = '13px Georgia, serif';
    ctx.fillText('Spear ready', 30, 92);
  }
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h, 5);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText(label, x + 6, y + 12);
  ctx.textAlign = 'right';
  ctx.fillText(String(value), x + w - 6, y + 12);
  ctx.textAlign = 'left';
}

function drawClock(ctx, world) {
  const phase = phaseOf(world);
  panel(ctx, VIEW_W / 2 - 110, 14, 220, 64);
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.day}`, VIEW_W / 2, 38);
  ctx.font = '13px Georgia, serif';
  const phaseWord = phase === 'day' ? 'Daytime — gather & build' : phase === 'dusk' ? 'Dusk — light a fire' : 'Night — hold the firelight';
  ctx.fillText(world.weather === 'rain' ? `${phaseWord} · rain` : phaseWord, VIEW_W / 2, 58);
  // sun/moon travelling a small arc
  const t = world.clock / CYCLE_LEN;
  const ax = VIEW_W / 2 - 84 + t * 168;
  const ay = 70 - Math.sin(t * Math.PI) * 8;
  ctx.fillStyle = phase === 'night' ? '#dfe8ff' : '#ffd95e';
  ctx.beginPath();
  ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'left';
}

const ITEM_ICONS = {
  wood: (ctx, x, y) => { ctx.fillStyle = '#8a6a3e'; ctx.fillRect(x - 7, y - 2, 14, 4); ctx.fillStyle = '#c9a86a'; ctx.beginPath(); ctx.arc(x + 7, y, 2.4, 0, Math.PI * 2); ctx.fill(); },
  stone: (ctx, x, y) => { ctx.fillStyle = '#9aa0a8'; ctx.beginPath(); ctx.moveTo(x - 7, y + 3); ctx.lineTo(x - 3, y - 5); ctx.lineTo(x + 4, y - 6); ctx.lineTo(x + 7, y + 3); ctx.closePath(); ctx.fill(); },
  berries: (ctx, x, y) => { ctx.fillStyle = '#d23c3c'; for (const [dx, dy] of [[-3, 1], [3, 1], [0, -3]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 3, 0, Math.PI * 2); ctx.fill(); } },
  fiber: (ctx, x, y) => { ctx.strokeStyle = '#c9b458'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 4, y + 5); ctx.lineTo(x - 5, y - 5); ctx.moveTo(x, y + 5); ctx.lineTo(x, y - 6); ctx.moveTo(x + 4, y + 5); ctx.lineTo(x + 5, y - 5); ctx.stroke(); },
  roast: (ctx, x, y) => { ctx.fillStyle = '#a83232'; for (const [dx, dy] of [[-3, 1], [3, 1], [0, -3]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 3, 0, Math.PI * 2); ctx.fill(); } ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 1, y - 8); ctx.stroke(); },
};

function drawInventory(ctx, player) {
  const items = Object.keys(ITEM_NAMES);
  panel(ctx, 16, VIEW_H - 86, 72 + items.length * 62, 72);
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText('Satchel', 28, VIEW_H - 66);
  items.forEach((item, i) => {
    const x = 48 + i * 62;
    const y = VIEW_H - 38;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(x - 24, y - 18, 52, 44, 8);
    ctx.fill();
    ITEM_ICONS[item](ctx, x, y - 4);
    ctx.fillStyle = INK;
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inv[item]), x, y + 18);
    ctx.font = '9.5px Georgia, serif';
    ctx.fillText(ITEM_NAMES[item].split(' ')[0], x, y + 30);
    ctx.textAlign = 'left';
  });
}

function drawCraftPanel(ctx, world, player) {
  const panelX = VIEW_W - 252;
  panel(ctx, panelX, 118, 240, 278);
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('Craft', panelX + 14, 142);
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = 'rgba(243, 233, 210, 0.75)';
  ctx.fillText('gather → craft → survive the night', panelX + 66, 142);
  const buttons = craftButtons();
  RECIPES.forEach((recipe, i) => {
    const b = buttons[i];
    const owned = (recipe.id === 'spear' && player.hasSpear) || (recipe.id === 'shelter' && world.shelter);
    const afford = canAfford(player, recipe) && !owned;
    ctx.fillStyle = afford ? 'rgba(244, 183, 97, 0.22)' : 'rgba(255,255,255,0.05)';
    ctx.strokeStyle = afford ? PANEL_EDGE : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = afford ? INK : 'rgba(243, 233, 210, 0.55)';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(`${recipe.key} · ${recipe.name}`, b.x + 10, b.y + 20);
    ctx.font = '11.5px Georgia, serif';
    const costText = Object.entries(recipe.cost).map(([item, n]) => `${n} ${ITEM_NAMES[item].toLowerCase()}`).join(' + ');
    ctx.fillText(owned ? 'built' : costText, b.x + 10, b.y + 37);
    ctx.font = '10.5px Georgia, serif';
    ctx.fillStyle = afford ? 'rgba(243, 233, 210, 0.8)' : 'rgba(243, 233, 210, 0.4)';
    wrapText(ctx, recipe.blurb, b.x + 10, b.y + 52, b.w - 20, 12, 1);
  });
  ctx.fillStyle = 'rgba(243, 233, 210, 0.75)';
  ctx.font = '11px Georgia, serif';
  ctx.fillText('E gather · Space swing · R eat / roast', panelX + 14, 384);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else {
      line = test;
    }
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

function drawHint(ctx, hint) {
  ctx.font = 'bold 15px Georgia, serif';
  const w = ctx.measureText(hint).width + 28;
  panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 64, w, 34);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(hint, VIEW_W / 2, VIEW_H - 42);
  ctx.textAlign = 'left';
}

function drawBanner(ctx, text) {
  ctx.font = 'bold 21px Georgia, serif';
  const w = ctx.measureText(text).width + 36;
  panel(ctx, VIEW_W / 2 - w / 2, 92, w, 40);
  ctx.fillStyle = '#ffd95e';
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW_W / 2, 118);
  ctx.textAlign = 'left';
}

// ------------------------------------------------------------ screens ----

export function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6, 18, 22, 0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd95e';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('TIDEFALL SHELTER', VIEW_W / 2, 190);
  ctx.fillStyle = INK;
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillText('Gather by day. Hold the firelight by night.', VIEW_W / 2, 228);
  ctx.font = '16px Georgia, serif';
  const lines = [
    'WASD / arrows — move        E — gather / feed the fire',
    'Space — swing spear        R — eat, or roast berries by a fire',
    '1 / 2 / 3 or click — craft campfire, shelter, spear',
    '',
    'Berries keep hunger off. Firelight keeps wolves off.',
    'Each night the pack grows. How many dawns can you reach?',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 26));
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillStyle = '#ffd95e';
  ctx.fillText('Press any key to begin', VIEW_W / 2, 520);
  ctx.textAlign = 'left';
}

export function drawGameOver(ctx, world, player) {
  ctx.fillStyle = 'rgba(8, 6, 14, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8e2d4';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('The island keeps you.', VIEW_W / 2, 300);
  ctx.font = '19px Georgia, serif';
  ctx.fillText(`You reached day ${world.day} and crafted ${player.craftsMade} ${player.craftsMade === 1 ? 'thing' : 'things'}.`, VIEW_W / 2, 344);
  ctx.fillText('The tide will bring another castaway soon.', VIEW_W / 2, 374);
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillStyle = '#ffd95e';
  ctx.fillText('Press any key to try again', VIEW_W / 2, 440);
  ctx.textAlign = 'left';
}
