import { faceRects } from "../game/config.js";
export const shieldSvg =
  '<svg viewBox="0 0 32 40" aria-label="Броня"><path d="M3 5L16 1 29 5 27 25 16 38 5 25Z" fill="#315769" stroke="#d5b97c" stroke-width="2"/></svg>';
export const dropSvg =
  '<svg viewBox="0 0 32 40" aria-label="Здоровье"><path d="M16 1C12 10 2 17 2 27a14 12 0 0028 0C30 17 20 9 16 1Z" fill="#873e32" stroke="#d5b97c" stroke-width="2"/></svg>';
export function drawActionIcons(u, assets) {
  if (!assets.medals) return;
  for (let b of document.querySelectorAll("[data-action]")) {
    let a = b.dataset.action,
      i =
        a === "wait"
          ? 4
          : a === "normal"
            ? u?.id === 0
              ? 0
              : 2
            : u?.id === 0
              ? 1
              : 3,
      c = b.querySelector("canvas"),
      g = c.getContext("2d");
    g.clearRect(0, 0, 256, 256);
    if (a === "defense" || a === "abilities") {
      g.save();
      g.translate(128, 128);
      g.shadowColor = "#d4af6855";
      g.shadowBlur = 14;
      g.strokeStyle = "#d7b777";
      g.fillStyle = "#254540";
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, 91, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = "#f0d7a4";
      g.fillStyle = "#8c7245";
      g.lineWidth = 6;
      g.beginPath();
      if (a === "defense") {
        g.moveTo(-44, -49);
        g.lineTo(0, -62);
        g.lineTo(44, -49);
        g.lineTo(37, 18);
        g.quadraticCurveTo(22, 42, 0, 58);
        g.quadraticCurveTo(-22, 42, -37, 18);
        g.closePath();
        g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(0, -45);
        g.lineTo(0, 35);
        g.moveTo(-27, -11);
        g.lineTo(27, -11);
        g.stroke();
      } else {
        for (let j = 0; j < 8; j++) {
          const angle = (j * Math.PI) / 4 - Math.PI / 2,
            r = j % 2 ? 20 : 64;
          g.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
        }
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = "#ffe8b5";
        g.beginPath();
        g.arc(0, 0, 10, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      continue;
    }

    g.drawImage(assets.medals, i * 434.4 + 16, 140, 408, 426, 0, 0, 256, 256);
  }
}
export function drawFace(canvas, id, assets) {
  let c = canvas.getContext("2d");
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (!assets.sprites) return;
  let r = id === 0 ? [286, 8, 145, 151] : faceRects[id];
  c.drawImage(
    id === 0 ? assets.gun : assets.sprites,
    ...r,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}
