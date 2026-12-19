// VHS／CRT 後製：色調、雜訊、掃描線、暗角、訊號撕裂
import { W, H, makeCanvas } from '../util.js';

let noise = [];
let scan, vignette;
let frame = 0;

export function initPost() {
  noise = [];
  for (let i = 0; i < 4; i++) {
    const c = makeCanvas(W / 2, H / 2);
    const g = c.getContext('2d');
    const img = g.createImageData(c.width, c.height);
    for (let p = 0; p < img.data.length; p += 4) {
      const v = (Math.random() * 255) | 0;
      img.data[p] = img.data[p + 1] = img.data[p + 2] = v;
      img.data[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    noise.push(c);
  }
  scan = makeCanvas(W, H);
  const sg = scan.getContext('2d');
  sg.fillStyle = 'rgba(0,0,0,0.2)';
  for (let y = 0; y < H; y += 2) sg.fillRect(0, y, W, 1);

  vignette = makeCanvas(W, H);
  const vg = vignette.getContext('2d');
  const gr = vg.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(0,0,0,0.75)');
  vg.fillStyle = gr;
  vg.fillRect(0, 0, W, H);
}

export function applyPost(ctx, glitch, tint = '#dccbb2') {
  frame++;
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 偏色（旅館：昏黃）
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';

  // 訊號撕裂
  const bands = glitch > 0.05 ? Math.floor(Math.random() * (1 + glitch * 6)) : 0;
  for (let i = 0; i < bands; i++) {
    if (Math.random() > glitch * 1.5) continue;
    const y = Math.random() * H;
    const h = 1 + Math.random() * 10;
    const off = (Math.random() - 0.5) * 24 * glitch;
    ctx.drawImage(ctx.canvas, 0, y, W, h, off, y, W, h);
  }

  // 雜訊
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.1 + glitch * 0.25;
  ctx.drawImage(noise[(frame >> 1) % noise.length], 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  ctx.drawImage(scan, 0, 0);
  ctx.drawImage(vignette, 0, 0);

  // 偶爾的亮度閃爍
  if (Math.random() < 0.03 + glitch * 0.1) {
    ctx.fillStyle = `rgba(255,230,200,${Math.random() * 0.03})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
