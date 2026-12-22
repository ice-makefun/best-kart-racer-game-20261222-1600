// All painting for Lantern Bay GP: the bay, the asphalt, market stalls,
// lantern strings, eight hand-drawn karts, particles, HUD, title and
// results. The camera rides behind the player with the heading up, so
// the bend, the item row and the rivals ahead are always in frame.

import {
  SAMPLES, TRACK_LENGTH, ROAD_HALF, START_S, SCENERY, LIGHT_STRINGS,
  BOOST_PADS, rowS, posAt, wrapS,
} from './track.js';
import { ITEMS, standings } from './karts.js';

export const W = 1280, H = 720;
const LANTERN_COLORS = ['#ffc93c', '#ff5a7a', '#54d8ff', '#ff8a3c'];
const AWNING = ['#ff5a3c', '#12b5a5', '#ffc93c', '#ff5a7a', '#3c78ff'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function circle(ctx, x, y, r, fill) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
}
export function fmtTime(t) {
  if (t === null || t === undefined) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 10] && n % 100 < 11 || n % 100 > 13
  ? (['th', 'st', 'nd', 'rd'][n % 10] || 'th') : 'th');

// ---- world ---------------------------------------------------------------

function drawGround(ctx, cam) {
  ctx.fillStyle = '#14532d';
  ctx.fillRect(cam.x - 1500, cam.y - 1500, 3000, 3000);
  // Mown patches and the harbour bay in the infield.
  for (let i = 0; i < 46; i++) {
    const x = Math.sin(i * 127.1) * 1250, y = Math.cos(i * 311.7) * 950;
    circle(ctx, x, y, 90 + (i % 5) * 42, i % 2 ? 'rgba(255,255,190,0.05)' : 'rgba(0,0,0,0.10)');
  }
  ctx.fillStyle = '#0e6e8c';
  ctx.beginPath(); ctx.ellipse(0, -40, 430, 300, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12809f';
  ctx.beginPath(); ctx.ellipse(-30, -70, 360, 240, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.75)'; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.ellipse(0, -40, 438, 308, 0.25, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'; ctx.lineWidth = 4;
  for (let i = 0; i < 9; i++) {
    const y = -240 + i * 52;
    ctx.beginPath();
    ctx.moveTo(-330 + (i % 3) * 60, y);
    ctx.quadraticCurveTo(0, y + 22, 330 - (i % 2) * 70, y);
    ctx.stroke();
  }
  // Sunset tint over the whole bay.
  const grad = ctx.createRadialGradient(cam.x, cam.y - 500, 200, cam.x, cam.y, 1500);
  grad.addColorStop(0, 'rgba(255,150,70,0.10)');
  grad.addColorStop(1, 'rgba(20,10,60,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - 1500, cam.y - 1500, 3000, 3000);
}

function roadPath(ctx) {
  ctx.beginPath();
  SAMPLES.forEach((p, i) => {
    if (i % 3) return;
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawRoad(ctx, state) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  roadPath(ctx);
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = ROAD_HALF * 2 + 30; ctx.stroke();
  // Alternating coral / cream kerbs.
  for (let i = 0; i < SAMPLES.length; i += 6) {
    const a = SAMPLES[i], b = SAMPLES[(i + 6) % SAMPLES.length];
    ctx.strokeStyle = (i / 6) % 2 ? '#ff5a3c' : '#f5eedd';
    ctx.lineWidth = 17;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * (ROAD_HALF + 7), a.y + a.ny * side * (ROAD_HALF + 7));
      ctx.lineTo(b.x + b.nx * side * (ROAD_HALF + 7), b.y + b.ny * side * (ROAD_HALF + 7));
      ctx.stroke();
    }
  }
  roadPath(ctx);
  ctx.strokeStyle = '#3a4152'; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  roadPath(ctx);
  ctx.strokeStyle = '#454e63'; ctx.lineWidth = ROAD_HALF * 2 - 46; ctx.stroke();
  // Edge lines and centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    SAMPLES.forEach((p, i) => {
      if (i % 3) return;
      const x = p.x + p.nx * side * (ROAD_HALF - 9), y = p.y + p.ny * side * (ROAD_HALF - 9);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.closePath(); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,220,120,0.9)';
  for (let s = 0; s < TRACK_LENGTH; s += 92) {
    const p = posAt(s, 0);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.fillRect(-22, -3.5, 44, 7); ctx.restore();
  }
  drawStartLine(ctx);
  drawBoostPads(ctx, state.time);
  drawGridSlots(ctx);
}

function drawStartLine(ctx) {
  const p = posAt(START_S, 0);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
  const rows = 3, cols = 12, cw = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#14161c' : '#ffffff';
    ctx.fillRect(-13 + r * 13, -ROAD_HALF + c * cw, 13, cw);
  }
  // Gantry posts + banner across the line.
  ctx.fillStyle = '#7a2d12';
  ctx.fillRect(-10, -ROAD_HALF - 34, 20, 34);
  ctx.fillRect(-10, ROAD_HALF, 20, 34);
  ctx.restore();
  // Banner text reads to the approaching driver.
  const a = posAt(START_S + 36, -ROAD_HALF - 8), b = posAt(START_S + 36, ROAD_HALF + 8);
  ctx.save();
  ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  ctx.fillStyle = '#c63c2d';
  rr(ctx, -ROAD_HALF - 10, -26, ROAD_HALF * 2 + 20, 40, 8); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('★ LANTERN BAY GP ★', 0, -5);
  ctx.restore();
}

