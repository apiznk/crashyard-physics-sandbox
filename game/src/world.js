// The world: what the player builds, what happens to it, and the score. Bodies are
// built from the physics core's particles, links and segments; tools place them, the
// bomb / quake / wind / wrecking ball break them, and the star is the goal: touch it
// with anything you built and the yard erupts.
import { FIELD, MAX_BODIES, STAR, STEP, TOOLBAR_Y } from './config.js';
import { createRandom } from './random.js';
import { GRAVITY, addLink, addParticle, addSegment, makeSim, particleSpeed, stepSim } from './physics.js';
import { soundBoom, soundPlace, soundStar, soundThud } from './audio.js';

export const TOOL_PLANK = 'plank';
export const TOOL_GIRDER = 'girder';
export const TOOL_CRATE = 'crate';
export const TOOL_BALL = 'ball';
export const TOOL_WHEEL = 'wheel';
export const TOOL_ROPE = 'rope';
export const TOOL_WRECKER = 'wrecker';
export const TOOL_BOMB = 'bomb';
export const TOOL_WIND = 'wind';
export const TOOL_QUAKE = 'quake';
export const TOOL_GRAB = 'grab';
export const TOOL_ERASER = 'eraser';
export const TOOL_CLEAR = 'clear';

/** The toolbar, left to right: id, label, keyboard key. */
export const TOOLS = [
  { id: TOOL_PLANK, label: 'Plank', key: '1' },
  { id: TOOL_GIRDER, label: 'Girder', key: '2' },
  { id: TOOL_CRATE, label: 'Crate', key: '3' },
  { id: TOOL_BALL, label: 'Ball', key: '4' },
  { id: TOOL_WHEEL, label: 'Wheel', key: '5' },
  { id: TOOL_ROPE, label: 'Rope', key: '6' },
  { id: TOOL_WRECKER, label: 'Wrecker', key: '7' },
  { id: TOOL_BOMB, label: 'Bomb', key: '8' },
  { id: TOOL_WIND, label: 'Wind', key: '9' },
  { id: TOOL_QUAKE, label: 'Quake', key: '0' },
  { id: TOOL_GRAB, label: 'Grab', key: 'G' },
  { id: TOOL_ERASER, label: 'Erase', key: 'E' },
  { id: TOOL_CLEAR, label: 'Clear', key: 'C' },
];

const PLANK_LEN = 120;
const GIRDER_LEN = 200;
const CRATE = 54;

/** One placed thing: its particles, its kind, where it was born (for chaos scoring). */
function newBody(world, kind, particles) {
  const body = { id: world.nextBodyId, kind, particles, bornX: 0, bornY: 0, born: world.sim.time };
  world.nextBodyId += 1;
  let sx = 0;
  let sy = 0;
  for (const p of particles) {
    sx += p.x;
    sy += p.y;
  }
  body.bornX = sx / particles.length;
  body.bornY = sy / particles.length;
  world.bodies.push(body);
  if (world.bodies.length > MAX_BODIES) {
    // The oldest loose body goes, so a long session never slows the sim down.
    const old = world.bodies.find((b) => b.kind !== TOOL_ROPE && b.kind !== TOOL_WRECKER);
    if (old) removeBody(world, old);
  }
  return body;
}

export function removeBody(world, body) {
  const sim = world.sim;
  const keep = (p) => !body.particles.includes(p);
  sim.particles = sim.particles.filter(keep);
  sim.links = sim.links.filter((l) => keep(l.a) && keep(l.b));
  sim.segments = sim.segments.filter((s) => keep(s.a) && keep(s.b));
  world.bodies = world.bodies.filter((b) => b !== body);
}

/** A beam: two end particles and one rigid link, its spine a solid segment. Two
 * particles, no middle dot: a middle dot would wedge into the gap between two
 * crates below and pry them apart, where a beam just rests on top of them. */
