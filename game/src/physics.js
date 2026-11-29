// A small verlet physics core: particles, distance links (rigid sticks and slack
// ropes), solid segments for beams and box edges, and collisions against the ground,
// the walls and other particles. No library, no network. Bodies are built in world.js
// out of these pieces; this file only moves dots and keeps them apart.

export const GRAVITY = 2200;

/** The whole simulation: one flat list of particles, links and solid segments. */
export function makeSim(width, height, groundY) {
  return {
    width,
    height,
    groundY,
    particles: [],
    links: [],
    segments: [],
    wind: 0, // horizontal acceleration while the wind blows
    shake: 0, // remaining quake seconds; the ground wobbles while it runs
    time: 0,
  };
}

/** A dot with a radius and an inverse mass (0 = pinned, never moves). `fric` is how
 * much of a slide a contact kills: crates grip (0.9), balls roll (0.1). */
export function addParticle(sim, x, y, r, invMass, bodyId) {
  const p = { x, y, px: x, py: y, r, invMass, body: bodyId ?? -1, rest: 0.15, touch: 0, support: 0, fric: 0.5 };
  sim.particles.push(p);
  return p;
}

/**
 * A distance link between two particles. Rigid when stiff is 1; a rope when slack is
 * true, which only pulls when the pair is stretched past its rest length.
 */
export function addLink(sim, a, b, stiff, slack) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const link = { a, b, rest: Math.hypot(dx, dy), stiff: stiff ?? 1, slack: !!slack };
  sim.links.push(link);
  return link;
}

/** A solid edge (a plank's spine, a crate's side) other particles bounce off. */
export function addSegment(sim, a, b, bodyId) {
  const seg = { a, b, body: bodyId ?? -1 };
  sim.segments.push(seg);
  return seg;
}

function solveLink(link) {
  const { a, b } = link;
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  if (link.slack && dist <= link.rest) return;
  const diff = ((dist - link.rest) / dist) * link.stiff;
  const sum = a.invMass + b.invMass;
  if (sum === 0) return;
  const wa = a.invMass / sum;
  const wb = b.invMass / sum;
  dx *= diff;
  dy *= diff;
  a.x += dx * wa;
  a.y += dy * wa;
  b.x -= dx * wb;
  b.y -= dy * wb;
}

/** Push overlapping particles apart, weighted by inverse mass. Same-body pairs skip.
 * A sweep on x keeps it cheap: only neighbours within the largest diameter are tested. */
function collideParticles(sim) {
  const ps = sim.particles;
  const order = ps.map((_, i) => i).sort((a, b) => ps[a].x - ps[b].x);
  for (let ii = 0; ii < order.length; ii += 1) {
    const a = ps[order[ii]];
    for (let jj = ii + 1; jj < order.length; jj += 1) {
      const b = ps[order[jj]];
      if (b.x - a.x > 44) break;
      if (a.body === b.body) continue;
      // A ghost particle (a crate frame dot) never collides dot-to-dot: crates
      // touch face-to-face through their segments, and dot-to-dot contact between
      // stacked faces overlaps by the radii and launches the stack sideways.
      if (a.ghost || b.ghost) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const rr = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (rr - d) / d;
      const sum = a.invMass + b.invMass;
      if (sum === 0) continue;
      const wa = a.invMass / sum;
      const wb = b.invMass / sum;
      a.x -= dx * push * wa;
      a.y -= dy * push * wa;
      b.x += dx * push * wb;
      b.y += dy * push * wb;
    }
  }
}

/** The face's share of the mass in a particle-vs-segment contact, 0 to 1. */
function wSegShare(wP, seg) {
  const wSeg = (seg.a.invMass + seg.b.invMass) / 2;
  const tot = wP + wSeg;
  return tot === 0 ? 0 : wSeg / tot;
}

/** Push particles out of solid segments (plank spines, crate edges). The particle
 * moves the whole penetration: a half push lets a loaded stack compress until
 * parts tunnel through the face below. Each contact also halves the particle's
 * slide along the segment, which is the friction that stops a stacked crate
 * creeping sideways forever. */
