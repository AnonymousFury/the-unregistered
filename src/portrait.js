// 程序化生成的房客半身像（不需要任何圖檔）
import { makeCanvas } from './util.js';

const SKIN = ['#d9b08c', '#c99a72', '#b07e58', '#e3c3a3'];
const HAIR = ['#17110d', '#2e2018', '#4a3524', '#6b5a48'];
const CLOTH = ['#2c3440', '#3b2a22', '#40402f', '#5a2f2a', '#2f3d35', '#4a4a52'];
export const SPR_W = 220;
export const SPR_H = 210;

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function ellipse(g, x, y, rx, ry) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

/**
 * @param look generated appearance
 * @param opts { uniform, badge, lookDown, pale }
 * @returns { sprite, shadow } canvases anchored bottom-center
 */
export function renderGuest(look, opts = {}) {
  const c = makeCanvas(SPR_W, SPR_H);
  const g = c.getContext('2d');
  const cx = SPR_W / 2;
  const by = SPR_H;
  const hy = by - 120;
  const skin = SKIN[look.skin];
  const hair = look.age === 2 ? '#9d978c' : HAIR[look.hair];
  const cloth = opts.uniform ? '#4a1818' : CLOTH[look.color];
  const outfit = opts.uniform ? -1 : look.outfit;

  // 長髮、帽兜在頭後面
  if (look.style === 2) {
    g.fillStyle = shade(hair.startsWith('#') ? hair : '#9d978c', 0.9);
    g.beginPath();
    g.roundRect(cx - 30, hy - 26, 60, 92, 18);
    g.fill();
  }
  if (outfit === 3) {
    g.fillStyle = shade(cloth, 0.8);
    ellipse(g, cx, by - 86, 46, 24);
  }

  // 身體
  g.fillStyle = cloth;
  g.beginPath();
  g.moveTo(cx - 78, by);
  g.lineTo(cx - 72, by - 58);
  g.quadraticCurveTo(cx - 66, by - 82, cx - 38, by - 88);
  g.lineTo(cx + 38, by - 88);
  g.quadraticCurveTo(cx + 66, by - 82, cx + 72, by - 58);
  g.lineTo(cx + 78, by);
  g.closePath();
  g.fill();

  // 脖子
  g.fillStyle = shade(skin, 0.82);
  g.fillRect(cx - 10, hy + 18, 20, 26);

  // 服裝細節
  const v = (col, depth) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(cx - 16, by - 88);
    g.lineTo(cx + 16, by - 88);
    g.lineTo(cx, by - 88 + depth);
    g.closePath();
    g.fill();
  };
  if (outfit === 0) {
    v('#d8d4c8', 40);
    g.fillStyle = '#5a1a1a';
    g.beginPath();
    g.moveTo(cx - 3, by - 84);
    g.lineTo(cx + 3, by - 84);
    g.lineTo(cx + 4, by - 52);
    g.lineTo(cx, by - 46);
    g.lineTo(cx - 4, by - 52);
    g.closePath();
    g.fill();
    g.strokeStyle = shade(cloth, 0.6);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx - 18, by - 88); g.lineTo(cx - 4, by - 40);
    g.moveTo(cx + 18, by - 88); g.lineTo(cx + 4, by - 40);
    g.stroke();
  } else if (outfit === 1) {
    g.fillStyle = shade(cloth, 1.25);
    g.beginPath();
    g.moveTo(cx - 40, by - 88); g.lineTo(cx - 8, by - 86); g.lineTo(cx - 20, by - 56); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(cx + 40, by - 88); g.lineTo(cx + 8, by - 86); g.lineTo(cx + 20, by - 56); g.closePath(); g.fill();
    g.fillStyle = '#1a1410';
    for (let i = 0; i < 3; i++) ellipse(g, cx + 6, by - 46 + i * 16, 2, 2);
  } else if (outfit === 2) {
    v('#b8ae98', 36);
    g.fillStyle = '#e0d8c4';
    for (let i = 0; i < 3; i++) ellipse(g, cx, by - 44 + i * 14, 1.8, 1.8);
  } else if (outfit === 3) {
    g.fillStyle = shade(cloth, 0.7);
    ellipse(g, cx, by - 86, 18, 6);
    g.strokeStyle = '#cfc8b8';
    g.beginPath();
    g.moveTo(cx - 7, by - 82); g.lineTo(cx - 8, by - 58);
    g.moveTo(cx + 7, by - 82); g.lineTo(cx + 8, by - 58);
    g.stroke();
  } else if (outfit === -1) {
    // 櫃檯制服：白襯衫、領結、背心、名牌
    v('#e4e0d6', 44);
    g.fillStyle = '#111';
    g.fillRect(cx - 7, by - 86, 14, 5);
    g.fillStyle = '#c9a548';
    g.fillRect(cx + 26, by - 66, 34, 11);
    g.fillStyle = '#2a1c08';
    g.font = '7px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(opts.badge || '', cx + 43, by - 60);
  }

  // 耳朵、頭
  g.fillStyle = shade(skin, 0.9);
  ellipse(g, cx - 22, hy + 2, 4, 7);
  ellipse(g, cx + 22, hy + 2, 4, 7);
  g.fillStyle = skin;
  ellipse(g, cx, hy, 22, 28);

  // 頭髮
  g.fillStyle = hair;
  if (look.style !== 4) {
    g.beginPath();
    g.ellipse(cx, hy - 10, 24, 20, 0, Math.PI, 0);
    g.fill();
    g.fillRect(cx - 24, hy - 12, 5, 14);
    g.fillRect(cx + 19, hy - 12, 5, 14);
  }
  if (look.style === 1) {
    g.beginPath();
    g.moveTo(cx - 22, hy - 12);
    g.quadraticCurveTo(cx - 4, hy - 6, cx + 20, hy - 18);
    g.lineTo(cx + 20, hy - 24);
    g.lineTo(cx - 22, hy - 22);
    g.closePath();
    g.fill();
  } else if (look.style === 2) {
    g.fillRect(cx - 26, hy - 12, 8, 46);
    g.fillRect(cx + 18, hy - 12, 8, 46);
  } else if (look.style === 3) {
    ellipse(g, cx, hy - 32, 11, 9);
  } else if (look.style === 4) {
    g.fillRect(cx - 23, hy - 6, 5, 12);
    g.fillRect(cx + 18, hy - 6, 5, 12);
  }

  // 五官
  const ey = hy + 1 + (opts.lookDown ? 3 : 0);
  g.fillStyle = shade(hair.startsWith('#') ? hair : '#5a554c', 0.8);
  g.fillRect(cx - 13, ey - 6, 8, 2);
  g.fillRect(cx + 5, ey - 6, 8, 2);
  g.fillStyle = '#16100c';
  if (opts.lookDown) {
    g.fillRect(cx - 12, ey + 1, 6, 1);
    g.fillRect(cx + 6, ey + 1, 6, 1);
  } else {
    g.fillRect(cx - 11, ey, 5, 3);
    g.fillRect(cx + 6, ey, 5, 3);
  }
  g.fillStyle = shade(skin, 0.78);
  g.fillRect(cx + 1, hy + 5, 3, 9);
  g.fillStyle = '#6a3a30';
  g.fillRect(cx - 6, hy + 16, 12, 2);
  if (look.age === 2) {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(cx - 9, hy - 14, 18, 1);
    g.fillRect(cx - 9, hy - 10, 14, 1);
    g.fillRect(cx - 15, hy + 10, 1, 6);
    g.fillRect(cx + 14, hy + 10, 1, 6);
  }
  if (look.glasses) {
    g.strokeStyle = '#1c1c1c';
    g.lineWidth = 1.5;
    g.strokeRect(cx - 14, ey - 3, 11, 8);
    g.strokeRect(cx + 3, ey - 3, 11, 8);
    g.beginPath();
    g.moveTo(cx - 3, ey); g.lineTo(cx + 3, ey);
    g.stroke();
  }
  if (look.hat) {
    g.fillStyle = '#1e1a16';
    ellipse(g, cx, hy - 18, 36, 6);
    g.beginPath();
    g.roundRect(cx - 20, hy - 40, 40, 22, 6);
    g.fill();
    g.fillStyle = '#3a2a1c';
    g.fillRect(cx - 20, hy - 24, 40, 4);
  }

  // 檯燈從左邊照過來
  g.globalCompositeOperation = 'source-atop';
  const lg = g.createLinearGradient(30, 0, 200, 0);
  lg.addColorStop(0, 'rgba(255,200,140,0.14)');
  lg.addColorStop(1, 'rgba(0,0,0,0.5)');
  g.fillStyle = lg;
  g.fillRect(0, 0, SPR_W, SPR_H);
  if (opts.pale) {
    g.fillStyle = 'rgba(170,190,200,0.22)';
    g.fillRect(0, 0, SPR_W, SPR_H);
  }
  g.globalCompositeOperation = 'source-over';

  const sh = makeCanvas(SPR_W, SPR_H);
  const sg = sh.getContext('2d');
  sg.drawImage(c, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = '#000';
  sg.fillRect(0, 0, SPR_W, SPR_H);
  return { sprite: c, shadow: sh };
}

/** 寄生者身邊那個「看不見的孩子」的影子 */
export function childShadow() {
  const c = makeCanvas(70, 110);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  ellipse(g, 35, 30, 13, 15);
  g.beginPath();
  g.moveTo(14, 110);
  g.lineTo(18, 56);
  g.quadraticCurveTo(35, 44, 52, 56);
  g.lineTo(56, 110);
  g.closePath();
  g.fill();
  return c;
}
