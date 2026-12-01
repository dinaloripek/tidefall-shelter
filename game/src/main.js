// Tidefall Shelter — wiring: builds the island, runs the fixed-step loop,
// turns phase changes into wolf packs and sounds, and stages the four
// screenshot scenes (?shot=start|gather|craft|night&seed=N).

import { VIEW_W, VIEW_H, TILE, WORLD_W, WORLD_H, DAY_LEN, DUSK_LEN, GATHER_RANGE } from './config.js';
import {
  generateIsland, updateWorld, phaseOf, nearestLitFire, buildCampfire,
  buildShelter, TILE_GRASS, TILE_FOREST, tileAt,
} from './world.js';
import { makePlayer, updatePlayer } from './player.js';
import { makeWolfPack, summonPack, updateWolves, scatterPack } from './wolves.js';
import { makeInput } from './input.js';
import { initAudio, playCue, updateFireCrackle } from './audio.js';
import {
  makeCamera, updateCamera, drawWorld, drawHud, drawTitle, drawGameOver, craftButtons,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shot = params.get('shot');

const input = makeInput(canvas);
const camera = makeCamera();

let world;
let player;
let pack;
let mode = 'title'; // 'title' | 'play' | 'over'
let simTime = 0;

function findSpawn(w) {
  const cx = Math.floor(WORLD_W / 2);
  const cy = Math.floor(WORLD_H / 2);
  for (let r = 0; r < 24; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 1 || ty < 1 || tx >= WORLD_W - 1 || ty >= WORLD_H - 1) continue;
        const t = w.tiles[ty][tx];
        if (t === TILE_GRASS || t === TILE_FOREST) {
          return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
        }
      }
    }
  }
  return { x: WORLD_W * TILE / 2, y: WORLD_H * TILE / 2 };
}

function newGame() {
  world = generateIsland(seed);
  const spawn = findSpawn(world);
  player = makePlayer(spawn.x, spawn.y);
  pack = makeWolfPack();
  updateCamera(camera, player);
}

// ------------------------------------------------------- shot staging ----
// Each staged scene is a real moment of the game, set up deterministically
// so the screenshots show the whole loop: gather, craft, hold the night.

function stageStart() {
  newGame();
  world.clock = 12; // early morning light
  buildCampfire(world, player.x + 52, player.y + 26);
  buildShelter(world, player.x - 74, player.y - 10);
  player.inv = { wood: 5, stone: 3, berries: 3, fiber: 2, roast: 1 };
  player.hasSpear = true;
  player.facing = 0.4;
  mode = 'title';
  // sit the camp below the title text so the cover shows it
  updateCamera(camera, player);
  camera.y = Math.max(0, camera.y - 190);
}

function stageGather() {
  newGame();
  world.clock = 26; // mid-morning
  // stand beside the nearest tree so the gather hint is on screen
  const tree = world.nodes
    .filter((n) => n.kind === 'tree')
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
  if (tree) {
    player.x = tree.x - 30;
    player.y = tree.y + 14;
    player.facing = Math.atan2(tree.y - player.y, tree.x - player.x);
  }
  player.inv = { wood: 4, stone: 3, berries: 2, fiber: 2, roast: 0 };
  player.hunger = 74;
  mode = 'play';
}

function stageCraft() {
  newGame();
  world.clock = DAY_LEN + 5; // dusk, rain sweeping in
  world.weather = 'rain';
  world.weatherTimer = 60;
  buildCampfire(world, player.x + 46, player.y + 18);
  buildShelter(world, player.x - 80, player.y - 6);
  player.inv = { wood: 8, stone: 5, berries: 3, fiber: 4, roast: 1 };
  player.hp = 88;
  player.hunger = 61;
  player.facing = 0.3;
  mode = 'play';
}

function stageNight() {
  newGame();
  world.clock = DAY_LEN + DUSK_LEN + 14; // deep night
  buildCampfire(world, player.x + 40, player.y + 16);
  buildShelter(world, player.x - 84, player.y - 8);
  player.inv = { wood: 3, stone: 1, berries: 2, fiber: 1, roast: 2 };
  player.hasSpear = true;
  player.hp = 82;
  player.hunger = 55;
  player.facing = 0.2;
  // the pack circles the firelight, eyes on the player
  const fire = world.campfires[0];
  const angles = [-0.5, 0.55, 2.4];
  for (const a of angles) {
    pack.wolves.push({
      x: fire.x + Math.cos(a) * 172,
      y: fire.y + Math.sin(a) * 172,
      hp: 4, state: 'prowl', angle: a + Math.PI,
      biteCooldown: 0, lungeT: 0, lungeDir: 0, hurtT: 0,
      circleDir: 1, gait: a * 3,
    });
  }
  pack.spawnedForDay = world.day;
  mode = 'play';
}