function beamBody(world, x, y, len, kind, invMass, angle) {
  const sim = world.sim;
  const id = world.nextBodyId;
  const ca = Math.cos(angle || 0);
  const sa = Math.sin(angle || 0);
  const hx = (len / 2) * ca;
  const hy = (len / 2) * sa;
  const a = addParticle(sim, x - hx, y - hy, 7, invMass, id);
  const b = addParticle(sim, x + hx, y + hy, 7, invMass, id);
  addLink(sim, a, b, 1);
  addSegment(sim, a, b, id);
  return newBody(world, kind, [a, b]);
}

/**
 * A crate: four corners and two dots on each edge, all linked into a rigid frame
 * (perimeter chains plus both diagonals). The edge dots are the point: a crate
 * rests face-to-face on the crate below through four contact points, instead of
 * balancing corner-on-corner and sliding off.
 */
function crateBody(world, x, y) {
  const sim = world.sim;
  const id = world.nextBodyId;
  const h = CRATE / 2;
  const tl = addParticle(sim, x - h, y - h, 2, 1, id);
  const tr = addParticle(sim, x + h, y - h, 2, 1, id);
  const br = addParticle(sim, x + h, y + h, 2, 1, id);
  const bl = addParticle(sim, x - h, y + h, 2, 1, id);
  const edge = (p, q, t) => addParticle(sim, p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, 6, 1, id);
  const t1 = edge(tl, tr, 1 / 3);
  const t2 = edge(tl, tr, 2 / 3);
  const r1 = edge(tr, br, 1 / 3);
  const r2 = edge(tr, br, 2 / 3);
  const b1 = edge(br, bl, 1 / 3);
  const b2 = edge(br, bl, 2 / 3);
  const l1 = edge(bl, tl, 1 / 3);
  const l2 = edge(bl, tl, 2 / 3);
  const parts = [tl, tr, br, bl, t1, t2, r1, r2, b1, b2, l1, l2];
  // Ghost dots: the frame touches the world through its segments, never dot-to-dot.
  // And crates grip: a stacked crate sticks where it lands instead of sliding.
  for (const p of parts) {
    p.ghost = true;
    p.fric = 0.9;
  }
  // Perimeter chains, then both diagonals: the frame cannot shear.
  for (const [p, q] of [
    [tl, t1], [t1, t2], [t2, tr],
    [tr, r1], [r1, r2], [r2, br],
    [br, b1], [b1, b2], [b2, bl],
    [bl, l1], [l1, l2], [l2, tl],
    [tl, br], [tr, bl],
  ]) addLink(sim, p, q, 1);
  for (const [p, q] of [[tl, tr], [tr, br], [br, bl], [bl, tl]]) addSegment(sim, p, q, id);
  return newBody(world, 'crate', [tl, tr, br, bl, t1, t2, r1, r2, b1, b2, l1, l2]);
}

function ballBody(world, x, y, r, invMass, kind) {
  const sim = world.sim;
  const p = addParticle(sim, x, y, r, invMass, world.nextBodyId);
  p.rest = kind === 'ball' ? 0.55 : 0.35;
  p.fric = kind === 'ball' ? 0.1 : 0.05;
  return newBody(world, kind, [p]);
}

/** A rope: a pinned anchor where clicked, then a slack chain with a weight at the end. */
function ropeBody(world, x, y) {
  const sim = world.sim;
  const id = world.nextBodyId;
  const anchor = addParticle(sim, x, y, 4, 0, id);
  let prev = anchor;
  const parts = [anchor];
  for (let i = 1; i <= 5; i += 1) {
    const p = addParticle(sim, x, y + i * 22, 4, 1, id);
    addLink(sim, prev, p, 1, true);
    prev = p;
    parts.push(p);
  }
  const weight = addParticle(sim, x, y + 6 * 22, 10, 0.7, id);
  weight.rest = 0.3;
  addLink(sim, prev, weight, 1, true);
  parts.push(weight);
  return newBody(world, 'rope', parts);
}

/** A wrecking ball: a pinned mount on the top beam, a long slack chain, a heavy
 * steel ball. It starts pulled back 50 degrees and let go, so it swings down
 * through whatever stands under the mount. */
