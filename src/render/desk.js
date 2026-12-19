// 櫃檯正面：房客、牆上的影子、桌上的物品
import { W, H, mulberry32, makeCanvas, blobSprite, circle } from '../util.js';
import { renderGuest, childShadow, SPR_W, SPR_H } from '../portrait.js';
import { clockText } from '../game.js';

const COUNTER_Y = 252;
const GX = 320; // 房客中心 x
const LAMP = { x: 78, y: 112 };
const ITEMS = {
  phone: { x: 84, y: 258, w: 70, h: 40 },
  bell: { x: 214, y: 240, w: 30, h: 20 },
  ledger: { x: 452, y: 262, w: 120, h: 44 },
  id: { x: 286, y: 286, w: 58, h: 36 },
  slip: { x: 356, y: 288, w: 46, h: 34 },
};

let wall, glow, kid;
const cache = new Map();

export function init(s) {
  wall = makeWallpaper(s.seed);
  glow = blobSprite(130, '255,190,120', 0.38);
  kid = childShadow();
  cache.clear();
}

function makeWallpaper(seed) {
  const c = makeCanvas(W, COUNTER_Y);
  const g = c.getContext('2d');
  const r = mulberry32(seed ^ 0x2a);
  g.fillStyle = '#2a1613';
  g.fillRect(0, 0, W, COUNTER_Y);
  for (let x = 0; x < W; x += 16) {
    g.fillStyle = (x / 16) % 2 ? '#2f1a16' : '#281411';
    g.fillRect(x, 0, 16, COUNTER_Y);
  }
  g.fillStyle = 'rgba(120,80,50,0.12)';
  for (let y = 10; y < 190; y += 22) {
    for (let x = 8 + ((y / 22) % 2) * 8; x < W; x += 32) {
      g.beginPath();
      g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y);
      g.fill();
    }
  }
  // 護牆板
  g.fillStyle = '#1e110b';
  g.fillRect(0, 196, W, COUNTER_Y - 196);
  g.fillStyle = '#3a2416';
  g.fillRect(0, 194, W, 3);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.12)';
    g.fillRect(r() * W, r() * COUNTER_Y, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 10; i++) {
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`;
    g.fillRect(r() * W, 0, 2 + r() * 4, 60 + r() * 150);
  }
  return c;
}

function sprites(g) {
  if (!cache.has(g.id)) {
    const opts = {
      uniform: g.type === 'receptionist',
      badge: g.type === 'receptionist' ? g.name : '',
      lookDown: g.type === 'parasite',
      pale: g.type === 'ghost' || g.type === 'ghost2',
    };
    cache.set(g.id, renderGuest(g.look, opts));
  }
  return cache.get(g.id);
}

function drawGuest(ctx, s, g, alpha, t) {
  const sp = sprites(g);
  const bob = Math.sin(t * 1.4 + g.id) * 1;
  const x = GX - SPR_W / 2;
  const y = COUNTER_Y + 12 - SPR_H + bob;

  // 牆上的影子（只畫在牆面）
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, COUNTER_Y);
  ctx.clip();
  if (g.shadow) {
    ctx.globalAlpha = 0.5 * alpha;
    ctx.drawImage(sp.shadow, x + 78, y - 22, SPR_W * 1.12, SPR_H * 1.12);
  }
  if (g.childShadow) {
    ctx.globalAlpha = 0.45 * alpha;
    ctx.drawImage(kid, GX + 165, COUNTER_Y - 100 + bob * 0.5, 70 * 1.1, 110 * 1.1);
  }
  ctx.restore();

  if (s.fx.vanish > 0) return; // 眨眼瞬間消失
  ctx.save();
  ctx.globalAlpha = alpha;
  if (g.type === 'parasite') {
    ctx.translate(GX, COUNTER_Y);
    ctx.rotate(-0.06);
    ctx.drawImage(sp.sprite, -SPR_W / 2, y - COUNTER_Y);
  } else {
    ctx.drawImage(sp.sprite, x, y);
  }
  ctx.restore();
}

function drawPhone(ctx, s, t) {
  const p = ITEMS.phone;
  const ring = s.phone && !s.phone.answered;
  const jx = ring ? Math.sin(t * 90) * 1.2 : 0;
  ctx.fillStyle = '#141210';
  ctx.beginPath();
  ctx.moveTo(p.x + 6, p.y + p.h);
  ctx.lineTo(p.x + 14, p.y + 12);
  ctx.lineTo(p.x + p.w - 14, p.y + 12);
  ctx.lineTo(p.x + p.w - 6, p.y + p.h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2a2622';
  circle(ctx, p.x + p.w / 2, p.y + 28, 9);
  ctx.fillStyle = '#0c0b0a';
  circle(ctx, p.x + p.w / 2, p.y + 28, 3);
  ctx.fillStyle = '#1c1916';
  ctx.beginPath();
  ctx.roundRect(p.x + 2 + jx, p.y + 2 - (ring ? Math.abs(Math.sin(t * 45)) * 2 : 0), p.w - 4, 11, 5);
  ctx.fill();
}

export function draw(ctx, s, t) {
  ctx.drawImage(wall, 0, 0);

  // 通往走廊的門口
  ctx.fillStyle = '#0a0706';
  ctx.fillRect(540, 50, 74, 146);
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(534, 44, 86, 6);
  ctx.fillRect(534, 44, 6, 152);
  ctx.fillRect(614, 44, 6, 152);
  const corr = ctx.createLinearGradient(0, 50, 0, 196);
  corr.addColorStop(0, 'rgba(255,220,160,0.02)');
  corr.addColorStop(1, 'rgba(255,220,160,0.07)');
  ctx.fillStyle = corr;
  ctx.fillRect(540, 50, 74, 146);

  // 牆上的鐘
  ctx.fillStyle = '#3a2a1c';
  circle(ctx, 440, 62, 21);
  ctx.fillStyle = '#c9bfa0';
  circle(ctx, 440, 62, 17);
  const [hh, mm] = clockText(s.minute).split(':').map(Number);
  const ha = ((hh % 12) + mm / 60) / 12 * Math.PI * 2;
  const ma = (mm / 60) * Math.PI * 2;
  ctx.strokeStyle = '#1a1410';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(440, 62); ctx.lineTo(440 + Math.sin(ha) * 9, 62 - Math.cos(ha) * 9);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(440, 62); ctx.lineTo(440 + Math.sin(ma) * 14, 62 - Math.cos(ma) * 14);
  ctx.stroke();

  // 舊照片
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(168, 54, 86, 62);
  ctx.fillStyle = '#1b1612';
  ctx.fillRect(174, 60, 74, 50);
  ctx.fillStyle = 'rgba(160,140,110,0.25)';
  for (let i = 0; i < 6; i++) ctx.fillRect(180 + i * 11, 82, 6, 22);
  for (let i = 0; i < 6; i++) circle(ctx, 183 + i * 11, 79, 3);

  // 壁燈
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(glow, LAMP.x - 130, LAMP.y - 130);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#4a3a24';
  ctx.fillRect(LAMP.x - 2, LAMP.y, 4, 22);
  ctx.fillStyle = '#d9b070';
  ctx.beginPath();
  ctx.moveTo(LAMP.x - 14, LAMP.y + 2);
  ctx.lineTo(LAMP.x + 14, LAMP.y + 2);
  ctx.lineTo(LAMP.x + 9, LAMP.y - 16);
  ctx.lineTo(LAMP.x - 9, LAMP.y - 16);
  ctx.closePath();
  ctx.fill();

  // 房客
  if (s.current) drawGuest(ctx, s, s.current, s.fx.guest, t);
  if (s.leaving) drawGuest(ctx, s, s.leaving.g, s.leaving.t, t);

  // 櫃檯
  ctx.fillStyle = '#3a2314';
  ctx.fillRect(0, COUNTER_Y, W, H - COUNTER_Y);
  ctx.fillStyle = '#5c3a22';
  ctx.fillRect(0, COUNTER_Y, W, 6);
  ctx.fillStyle = 'rgba(255,220,170,0.08)';
  ctx.fillRect(0, COUNTER_Y, W, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 40; x < W; x += 120) ctx.fillRect(x, COUNTER_Y + 14, 2, H - COUNTER_Y);

  drawPhone(ctx, s, t);

  // 服務鈴
  const b = ITEMS.bell;
  ctx.fillStyle = '#2a2014';
  ctx.fillRect(b.x, b.y + 14, b.w, 5);
  ctx.fillStyle = '#b89a52';
  ctx.beginPath();
  ctx.arc(b.x + b.w / 2, b.y + 15, 12, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#d8c080';
  ctx.fillRect(b.x + b.w / 2 - 1, b.y, 2, 4);

  // 名冊
  const l = ITEMS.ledger;
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(l.x - 2, l.y - 2, l.w + 4, l.h + 4);
  ctx.fillStyle = '#c4b896';
  ctx.fillRect(l.x, l.y, l.w / 2 - 1, l.h);
  ctx.fillRect(l.x + l.w / 2 + 1, l.y, l.w / 2 - 1, l.h);
  ctx.fillStyle = 'rgba(60,40,25,0.55)';
  for (let i = 0; i < 7; i++) {
    ctx.fillRect(l.x + 6, l.y + 6 + i * 5, 46, 1);
    ctx.fillRect(l.x + l.w / 2 + 6, l.y + 6 + i * 5, 40 + (i % 3) * 3, 1);
  }

  // 證件與憑證
  const g = s.current;
  if (g && g.type !== 'receptionist' && s.fx.guest > 0.9) {
    const d = ITEMS.id;
    ctx.fillStyle = '#d6d0c0';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.fillStyle = '#8a8070';
    ctx.fillRect(d.x + 4, d.y + 5, 16, 22);
    ctx.fillStyle = 'rgba(60,50,40,0.6)';
    for (let i = 0; i < 4; i++) ctx.fillRect(d.x + 24, d.y + 7 + i * 6, 28 - i * 3, 2);
    if (g.slip) {
      const sl = ITEMS.slip;
      ctx.save();
      ctx.translate(sl.x + sl.w / 2, sl.y + sl.h / 2);
      ctx.rotate(0.08);
      ctx.fillStyle = '#b9a67a';
      ctx.fillRect(-sl.w / 2, -sl.h / 2, sl.w, sl.h);
      ctx.fillStyle = 'rgba(70,50,30,0.6)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-sl.w / 2 + 5, -sl.h / 2 + 6 + i * 6, 30, 1);
      ctx.restore();
    }
  }

  // 整體光線：左亮右暗
  const light = ctx.createRadialGradient(LAMP.x, LAMP.y + 40, 30, LAMP.x + 120, LAMP.y + 120, 620);
  light.addColorStop(0, 'rgba(255,190,120,0.1)');
  light.addColorStop(0.5, 'rgba(0,0,0,0)');
  light.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);
}

export function hotspots(s) {
  const list = [
    { id: 'phone', ...ITEMS.phone, label: s.phone && !s.phone.answered ? '接聽電話' : '電話' },
    { id: 'ledger', ...ITEMS.ledger, label: '住宿名冊' },
  ];
  const g = s.current;
  if (g && s.fx.guest > 0.9) {
    list.push({ id: 'talk', x: GX - 70, y: 90, w: 140, h: COUNTER_Y - 90, label: '跟對方說話' });
    if (g.type !== 'receptionist') {
      list.push({ id: 'idcard', ...ITEMS.id, label: '查看證件' });
      if (g.slip) list.push({ id: 'slip', ...ITEMS.slip, label: '查看訂房憑證' });
    }
  }
  return list;
}
