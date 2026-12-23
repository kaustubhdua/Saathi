/**
 * Prepares a photo for reading: a readable size, grey, and every area judged against the paper around it,
 * so a shadow or a dim page on a bright table still shows its ink. Works on a copy; the paper is never altered.
 * Self-contained on purpose: the benchmark runs this same function inside Chrome.
 */
export function preparePhoto(bmp) {
  const longest = Math.max(bmp.width, bmp.height), scale = Math.min(2200, Math.max(1500, longest)) / longest;
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; return [c, g]; };
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const [c, g] = canvas(w, h);
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
  const grey = (p, i) => (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;

  // Paper brightness nearby: the lightest value in each neighbourhood of a small copy, smoothed back up.
  const sw = Math.max(1, w >> 3), sh = Math.max(1, h >> 3), r = 3;
  const [s, sg] = canvas(sw, sh); sg.drawImage(c, 0, 0, sw, sh);
  const small = sg.getImageData(0, 0, sw, sh), src = Uint8Array.from({ length: sw * sh }, (_, i) => grey(small.data, i * 4));
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    let max = 0;
    for (let yy = Math.max(0, y - r); yy <= Math.min(sh - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(sw - 1, x + r); xx++) max = Math.max(max, src[yy * sw + xx]);
    const i = (y * sw + x) * 4; small.data[i] = small.data[i + 1] = small.data[i + 2] = max;
  }
  sg.putImageData(small, 0, 0);
  const [, bg] = canvas(w, h); bg.drawImage(s, 0, 0, w, h);
  const paper = bg.getImageData(0, 0, w, h).data, img = g.getImageData(0, 0, w, h), px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    const v = Math.min(1, grey(px, i) / Math.max(24, paper[i]));
    px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, (v - 0.3) / 0.6 * 255));
  }
  g.putImageData(img, 0, 0);
  return c;
}
