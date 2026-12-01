// Tidefall Shelter — every tuning number in one place, so the day/night
// rhythm and the gather → craft → danger loop can be read at a glance.

export const VIEW_W = 1280;
export const VIEW_H = 800;

export const TILE = 32;
export const WORLD_W = 56; // tiles across the island
export const WORLD_H = 40; // tiles down the island

// One full cycle: a working day, a short dusk warning, then the wolves.
export const DAY_LEN = 80;   // seconds of daylight
export const DUSK_LEN = 18;  // seconds of dusk before night
export const NIGHT_LEN = 52; // seconds of night
export const CYCLE_LEN = DAY_LEN + DUSK_LEN + NIGHT_LEN;

export const PLAYER_SPEED = 158;       // px per second on grass
export const PLAYER_SHALLOW_SPEED = 92; // wading slows you down
export const PLAYER_RAIN_SPEED = 128;   // rain makes footing heavy
export const PLAYER_RADIUS = 11;

export const GATHER_RANGE = 44;  // how close to a node you must stand
export const SWING_RANGE = 52;   // spear reach
export const SWING_ARC = 1.9;    // radians of swing sweep
export const SWING_COOLDOWN = 0.38;
export const SPEAR_DAMAGE = 2;
export const FIST_DAMAGE = 1;

export const HUNGER_MAX = 100;
export const HUNGER_DRAIN = 100 / 240; // a full belly lasts about four minutes
export const STARVE_DAMAGE = 2.2;      // health per second at zero hunger
export const BERRY_HUNGER = 18;        // raw berries
export const ROAST_HUNGER = 32;        // berries roasted at a campfire
export const ROAST_HEAL = 8;
export const FIRE_HEAL = 1.6;          // health per second resting by a fire

export const FIRE_BURN = 90;       // seconds a fresh campfire burns
export const FIRE_REFUEL = 35;     // seconds one log adds
export const FIRE_LIGHT = 158;     // light radius that holds wolves back
export const FIRE_LIGHT_RAIN = 112;
export const RAIN_BURN_MULT = 1.6; // rain eats the fire faster

export const WOLF_SPEED = 112;
export const WOLF_LUNGE_SPEED = 255;
export const WOLF_HP = 4;
export const WOLF_BITE = 8;
export const WOLF_BITE_COOLDOWN = 1.1;
export const WOLVES_FIRST_NIGHT = 2;
export const WOLVES_MAX = 6;

export const NODE_RESPAWN = 45; // seconds until a gathered node grows back

export const RECIPES = [
  { id: 'campfire', name: 'Campfire', key: '1', cost: { wood: 3, stone: 2 }, blurb: 'Light wolves will not cross.' },
  { id: 'shelter', name: 'Shelter', key: '2', cost: { wood: 6, fiber: 4 }, blurb: 'Rest here to mend faster.' },
  { id: 'spear', name: 'Spear', key: '3', cost: { wood: 2, stone: 1 }, blurb: 'Two hits drive a wolf off.' },
];

export const ITEM_NAMES = {
  wood: 'Wood',
  stone: 'Stone',
  berries: 'Berries',
  fiber: 'Fiber',
  roast: 'Roast berries',
};