function drawGridSlots(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4;
  for (let slot = 0; slot < 8; slot++) {
    const row = Math.floor(slot / 2), col = slot % 2;
    const p = posAt(START_S - 70 - row * 92, col === 0 ? -46 : 46);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.strokeRect(-42, -34, 84, 68);
    ctx.restore();
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    const p = posAt(rowS(pad.frac), pad.d);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = `rgba(255,90,60,${0.30 * pulse})`;
    rr(ctx, -46, -40, 92, 80, 12); ctx.fill();
    ctx.strokeStyle = '#ffb03c'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 28 - 12, -22); ctx.lineTo(i * 28 + 12, 0); ctx.lineTo(i * 28 - 12, 22);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawItemBoxes(ctx, state) {
  for (const box of state.boxes) {
    if (box.respawn > 0) continue;
    const p = posAt(box.s, box.d);
    const bob = Math.sin(state.time * 3.4 + box.d) * 4;
    ctx.save(); ctx.translate(p.x, p.y + bob * 0.2); ctx.rotate(state.time * 1.6 + box.d);
    ctx.shadowColor = '#54d8ff'; ctx.shadowBlur = 22;
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#aef3ff'); grad.addColorStop(0.5, '#2db9e8'); grad.addColorStop(1, '#7a4fd0');
    ctx.fillStyle = grad;
    rr(ctx, -19, -19, 38, 38, 9); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
    rr(ctx, -19, -19, 38, 38, 9); ctx.stroke();
    ctx.rotate(-(state.time * 1.6 + box.d));
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawCoconuts(ctx, state) {
  for (const hz of state.hazards) {
    const p = posAt(hz.s, hz.d);
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(3, 6, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
    circle(ctx, 0, 0, 19, '#8a5a2b');
    circle(ctx, -6, -6, 6, '#c98a4b');
    ctx.fillStyle = '#5d3a17';
    circle(ctx, -5, 3, 3, '#5d3a17'); circle(ctx, 5, 3, 3, '#5d3a17'); circle(ctx, 0, 9, 3, '#5d3a17');
    ctx.strokeStyle = '#2d9e5f'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -17); ctx.quadraticCurveTo(8, -28, 16, -26); ctx.stroke();
    ctx.restore();
  }
}

// ---- scenery --------------------------------------------------------------

function drawScenery(ctx, state, cam) {
  for (const item of SCENERY) {
    if (Math.hypot(item.x - cam.x, item.y - cam.y) > 1150) continue;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate(item.rot);
    ctx.scale(item.scale, item.scale);
    if (item.kind === 'palm') drawPalm(ctx, state.time, item.phase);
    else if (item.kind === 'stall') drawStall(ctx, AWNING[item.hue % AWNING.length]);
    else if (item.kind === 'house') drawHouse(ctx, item.hue);
    else if (item.kind === 'tree') drawTree(ctx, item.phase);
    else if (item.kind === 'lantern') drawLanternPole(ctx, LANTERN_COLORS[item.hue % 4], state.time, item.phase);
    else if (item.kind === 'grandstand') drawGrandstand(ctx, state.time);
    else if (item.kind === 'boat') drawBoat(ctx, item.hue, state.time, item.phase);
    ctx.restore();
  }
}

function drawPalm(ctx, time, phase) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(10, 12, 44, 18, 0.5, 0, Math.PI * 2); ctx.fill();
  circle(ctx, 0, 0, 9, '#8a5a2b');
  ctx.strokeStyle = '#1e7a46'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + Math.sin(time * 1.3 + phase) * 0.05;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * 34, Math.sin(a) * 34,
      Math.cos(a) * 58, Math.sin(a) * 58 + 10);
    ctx.stroke();
  }
  circle(ctx, -7, 6, 6, '#6b4423'); circle(ctx, 8, 7, 6, '#6b4423');
}

