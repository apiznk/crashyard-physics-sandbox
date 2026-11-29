// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The golden star the player has to touch with anything they built. */
export const STAR = { x: 640, y: 118, r: 34 };

/** How many player bodies can exist at once; the oldest non-anchored body goes first. */
export const MAX_BODIES = 110;

/** A placed part's particles sit this far inside the toolbar strip, so nothing spawns under it. */
export const TOOLBAR_Y = 672;

export const PALETTE = {
  skyTop: '#241a4d',
  skyMid: '#6e3568',
  skyLow: '#e07856',
  sun: '#ffb347',
  hills: '#3a2350',
  ground: '#123f3a',
  groundEdge: '#1f7a6d',
  star: '#ffd94a',
  starGlow: 'rgba(255, 217, 74, 0.35)',
  plank: '#d99a4e',
  plankEdge: '#8a5a24',
  girder: '#9aa7b8',
  girderEdge: '#5a6675',
  crate: '#e5534b',
  crateEdge: '#8f2a24',
  ball: '#f2c94c',
  wheel: '#4fc3f7',
  rope: '#e8dcc3',
  wrecker: '#3c4450',
  wreckerEdge: '#14181d',
  panel: 'rgba(16, 14, 32, 0.82)',
  panelEdge: '#4a3f6e',
  text: '#f4efe8',
  muted: '#b9aec9',
  accent: '#ffb347',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best height is kept between visits (this browser only). */
export const BEST_KEY = 'crashyard.bestHeight';
