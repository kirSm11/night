import { W, H, spriteRects } from "../game/config.js";
import { createSurface } from "./surface.js";
export function createHarborRenderer(assets) {
  const { canvas, context: hc } = createSurface();
  const sea = new Path2D(
    "M0 506H934V587L855 610 731 626 690 650 531 650 531 708 610 754 826 818 1090 882 1435 941H0Z",
  );
  const foreground = new Path2D(
    "M531 650L730 650 935 585 935 541 1053 513 1672 507V941H1430L1080 880 820 818 608 753 531 708Z",
  );
  const sails = [
    new Path2D("M218 246L454 250 471 398 397 395 355 374 328 408 275 400Z"),
    new Path2D("M458 232L619 244 654 406 576 399 530 350Z"),
    new Path2D("M150 402L213 377 180 510 99 529Z"),
  ];
  function objectSlice(
    x,
    y,
    w,
    h,
    dx = 0,
    dy = 0,
    angle = 0,
    pivotX = x + w / 2,
    pivotY = y + h,
  ) {
    hc.save();
    hc.translate(pivotX + dx, pivotY + dy);
    hc.rotate(angle);
    hc.translate(-pivotX, -pivotY);
    hc.drawImage(assets.objects, x, y, w, h, x, y, w, h);
    hc.restore();
  }
  let currentScene = 0,
    previousScene = 0,
    changedAt = -2000;
  function storyFigures(index, sec) {
    if (index === 0) {
      // A close portrait establishes the pistol bearer before the camera opens out.
      hc.drawImage(
        assets.portrait,
        880,
        70 + Math.sin(sec * 0.8) * 2,
        710,
        970,
      );
      return;
    }
    function figure(id, x, floor, height, mirror = false) {
      const r = spriteRects[id],
        width = (height * r[2]) / r[3];
      hc.save();
      hc.translate(x, floor);
      hc.fillStyle = "#172b2844";
      hc.beginPath();
      hc.ellipse(0, 0, width * 0.38, 13, 0, 0, Math.PI * 2);
      hc.fill();
      if (mirror) hc.scale(-1, 1);
      hc.drawImage(
        assets.sprites,
        ...r,
        -width / 2,
        -height + Math.sin(sec + id) * 1.4,
        width,
        height,
      );
      hc.restore();
    }
    figure(1, 1160, 760, 410);
    figure(2, 1460, 900, 520, true);
    if (index >= 2) {
      figure(4, 750, 890, 470);
      figure(3, 960, 960, 580);
    }
  }
  function drawHarbor(t, sceneIndex = 0) {
    sceneIndex = Math.max(0, Math.min(2, sceneIndex));
    if (sceneIndex !== currentScene) {
      previousScene = currentScene;
      currentScene = sceneIndex;
      changedAt = t;
    }
    let sec = t / 1000;
    hc.clearRect(0, 0, W, H);
    hc.drawImage(assets.plate, 0, 0, W, H);
    hc.save();
    hc.clip(sea);
    for (let y = 506; y < H; y += 4) {
      let depth = (y - 506) / (H - 506),
        off =
          Math.sin(y * 0.025 + sec * 0.65) * 5 +
          Math.sin(y * 0.011 - sec * 0.36) * 8 +
          Math.sin(sec * 0.23) * 4;
      let sy = Math.max(
        506,
        Math.min(H - 5, y + Math.sin(sec * 0.8 + y * 0.03) * 2),
      );
      hc.drawImage(
        assets.plate,
        0,
        sy,
        W,
        5,
        off - 12 * depth,
        y,
        W + 26 * depth,
        5,
      );
    }
    // Foam traces travel along the current; broad reflected bands undulate separately.
    for (let i = 0; i < 32; i++) {
      let p = (sec * 0.075 + i * 0.173) % 1,
        x = ((i * 173) % 1300) - 60 * p,
        y = 540 + ((i * 53) % 390) + 7 * Math.sin(sec * 0.7 + i),
        len = 25 + ((i * 19) % 110);
      hc.globalAlpha = Math.sin(p * Math.PI) * (0.16 + (i % 3) * 0.035);
      hc.strokeStyle = "#e7e9d8";
      hc.lineWidth = 1 + (i % 2) * 0.5;
      hc.beginPath();
      hc.moveTo(x, y);
      hc.bezierCurveTo(x + len * 0.25, y - 3, x + len * 0.6, y + 4, x + len, y);
      hc.stroke();
    }
    hc.globalAlpha = 1;
    hc.restore();
    const bob = Math.sin(sec * 0.9) * 3.2,
      roll = Math.sin(sec * 0.73) * 0.0032;
    hc.save();
    hc.translate(392, 690 + bob);
    hc.rotate(roll);
    hc.translate(-392, -690);
    // Cut sails out of the ship layer, then deform each sail around its yard independently.
    hc.save();
    let body = new Path2D("M0 0H721V770H0Z");
    sails.forEach((s) => body.addPath(s));
    hc.clip(body, "evenodd");
    hc.drawImage(assets.objects, 0, 0, 721, 770, 0, 0, 721, 770);
    hc.restore();
    sails.forEach((s, i) => {
      hc.save();
      hc.clip(s);
      hc.translate(0, Math.sin(sec * (1.15 + i * 0.13) + i * 2) * 1.6);
      hc.transform(1, 0, Math.sin(sec * 0.8 + i) * 0.002, 1, -0.8, 0);
      hc.drawImage(assets.objects, 0, 0, W, H);
      hc.restore();
    });
    hc.restore();
    objectSlice(
      814,
      300,
      188,
      270,
      0,
      Math.sin(sec * 1.17 + 2.7) * 2.8,
      Math.sin(sec * 0.91 + 1.5) * 0.006,
      906,
      539,
    );
    objectSlice(
      1028,
      220,
      200,
      288,
      0,
      0,
      Math.sin(sec * 0.44 + 1.8) * 0.004,
      1171,
      473,
    );
    objectSlice(
      1008,
      361,
      114,
      146,
      0,
      0,
      Math.sin(sec * 0.36 + 4) * 0.005,
      1094,
      480,
    );
    // Restore quay in front of the hull and draw the original dock workers as independent islands.
    hc.save();
    hc.clip(foreground);
    hc.drawImage(assets.plate, 0, 0, W, H);
    hc.restore();
    const blend = Math.min(1, Math.max(0, (t - changedAt) / 1400));
    const eased = blend * blend * (3 - 2 * blend);
    if (eased < 1) {
      hc.save();
      hc.globalAlpha = 1 - eased;
      storyFigures(previousScene, sec);
      hc.restore();
    }
    hc.save();
    hc.globalAlpha = eased;
    storyFigures(currentScene, sec);
    hc.restore();
    // Expanding bow ripples, confined to water.
    hc.save();
    hc.clip(sea);
    for (let i = 0; i < 4; i++) {
      let p = (sec * 0.16 + i * 0.25) % 1;
      hc.strokeStyle = `rgba(223,235,222,${(1 - p) * 0.42})`;
      hc.lineWidth = 1.6 * (1 - p) + 0.5;
      hc.beginPath();
      hc.ellipse(
        245,
        744 + bob,
        60 + p * 85,
        9 + p * 20,
        -0.08,
        0.05,
        Math.PI * 1.04,
      );
      hc.stroke();
    }
    hc.restore();
    // A small warm lantern glow that breathes at a different frequency.
    let glow = hc.createRadialGradient(1475, 386, 0, 1475, 386, 45);
    glow.addColorStop(
      0,
      `rgba(246,175,76,${0.11 + Math.sin(sec * 2.7) * 0.025})`,
    );
    glow.addColorStop(1, "#edac4c00");
    hc.fillStyle = glow;
    hc.fillRect(1430, 341, 90, 90);
  }

  return { canvas, render: drawHarbor };
}