function drawTree(ctx, phase) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(8, 14, 42, 17, 0.4, 0, Math.PI * 2); ctx.fill();
  circle(ctx, 0, 0, 40, '#17663a');
  circle(ctx, -18, -12, 26, '#1e7a46');
  circle(ctx, 16, -16, 24, '#239152');
  circle(ctx, 4, 14, 22, '#1a6e3e');
  ctx.fillStyle = '#ffc93c';
  for (let i = 0; i < 6; i++) {
    const a = phase + i * 1.13;
    circle(ctx, Math.cos(a) * 26, Math.sin(a) * 24, 4, '#ffc93c');
  }
}

function drawStall(ctx, awning) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, -52, -30, 112, 74, 8); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  rr(ctx, -56, -38, 112, 76, 8); ctx.fill();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fff3d6' : awning;
    ctx.fillRect(-56 + i * (112 / 6), -38, 112 / 6, 76);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-56, 18, 112, 20);
  // Crates of lanterns and fruit beside the stall.
  const goods = ['#ffc93c', '#ff5a3c', '#54d8ff', '#ff5a7a'];
  for (let i = 0; i < 8; i++) {
    circle(ctx, -40 + (i % 4) * 26, 52 + Math.floor(i / 4) * 20, 9, goods[i % 4]);
  }
}

function drawHouse(ctx, hue) {
  const roofs = ['#c63c2d', '#7a4fd0', '#0e6e8c', '#c9762d', '#2d7a4f'];
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  rr(ctx, -58, -42, 124, 96, 6); ctx.fill();
  ctx.fillStyle = '#f0e2c4';
  rr(ctx, -62, -48, 124, 96, 6); ctx.fill();
  ctx.fillStyle = roofs[hue % roofs.length];
  rr(ctx, -52, -38, 104, 76, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 3;
  for (const yy of [-26, -13, 13, 26]) {
    ctx.beginPath(); ctx.moveTo(-50, yy); ctx.lineTo(50, yy); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,233,168,0.95)';
  rr(ctx, -38, -30, 20, 16, 3); ctx.fill();
  rr(ctx, 18, 14, 20, 16, 3); ctx.fill();
  circle(ctx, 30, -22, 7, '#ffe9a8');
}

function drawLanternPole(ctx, color, time, phase) {
  const flicker = 0.85 + Math.sin(time * 7 + phase) * 0.15;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(4, 8, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = color; ctx.shadowBlur = 26 * flicker;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(120,40,10,0.65)'; ctx.lineWidth = 2;
  for (const dx of [-8, 0, 8]) {
    ctx.beginPath(); ctx.moveTo(dx, -14); ctx.quadraticCurveTo(dx * 1.4, 0, dx, 14); ctx.stroke();
  }
  ctx.fillStyle = '#7a2d12';
  ctx.fillRect(-6, -20, 12, 5); ctx.fillRect(-6, 15, 12, 5);
}

function drawGrandstand(ctx, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, -190, -70, 392, 156, 12); ctx.fill();
  ctx.fillStyle = '#274b63';
  rr(ctx, -196, -78, 392, 156, 12); ctx.fill();
  const shirts = ['#ff5a3c', '#ffc93c', '#54d8ff', '#ff5a7a', '#ffffff', '#2d9e5f'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 26; i++) {
      const bounce = Math.sin(time * 5 + i * 0.9 + row) * 2.2;
      circle(ctx, -176 + i * 14.4, -56 + row * 27 + bounce, 6,
        shirts[(i + row * 3) % shirts.length]);
    }
  }
  ctx.fillStyle = '#c63c2d';
  rr(ctx, -196, -98, 392, 26, 8); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN BAY CROWD', 0, -84);
}

