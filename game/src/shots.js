// The screenshot scenes behind ?shot=build|collapse|star|wreck. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, building with the same
// placePart the player uses and breaking with the same bomb, quake and wrecking ball,
// so the frame is what a short game really looks like and the same seed always gives
// the same frame.
import { FIELD, STEP } from './config.js';
import { buildPyramid, buildWall, detonate, placePart, quake, resetWorld, TOOL_BALL, TOOL_WRECKER, stepWorld } from './world.js';
import { SCREEN_PLAY } from './render.js';

const SEED = 7;

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  if (name === 'collapse') {
    resetWorld(world, SEED);
    buildPyramid(world, 4, 560);
    for (let i = 0; i < 40; i += 1) stepWorld(world, STEP);
    quake(world);
    detonate(world, 560, 560);
    for (let i = 0; i < 55; i += 1) stepWorld(world, STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'star') {
    resetWorld(world, SEED);
    buildPyramid(world, 5, 640);
    for (let i = 0; i < 120; i += 1) stepWorld(world, STEP);
    // Drop a ball through the star's glow to set it off, then let the confetti fly.
    placePart(world, TOOL_BALL, 640, 40);
    for (let i = 0; i < 200 && !world.starReached; i += 1) stepWorld(world, STEP);
    for (let i = 0; i < 30; i += 1) stepWorld(world, STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'wreck') {
    resetWorld(world, SEED);
    buildWall(world, 700);
    placePart(world, TOOL_WRECKER, 700, 0);
    // The ball reaches the wall about 45 steps in; catch it just as it plows in.
    for (let i = 0; i < 52; i += 1) stepWorld(world, STEP);
    return { screen: SCREEN_PLAY };
  }
  // The cover: a pyramid mid-build, a crate and a wheel waiting beside it.
  resetWorld(world, SEED);
  buildPyramid(world, 3, 560);
  placePart(world, 'crate', 800, FIELD.groundY - 34);
  placePart(world, 'wheel', 880, FIELD.groundY - 22);
  for (let i = 0; i < 50; i += 1) stepWorld(world, STEP);
  return { screen: SCREEN_PLAY };
}