function stageShot() {
  if (shot === 'gather') stageGather();
  else if (shot === 'craft') stageCraft();
  else if (shot === 'night') stageNight();
  else stageStart();
  if (shot !== 'start') updateCamera(camera, player);
}

// ------------------------------------------------------------ the loop ----

function currentHint() {
  if (mode !== 'play') return null;
  let nearest = null;
  let nearestDist = GATHER_RANGE;
  for (const node of world.nodes) {
    if (node.hp <= 0) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d < nearestDist) { nearestDist = d; nearest = node; }
  }
  const near = nearestLitFire(world, player.x, player.y);
  if (near && near.dist < 46 && player.inv.wood > 0) return 'E — feed the fire a log';
  if (near && near.dist < 52 && player.inv.berries >= 2) return 'R — roast berries over the fire';
  if (nearest) {
    const verb = { tree: 'chop wood', rock: 'break stone', bush: 'pick berries', tuft: 'pull fiber', driftwood: 'take driftwood' }[nearest.kind];
    return `E — ${verb}`;
  }
  if (player.hunger < 35 && (player.inv.berries > 0 || player.inv.roast > 0)) return 'R — eat before hunger bites';
  if (phaseOf(world) === 'dusk' && !near) return 'Craft a campfire before dark — key 1';
  if (phaseOf(world) === 'night' && !near) return 'Get to firelight — wolves hunt the dark';
  return null;
}

function step(dt) {
  const snap = input.read();
  if (snap.anyKey) initAudio();

  if (mode === 'title') {
    if (snap.anyKey && !shot) {
      newGame();
      mode = 'play';
    }
    return;
  }
  if (mode === 'over') {
    if (snap.anyKey && !shot) {
      newGame();
      mode = 'play';
    }
    return;
  }

  if (snap.clicked) {
    for (const b of craftButtons()) {
      if (snap.mouseX >= b.x && snap.mouseX <= b.x + b.w && snap.mouseY >= b.y && snap.mouseY <= b.y + b.h) {
        snap.craft = b.id;
      }
    }
  }

  const events = [];
  const phaseEvent = updateWorld(world, dt);
  if (phaseEvent === 'night') {
    summonPack(world, pack);
    events.push('night');
  } else if (phaseEvent === 'dawn') {
    scatterPack(pack);
    events.push('dawn');
  } else if (phaseEvent === 'dusk') {
    events.push('dusk');
  }

  updatePlayer(world, player, snap, dt, events);
  updateWolves(world, pack, player, dt, events);
  for (const e of events) playCue(e);

  const near = nearestLitFire(world, player.x, player.y);
  updateFireCrackle(near !== null && near.dist < 170, dt);

  if (player.dead) mode = 'over';
  updateCamera(camera, player);
}

function frame(nowMs) {
  requestAnimationFrame(frame);
  if (!frame.last) frame.last = nowMs;
  let dt = (nowMs - frame.last) / 1000;
  frame.last = nowMs;
  dt = Math.min(dt, 0.1);
  simTime += dt;
  // fixed-step simulation at 60 Hz so play feels the same everywhere
  frame.acc = (frame.acc || 0) + dt;
  while (frame.acc >= 1 / 60) {
    step(1 / 60);
    frame.acc -= 1 / 60;
  }
  drawWorld(ctx, world, player, pack, camera, simTime);
  if (mode === 'title') {
    drawTitle(ctx, world);
  } else {
    drawHud(ctx, world, player, currentHint());
    if (mode === 'over') drawGameOver(ctx, world, player);
  }
}

if (shot) stageShot();
else newGame();

// a small window for automated play-tests
window.__tidefall = {
  get state() {
    return {
      mode,
      day: world.day,
      phase: phaseOf(world),
      weather: world.weather,
      hp: Math.round(player.hp),
      hunger: Math.round(player.hunger),
      inv: { ...player.inv },
      hasSpear: player.hasSpear,
      crafts: player.craftsMade,
      fires: world.campfires.filter((f) => f.burn > 0).length,
      shelter: world.shelter !== null,
      wolves: pack.wolves.length,
      player: { x: Math.round(player.x), y: Math.round(player.y) },
    };
  },
};

requestAnimationFrame(frame);
