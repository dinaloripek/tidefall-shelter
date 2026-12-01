// The island itself: terrain, resource nodes, the day/night clock,
// weather, and the things the player builds on it.

import {
  TILE, WORLD_W, WORLD_H, DAY_LEN, DUSK_LEN, CYCLE_LEN,
  FIRE_BURN, FIRE_LIGHT, FIRE_LIGHT_RAIN, RAIN_BURN_MULT, NODE_RESPAWN,
} from './config.js';
import { makeRng, makeNoiseField, rngRange, rngInt } from './random.js';

export const TILE_DEEP = 0;
export const TILE_SHALLOW = 1;
export const TILE_SAND = 2;
export const TILE_GRASS = 3;
export const TILE_FOREST = 4;

export function generateIsland(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const noise = makeNoiseField(rng, 9, 7);
  const tiles = [];
  for (let ty = 0; ty < WORLD_H; ty++) {
    const row = [];
    for (let tx = 0; tx < WORLD_W; tx++) {
      const u = tx / (WORLD_W - 1);
      const v = ty / (WORLD_H - 1);
      // Height falls off toward the edges so water rings the island.
      const edge = Math.min(u, 1 - u, v, 1 - v) * 2;
      const h = noise(u, v) * 0.72 + Math.min(1, edge * 1.6) * 0.42;
      let tile = TILE_DEEP;
      if (h > 0.86) tile = TILE_FOREST;
      else if (h > 0.62) tile = TILE_GRASS;
      else if (h > 0.5) tile = TILE_SAND;
      else if (h > 0.4) tile = TILE_SHALLOW;
      row.push(tile);
    }
    tiles.push(row);
  }

  const world = {
    seed,
    tiles,
    nodes: [],       // gatherable things: trees, rocks, bushes, tufts, driftwood
    campfires: [],   // { x, y, burn } — burn counts down in seconds
    shelter: null,   // { x, y } once built
    clock: 6,        // seconds into the cycle; starts just after dawn
    day: 1,
    weather: 'clear',
    weatherTimer: rngRange(rng, 40, 90),
    rng,
    banner: null,    // { text, until } — short message at the top of the screen
    elapsed: 0,
  };

  scatterNodes(world, rng);
  return world;
}

function scatterNodes(world, rng) {
  const put = (kind, count, allowed, hp, yieldItem, yieldCount) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 60) {
      const tx = rngInt(rng, 1, WORLD_W - 2);
      const ty = rngInt(rng, 1, WORLD_H - 2);
      if (!allowed.includes(world.tiles[ty][tx])) continue;
      const x = tx * TILE + TILE / 2 + rngRange(rng, -7, 7);
      const y = ty * TILE + TILE / 2 + rngRange(rng, -7, 7);
      if (world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 30)) continue;
      world.nodes.push({
        kind, x, y, hp, maxHp: hp, yieldItem, yieldCount,
        respawn: 0, sway: rngRange(rng, 0, Math.PI * 2),
      });
      placed++;
    }
  };
  put('tree', 46, [TILE_GRASS, TILE_FOREST], 3, 'wood', 2);
  put('rock', 26, [TILE_GRASS, TILE_FOREST, TILE_SAND], 3, 'stone', 2);
  put('bush', 20, [TILE_GRASS, TILE_FOREST], 2, 'berries', 2);
  put('tuft', 30, [TILE_GRASS, TILE_SAND], 1, 'fiber', 2);
  put('driftwood', 12, [TILE_SAND], 1, 'wood', 1);
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TILE_DEEP;
  return world.tiles[ty][tx];
}

export function isWalkable(world, x, y) {
  return tileAt(world, x, y) !== TILE_DEEP;
}

export function phaseOf(world) {
  if (world.clock < DAY_LEN) return 'day';
  if (world.clock < DAY_LEN + DUSK_LEN) return 'dusk';
  return 'night';
}

// 0 at midday, 1 in deep night — drives the darkness overlay.
export function darknessOf(world) {
  const phase = phaseOf(world);
  if (phase === 'day') return 0;
  if (phase === 'night') return 1;
  return (world.clock - DAY_LEN) / DUSK_LEN;
}

export function fireLightRadius(world) {
  return world.weather === 'rain' ? FIRE_LIGHT_RAIN : FIRE_LIGHT;
}

export function nearestLitFire(world, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const fire of world.campfires) {
    if (fire.burn <= 0) continue;
    const d = Math.hypot(fire.x - x, fire.y - y);
    if (d < bestDist) { bestDist = d; best = fire; }
  }
  return best ? { fire: best, dist: bestDist } : null;
}

export function insideFirelight(world, x, y) {
  const near = nearestLitFire(world, x, y);
  return near !== null && near.dist <= fireLightRadius(world);
}

export function buildCampfire(world, x, y) {
  world.campfires.push({ x, y, burn: FIRE_BURN });
}

export function buildShelter(world, x, y) {
  world.shelter = { x, y };
}

export function setBanner(world, text, seconds = 4) {
  world.banner = { text, until: world.elapsed + seconds };
}

// Advances the clock, weather, fires and node regrowth by dt seconds.
// Returns an event string when the phase flips ('dusk' | 'night' | 'dawn').
export function updateWorld(world, dt) {
  world.elapsed += dt;
  const before = phaseOf(world);
  world.clock += dt;
  if (world.clock >= CYCLE_LEN) {
    world.clock -= CYCLE_LEN;
    world.day += 1;
  }
  const after = phaseOf(world);
  let event = null;
  if (before !== after) {
    event = after === 'day' ? 'dawn' : after;
    if (event === 'dusk') setBanner(world, 'Dusk is falling — get a fire lit.');
    if (event === 'night') setBanner(world, 'Night. The wolves are coming.');
    if (event === 'dawn') setBanner(world, `Dawn of day ${world.day}. You made it.`);
  }

  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    world.weather = world.weather === 'rain' ? 'clear' : (world.rng() < 0.45 ? 'rain' : 'clear');
    world.weatherTimer = world.weather === 'rain' ? rngRange(world.rng, 18, 34) : rngRange(world.rng, 45, 100);
    if (world.weather === 'rain') setBanner(world, 'Rain sweeps in off the tide.', 3);
  }

  const burnRate = world.weather === 'rain' ? RAIN_BURN_MULT : 1;
  for (const fire of world.campfires) {
    if (fire.burn > 0) fire.burn = Math.max(0, fire.burn - dt * burnRate);
  }

  for (const node of world.nodes) {
    if (node.hp <= 0 && node.respawn > 0) {
      node.respawn -= dt;
      if (node.respawn <= 0) node.hp = node.maxHp;
    }
  }
  return event;
}

export function gatherFromNode(node) {
  node.hp -= 1;
  if (node.hp <= 0) node.respawn = NODE_RESPAWN;
  return { item: node.yieldItem, count: node.yieldCount, depleted: node.hp <= 0 };
}