function wreckerBody(world, x, swing) {
  const sim = world.sim;
  const id = world.nextBodyId;
  const LINKS = 18;
  const LINK_LEN = 28;
  const reach = (LINKS + 1) * LINK_LEN;
  const anchor = addParticle(sim, x, 42, 4, 0, id);
  // The ball starts pulled back, the chain a straight line out to it; the links
  // are slack, so the ball falls into its swing and the chain snaps taut.
  const ang = swing ? -0.9 : 0;
  const bx = x + Math.sin(ang) * reach;
  const by = 42 + Math.cos(ang) * reach;
  let prev = anchor;
  const parts = [anchor];
  for (let i = 1; i <= LINKS; i += 1) {
    const t = i / (LINKS + 1);
    const p = addParticle(sim, x + (bx - x) * t, 42 + (by - 42) * t, 4, 1, id);
    addLink(sim, prev, p, 1, true);
    prev = p;
    parts.push(p);
  }
  const ball = addParticle(sim, bx, by, 26, 0.22, id);
  ball.rest = 0.25;
  addLink(sim, prev, ball, 1, true);
  parts.push(ball);
  return newBody(world, 'wrecker', parts);
}

/** Place one part of the named tool at (x, y). Returns the body, or null. */
export function placePart(world, tool, x, y) {
  if (y > TOOLBAR_Y - 8) return null;
  // Never spawn a part overlapping the ground: a deep spawn overlap corrects
  // into a launch, so each tool clamps to its own resting height.
  const ground = FIELD.groundY;
  if (tool === TOOL_CRATE) y = Math.min(y, ground - CRATE / 2 - 7);
  else if (tool === TOOL_PLANK || tool === TOOL_GIRDER) y = Math.min(y, ground - 7);
  else if (tool === TOOL_BALL) y = Math.min(y, ground - 16);
  else if (tool === TOOL_WHEEL) y = Math.min(y, ground - 22);
  else if (tool === TOOL_ROPE) y = Math.min(y, ground - 160);
  let body = null;
  if (tool === TOOL_PLANK) body = beamBody(world, x, y, PLANK_LEN, 'plank', 1, (world.random() - 0.5) * 0.08);
  else if (tool === TOOL_GIRDER) body = beamBody(world, x, y, GIRDER_LEN, 'girder', 0.55, 0);
  else if (tool === TOOL_CRATE) body = crateBody(world, x, y);
  else if (tool === TOOL_BALL) body = ballBody(world, x, y, 16, 1, 'ball');
  else if (tool === TOOL_WHEEL) body = ballBody(world, x, y, 22, 0.8, 'wheel');
  else if (tool === TOOL_ROPE) body = ropeBody(world, x, y);
  else if (tool === TOOL_WRECKER) body = wreckerBody(world, x, true);
  if (body) soundPlace();
  return body;
}

/** The nearest body whose any particle is within `radius` of (x, y). */
export function bodyNear(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const body of world.bodies) {
    for (const p of body.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = body;
      }
    }
  }
  return best;
}

/** The nearest free (unpinned) particle to (x, y), for the grab tool. */
export function particleNear(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const p of world.sim.particles) {
    if (p.invMass === 0) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** A bomb at (x, y): a radial shove, a flash, smoke, and a chaos snapshot. */
export function detonate(world, x, y) {
  const sim = world.sim;
  const R = 260;
  for (const p of sim.particles) {
    if (p.invMass === 0) continue;
    const dx = p.x - x;
    const dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R || d === 0) continue;
    const push = (1 - d / R) * 620;
    p.px -= (dx / d) * push * (1 / 60);
    p.py -= (dy / d) * push * (1 / 60);
  }
  world.flash = { x, y, life: 0.25, max: 0.25 };
  for (let i = 0; i < 26; i += 1) {
    const a = world.random() * Math.PI * 2;
    const sp = 40 + world.random() * 160;
    world.fx.push({
      kind: 'smoke', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0.7 + world.random() * 0.6, max: 1.3, size: 8 + world.random() * 14, color: '#8d8578',
    });
  }
  snapshotChaos(world);
  soundBoom();
}

