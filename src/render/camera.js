import { W, H } from "../game/config.js";
export function calculateCamera(
  kind,
  rect,
  { zoom = 1, panX = 0, panY = 0 } = {},
  viewportHeight = 941,
) {
  let ratio = rect.width / rect.height,
    portrait = ratio < 1,
    small = viewportHeight < 600;
  if (kind === "intro") {
    let h = portrait ? H : small ? 700 : Math.min(H, W / ratio),
      w = h * ratio;
    if (w > W) {
      w = W;
      h = w / ratio;
    }
    return {
      x: Math.max(0, Math.min(W - w, (portrait ? 1350 : W / 2) - w / 2)),
      y: portrait ? 0 : small ? 120 : 0,
      w,
      h,
    };
  }
  if (portrait) {
    // Fit the complete tactical width. Extra world space becomes a painted backdrop,
    // leaving room for the turn queue and the bottom action tray.
    const w = 1200 / zoom,
      h = w / ratio;
    return {
      x: 310 + (9 * 112) / 2 - w / 2 + panX,
      y: 565 - h * 0.48 + panY,
      w,
      h,
    };
  }
  let h = Math.min(H, (small ? 775 : H) / zoom),
    w = h * ratio;
  if (w > W) {
    w = W;
    h = w / ratio;
  }
  return {
    x: Math.max(0, Math.min(W - w, (W - w) / 2 + panX)),
    y: Math.max(0, Math.min(H - h, (small ? 150 : 0) + panY)),
    w,
    h,
  };
}