function drawBoat(ctx, hue, time, phase) {
  const bob = Math.sin(time * 1.6 + phase) * 3;
  ctx.translate(0, bob);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 16, 52, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = AWNING[hue % AWNING.length];
  ctx.beginPath();
  ctx.moveTo(-48, 0); ctx.lineTo(38, -14); ctx.lineTo(56, 0); ctx.lineTo(38, 15); ctx.lineTo(-48, 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff8ea';
  ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(2, -52); ctx.lineTo(34, -4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a2d12'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(2, 2); ctx.lineTo(2, -54); ctx.stroke();
  circle(ctx, 2, -58, 7, '#ffc93c');
}

function drawLightStrings(ctx, state, cam) {
  for (const s of LIGHT_STRINGS) {
    const mid = posAt(s, 0);
    if (Math.hypot(mid.x - cam.x, mid.y - cam.y) > 1050) continue;
    const a = posAt(s, -ROAD_HALF - 30), b = posAt(s, ROAD_HALF + 30);
    ctx.strokeStyle = 'rgba(30,20,10,0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(mid.x, mid.y + 26, b.x, b.y); ctx.stroke();
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mid.x + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * (mid.y + 26) + t * t * b.y;
      const color = LANTERN_COLORS[i % 4];
      ctx.shadowColor = color; ctx.shadowBlur = 16;
      circle(ctx, x, y + 9, 8.5, color);
      ctx.shadowBlur = 0;
    }
  }
}

// ---- karts -----------------------------------------------------------------

function drawKart(ctx, kart, state) {
  const p = posAt(kart.s, kart.d);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle + kart.yaw);
  // Kart local axes: +x is forward, +y is the driver's right.
  if (kart.boost > 0 || kart.star > 0) drawFlames(ctx, state.time, kart.star > 0);
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(3, 7, 46, 31, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels.
  ctx.fillStyle = '#171a21';
  for (const [wx, wy] of [[26, -30], [26, 30], [-28, -32], [-28, 32]]) {
    rr(ctx, wx - 13, wy - 8, 26, 16, 6); ctx.fill();
    circle(ctx, wx, wy, 5, '#9aa5b5');
  }
  // Body: nose, side pods, rear wing.
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.moveTo(48, 0); ctx.quadraticCurveTo(40, -24, 12, -27);
  ctx.lineTo(-34, -27); ctx.quadraticCurveTo(-46, -20, -46, 0);
  ctx.quadraticCurveTo(-46, 20, -34, 27); ctx.lineTo(12, 27);
  ctx.quadraticCurveTo(40, 24, 48, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(48, 0); ctx.quadraticCurveTo(36, -13, 16, -14);
  ctx.lineTo(16, 14); ctx.quadraticCurveTo(36, 13, 48, 0);
  ctx.fill();
  rr(ctx, -50, -34, 13, 68, 5); ctx.fillStyle = kart.trim; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, 6, -24, 30, 9, 4); ctx.fill();
  // Seat, driver suit, helmet with stripe, flowing scarf.
  ctx.fillStyle = '#232733';
  rr(ctx, -30, -17, 34, 34, 10); ctx.fill();
  circle(ctx, -8, 0, 16, kart.trim);
  const scarfWave = Math.sin(state.time * 11 + kart.phase) * 5;
  ctx.strokeStyle = kart.helmet; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.quadraticCurveTo(-38, -8 + scarfWave, -56, -4 + scarfWave * 1.6);
  ctx.stroke();
  circle(ctx, -4, 0, 14.5, kart.helmet);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-17, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.fillStyle = 'rgba(20,30,50,0.85)';
  ctx.beginPath(); ctx.ellipse(7, 0, 6, 10, 0, -1.2, 1.2); ctx.fill();
  // Number roundel.
  circle(ctx, 26, 0, 10, '#ffffff');
  ctx.fillStyle = '#1c2433';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.slot + 1), 26, 1);
  if (kart.shield > 0) {
    ctx.strokeStyle = 'rgba(84,216,255,0.9)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(84,216,255,0.16)';
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 50, state.time * 2, state.time * 2 + 1.4); ctx.stroke();
  }
  if (kart.star > 0) {
    for (let i = 0; i < 6; i++) {
      const a = state.time * 5 + i * 1.05;
      circle(ctx, Math.cos(a) * 54, Math.sin(a) * 54, 5, '#ffc93c');
    }
  }
  ctx.restore();
  // Name label, kept upright in world space.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(-state.camAngle);
  ctx.font = kart.player ? '900 17px system-ui, sans-serif' : '800 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const label = kart.player ? '▼ YOU' : kart.name;
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,20,28,0.75)';
  ctx.strokeText(label, 0, -52);
  ctx.fillStyle = kart.player ? '#ffe066' : '#ffffff';
  ctx.fillText(label, 0, -52);
  ctx.restore();
}