/** A quake: the ground wobbles for a second and everything rattles loose. */
export function quake(world) {
  world.sim.shake = 1.0;
  for (const p of world.sim.particles) {
    if (p.invMass === 0) continue;
    p.px -= (world.random() - 0.5) * 14;
  }
  snapshotChaos(world);
  soundThud(true);
}

/** Wind on or off; while on it blows toward the side it was last set to. */
export function toggleWind(world) {
  if (world.sim.wind === 0) world.sim.wind = world.windDir * 620;
  else world.sim.wind = 0;
  return world.sim.wind !== 0;
}

/** Remember where every body is now, so the chaos score can count what moved. */
function snapshotChaos(world) {
  world.chaosAt = world.sim.time;
  world.chaosSnap = new Map(world.bodies.map((b) => [b.id, { x: b.bornX, y: b.bornY }]));
  // Re-centre each snapshot on the body's current centre, not its birthplace.
  for (const b of world.bodies) {
    let sx = 0;
    let sy = 0;
    for (const p of b.particles) {
      sx += p.x;
      sy += p.y;
    }
    world.chaosSnap.set(b.id, { x: sx / b.particles.length, y: sy / b.particles.length });
  }
}

/** Count the bodies a smash threw around, once the dust has had a moment to fly. */
function settleChaos(world) {
  if (!world.chaosSnap || world.sim.time - world.chaosAt < 1.5) return;
  let moved = 0;
  for (const b of world.bodies) {
    const snap = world.chaosSnap.get(b.id);
    if (!snap) continue;
    let sx = 0;
    let sy = 0;
    for (const p of b.particles) {
      sx += p.x;
      sy += p.y;
    }
    const dx = sx / b.particles.length - snap.x;
    const dy = sy / b.particles.length - snap.y;
    if (Math.hypot(dx, dy) > 70) moved += 1;
  }
  if (moved > 0) {
    world.chaos += moved * 10;
    world.banner = { text: `+${moved * 10} CHAOS! ${moved} part${moved === 1 ? '' : 's'} thrown`, life: 2.2, max: 2.2 };
  }
  world.chaosSnap = null;
}

export function createWorld(seed) {
  const world = {
    sim: makeSim(FIELD.width, FIELD.height, FIELD.groundY),
    random: createRandom(seed ?? 7),
    bodies: [],
    nextBodyId: 1,
    fx: [],
    flash: null,
    banner: null,
    tool: TOOL_PLANK,
    windDir: 1,
    heightBest: 0,
    chaos: 0,
    starReached: false,
    starTime: 0,
    chaosAt: 0,
    chaosSnap: null,
    thudAt: 0,
  };
  return world;
}

/** A fresh yard: nothing built, the star waiting, the score at zero. */
export function resetWorld(world, seed) {
  const fresh = createWorld(seed);
  for (const k of Object.keys(fresh)) world[k] = fresh[k];
}

/** Confetti from the star, in the yard's own colours. */
function celebrate(world) {
  world.starReached = true;
  world.starTime = world.sim.time;
  world.banner = { text: 'STAR REACHED! Now smash it all down!', life: 3.5, max: 3.5 };
  const colours = ['#ffd94a', '#ff5a4e', '#4fc3f7', '#7CFC9A', '#ff9de2'];
  for (let i = 0; i < 90; i += 1) {
    const a = world.random() * Math.PI * 2;
    const sp = 120 + world.random() * 320;
    world.fx.push({
      kind: 'confetti', x: STAR.x, y: STAR.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140,
      life: 1.6 + world.random() * 1.2, max: 2.8, size: 4 + world.random() * 5,
      color: colours[i % colours.length], spin: world.random() * 9,
    });
  }
  soundStar();
}

