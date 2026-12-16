// Makes the white background of a scanned stamp/signature/logo transparent, trims empty edges,
// and shrinks it so the data file stays small.
export async function cleanImage(file, { maxSize = 600, threshold = 225, soft = 30, removeWhite = true } = {}) {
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
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (removeWhite) {
        // "How white" = the darkest channel. Near-white -> transparent, with a soft edge.
        const light = Math.min(px[i], px[i + 1], px[i + 2]);
        if (light >= threshold) px[i + 3] = 0;
        else if (light > threshold - soft) px[i + 3] = Math.round(px[i + 3] * (threshold - light) / soft);
      }
      if (px[i + 3] > 20) {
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
