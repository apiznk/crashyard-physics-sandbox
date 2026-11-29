// Mouse, touch and keyboard: clicks on the toolbar pick a tool, clicks on the yard
// use it, and the grab tool drags parts around by their nearest particle.
import { FIELD } from './config.js';
import { TOOLS, TOOL_BOMB, TOOL_CLEAR, TOOL_ERASER, TOOL_GRAB, TOOL_QUAKE, TOOL_WIND, bodyNear, detonate, particleNear, placePart, quake, removeBody, toggleWind } from './world.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

export function createInput(canvas, world, onConfirm, onPause) {
  const actions = { value: 0 };
  let grabbed = null;
  let mouse = { x: 0, y: 0, down: false };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function toolbarHit(p, toolRect) {
    for (let i = 0; i < TOOLS.length; i += 1) {
      const r = toolRect(i);
      if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return TOOLS[i];
    }
    return null;
  }

  function useTool(p, toolRect) {
    const hit = toolbarHit(p, toolRect);
    if (hit) {
      if (hit.id === TOOL_CLEAR) {
        for (const b of [...world.bodies]) removeBody(world, b);
        world.chaos = 0;
        world.heightBest = 0;
        world.starReached = false;
        return;
      }
      if (hit.id === TOOL_QUAKE) {
        quake(world);
        return;
      }
      if (hit.id === TOOL_WIND) {
        toggleWind(world);
        return;
      }
      world.tool = hit.id;
      return;
    }
    if (world.tool === TOOL_BOMB) {
      detonate(world, p.x, p.y);
      return;
    }
    if (world.tool === TOOL_ERASER) {
      const body = bodyNear(world, p.x, p.y, 40);
      if (body) removeBody(world, body);
      return;
    }
    if (world.tool === TOOL_GRAB) {
      grabbed = particleNear(world, p.x, p.y, 60);
      return;
    }
    placePart(world, world.tool, p.x, p.y);
  }

  canvas.addEventListener('pointerdown', (event) => {
    const p = toWorld(event);
    mouse = { x: p.x, y: p.y, down: true };
    canvas.setPointerCapture(event.pointerId);
    if (onConfirm) onConfirm(p);
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toWorld(event);
    mouse.x = p.x;
    mouse.y = p.y;
    if (grabbed) {
      // Drag the particle most of the way to the pointer each frame; the links follow.
      grabbed.x += (p.x - grabbed.x) * 0.5;
      grabbed.y += (p.y - grabbed.y) * 0.5;
      grabbed.px = grabbed.x;
      grabbed.py = grabbed.y;
    }
  });

  function release() {
    mouse.down = false;
    grabbed = null;
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toUpperCase();
    const tool = TOOLS.find((t) => t.key.toUpperCase() === key);
    if (tool) {
      if (tool.id === TOOL_QUAKE) quake(world);
      else if (tool.id === TOOL_WIND) toggleWind(world);
      else if (tool.id === TOOL_CLEAR) {
        for (const b of [...world.bodies]) removeBody(world, b);
        world.chaos = 0;
        world.heightBest = 0;
        world.starReached = false;
      } else world.tool = tool.id;
      return;
    }
    if (event.key === ' ' || event.key === 'Enter') actions.value |= ACTION_CONFIRM;
    if (key === 'P') actions.value |= ACTION_PAUSE;
    if (key === 'M') {
      import('./audio.js').then((m) => m.toggleMute()).catch(() => {});
    }
  });

  return {
    takeActions() {
      const v = actions.value;
      actions.value = 0;
      return v;
    },
    /** Apply the current tool at a world point (used by the click-to-start handler). */
    applyAt(p, toolRect) {
      useTool(p, toolRect);
    },
  };
}
