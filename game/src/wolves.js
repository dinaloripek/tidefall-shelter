// The night wolves: they prowl the edge of the firelight, lunge when the
// player strays from it, and flee at dawn or after taking spear hits.

import {
  TILE, WORLD_W, WORLD_H, WOLF_SPEED, WOLF_LUNGE_SPEED, WOLF_HP,
  WOLF_BITE, WOLF_BITE_COOLDOWN, WOLVES_FIRST_NIGHT, WOLVES_MAX,
} from './config.js';
import { isWalkable, insideFirelight, fireLightRadius, nearestLitFire } from './world.js';
import { swingHits, swingDamage } from './player.js';
import { rngRange } from './random.js';

export function makeWolfPack() {
  return { wolves: [], spawnedForDay: 0 };
}

function spawnWolf(world, pack) {
  const rng = world.rng;
  // Wolves slip in from the treeline at the island's dark edges.
  for (let tries = 0; tries < 40; tries++) {
    const edge = Math.floor(rng() * 4);
    const along = rng();
    let x = 0;
    let y = 0;
    if (edge === 0) { x = along * WORLD_W * TILE; y = TILE * 2; }
    if (edge === 1) { x = along * WORLD_W * TILE; y = (WORLD_H - 2) * TILE; }
    if (edge === 2) { x = TILE * 2; y = along * WORLD_H * TILE; }
    if (edge === 3) { x = (WORLD_W - 2) * TILE; y = along * WORLD_H * TILE; }
    if (!isWalkable(world, x, y)) continue;
    pack.wolves.push({
      x, y, hp: WOLF_HP, state: 'prowl', angle: 0,
      biteCooldown: 0, lungeT: 0, lungeDir: 0, hurtT: 0,
      circleDir: rng() < 0.5 ? -1 : 1, gait: rngRange(rng, 0, 6),
    });
    return;
  }
}

// Called when night falls: tonight's pack size grows with each survived day.
export function summonPack(world, pack) {
  if (pack.spawnedForDay === world.day) return;
  pack.spawnedForDay = world.day;
  const count = Math.min(WOLVES_MAX, WOLVES_FIRST_NIGHT + (world.day - 1));
  for (let i = 0; i < count; i++) spawnWolf(world, pack);
}

export function updateWolves(world, pack, player, dt, events) {
  const survivors = [];
  for (const wolf of pack.wolves) {
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    wolf.hurtT = Math.max(0, wolf.hurtT - dt);
    wolf.gait += dt * 9;

    // Spear hits land first, so a good swing can stop a lunge.
    if (wolf.state !== 'flee' && swingHits(player, wolf.x, wolf.y)) {
      wolf.hp -= swingDamage(player);
      wolf.hurtT = 0.25;
      const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      wolf.x += Math.cos(away) * 26;
      wolf.y += Math.sin(away) * 26;
      events.push('hit');
      if (wolf.hp <= 0) {
        wolf.state = 'flee';
        events.push('wolfFlee');
      }
    }

    const toPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const playerSafe = insideFirelight(world, player.x, player.y);

    if (wolf.state === 'flee') {
      moveToward(world, wolf, wolf.x + (wolf.x - player.x), wolf.y + (wolf.y - player.y), WOLF_LUNGE_SPEED * 0.8, dt);
      if (toPlayer > 700 || !isWalkable(world, wolf.x, wolf.y)) continue;
    } else if (wolf.state === 'lunge') {
      wolf.lungeT -= dt;
      wolf.x += Math.cos(wolf.lungeDir) * WOLF_LUNGE_SPEED * dt;
      wolf.y += Math.sin(wolf.lungeDir) * WOLF_LUNGE_SPEED * dt;
      if (toPlayer < 26 && wolf.biteCooldown <= 0 && !player.dead) {
        player.hp -= WOLF_BITE;
        player.hurtT = 0.3;
        wolf.biteCooldown = WOLF_BITE_COOLDOWN;
        events.push('bite');
      }
      if (wolf.lungeT <= 0) wolf.state = 'prowl';
    } else if (playerSafe) {
      // Circle just outside the firelight, eyes on the player, waiting.
      const near = nearestLitFire(world, player.x, player.y);
      const cx = near ? near.fire.x : player.x;
      const cy = near ? near.fire.y : player.y;
      const ringR = fireLightRadius(world) + 26;
      const a = Math.atan2(wolf.y - cy, wolf.x - cx) + wolf.circleDir * dt * 0.35;
      moveToward(world, wolf, cx + Math.cos(a) * ringR, cy + Math.sin(a) * ringR, WOLF_SPEED, dt);
      wolf.angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
      if (world.rng() < dt * 0.05) events.push('growl');
    } else {
      // The player is out in the dark: close in, then lunge.
      wolf.angle = Math.atan2(player.y - wolf.y, player.x - wolf.x);
      if (toPlayer < 120 && wolf.biteCooldown <= 0) {
        wolf.state = 'lunge';
        wolf.lungeT = 0.42;
        wolf.lungeDir = wolf.angle;
        events.push('growl');
      } else {
        moveToward(world, wolf, player.x, player.y, WOLF_SPEED, dt);
      }
    }
    survivors.push(wolf);
  }
  pack.wolves = survivors;
}

function moveToward(world, wolf, tx, ty, speed, dt) {
  const dx = tx - wolf.x;
  const dy = ty - wolf.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return;
  wolf.angle = Math.atan2(dy, dx);
  const nx = wolf.x + (dx / d) * speed * dt;
  const ny = wolf.y + (dy / d) * speed * dt;
  if (isWalkable(world, nx, ny)) {
    wolf.x = nx;
    wolf.y = ny;
  } else if (isWalkable(world, nx, wolf.y)) {
    wolf.x = nx;
  } else if (isWalkable(world, wolf.x, ny)) {
    wolf.y = ny;
  }
}

// At dawn the pack melts back into the trees.
export function scatterPack(pack) {
  for (const wolf of pack.wolves) wolf.state = 'flee';
}
