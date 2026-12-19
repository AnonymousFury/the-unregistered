// 監視器：三條走廊 + 電梯
import { W, H, makeCanvas, lerp, circle } from '../util.js';
import { clockText, roomOf } from '../game.js';

const CW = 160;
const CH = 90;
const SCREENS = [
  { x: 48, y: 26, label: 'CAM1 1F' },
  { x: 330, y: 26, label: 'CAM2 2F' },
  { x: 48, y: 190, label: 'CAM3 3F' },
  { x: 330, y: 190, label: 'CAM4 ELV' },
];
const SW = 262;
const SH = 146;
let buf;

export function init() {
  buf = makeCanvas(CW, CH);
}

function figure(g, x, base, h, a = 1, col = '#050505') {
  g.globalAlpha = a;
  g.fillStyle = col;
  circle(g, x, base - h * 0.88, h * 0.11);
  g.beginPath();
  g.moveTo(x - h * 0.15, base);
  g.lineTo(x - h * 0.13, base - h * 0.72);
  g.quadraticCurveTo(x, base - h * 0.8, x + h * 0.13, base - h * 0.72);
  g.lineTo(x + h * 0.15, base);
  g.closePath();
  g.fill();
  g.globalAlpha = 1;
}

/** depth 0 = near camera, 1 = far end */
function depthPos(d) {
  const vx = CW / 2;
  const vy = 36;
  return { base: lerp(CH + 4, vy + 12, d), h: lerp(70, 10, d), vx };
}

function corridor(g, s, floor, t) {
  const vx = CW / 2;
  g.fillStyle = '#1b1b1b';
  g.fillRect(0, 0, CW, CH);
  // 地板與天花板
  g.fillStyle = '#262626';
  g.beginPath();
  g.moveTo(0, CH); g.lineTo(vx - 14, 50); g.lineTo(vx + 14, 50); g.lineTo(CW, CH);
  g.fill();
  g.fillStyle = '#121212';
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(vx - 14, 26); g.lineTo(vx + 14, 26); g.lineTo(CW, 0);
  g.fill();
  g.fillStyle = '#0b0b0b';
  g.fillRect(vx - 14, 26, 28, 24);
  // 天花板燈（會閃）
  for (let i = 0; i < 3; i++) {
    const d = 0.2 + i * 0.28;
    const y = lerp(4, 24, d);
    const flick = floor === 3 && i === 1 && Math.sin(t * 23) > 0.6 ? 0.2 : 1;
    g.fillStyle = `rgba(230,230,210,${0.55 * flick})`;
    g.fillRect(vx - lerp(16, 4, d), y, lerp(32, 8, d), 2);
  }
  // 房門：左近 x01、左遠 x02、右遠 x03、右近 x04
  const doors = [
    { side: -1, d: 0.25, idx: 1 }, { side: -1, d: 0.62, idx: 2 },
    { side: 1, d: 0.62, idx: 3 }, { side: 1, d: 0.25, idx: 4 },
  ];
  for (const dr of doors) {
    const id = `${floor}0${dr.idx}`;
    const room = roomOf(s, id);
    const exists = id !== '204' || s.key204 || room.status !== 'none';
    if (!exists) continue;
    const xNear = dr.side < 0 ? lerp(0, vx - 14, dr.d) : lerp(CW, vx + 14, dr.d);
    const xFar = dr.side < 0 ? lerp(0, vx - 14, dr.d + 0.12) : lerp(CW, vx + 14, dr.d + 0.12);
    const top1 = lerp(0, 26, dr.d) + 6;
    const bot1 = lerp(CH, 50, dr.d);
    const top2 = lerp(0, 26, dr.d + 0.12) + 5;
    const bot2 = lerp(CH, 50, dr.d + 0.12);
    const ajar = room.status === 'anomaly';
    g.fillStyle = ajar ? '#030303' : '#333';
    g.beginPath();
    g.moveTo(xNear, top1); g.lineTo(xFar, top2); g.lineTo(xFar, bot2); g.lineTo(xNear, bot1);
    g.fill();
    g.fillStyle = '#888';
    g.font = '5px monospace';
    g.textAlign = 'center';
    g.fillText(id, (xNear + xFar) / 2, top1 - 1);
  }
  // 住客／異常
  for (const room of s.rooms.filter((r) => r.floor === floor)) {
    const mimic = s.log.find((l) => l.g.type === 'mimic' && l.roomId && (roomOf(s, l.roomId).floor === floor) && roomOf(s, l.g.copyRoom).floor === floor && !l.ok);
    if (mimic && room.id === mimic.roomId) {
      const p = depthPos(0.55);
      figure(g, vx - 8, p.base, p.h, 0.9);
      figure(g, vx + 8, p.base, p.h, 0.9);
    }
    const par = s.log.find((l) => l.g.type === 'parasite' && l.roomId === room.id);
    if (par) {
      const p = depthPos(room.idx <= 2 ? 0.3 : 0.65);
      figure(g, room.idx % 2 ? vx - 26 : vx + 26, p.base, p.h * 0.55, 0.8);
    }
  }
  // 越來越近的人影（3F）
  if (floor === 3 && s.minute >= s.creepStart) {
    const d = Math.max(0, 0.95 - s.cctvViews * 0.16);
    if (d > 0.02) {
      const p = depthPos(d);
      figure(g, vx, p.base, p.h, 0.95);
    } else if (s.cctvViews < 8) {
      g.fillStyle = '#050505';
      circle(g, vx, CH * 0.4, CH * 0.55);
    }
  }
}

