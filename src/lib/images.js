// Makes the paper background of a scanned stamp / signature / logo transparent.
// "Colour to alpha" against white: ink keeps its real colour with smooth edges,
// and faint marks (paper texture, light smudges) below `strength` are removed.
export async function cleanImage(file, { maxSize = 700, strength = 0.18, removeWhite = true } = {}) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;

  // Paper colour = the brightest common colour (scans are rarely pure white)
  let pr = 255, pg = 255, pb = 255;
  if (removeWhite) {
    const lum = [];
    for (let i = 0; i < px.length; i += 4 * 7) if (px[i + 3] > 250) lum.push([px[i] + px[i + 1] + px[i + 2], i]);
    if (!lum.length) lum.push([765, -1]);
    lum.sort((a, b) => b[0] - a[0]);
    const top = lum.slice(0, Math.max(1, Math.floor(lum.length * 0.2)));
    pr = pg = pb = 0;
    for (const [, i] of top) { if (i < 0) { pr += 255; pg += 255; pb += 255; continue; } pr += px[i]; pg += px[i + 1]; pb += px[i + 2]; }
    pr /= top.length; pg /= top.length; pb /= top.length;
  }

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a0 = px[i + 3] / 255; // already-transparent parts of a PNG stay transparent
      if (removeWhite && a0 > 0) {
        const a = Math.max(
          (pr - px[i]) / Math.max(pr, 1),
          (pg - px[i + 1]) / Math.max(pg, 1),
          (pb - px[i + 2]) / Math.max(pb, 1),
          0,
        );
        // drop faint marks, then stretch the rest back to full strength
        let alpha = (a - strength) / (1 - strength);
        alpha = Math.max(0, Math.min(1, alpha * 1.35));
        if (alpha > 0) {
          // un-blend the paper colour so edges don't keep a white halo
          const inv = 1 - alpha;
          px[i] = Math.max(0, Math.min(255, (px[i] - inv * pr) / alpha));
          px[i + 1] = Math.max(0, Math.min(255, (px[i + 1] - inv * pg) / alpha));
          px[i + 2] = Math.max(0, Math.min(255, (px[i + 2] - inv * pb) / alpha));
        }
        px[i + 3] = Math.round(alpha * a0 * 255);
      }
      if (px[i + 3] > 24) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  if (maxX < 0) return canvas.toDataURL('image/png');
  const pad = 4;
  const cx = Math.max(0, minX - pad), cy = Math.max(0, minY - pad);
  const cw = Math.min(w, maxX + pad + 1) - cx, ch = Math.min(h, maxY + pad + 1) - cy;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d').drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return out.toDataURL('image/png');
}