function drawFlames(ctx, time, star) {
  for (const dy of [-13, 13]) {
    const len = 44 + Math.sin(time * 34 + dy) * 14;
    const grad = ctx.createLinearGradient(-46, dy, -46 - len, dy);
    grad.addColorStop(0, star ? '#fff3b0' : '#ffd23c');
    grad.addColorStop(0.45, star ? '#ffc93c' : '#ff7a2d');
    grad.addColorStop(1, 'rgba(255,60,30,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-44, dy - 9); ctx.lineTo(-46 - len, dy); ctx.lineTo(-44, dy + 9);
    ctx.closePath(); ctx.fill();
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = a * (pt.alpha ?? 0.55);
    if (pt.kind === 'confetti') {
      ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color; ctx.fillRect(-6, -3, 12, 6);
      ctx.restore();
    } else {
      circle(ctx, pt.x, pt.y, pt.r * (1.6 - a * 0.6), pt.color);
    }
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(20,20,26,0.4)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const mark of state.skids) {
    ctx.globalAlpha = Math.min(0.5, mark.life);
    ctx.beginPath(); ctx.moveTo(mark.x1, mark.y1); ctx.lineTo(mark.x2, mark.y2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---- HUD -------------------------------------------------------------------

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(7,32,40,${alpha})`;
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 16); ctx.stroke();
}

function drawMinimap(ctx, state) {
  const x = W - 238, y = 18, w = 220, h = 168;
  panel(ctx, x, y, w, h, 0.55);
  const sx = v => x + 16 + ((v + 1150) / 2300) * (w - 32);
  const sy = v => y + 14 + ((v + 920) / 1840) * (h - 28);
  ctx.beginPath();
  SAMPLES.forEach((p, i) => {
    if (i % 4) return;
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3a4152'; ctx.lineWidth = 4; ctx.stroke();
  const start = posAt(START_S, 0);
  circle(ctx, sx(start.x), sy(start.y), 5, '#ffffff');
  for (const kart of state.racers) {
    const p = posAt(kart.s, kart.d);
    circle(ctx, sx(p.x), sy(p.y), kart.player ? 7 : 5, kart.player ? '#ffe066' : kart.body);
    if (kart.player) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 9, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

// Item icons are drawn, not emoji, so they read at thumbnail size in
// any browser: chili, bubble, coconut, lantern.
function drawItemIcon(ctx, key, x, y) {
  ctx.save(); ctx.translate(x, y);
  if (key === 'boost') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#ff3b26';
    ctx.beginPath();
    ctx.moveTo(-6, -20);
    ctx.quadraticCurveTo(22, -12, 16, 12);
    ctx.quadraticCurveTo(10, 26, -14, 24);
    ctx.quadraticCurveTo(2, 8, -2, -6);
    ctx.quadraticCurveTo(-6, -14, -6, -20);
    ctx.fill();
    ctx.strokeStyle = '#2d9e5f'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -20); ctx.quadraticCurveTo(-2, -30, 8, -30); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(4, -2, 4, 11, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'shield') {
    ctx.fillStyle = 'rgba(84,216,255,0.28)';
    ctx.strokeStyle = '#54d8ff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, 16, -2.4, -1.2); ctx.stroke();
    circle(ctx, 9, 10, 4, 'rgba(255,255,255,0.8)');
  } else if (key === 'coconut') {
    circle(ctx, 0, 2, 21, '#8a5a2b');
    circle(ctx, -7, -5, 7, '#c98a4b');
    circle(ctx, -6, 5, 3.4, '#5d3a17'); circle(ctx, 6, 5, 3.4, '#5d3a17');
    circle(ctx, 0, 12, 3.4, '#5d3a17');
    ctx.strokeStyle = '#2d9e5f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(9, -29, 18, -27); ctx.stroke();
  } else {
    ctx.shadowColor = '#ffc93c'; ctx.shadowBlur = 20;
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath(); ctx.ellipse(0, 0, 19, 23, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(150,70,10,0.7)'; ctx.lineWidth = 2.5;
    for (const dx of [-11, 0, 11]) {
      ctx.beginPath(); ctx.moveTo(dx, -20); ctx.quadraticCurveTo(dx * 1.5, 0, dx, 20); ctx.stroke();
    }
    ctx.fillStyle = '#c63c2d';
    ctx.fillRect(-9, -28, 18, 7); ctx.fillRect(-9, 21, 18, 7);
  }
  ctx.restore();
}

function drawItemSlot(ctx, state, player) {
  const x = W - 238, y = 198, w = 220, h = 92;
  panel(ctx, x, y, w, h, 0.66);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (player.roulette > 0) {
    const keys = Object.keys(ITEMS);
    const key = keys[Math.floor(state.time * 14) % keys.length];
    drawItemIcon(ctx, key, x + w / 2, y + 32);
    ctx.font = '900 17px system-ui, sans-serif'; ctx.fillStyle = '#ffe066';
    ctx.fillText('ROLLING…', x + w / 2, y + 72);
  } else if (player.item) {
    const item = ITEMS[player.item];
    drawItemIcon(ctx, player.item, x + w / 2, y + 31);
    ctx.font = '900 18px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.fillText(item.name, x + w / 2, y + 70);
    ctx.font = '700 13px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
    ctx.fillText('SPACE / CLICK to use', x + w / 2, y + 86 - 2);
  } else {
    ctx.font = '38px system-ui, sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillText('?', x + w / 2, y + 33);
    ctx.font = '800 15px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
    ctx.fillText('GRAB AN ITEM BOX', x + w / 2, y + 70);
  }
}

function drawHUD(ctx, state, player) {
  panel(ctx, 18, 18, 252, 128);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.fillText('POSITION', 38, 42);
  ctx.fillStyle = '#ffe066';
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillText(ordinal(player.position), 36, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText('/ 8', 138, 96);
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const lapShown = Math.min(state.totalLaps, Math.max(1, player.lap + (player.finished ? 0 : 1)));
  ctx.fillText(`LAP ${player.finished ? state.totalLaps : lapShown}/${state.totalLaps}`, 168, 48);
  ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#cfeef7';
  ctx.fillText(fmtTime(state.raceTime), 168, 80);
  ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
  ctx.fillText('BEST ' + fmtTime(player.bestLap), 168, 108);

  drawMinimap(ctx, state);
  drawItemSlot(ctx, state, player);

  // Speedometer, bottom right.
  const kmh = Math.round(Math.abs(player.speed) * 0.32);
  panel(ctx, W - 218, H - 104, 200, 86);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boost > 0 ? '#ffb03c' : '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 92, H - 60);
  ctx.font = '800 17px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
  ctx.fillText('km/h', W - 38, H - 48);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rr(ctx, W - 198, H - 34, 160, 9, 5); ctx.fill();
  ctx.fillStyle = player.boost > 0 ? '#ff7a2d' : '#12b5a5';
  rr(ctx, W - 198, H - 34, 160 * Math.min(1, Math.abs(player.speed) / 620), 9, 5); ctx.fill();

  // Controls hint + live standings strip, bottom left.
  panel(ctx, 18, H - 104, 330, 86, 0.5);
  ctx.textAlign = 'left';
  ctx.font = '800 15.5px system-ui, sans-serif'; ctx.fillStyle = '#e8f7fb';
  ctx.fillText('W/↑ drive   A D / ← → steer   S/↓ brake', 36, H - 78);
  ctx.fillText('SHIFT drift → release for mini-turbo', 36, H - 54);
  ctx.fillStyle = '#9fd8e8'; ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('SPACE item · P pause · M mute · R restart', 36, H - 31);

  const order = standings(state.racers);
  ctx.font = '900 16px system-ui, sans-serif';
  order.forEach((kart, i) => {
    const x = 372 + i * 66;
    ctx.fillStyle = kart.player ? 'rgba(255,224,102,0.92)' : 'rgba(7,32,40,0.55)';
    rr(ctx, x, H - 58, 58, 40, 10); ctx.fill();
    ctx.fillStyle = kart.player ? '#17303a' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1} ${kart.name.slice(0, 4)}`, x + 29, H - 37);
  });

  if (player.drift > 0.15) {
    const charge = Math.min(1, player.drift / 0.85);
    ctx.fillStyle = 'rgba(7,32,40,0.6)';
    rr(ctx, W / 2 - 130, H - 128, 260, 26, 13); ctx.fill();
    ctx.fillStyle = charge >= 1 ? '#54d8ff' : '#ffb03c';
    rr(ctx, W / 2 - 124, H - 122, 248 * charge, 14, 7); ctx.fill();
    ctx.font = '900 15px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(charge >= 1 ? 'MINI-TURBO READY!' : 'DRIFTING…', W / 2, H - 114);
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.banner.timer <= 0) return;
  const a = Math.min(1, state.banner.timer / 0.35);
  ctx.globalAlpha = a;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(8,24,32,0.8)';
  ctx.strokeText(state.banner.text, W / 2, 168);
  ctx.fillStyle = state.banner.color || '#ffe066';
  ctx.fillText(state.banner.text, W / 2, 168);
  if (state.banner.sub) {
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(state.banner.sub, W / 2, 214);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.banner.sub, W / 2, 214);
  }
  ctx.globalAlpha = 1;
}

