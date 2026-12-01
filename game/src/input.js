// Keyboard and mouse, translated into one small input snapshot per frame.
// Craft buttons are clickable too; main.js asks which button a click hit.

import { RECIPES } from './config.js';

export function makeInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // one-shot actions, cleared each frame
  const input = {
    left: false, right: false, up: false, down: false,
    gather: false, eat: false, swing: false, craft: null,
    mouseX: -1, mouseY: -1, clicked: false, anyKey: false,
  };

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    pressed.add(k);
    input.anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', () => {
    input.clicked = true;
    input.anyKey = true;
  });

  // Reads the current snapshot and clears the one-shot actions.
  input.read = () => {
    input.left = keys.has('a') || keys.has('arrowleft');
    input.right = keys.has('d') || keys.has('arrowright');
    input.up = keys.has('w') || keys.has('arrowup');
    input.down = keys.has('s') || keys.has('arrowdown');
    input.gather = pressed.has('e');
    input.eat = pressed.has('r');
    input.swing = pressed.has(' ') || pressed.has('f');
    input.craft = null;
    for (const recipe of RECIPES) {
      if (pressed.has(recipe.key)) input.craft = recipe.id;
    }
    pressed.clear();
    const snapshot = { ...input };
    input.clicked = false;
    input.anyKey = false;
    return snapshot;
  };

  return input;
}
