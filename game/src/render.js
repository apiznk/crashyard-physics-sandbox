// Everything the player sees: a dusk sky, the yard, the parts, the toolbar and the
// HUD, all drawn on one canvas. The palette stays disciplined: indigo dusk, one
// orange sun, teal ground, warm wood and red crates.
import { FIELD, PALETTE, STAR, TOOLBAR_Y, FONT } from './config.js';
import { TOOLS, TOOL_BOMB, TOOL_CLEAR, TOOL_QUAKE, TOOL_WIND } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';

const TOOL_W = 92;
const TOOL_H = 40;
const TOOL_GAP = 6;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;

  function drawSky(t) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, FIELD.groundY + 2);
    // The sun, low and orange over the yard.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(1060, 150, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 179, 71, 0.18)';
    ctx.beginPath();
    ctx.arc(1060, 150, 84, 0, Math.PI * 2);
    ctx.fill();
    // A few early stars up high.
    ctx.fillStyle = 'rgba(244, 239, 232, 0.7)';
    const stars = [[120, 60], [300, 110], [480, 46], [700, 80], [900, 50], [1180, 90], [210, 180], [820, 140]];
    for (const [x, y] of stars) {
      ctx.fillRect(x, y, 2, 2);
    }
    // Distant rooftops, one dark silhouette.
    ctx.fillStyle = PALETTE.hills;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.lineTo(0, 560);
    ctx.lineTo(90, 520);
    ctx.lineTo(180, 566);
    ctx.lineTo(300, 530);
    ctx.lineTo(420, 572);
    ctx.lineTo(560, 540);
    ctx.lineTo(700, 575);
    ctx.lineTo(860, 528);
    ctx.lineTo(1000, 570);
    ctx.lineTo(1140, 535);
    ctx.lineTo(1280, 568);
    ctx.lineTo(1280, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
    void t;
  }

  function drawStar(t, reached) {
    const pulse = 1 + Math.sin(t * 3) * 0.06;
    const r = STAR.r * pulse;
    ctx.save();
    ctx.translate(STAR.x, STAR.y);
    const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r + 30);
    glow.addColorStop(0, 'rgba(255, 217, 74, 0.4)');
    glow.addColorStop(1, 'rgba(255, 217, 74, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = reached ? '#fff3b0' : PALETTE.star;
    ctx.strokeStyle = '#a86f00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rr = i % 2 === 0 ? r : r * 0.45;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawGround(t, shake) {
    const wobble = shake > 0 ? Math.sin(t * 55) * 5 : 0;
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY + wobble, W, H - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundEdge;
    ctx.fillRect(0, FIELD.groundY + wobble, W, 6);
    // Faint hazard ticks along the floor.
    ctx.fillStyle = 'rgba(244, 239, 232, 0.12)';
    for (let x = 20; x < W; x += 80) {
      ctx.fillRect(x, FIELD.groundY + wobble + 16, 34, 4);
    }
  }

  /** The outward unit normal of the edge a -> b, pointing away from (cx, cy). */
  function edgeNormal(a, b, cx, cy) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    let nx = dy / len;
    let ny = -dx / len;
    const mx = (a.x + b.x) / 2 - cx;
    const my = (a.y + b.y) / 2 - cy;
    if (nx * mx + ny * my < 0) {
      nx = -nx;
      ny = -ny;
    }
    return { x: nx, y: ny };
  }

  function drawBeam(p, q, color, edge, thick) {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate((p.x + q.x) / 2, (p.y + q.y) / 2);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-len / 2, -thick, len, thick * 2, thick);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(-len / 2 + 6, -thick + 2, len - 12, 3);
    ctx.restore();
  }

  function drawBody(body) {
    const ps = body.particles;
    if (body.kind === 'plank' || body.kind === 'girder') {
      const c = body.kind === 'plank' ? PALETTE.plank : PALETTE.girder;
      const e = body.kind === 'plank' ? PALETTE.plankEdge : PALETTE.girderEdge;
      drawBeam(ps[0], ps[1], c, e, 7);
      return;
    }
    if (body.kind === 'crate') {
      // The dots sit 6 px inside the faces (their radius), so the drawn quad is
      // pushed out to the faces: each corner moves along the diagonal of its two
      // edges' outward normals, far enough that each face lands on its dots.
      const [tl, tr, br, bl] = ps;
      const corners = [tl, tr, br, bl];
      const cx = (tl.x + tr.x + br.x + bl.x) / 4;
      const cy = (tl.y + tr.y + br.y + bl.y) / 4;
      const expanded = corners.map((c, i) => {
        const prev = corners[(i + 3) % 4];
        const next = corners[(i + 1) % 4];
        const n1 = edgeNormal(prev, c, cx, cy);
        const n2 = edgeNormal(c, next, cx, cy);
        const dot = n1.x * n2.x + n1.y * n2.y;
        const k = 6 / (1 + dot);
        const ox = (n1.x + n2.x) * k;
        const oy = (n1.y + n2.y) * k;
        return { x: c.x + ox, y: c.y + oy };
      });
      const [etl, etr, ebr, ebl] = expanded;
      ctx.fillStyle = PALETTE.crate;
      ctx.strokeStyle = PALETTE.crateEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(etl.x, etl.y);
      ctx.lineTo(etr.x, etr.y);
      ctx.lineTo(ebr.x, ebr.y);
      ctx.lineTo(ebl.x, ebl.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(143, 42, 36, 0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(etl.x, etl.y);
      ctx.lineTo(ebr.x, ebr.y);
      ctx.moveTo(etr.x, etr.y);
      ctx.lineTo(ebl.x, ebl.y);
      ctx.stroke();
      return;
    }
    if (body.kind === 'ball' || body.kind === 'wheel') {
      const p = ps[0];
      const isWheel = body.kind === 'wheel';
      ctx.fillStyle = isWheel ? PALETTE.wheel : PALETTE.ball;
      ctx.strokeStyle = isWheel ? '#1d6f96' : '#8a6d00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (isWheel) {
        ctx.strokeStyle = '#123f52';
        ctx.beginPath();
        for (let i = 0; i < 3; i += 1) {
          const a = (i * Math.PI) / 3 + 0.4;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r);
        }
        ctx.stroke();
        ctx.fillStyle = '#123f52';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.arc(p.x - 5, p.y - 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }
    if (body.kind === 'rope' || body.kind === 'wrecker') {
      ctx.strokeStyle = body.kind === 'rope' ? PALETTE.rope : '#c8ccd4';
      ctx.lineWidth = body.kind === 'rope' ? 3 : 4;
      ctx.beginPath();
      ctx.moveTo(ps[0].x, ps[0].y);
      for (let i = 1; i < ps.length; i += 1) ctx.lineTo(ps[i].x, ps[i].y);
      ctx.stroke();
      const last = ps[ps.length - 1];
      if (body.kind === 'rope') {
        ctx.fillStyle = PALETTE.ball;
        ctx.beginPath();
        ctx.arc(last.x, last.y, last.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = PALETTE.wrecker;
        ctx.strokeStyle = PALETTE.wreckerEdge;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(last.x, last.y, last.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.arc(last.x - 8, last.y - 9, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // The ceiling mount the chain hangs from.
      ctx.fillStyle = '#5a6675';
      ctx.fillRect(ps[0].x - 12, 34, 24, 10);
      return;
    }
  }

  function drawFx(fx) {
    for (const f of fx) {
      const a = Math.max(0, f.life / f.max);
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      if (f.kind === 'confetti') {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate((f.spin || 0) * (f.max - f.life));
        ctx.fillRect(-f.size / 2, -f.size / 4, f.size, f.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.size * (1.6 - a * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawFlash(flash) {
    if (!flash) return;
    const a = flash.life / flash.max;
    const g = ctx.createRadialGradient(flash.x, flash.y, 4, flash.x, flash.y, 190);
    g.addColorStop(0, `rgba(255, 240, 180, ${0.9 * a})`);
    g.addColorStop(0.4, `rgba(255, 140, 60, ${0.55 * a})`);
    g.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(flash.x, flash.y, 190, 0, Math.PI * 2);
    ctx.fill();
  }

  function toolRect(index) {
    const total = TOOLS.length * (TOOL_W + TOOL_GAP) - TOOL_GAP;
    const x0 = (W - total) / 2;
    return { x: x0 + index * (TOOL_W + TOOL_GAP), y: TOOLBAR_Y + 4, w: TOOL_W, h: TOOL_H };
  }

  function drawToolbar(world) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, TOOLBAR_Y, W, H - TOOLBAR_Y);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, TOOLBAR_Y, W, 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    TOOLS.forEach((tool, i) => {
      const r = toolRect(i);
      const selected = world.tool === tool.id;
      const danger = tool.id === TOOL_BOMB || tool.id === TOOL_QUAKE;
      ctx.fillStyle = selected ? PALETTE.accent : danger ? '#4a2020' : '#262038';
      ctx.strokeStyle = selected ? '#fff3b0' : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = selected ? '#241a10' : PALETTE.text;
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(tool.label, r.x + r.w / 2, r.y + 15);
      ctx.fillStyle = selected ? '#5a4318' : PALETTE.muted;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(`[${tool.key}]`, r.x + r.w / 2, r.y + 31);
    });
    // Wind state: the button reads ON while it blows.
    if (world.sim.wind !== 0) {
      const r = toolRect(TOOLS.findIndex((t) => t.id === TOOL_WIND));
      ctx.fillStyle = '#123f52';
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(world.windDir > 0 ? 'WIND >>' : '<< WIND', r.x + r.w / 2, r.y + r.h + 8);
    }
  }

  function drawHud(world) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 30px ${FONT}`;
    ctx.fillText('CRASHYARD', 24, 44);
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Build it. Break it.', 24, 66);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 17px ${FONT}`;
    const heightLine = `Best height ${world.heightBest.toFixed(1)} m  ·  Parts ${world.bodies.length}  ·  Chaos ${world.chaos}`;
    ctx.fillText(heightLine, W - 24, 40);
    ctx.fillStyle = world.starReached ? '#fff3b0' : PALETTE.star;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(world.starReached ? '★ STAR REACHED ★' : 'Reach the star: build up to it!', W - 24, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('M mute  ·  P pause  ·  drag with Grab to throw parts around', 24, 96);
    if (world.banner) {
      const a = Math.min(1, (world.banner.life / world.banner.max) * 2);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#241a10';
      ctx.font = `800 30px ${FONT}`;
      const tw = ctx.measureText(world.banner.text).width;
      ctx.fillStyle = 'rgba(255, 217, 74, 0.92)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - tw / 2 - 22, 128, tw + 44, 52, 12);
      ctx.fill();
      ctx.fillStyle = '#241a10';
      ctx.fillText(world.banner.text, W / 2, 163);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(20, 12, 40, 0.55)';
    ctx.fillRect(0, 0, W, FIELD.groundY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 84px ${FONT}`;
    ctx.fillText('CRASHYARD', W / 2, 250);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('Build it. Break it.', W / 2, 296);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Pick a tool below, stack planks, crates and balls into a tower,', W / 2, 352);
    ctx.fillText('touch the golden star — then blow the whole thing sky-high.', W / 2, 382);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Click anywhere to start  ·  1–0 pick tools  ·  Grab drags parts  ·  Bomb, Wind and Quake break things', W / 2, 430);
    ctx.textAlign = 'left';
    void world;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 12, 40, 0.55)';
    ctx.fillRect(0, 0, W, FIELD.groundY);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 56px ${FONT}`;
    ctx.fillText('PAUSED', W / 2, 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P or click to keep building.', W / 2, 372);
    ctx.textAlign = 'left';
  }

  function draw(world, screen) {
    const t = world.sim.time;
    ctx.clearRect(0, 0, W, H);
    drawSky(t);
    drawStar(t, world.starReached);
    drawGround(t, world.sim.shake);
    for (const body of world.bodies) drawBody(body);
    drawFx(world.fx);
    drawFlash(world.flash);
    drawToolbar(world);
    drawHud(world);
    if (screen === SCREEN_TITLE) drawTitle(world);
    if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, toolRect };
}