/** One fixed step: the sim, the star check, the scores, the effects. */
export function stepWorld(world, dt) {
  stepSim(world.sim, dt);
  // Settle damping: a crate, plank or girder creeping slower than 50 px/s while
  // resting on something is at rest in all but name. Halve its velocities, so
  // the solver's numerical creep dies instead of walking a stack sideways a
  // fraction of a pixel at a time. Balls, wheels, ropes and the wrecking ball
  // are never damped: a swinging ball must be free to build up speed, and a
  // rolling ball must be free to roll.
  for (const b of world.bodies) {
    if (b.kind !== 'crate' && b.kind !== 'plank' && b.kind !== 'girder') continue;
    let slow = true;
    let resting = false;
    for (const p of b.particles) {
      if (p.touch || p.support) resting = true;
      if (particleSpeed(p, dt) > 50) {
        slow = false;
        break;
      }
    }
    if (!slow || !resting) continue;
    for (const p of b.particles) {
      if (p.invMass === 0) continue;
      p.px = p.x - (p.x - p.px) * 0.5;
      p.py = p.y - (p.y - p.py) * 0.5;
    }
  }
  // Best height: the highest any built particle has ever reached, in metres (40 px = 1 m).
  for (const b of world.bodies) {
    if (b.kind === 'rope' || b.kind === 'wrecker') continue;
    for (const p of b.particles) {
      const h = (FIELD.groundY - p.y) / 40;
      if (h > world.heightBest) world.heightBest = h;
    }
  }
  // The star: any built particle inside its glow counts.
  if (!world.starReached) {
    for (const b of world.bodies) {
      if (b.kind === 'rope' || b.kind === 'wrecker') continue;
      for (const p of b.particles) {
        if (Math.hypot(p.x - STAR.x, p.y - STAR.y) < STAR.r + p.r) {
          celebrate(world);
          break;
        }
      }
      if (world.starReached) break;
    }
  }
  settleChaos(world);
  // Thuds: the loudest impact this step, throttled so a collapse is a rumble, not a buzz.
  let loudest = 0;
  for (const p of world.sim.particles) {
    if (p.touch) {
      const sp = particleSpeed(p, dt);
      if (sp > loudest) loudest = sp;
    }
  }
  if (loudest > 420 && world.sim.time - world.thudAt > 0.12) {
    world.thudAt = world.sim.time;
    soundThud(loudest > 900);
  }
  // Effects age and fade.
  for (const f of world.fx) {
    f.life -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += (f.kind === 'confetti' ? 500 : -30) * dt;
    f.vx *= 0.995;
  }
  world.fx = world.fx.filter((f) => f.life > 0);
  if (world.flash) {
    world.flash.life -= dt;
    if (world.flash.life <= 0) world.flash = null;
  }
  if (world.banner) {
    world.banner.life -= dt;
    if (world.banner.life <= 0) world.banner = null;
  }
  void GRAVITY;
}

// ---------------------------------------------------------------- scripted builds
// The screenshot scenes build with the same placePart the player uses, so every
// staged frame is a real game state, not a drawing.

/**
 * A pyramid of crates: each row narrower than the one below, every upper crate
 * resting on two faces below it. A pyramid cannot tip the way a plank tower
 * can, so it stands for the screenshots and for a player learning the game.
 */
export function buildPyramid(world, rows, cx) {
  const base = FIELD.groundY - CRATE / 2 - 7;
  const step = CRATE + 6;
  for (let row = 0; row < rows; row += 1) {
    const count = rows - row;
    const y = base - row * step;
    for (let i = 0; i < count; i += 1) {
      crateBody(world, cx + (i - (count - 1) / 2) * (CRATE + 14), y);
    }
  }
  // A plank across the base and a ball on the peak, so the scene reads as built.
  beamBody(world, cx, base - CRATE / 2 - 7, 110, 'plank', 1, 0);
  placePart(world, TOOL_BALL, cx, base - (rows - 1) * step - CRATE / 2 - 7 - 23);
  return base - rows * step;
}

/** A crate wall three wide and three high, for the wrecking ball to meet. */
export function buildWall(world, cx) {
  const base = FIELD.groundY - CRATE / 2 - 7;
  // Rows one dot-radius clear: the wall settles straight down, never pops.
  for (let row = 0; row < 3; row += 1) {
    for (let col = -1; col <= 1; col += 1) {
      crateBody(world, cx + col * (CRATE + 14), base - row * (CRATE + 6));
    }
  }
  placePart(world, TOOL_PLANK, cx, base - 2 * (CRATE + 6) - CRATE / 2 - 7);
}
