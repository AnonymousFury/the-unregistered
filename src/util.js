export const W = 640;
export const H = 360;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const approach = (v, target, step) =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Soft radial sprite used for fog, clouds and glows. */
export function blobSprite(radius, rgb, alpha = 1) {
  const c = makeCanvas(radius * 2, radius * 2);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gr.addColorStop(0, `rgba(${rgb},${alpha})`);
  gr.addColorStop(0.5, `rgba(${rgb},${alpha * 0.45})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, radius * 2, radius * 2);
  return c;
}

/** Grimy wall texture shared by the interior views. */
export function wallTexture(seed, base = '#0d120f') {
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const r = mulberry32(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.14)';
    g.fillRect((r() * W) | 0, (r() * H) | 0, 1 + ((r() * 2) | 0), 1 + ((r() * 2) | 0));
  }
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(0,0,0,${0.06 + r() * 0.1})`;
    g.fillRect(r() * W, r() * 60, 2 + r() * 5, 80 + r() * 220);
  }
  return c;
}

export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