function elevator(g, s, t) {
  g.fillStyle = '#161616';
  g.fillRect(0, 0, CW, CH);
  g.fillStyle = '#2c2c2c';
  g.fillRect(44, 18, 72, 72);
  g.fillStyle = '#3a3a3a';
  g.fillRect(46, 20, 33, 70);
  g.fillRect(81, 20, 33, 70);
  g.fillStyle = '#060606';
  g.fillRect(66, 4, 28, 12);
  const strange = s.elevator.strange > 0;
  g.fillStyle = strange ? '#ff6040' : '#e0a040';
  g.font = 'bold 10px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(strange ? '4' : s.elevator.floor, 80, 10.5);
  if (strange && Math.sin(t * 3) > 0) {
    g.fillStyle = '#ff6040';
    g.fillText('▲', 100, 10.5);
  }
}

export function draw(ctx, s, t) {
  ctx.fillStyle = '#0c0a09';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1a1714';
  ctx.fillRect(30, 14, W - 60, H - 28);

  SCREENS.forEach((sc, i) => {
    const g = buf.getContext('2d');
    g.save();
    if (i < 3) corridor(g, s, i + 1, t);
    else elevator(g, s, t);
    g.restore();
    // 監視器雜訊
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let k = 0; k < 40; k++) g.fillRect(Math.random() * CW, Math.random() * CH, 1, 1);
    const roll = (t * 12 + i * 23) % CH;
    g.fillStyle = 'rgba(255,255,255,0.04)';
    g.fillRect(0, roll, CW, 3);

    ctx.fillStyle = '#060606';
    ctx.fillRect(sc.x - 6, sc.y - 6, SW + 12, SH + 12);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buf, sc.x, sc.y, SW, SH);
    ctx.fillStyle = 'rgba(160,200,170,0.07)';
    ctx.fillRect(sc.x, sc.y, SW, SH);
    ctx.fillStyle = '#e8e8e0';
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(sc.label, sc.x + 6, sc.y + 5);
    ctx.textAlign = 'right';
    const sec = String(Math.floor((s.minute % 1) * 60)).padStart(2, '0');
    ctx.fillText(`${clockText(s.minute)}:${sec}`, sc.x + SW - 6, sc.y + 5);
    ctx.fillStyle = Math.sin(t * 4) > 0 ? '#d04030' : '#401410';
    circle(ctx, sc.x + SW - 10, sc.y + SH - 10, 3);
  });
}

export function hotspots() {
  return [];
}
