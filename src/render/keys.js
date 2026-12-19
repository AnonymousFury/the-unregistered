// 鑰匙櫃
import { W, H, mulberry32, makeCanvas, circle } from '../util.js';
import { hasKey } from '../game.js';

const BOARD = { x: 150, y: 40, w: 340, h: 260 };
let board;

export function init(s) {
  board = makeCanvas(BOARD.w, BOARD.h);
  const g = board.getContext('2d');
  const r = mulberry32(s.seed ^ 0x5e);
  g.fillStyle = '#3b2615';
  g.fillRect(0, 0, BOARD.w, BOARD.h);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.1})`;
    g.beginPath();
    const y = r() * BOARD.h;
    g.moveTo(0, y);
    g.bezierCurveTo(BOARD.w * 0.3, y + r() * 6 - 3, BOARD.w * 0.6, y + r() * 6 - 3, BOARD.w, y + r() * 4 - 2);
    g.stroke();
  }
  g.strokeStyle = '#5a3a20';
  g.lineWidth = 6;
  g.strokeRect(3, 3, BOARD.w - 6, BOARD.h - 6);
}

function keyAt(ctx, x, y, id, swing, special) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(swing);
  ctx.strokeStyle = '#b08a3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 8, 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b08a3a';
  ctx.fillRect(-1.5, 13, 3, 22);
  ctx.fillRect(1.5, 28, 5, 2);
  ctx.fillRect(1.5, 32, 4, 2);
  ctx.fillStyle = special ? '#7a2018' : '#7a5a34';
  ctx.beginPath();
  ctx.roundRect(-11, 37, 22, 15, 3);
  ctx.fill();
  ctx.fillStyle = special ? '#f0d0c0' : '#e8dcc0';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(id, 0, 45);
  ctx.restore();
}

export function draw(ctx, s, t) {
  ctx.fillStyle = '#1d110d';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < W; x += 16) ctx.fillRect(x, 0, 8, H);
  ctx.drawImage(board, BOARD.x, BOARD.y);

  ctx.fillStyle = '#c9a548';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ROOM KEYS', W / 2, BOARD.y + 20);

  const floors = [3, 2, 1];
  floors.forEach((f, row) => {
    const y = BOARD.y + 40 + row * 76;
    ctx.fillStyle = '#c9a548';
    ctx.font = '9px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${f}F`, BOARD.x + 14, y + 6);
    for (let i = 1; i <= 4; i++) {
      const id = `${f}0${i}`;
      const x = BOARD.x + 60 + (i - 1) * 74;
      const room = s.rooms.find((r) => r.id === id);
      // 名牌
      ctx.fillStyle = '#d8c48a';
      ctx.fillRect(x - 14, y - 4, 28, 11);
      ctx.fillStyle = '#2a1c08';
      ctx.font = '8px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(id, x, y + 5);
      if (id === '204') {
        // 被膠帶貼住的名牌
        ctx.fillStyle = 'rgba(200,195,180,0.92)';
        ctx.save();
        ctx.translate(x, y + 1);
        ctx.rotate(-0.12);
        ctx.fillRect(-18, -6, 36, 12);
        ctx.restore();
      }
      // 掛鉤
      ctx.fillStyle = '#8a7040';
      circle(ctx, x, y + 14, 2.5);
      if (hasKey(s, room)) {
        const swing = Math.sin(t * 1.3 + i + f) * 0.03 + (id === '204' ? Math.sin(t * 2.1) * 0.08 : 0);
        keyAt(ctx, x, y + 14, id, swing, id === '204');
      }
    }
  });

  const light = ctx.createRadialGradient(W / 2, H * 0.3, 60, W / 2, H * 0.5, 420);
  light.addColorStop(0, 'rgba(255,190,120,0.08)');
  light.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, W, H);
}

export function hotspots() {
  return [];
}