function drawCountdown(ctx, state) {
  const t = state.countdown;
  const label = t > 2.4 ? 'READY…' : t > 1.6 ? '3' : t > 0.8 ? '2' : t > 0 ? '1' : 'GO!';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 120px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,24,32,0.85)';
  ctx.strokeText(label, W / 2, 192);
  ctx.fillStyle = label === 'GO!' ? '#5dff8a' : '#ffe066';
  ctx.fillText(label, W / 2, 192);
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.lineWidth = 6;
  const sub = '3 laps · 8 karts · you start 6th — cross the line first!';
  ctx.strokeText(sub, W / 2, 272);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sub, W / 2, 272);
}

// ---- screens ----------------------------------------------------------------

export const BUTTONS = {
  start: { x: W / 2 - 170, y: 468, w: 340, h: 74 },
  difficulty: { x: W / 2 - 170, y: 556, w: 340, h: 48 },
  again: { x: W / 2 - 170, y: 560, w: 340, h: 64 },
  item: { x: W - 238, y: 198, w: 220, h: 92 },
};

function drawButton(ctx, rect, label, hot) {
  ctx.fillStyle = hot ? '#ff7a2d' : '#ff5a3c';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 18); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(10,20,60,0.42)');
  grad.addColorStop(0.55, 'rgba(10,30,50,0.10)');
  grad.addColorStop(1, 'rgba(6,24,32,0.66)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // Lantern row over the title.
  for (let i = 0; i < 13; i++) {
    const x = 190 + i * 75, y = 62 + Math.sin(i * 0.9) * 12;
    const color = LANTERN_COLORS[i % 4];
    ctx.shadowColor = color; ctx.shadowBlur = 22;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, 17, 21, 0, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.font = '900 96px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(8,24,32,0.9)';
  ctx.strokeText('LANTERN BAY GP', W / 2, 168);
  const titleGrad = ctx.createLinearGradient(0, 120, 0, 220);
  titleGrad.addColorStop(0, '#fff3b0'); titleGrad.addColorStop(1, '#ff8a3c');
  ctx.fillStyle = titleGrad;
  ctx.fillText('LANTERN BAY GP', W / 2, 168);
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.lineWidth = 7;
  const sub = 'Kart racing through the night market — drift, boost, and cross first.';
  ctx.strokeText(sub, W / 2, 238);
  ctx.fillStyle = '#ffffff'; ctx.fillText(sub, W / 2, 238);
  const chips = ['★ 3 LAPS', '8 KARTS ON THE GRID', '? ITEM BOXES', '» DRIFT MINI-TURBO'];
  ctx.font = '900 19px system-ui, sans-serif';
  let cx = W / 2 - 430;
  for (const chip of chips) {
    const w = ctx.measureText(chip).width + 34;
    ctx.fillStyle = 'rgba(7,32,40,0.72)';
    rr(ctx, cx, 282, w, 42, 21); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
    rr(ctx, cx, 282, w, 42, 21); ctx.stroke();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(chip, cx + w / 2, 304);
    cx += w + 16;
  }
  ctx.fillStyle = 'rgba(7,32,40,0.68)';
  rr(ctx, W / 2 - 520, 340, 1040, 88, 18); ctx.fill();
  ctx.font = '800 21px system-ui, sans-serif'; ctx.fillStyle = '#e8f7fb';
  ctx.lineWidth = 5;
  const controls = 'W A S D / arrows drive & steer · SHIFT drift · SPACE use item · mouse holds a side to steer';
  ctx.strokeText(controls, W / 2, 368);
  ctx.fillText(controls, W / 2, 368);
  ctx.font = '700 19px system-ui, sans-serif'; ctx.fillStyle = '#bfe9f5';
  const items = '» Sambal Boost    ○ Bubble Shield    ● Coconut Slick    ★ Lantern Star';
  ctx.strokeText(items, W / 2, 402);
  ctx.fillText(items, W / 2, 402);
  drawButton(ctx, BUTTONS.start, '🏁  START RACE', state.hover === 'start');
  ctx.fillStyle = 'rgba(7,32,40,0.75)';
  rr(ctx, BUTTONS.difficulty.x, BUTTONS.difficulty.y, BUTTONS.difficulty.w, BUTTONS.difficulty.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 2;
  rr(ctx, BUTTONS.difficulty.x, BUTTONS.difficulty.y, BUTTONS.difficulty.w, BUTTONS.difficulty.h, 14);
  ctx.stroke();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '900 21px system-ui, sans-serif';
  ctx.fillText(`RIVALS: ${state.difficultyName}  (click to change)`,
    W / 2, BUTTONS.difficulty.y + 25);
  ctx.font = '700 16px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
  ctx.fillText('Enter also starts · M mutes · best lap is remembered for the session', W / 2, 646);
}

function drawResults(ctx, state, player) {
  ctx.fillStyle = 'rgba(6,22,30,0.45)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 300, 84, 600, 452, 0.88);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const won = player.position === 1;
  ctx.font = '900 58px system-ui, sans-serif';
  ctx.fillStyle = won ? '#ffe066' : '#ffffff';
  ctx.fillText(won ? '🏆 YOU WIN!' : `FINISHED ${ordinal(player.position).toUpperCase()}`,
    W / 2, 140);
  ctx.font = '800 21px system-ui, sans-serif'; ctx.fillStyle = '#9fd8e8';
  ctx.fillText(`Your time ${fmtTime(player.finishTime)} · best lap ${fmtTime(player.bestLap)}`,
    W / 2, 186);
  const order = standings(state.racers);
  order.forEach((kart, i) => {
    const y = 232 + i * 36;
    if (kart.player) {
      ctx.fillStyle = 'rgba(255,224,102,0.20)';
      rr(ctx, W / 2 - 262, y - 16, 524, 33, 9); ctx.fill();
    }
    circle(ctx, W / 2 - 228, y, 11, kart.body);
    ctx.textAlign = 'left';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillStyle = kart.player ? '#ffe066' : '#ffffff';
    ctx.fillText(`${i + 1}.  ${kart.name}`, W / 2 - 204, y);
    ctx.textAlign = 'right';
    ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#cfeef7';
    ctx.fillText(kart.finished ? fmtTime(kart.finishTime) : 'still racing…', W / 2 + 248, y);
    ctx.textAlign = 'center';
  });
  drawButton(ctx, BUTTONS.again, '↻  RACE AGAIN', state.hover === 'again');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(6,22,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 72px system-ui, sans-serif'; ctx.fillStyle = '#ffffff';
  ctx.fillText('PAUSED', W / 2, 320);
  ctx.font = '800 23px system-ui, sans-serif'; ctx.fillStyle = '#cfeef7';
  ctx.fillText('P or Esc to resume · R to restart the race', W / 2, 382);
}

// ---- frame -------------------------------------------------------------------

export function draw(ctx, state) {
  const player = state.racers.find(k => k.player);
  const focus = state.phase === 'title'
    ? posAt(START_S - 160, 0)
    : posAt(player.s, player.d);
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 22 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 22 : 0;
  const zoom = state.phase === 'title' ? 0.78 : 0.92;
  state.camAngle = -focus.angle - Math.PI / 2;

  ctx.save();
  ctx.fillStyle = '#14532d'; ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + shakeX, (state.phase === 'title' ? H / 2 : 478) + shakeY);
  ctx.scale(zoom, zoom);
  ctx.rotate(state.camAngle);
  ctx.translate(-focus.x, -focus.y);

  drawGround(ctx, focus);
  drawRoad(ctx, state);
  drawItemBoxes(ctx, state);
  drawCoconuts(ctx, state);
  drawScenery(ctx, state, focus);
  // Karts back-to-front by progress so overlaps read correctly.
  const sorted = [...state.racers].sort((a, b) => a.s - b.s);
  for (const kart of sorted) drawKart(ctx, kart, state);
  drawParticles(ctx, state);
  drawLightStrings(ctx, state, focus);
  ctx.restore();

  // Vignette.
  const vig = ctx.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 860);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,16,24,0.34)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

  if (state.phase === 'title') { drawTitle(ctx, state); return; }
  drawHUD(ctx, state, player);
  drawBanner(ctx, state);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finish') drawResults(ctx, state, player);
  if (state.paused) drawPaused(ctx);
}

export { wrapS };
