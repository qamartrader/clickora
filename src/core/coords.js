'use strict';
// Vision models answer in a 0-1000 grid. Convert to real pixels for the
// captured display, honouring the screenshot scale factor (HiDPI).
function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(1000, Math.max(0, n)) / 1000;
}
function toPixels(point, display) {
  if (!point || !display) return null;
  const fx = clamp01(point.x);
  const fy = clamp01(point.y);
  if (fx === null || fy === null) return null;
  const width = Number(display.width);
  const height = Number(display.height);
  if (!(width > 0) || !(height > 0)) return null;
  return {
    x: Math.round(fx * (width - 1)),
    y: Math.round(fy * (height - 1)),
  };
}
// When the screenshot sent to the model was downscaled, the model's grid is
// still 0-1000, so only the real display size matters. This helper documents
// and tests that invariant.
function downscaleSize(width, height, maxEdge = 1280) {
  const w = Number(width); const h = Number(height);
  if (!(w > 0) || !(h > 0)) return null;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
}
module.exports = { toPixels, downscaleSize, clamp01 };
