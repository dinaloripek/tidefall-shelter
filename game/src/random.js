// Deterministic randomness: the same seed always grows the same island,
// so screenshots and play-tests are repeatable.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngRange(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function rngInt(rng, lo, hi) {
  return Math.floor(rngRange(rng, lo, hi + 1));
}

export function rngPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A coarse value-noise field, sampled smoothly — used for the island's
// height so the shoreline curves instead of snapping to a grid.
export function makeNoiseField(rng, cellsX, cellsY) {
  const grid = [];
  for (let y = 0; y <= cellsY; y++) {
    const row = [];
    for (let x = 0; x <= cellsX; x++) row.push(rng());
    grid.push(row);
  }
  return function sample(u, v) {
    const gx = Math.min(cellsX - 0.001, Math.max(0, u * cellsX));
    const gy = Math.min(cellsY - 0.001, Math.max(0, v * cellsY));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0][x0];
    const b = grid[y0][x0 + 1];
    const c = grid[y0 + 1][x0];
    const d = grid[y0 + 1][x0 + 1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
