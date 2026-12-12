import { W, H, RENDER_WIDTH, RENDER_HEIGHT } from "../game/config.js";
export function createSurface() {
  const canvas = document.createElement("canvas");
  canvas.width = RENDER_WIDTH;
  canvas.height = RENDER_HEIGHT;
  const context = canvas.getContext("2d");
  context.setTransform(RENDER_WIDTH / W, 0, 0, RENDER_HEIGHT / H, 0, 0);
  return { canvas, context };
}
export function presentFrame(source, out, camera, background) {
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.clearRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);
  if (camera.h > H) {
    const backdrop = out.createLinearGradient(0, 0, 0, RENDER_HEIGHT);
    backdrop.addColorStop(0, "#233c3c");
    backdrop.addColorStop(1, "#101f24");
    out.fillStyle = backdrop;
    out.fillRect(0, 0, RENDER_WIDTH, RENDER_HEIGHT);
  } else {
    out.drawImage(background, 0, 0, RENDER_WIDTH, RENDER_HEIGHT);
  }
  out.imageSmoothingEnabled = true;
  out.imageSmoothingQuality = "high";
  out.drawImage(
    source,
    (camera.x * RENDER_WIDTH) / W,
    (camera.y * RENDER_HEIGHT) / H,
    (camera.w * RENDER_WIDTH) / W,
    (camera.h * RENDER_HEIGHT) / H,
    0,
    0,
    RENDER_WIDTH,
    RENDER_HEIGHT,
  );
}