function collideSegments(sim) {
  const ps = sim.particles;
  for (const seg of sim.segments) {
    const ax = seg.a.x;
    const ay = seg.a.y;
    const abx = seg.b.x - ax;
    const aby = seg.b.y - ay;
    const len2 = abx * abx + aby * aby || 1;
    const slen = Math.sqrt(len2);
    const tx = abx / slen;
    const ty = aby / slen;
    // The segment's normal, for telling which side a particle came from.
    const nx0 = -ty;
    const ny0 = tx;
    const minX = Math.min(ax, seg.b.x) - 30;
    const maxX = Math.max(ax, seg.b.x) + 30;
    const minY = Math.min(ay, seg.b.y) - 30;
    const maxY = Math.max(ay, seg.b.y) + 30;
    for (const p of ps) {
      if (p.body === seg.body) continue;
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 >= p.r * p.r || d2 === 0) continue;
      const d = Math.sqrt(d2);
      // A part that crossed the face's line since the last substep would be
      // pushed on through by the closest-point rule, so when it crossed the
      // interior of the face, push it back to the side it came from instead:
      // a loaded plank end cannot tunnel through the crate below it.
      const sideNow = (p.x - ax) * nx0 + (p.y - ay) * ny0;
      const sidePrev = (p.px - ax) * nx0 + (p.py - ay) * ny0;
      let nx;
      let ny;
      if (t > 0.1 && t < 0.9 && sideNow * sidePrev < 0 && Math.abs(sideNow) < p.r) {
        const s = sidePrev > 0 ? 1 : -1;
        const back = p.r - Math.abs(sideNow);
        nx = nx0 * s;
        ny = ny0 * s;
        p.x += nx * back;
        p.y += ny * back;
      } else {
        nx = dx / d;
        ny = dy / d;
        const depth = p.r - d;
        p.x += nx * depth;
        p.y += ny * depth;
        // And the face gives way a little, so a heavy ball can shove a wall
        // instead of just resting against it. The give grows with the face's
        // share of the mass, squared, so a heavy ball moves a wall while
        // two equal parts barely yield to each other. The ball's own rebound
        // loses exactly what the face gains: momentum, transferred.
        const share = wSegShare(p.invMass, seg);
        const give = depth * 0.8 * share * share;
        seg.a.x -= nx * give;
        seg.a.y -= ny * give;
        seg.b.x -= nx * give;
        seg.b.y -= ny * give;
        p.px += nx * give;
        p.py += ny * give;
      }
      // Both sides of a face contact count as supported: the dot resting on the
      // face, and the face being pressed on.
      p.support = 1;
      seg.a.support = 1;
      seg.b.support = 1;
      // Friction: keep the push's normal response, kill the slide along the face
      // by the particle's own grip: crates stick, balls keep rolling.
      if (p.invMass > 0) {
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vt = vx * tx + vy * ty;
        const vn = vx * nx + vy * ny;
        const keep = 1 - (p.fric ?? 0.5);
        const nvx = nx * vn + tx * vt * keep;
        const nvy = ny * vn + ty * vt * keep;
        p.px = p.x - nvx;
        p.py = p.y - nvy;
      }
    }
  }
}

/** The ground (wobbling during a quake), the side walls and the ceiling. */
function collideBounds(sim, p) {
  const g = sim.groundY + (sim.shake > 0 ? Math.sin(sim.time * 55) * 5 : 0);
  if (p.y + p.r > g) {
    p.y = g - p.r;
    // Friction: most of the sideways motion dies on contact, by the dot's grip.
    const vx = (p.x - p.px) * (1 - (p.fric ?? 0.5));
    p.px = p.x - vx;
    // Restitution: a hard landing bounces a little, mostly for balls.
    const vy = p.y - p.py;
    if (vy > 2) p.py = p.y + vy * p.rest;
    p.touch = 1;
  }
  if (p.x - p.r < 0) p.x = p.r;
  if (p.x + p.r > sim.width) p.x = sim.width - p.r;
  if (p.y - p.r < 0) {
    p.y = p.r;
    p.py = p.y;
  }
}

/** One fixed step: two substeps, so penetrations stay small and the links and the
 * contacts converge together instead of fighting each other. */
export function stepSim(sim, dt) {
  const sub = dt / 2;
  for (let s = 0; s < 2; s += 1) {
    const damp = 0.998;
    for (const p of sim.particles) {
      p.touch = 0;
      p.support = 0;
      if (p.invMass === 0) continue;
      let vx = (p.x - p.px) * damp;
      let vy = (p.y - p.py) * damp;
      // A safety cap: no particle ever moves more than 25 px in a substep, so even
      // a bad spawn can rattle, never launch.
      const sp = Math.hypot(vx, vy);
      if (sp > 25) {
        vx = (vx / sp) * 25;
        vy = (vy / sp) * 25;
      }
      p.px = p.x;
      p.py = p.y;
      p.x += vx + sim.wind * sub * sub;
      p.y += vy + GRAVITY * sub * sub;
    }
    // Relax the links.
    for (let i = 0; i < 6; i += 1) {
      for (const link of sim.links) solveLink(link);
    }
    collideParticles(sim);
    collideSegments(sim);
    for (const p of sim.particles) {
      if (p.invMass > 0) collideBounds(sim, p);
    }
  }
  sim.time += dt;
  if (sim.shake > 0) sim.shake -= dt;
}

/** A particle's current speed, in pixels per second, for thuds and chaos scoring. */
export function particleSpeed(p, dt) {
  return Math.hypot(p.x - p.px, p.y - p.py) / dt;
}
