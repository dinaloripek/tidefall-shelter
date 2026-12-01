// The survivor: movement, gathering, eating, crafting and the spear swing.
// Hunger is the quiet clock; health only falls when hunger or wolves win.

import {
  TILE, WORLD_W, WORLD_H, PLAYER_SPEED, PLAYER_SHALLOW_SPEED, PLAYER_RAIN_SPEED,
  PLAYER_RADIUS, GATHER_RANGE, SWING_RANGE, SWING_ARC, SWING_COOLDOWN,
  SPEAR_DAMAGE, FIST_DAMAGE, HUNGER_MAX, HUNGER_DRAIN, STARVE_DAMAGE,
  BERRY_HUNGER, ROAST_HUNGER, ROAST_HEAL, FIRE_HEAL, FIRE_REFUEL, RECIPES,
} from './config.js';
import {
  TILE_SHALLOW, tileAt, isWalkable, nearestLitFire, fireLightRadius,
  buildCampfire, buildShelter, gatherFromNode, setBanner,
} from './world.js';

export function makePlayer(x, y) {
  return {
    x, y,
    hp: 100,
    hunger: 100,
    facing: Math.PI / 2, // facing down-screen at spawn
    swingT: 0,           // seconds left in the current swing
    swingCooldown: 0,
    hurtT: 0,            // brief red flash after a bite
    inv: { wood: 0, stone: 0, berries: 0, fiber: 0, roast: 0 },
    hasSpear: false,
    craftsMade: 0,
    dead: false,
  };
}

export function canAfford(player, recipe) {
  return Object.entries(recipe.cost).every(([item, n]) => player.inv[item] >= n);
}

function payCost(player, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) player.inv[item] -= n;
}

// One simulation step for the player. `input` comes from input.js;
// `events` collects sound cues for main.js to play.
export function updatePlayer(world, player, input, dt, events) {
  if (player.dead) return;

  // --- movement, with water and rain slowing the step
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    player.facing = Math.atan2(dy, dx);
    let speed = PLAYER_SPEED;
    if (tileAt(world, player.x, player.y) === TILE_SHALLOW) speed = PLAYER_SHALLOW_SPEED;
    else if (world.weather === 'rain' && !nearShelter(world, player)) speed = PLAYER_RAIN_SPEED;
    tryMove(world, player, dx * speed * dt, 0);
    tryMove(world, player, 0, dy * speed * dt);
  }

  // --- hunger and health
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN * dt);
  if (player.hunger <= 0) player.hp -= STARVE_DAMAGE * dt;
  const near = nearestLitFire(world, player.x, player.y);
  const byFire = near !== null && near.dist <= fireLightRadius(world) * 0.55;
  if (byFire && player.hunger > 0) player.hp += FIRE_HEAL * dt;
  if (nearShelter(world, player) && player.hunger > 0) player.hp += FIRE_HEAL * 1.8 * dt;
  player.hp = Math.min(100, player.hp);
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
    events.push('death');
    return;
  }

  player.swingT = Math.max(0, player.swingT - dt);
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  player.hurtT = Math.max(0, player.hurtT - dt);

  if (input.gather) doGather(world, player, events);
  if (input.eat) doEat(world, player, events);
  if (input.swing) doSwing(player, events);
  if (input.craft) doCraft(world, player, input.craft, events);
}

function tryMove(world, player, mx, my) {
  const nx = player.x + mx;
  const ny = player.y + my;
  const r = PLAYER_RADIUS;
  const corners = [
    [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
  ];
  if (corners.every(([cx, cy]) => isWalkable(world, cx, cy))) {
    player.x = Math.min(WORLD_W * TILE - r, Math.max(r, nx));
    player.y = Math.min(WORLD_H * TILE - r, Math.max(r, ny));
  }
}

export function nearShelter(world, player) {
  return world.shelter !== null
    && Math.hypot(world.shelter.x - player.x, world.shelter.y - player.y) < 64;
}

function doGather(world, player, events) {
  // Standing by a fire with wood in hand feeds the fire instead.
  const near = nearestLitFire(world, player.x, player.y);
  if (near && near.dist < 46 && player.inv.wood > 0) {
    player.inv.wood -= 1;
    near.fire.burn += FIRE_REFUEL;
    setBanner(world, 'You feed the fire a log.', 2);
    events.push('craft');
    return;
  }
  let best = null;
  let bestDist = GATHER_RANGE;
  for (const node of world.nodes) {
    if (node.hp <= 0) continue;
    const d = Math.hypot(node.x - player.x, node.y - player.y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  if (!best) return;
  player.facing = Math.atan2(best.y - player.y, best.x - player.x);
  const got = gatherFromNode(best);
  player.inv[got.item] += got.count;
  events.push('gather');
  if (got.depleted) events.push('pickup');
}

function doEat(world, player, events) {
  // By a fire, raw berries become roast berries first — worth the walk.
  const near = nearestLitFire(world, player.x, player.y);
  if (near && near.dist < 52 && player.inv.berries >= 2) {
    player.inv.berries -= 2;
    player.inv.roast += 1;
    setBanner(world, 'Berries roast over the fire.', 2);
    events.push('craft');
    return;
  }
  if (player.inv.roast > 0) {
    player.inv.roast -= 1;
    player.hunger = Math.min(HUNGER_MAX, player.hunger + ROAST_HUNGER);
    player.hp = Math.min(100, player.hp + ROAST_HEAL);
    events.push('eat');
  } else if (player.inv.berries > 0) {
    player.inv.berries -= 1;
    player.hunger = Math.min(HUNGER_MAX, player.hunger + BERRY_HUNGER);
    events.push('eat');
  }
}

function doSwing(player, events) {
  if (player.swingCooldown > 0) return;
  player.swingT = 0.22;
  player.swingCooldown = SWING_COOLDOWN;
  events.push('swing');
}

// Returns true when the wolf at (wx, wy) is inside the current swing.
export function swingHits(player, wx, wy) {
  if (player.swingT <= 0) return false;
  const d = Math.hypot(wx - player.x, wy - player.y);
  if (d > SWING_RANGE) return false;
  let diff = Math.atan2(wy - player.y, wx - player.x) - player.facing;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) <= SWING_ARC / 2;
}

export function swingDamage(player) {
  return player.hasSpear ? SPEAR_DAMAGE : FIST_DAMAGE;
}

function doCraft(world, player, recipeId, events) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || !canAfford(player, recipe)) {
    events.push('denied');
    return;
  }
  if (recipeId === 'spear' && player.hasSpear) { events.push('denied'); return; }
  if (recipeId === 'shelter' && world.shelter) { events.push('denied'); return; }
  payCost(player, recipe);
  player.craftsMade += 1;
  const bx = player.x + Math.cos(player.facing) * 30;
  const by = player.y + Math.sin(player.facing) * 30;
  if (recipeId === 'campfire') {
    buildCampfire(world, bx, by);
    setBanner(world, 'Campfire lit. Stay in its light tonight.', 3);
  } else if (recipeId === 'shelter') {
    buildShelter(world, bx, by);
    setBanner(world, 'Shelter raised against the weather.', 3);
  } else if (recipeId === 'spear') {
    player.hasSpear = true;
    setBanner(world, 'Spear in hand. Two hits drive a wolf off.', 3);
  }
  events.push('craft');
}
