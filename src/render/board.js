import { createPoseLibrary, paintedDeathAlpha } from "./animation.js";
import { movementCost } from "../game/engine.js";
import {
  attackOffset,
  hitOffset,
  deathPose,
  drawCombatEffects,
} from "./combat-effects.js";

const W = 1600,
  H = 900,
  COLS = 9,
  ROWS = 7;
const cargo = new Path2D(
  "M710 350L753 329 826 361 860 364 901 376 944 378 969 439 997 486 999 538 969 550 895 551 882 575 776 581 739 572 672 557 620 545 615 499 636 451 668 427 671 395 707 379Z",
);
const heads = [
  [195, 42, 110, 135],
  [570, 45, 135, 140],
  [1040, 105, 130, 130],
  [1480, 67, 135, 145],
  [1910, 88, 135, 140],
];
const blocked = (x, y) => x >= 3 && x <= 5 && y >= 2 && y <= 4;
function point(x, y) {
  const t = y / ROWS;
  return { x: 360 - 180 * t + ((760 + 380 * t) * x) / COLS, y: 250 + 540 * t };
}
function crossesRect(a, b, rect) {
  let near = 0,
    far = 1;
  for (const [start, end, lower, upper] of [
    [a.x, b.x, rect.x, rect.x + rect.width],
    [a.y, b.y, rect.y, rect.y + rect.height],
  ]) {
    const delta = end - start;
    if (!delta) {
      if (start <= lower || start >= upper) return false;
      continue;
    }
    const p = (lower - start) / delta,
      q = (upper - start) / delta;
    near = Math.max(near, Math.min(p, q));
    far = Math.min(far, Math.max(p, q));
  }
  return far - near > 0.001;
}
function polygon(ctx, x, y, inset = 0) {
  const corners = [
    point(x + inset, y + inset),
    point(x + 1 - inset, y + inset),
    point(x + 1 - inset, y + 1 - inset),
    point(x + inset, y + 1 - inset),
  ];
  ctx.beginPath();
  corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}
export function createBoard(canvas, images) {
  const ctx = canvas.getContext("2d");
  const poseLibrary = createPoseLibrary(images);
  const effectAnchors = new WeakMap();
  let frame = { scale: 1, x: 0, y: 0, dpr: 1 };
  let zoomValue = 1,
    panX = 0,
    panY = 0,
    focus = null,
    manualPan = false;
  const facings = new Map();
  let pickRegions = [],
    figurePixels = null,
    statBadges = [],
    figureBounds = [],
    headBounds = [];
  let poseState = [],
    effectsState = [],
    badgeLayoutKey = "",
    badgeRects = new Map(),
    badgeGeometry = new Map();
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const localX = clientX - rect.left,
      localY = clientY - rect.top;
    const badge = statBadges.find(
      (b) =>
        localX >= b.rect.x &&
        localX <= b.rect.x + b.rect.width &&
        localY >= b.rect.y &&
        localY <= b.rect.y + b.rect.height,
    );
    if (badge) return badge.id;
    const px = (clientX - rect.left) * frame.dpr,
      py = (clientY - rect.top) * frame.dpr;
    if (!figurePixels) {
      const sheet = document.createElement("canvas");
      sheet.width = images.figures.width;
      sheet.height = images.figures.height;
      const g = sheet.getContext("2d", { willReadFrequently: true });
      g.drawImage(images.figures, 0, 0);
      figurePixels = g.getImageData(0, 0, sheet.width, sheet.height).data;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const cargoHit = ctx.isPointInPath(
      cargo,
      (px - frame.x) / frame.scale,
      (py - frame.y) / frame.scale,
    );
    ctx.restore();
    for (let i = pickRegions.length - 1; i >= 0; i--) {
      const r = pickRegions[i];
      if (r.interactive === false || (cargoHit && r.footY < 570)) continue;
      const local = new DOMPoint(px, py).matrixTransform(r.matrix.inverse());
      const tx = (local.x - (r.drawX ?? -r.w / 2)) / (r.drawW ?? r.w),
        ty = (local.y - (r.drawY ?? -r.h)) / (r.drawH ?? r.h);
      if (tx < 0 || tx >= 1 || ty < 0 || ty >= 1) continue;
      if (r.pose) {
        const sx = Math.min(r.pose.width - 1, Math.floor(tx * r.pose.width)),
          sy = Math.min(r.pose.height - 1, Math.floor(ty * r.pose.height));
        if (r.pose.pixels[(sy * r.pose.width + sx) * 4 + 3] > 100) return r.id;
      } else {
        const sx = Math.floor(((r.sprite + tx) * images.figures.width) / 5),
          sy = Math.floor(ty * 710);
        if (figurePixels[(sy * images.figures.width + sx) * 4 + 3] > 100)
          return r.id;
      }
    }
    return null;
  }
  function viewport(width, height) {
    const short = width > height && height < 540;
    const bounds = short
      ? { x: 220, y: 145, w: 1110, h: 665 }
      : { x: 180, y: 120, w: 1180, h: 695 };
    const scale =
      Math.max(
        Math.min(width / bounds.w, height / bounds.h),
        width / W,
        height / H,
      ) * zoomValue;
    let x = width / 2 - (bounds.x + bounds.w / 2 - panX) * scale;
    let y = height / 2 - (bounds.y + bounds.h / 2 - panY) * scale;
    if (focus && !manualPan) {
      const p = point(focus.x + 0.5, focus.y + 0.5);
      // Zoom follows the selected figure just enough to keep it fully in view.
      const left = (p.x - 65) * scale + x,
        right = (p.x + 65) * scale + x;
      const top = (p.y - 210) * scale + y,
        bottom = (p.y + 25) * scale + y;
      if (left < 12) x += 12 - left;
      else if (right > width - 12) x -= right - width + 12;
      if (top < 12) y += 12 - top;
      else if (bottom > height - 12) y -= bottom - height + 12;
    }
    x = Math.max(width - W * scale, Math.min(0, x));
    y = Math.max(height - H * scale, Math.min(0, y));
    return { scale, x, y };
  }
  function setZoom(value) {
    manualPan = false;
    zoomValue = Math.max(1, Math.min(1.8, Number(value) || 1));
    return zoomValue;
  }
  function zoom(delta) {
    return setZoom(zoomValue + delta);
  }
  function fit() {
    panX = 0;
    panY = 0;
    return setZoom(1);
  }
  function pan(dx, dy) {
    manualPan = true;
    const scale = frame.scale / frame.dpr || 1;
    panX += dx / scale;
    panY += dy / scale;
  }
  function debugVisualState() {
    return {
      facings: [...facings].map(([id, facing]) => ({ id, facing })),
      floatingLabels: false,
      poseSheets: poseLibrary.describe(),
      poses: poseState.map((p) => ({ ...p })),
      effects: effectsState.map((e) => ({ ...e })),
      statBadges: statBadges.map((b) => ({ ...b, rect: { ...b.rect } })),
      figureBounds: figureBounds.map((b) => ({ ...b })),
      headBounds: headBounds.map((b) => ({ ...b })),
      camera: {
        scale: frame.scale / frame.dpr,
        x: frame.x / frame.dpr,
        y: frame.y / frame.dpr,
        width: frame.rect?.width,
        height: frame.rect?.height,
        zoom: zoomValue,
      },
    };
  }
  function screenBounds(region, rect) {
    const [x, y, w, h] = rect,
      m = region.matrix;
    const corners = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ].map(([px, py]) => new DOMPoint(px, py).matrixTransform(m));
    const xs = corners.map((p) => p.x / frame.dpr),
      ys = corners.map((p) => p.y / frame.dpr);
    return {
      id: region.id,
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  }
  function drawStats(units, active, targetId, heldId) {
    const width = frame.rect.width,
      height = frame.rect.height;
    figureBounds = pickRegions.map((r) =>
      screenBounds(
        { ...r, matrix: r.stableMatrix || r.matrix },
        r.stableRect || [-r.w / 2, -r.h, r.w, r.h],
      ),
    );
    headBounds = pickRegions.map((r) => {
      if (r.pose)
        return screenBounds({ ...r, matrix: r.stableMatrix || r.matrix }, [
          -r.h * 0.17,
          -r.h,
          r.h * 0.34,
          r.h * 0.24,
        ]);
      const h = heads[r.sprite];
      return screenBounds({ ...r, matrix: r.stableMatrix || r.matrix }, [
        -r.w / 2 +
          ((h[0] - (r.sprite * images.figures.width) / 5) /
            (images.figures.width / 5)) *
            r.w,
        -r.h + (h[1] / 710) * r.h,
        (h[2] / (images.figures.width / 5)) * r.w,
        (h[3] / 710) * r.h,
      ]);
    });
    const panels = [
      ...document.querySelectorAll(".hud-panel, #queue, #target:not([hidden])"),
    ]
      .map((el) => el.getBoundingClientRect())
      .map((r) => ({
        x: r.left - frame.rect.left,
        y: r.top - frame.rect.top,
        width: r.width,
        height: r.height,
      }));
    const layoutKey = JSON.stringify([
      frame.scale,
      frame.x,
      frame.y,
      frame.rect.width,
      frame.rect.height,
    ]);
    const moved = figureBounds.some((f) => {
      const old = badgeGeometry.get(f.id);
      return (
        old &&
        (Math.abs(old.x - f.x) > 0.05 ||
          Math.abs(old.y - f.y) > 0.05 ||
          Math.abs(old.width - f.width) > 0.05 ||
          Math.abs(old.height - f.height) > 0.05)
      );
    });
    if (layoutKey !== badgeLayoutKey || moved) badgeRects.clear();
    badgeLayoutKey = layoutKey;
    badgeGeometry = new Map(figureBounds.map((f) => [f.id, { ...f }]));
    statBadges = [];
    const intersects = (a, b, pad = 3) =>
      a.x < b.x + b.width + pad &&
      a.x + a.width > b.x - pad &&
      a.y < b.y + b.height + pad &&
      a.y + a.height > b.y - pad;
    const ordered = [...units].sort(
      (a, b) =>
        (a === active ? -2 : a.id === targetId ? -1 : 0) -
        (b === active ? -2 : b.id === targetId ? -1 : 0),
    );
    for (const unit of ordered) {
      const region = pickRegions.find((r) => r.id === unit.id);
      if (!region) continue;
      const raw = new DOMPoint(0, 0).matrixTransform(
        region.stableMatrix || region.matrix,
      );
      const anchor = { x: raw.x / frame.dpr, y: raw.y / frame.dpr };
      const body = figureBounds.find((r) => r.id === unit.id);
      if (
        body.x + body.width <= 0 ||
        body.y + body.height <= 0 ||
        body.x >= width ||
        body.y >= height
      )
        continue;
      const bw = 62,
        bh = 20,
        margin = 5;
      const ax = Math.max(
        margin + bw / 2,
        Math.min(width - margin - bw / 2, anchor.x),
      );
      const ay = Math.max(margin, Math.min(height - margin - bh, anchor.y));
      const candidates = [
        { x: ax - bw / 2, y: ay + 15 },
        { x: body.x + body.width + 7, y: ay - bh / 2 },
        { x: body.x - bw - 7, y: ay - bh / 2 },
        { x: ax - bw / 2, y: body.y - bh - 7 },
      ];
      for (let radius = 26; radius < Math.max(width, height); radius += 22)
        for (let step = 0; step < 16; step++) {
          const angle = Math.PI / 2 + (step * Math.PI) / 8;
          candidates.push({
            x: ax + Math.cos(angle) * radius - bw / 2,
            y: ay + Math.sin(angle) * radius - bh / 2,
          });
        }
      for (let y = margin; y <= height - margin - bh; y += bh + 7)
        for (let x = margin; x <= width - margin - bw; x += bw + 7)
          candidates.push({ x, y });
      const valid = candidates
        .filter(
          (r) =>
            r.x >= margin &&
            r.y >= margin &&
            r.x + bw <= width - margin &&
            r.y + bh <= height - margin,
        )
        .map((r) => ({ ...r, width: bw, height: bh }))
        .filter(
          (r) =>
            !panels.some((f) => intersects(r, f, 4)) &&
            !figureBounds.some((f) => intersects(r, f)) &&
            !statBadges.some((b) => intersects(r, b.rect, 4)),
        );
      valid.sort(
        (a, b) =>
          Math.hypot(a.x + bw / 2 - ax, a.y + bh / 2 - ay) -
          Math.hypot(b.x + bw / 2 - ax, b.y + bh / 2 - ay),
      );
      // A playable stage always has open paving; the final clamp also keeps the
      // indicator visible when its unit is outside the camera during a pan.
      const clearLink = valid.slice(0, 24).find((r) => {
        const center = { x: r.x + bw / 2, y: r.y + bh / 2 };
        return (
          !figureBounds.some(
            (f) => f.id !== unit.id && crossesRect(anchor, center, f),
          ) && !statBadges.some((b) => crossesRect(anchor, center, b.rect))
        );
      });
      const cached = badgeRects.get(unit.id);
      const validCached =
        cached &&
        cached.x >= 5 &&
        cached.y >= 5 &&
        cached.x + cached.width <= width - 5 &&
        cached.y + cached.height <= height - 5 &&
        !panels.some((f) => intersects(cached, f, 4)) &&
        !figureBounds.some((f) => intersects(cached, f)) &&
        !statBadges.some((b) => intersects(cached, b.rect, 4));
      const rect = (validCached ? cached : null) ||
        clearLink ||
        valid[0] || {
          x: margin,
          y: margin + statBadges.length * (bh + 5),
          width: bw,
          height: bh,
        };
      badgeRects.set(unit.id, rect);
      statBadges.push({
        id: unit.id,
        armor: unit.armor,
        hp: unit.hp,
        rect,
        anchor,
        highlighted: unit.id === heldId,
        offscreen:
          anchor.x < 0 || anchor.x > width || anchor.y < 0 || anchor.y > height,
      });
    }
    ctx.save();
    ctx.setTransform(frame.dpr, 0, 0, frame.dpr, 0, 0);
    const drawOrder = [...statBadges].sort(
      (a, b) => a.highlighted - b.highlighted,
    );
    for (const badge of drawOrder) {
      if (badge.offscreen) continue;
      const r = badge.rect,
        p = badge.anchor,
        x = Math.max(r.x + 3, Math.min(r.x + r.width - 3, p.x)),
        y = Math.max(r.y + 3, Math.min(r.y + r.height - 3, p.y)),
        cx = r.x + r.width / 2,
        cy = r.y + r.height / 2,
        dx = p.x - cx,
        dy = p.y - cy,
        k = Math.min(r.width / 2 / Math.abs(dx), r.height / 2 / Math.abs(dy)),
        bright = badge.highlighted,
        brass = bright ? "#ffe0a6" : "#d4b68a";
      // End at the visible border of the badge, not underneath its text.
      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(
        Number.isFinite(k) ? cx + dx * k : x,
        Number.isFinite(k) ? cy + dy * k : y,
      );
      ctx.lineTo(p.x, p.y);
      ctx.lineWidth = bright ? 4.5 : 3.2;
      ctx.strokeStyle = bright ? "#211911ed" : "#291e16bc";
      ctx.stroke();
      ctx.lineWidth = bright ? 2.45 : 1.45;
      ctx.strokeStyle = brass;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, bright ? 4.5 : 3.45, 0, 2 * Math.PI);
      ctx.fillStyle = "#392b20";
      ctx.fill();
      ctx.lineWidth = bright ? 2 : 1.25;
      ctx.stroke();
      ctx.restore();
    }
    for (const badge of drawOrder) {
      const r = badge.rect;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.shadowColor = "#17201ac0";
      ctx.shadowBlur = 3;
      ctx.fillStyle = "#192a2bf0";
      ctx.fillRect(0, 0, 31, 20);
      ctx.fillStyle = "#482a27f2";
      ctx.fillRect(31, 0, 31, 20);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = badge.highlighted
        ? "#ffe0a6"
        : badge.id === active?.id
          ? "#e4c586"
          : badge.id === targetId
            ? "#e7a084"
            : "#ad986d";
      ctx.lineWidth = badge.highlighted ? 2 : 1;
      ctx.strokeRect(0.5, 0.5, 61, 19);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(31, 0.5);
      ctx.lineTo(31, 19.5);
      ctx.strokeStyle = "#7b806b";
      ctx.stroke();
      ctx.font = "bold 11px Georgia";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#b9e2f0";
      ctx.fillText("◆" + badge.armor, 15.5, 10.5);
      ctx.fillStyle = "#ffd2c6";
      ctx.fillText("♥" + badge.hp, 46.5, 10.5);
      ctx.restore();
    }
    ctx.restore();
  }
  function resize() {
    const r = canvas.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(r.width * dpr)),
      height = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const view = viewport(r.width, r.height);
    const scale = view.scale * dpr;
    frame = {
      scale,
      x: view.x * dpr,
      y: view.y * dpr,
      rect: r,
      dpr,
    };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#172321";
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(scale, 0, 0, scale, frame.x, frame.y);
  }
  function cell(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const view = viewport(r.width, r.height);
    const scale = view.scale,
      ox = view.x,
      oy = view.y;
    const wx = (clientX - r.left - ox) / scale,
      wy = (clientY - r.top - oy) / scale;
    const yf = (wy - 250) / 540,
      y = Math.floor(yf * ROWS);
    const x = Math.floor(((wx - (360 - 180 * yf)) / (760 + 380 * yf)) * COLS);
    return x >= 0 && x < COLS && y >= 0 && y < ROWS ? { x, y } : null;
  }
  function portrait(target, sprite = 0) {
    const g = target.getContext("2d");
    g.clearRect(0, 0, target.width, target.height);
    const id = Math.max(0, Math.min(4, Number(sprite) || 0)),
      r = heads[id];
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(images.figures, ...r, 0, 0, target.width, target.height);
  }
  function render(
    b,
    {
      selected = null,
      targetId = null,
      heldId = null,
      hover = null,
      targets = new Map(),
      path = [],
      anim = null,
      fx = [],
      dying = [],
      mode = "move",
    } = {},
  ) {
    const active =
      typeof selected === "object"
        ? selected
        : b.units.find((u) => u.id === selected);
    focus =
      active || b.units.find((u) => u.hp > 0 && u.id === targetId) || null;
    resize();
    pickRegions = [];
    poseState = [];
    ctx.drawImage(images.arena, 0, 0, W, H);
    ctx.save();
    const gridMask = new Path2D();
    gridMask.rect(0, 0, W, H);
    gridMask.addPath(cargo);
    ctx.clip(gridMask, "evenodd");
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (blocked(x, y)) continue;
        const unit = b.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
        const reachable =
          targets?.has?.(`${x},${y}`) || targets?.has?.(y * COLS + x);
        const current = active?.x === x && active?.y === y;
        const isHover = hover?.x === x && hover?.y === y;
        const picked = unit && unit.id === targetId;
        polygon(ctx, x, y, 0.025);
        ctx.fillStyle = unit?.side
          ? "#a044393b"
          : current
            ? "#71c6d15e"
            : reachable && mode !== "attack"
              ? "#65b9ce32"
              : "#ffffff05";
        ctx.fill();
        ctx.strokeStyle = current
          ? "#f2d594"
          : unit?.side
            ? "#c9867377"
            : reachable
              ? "#a9dce1aa"
              : "#f4ecce5c";
        ctx.lineWidth = current ? 3 : 1.3;
        ctx.stroke();
        if (isHover || picked) {
          polygon(ctx, x, y, 0.045);
          ctx.strokeStyle = picked ? "#ffb188" : "#ffedb9";
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    if (path?.length) {
      ctx.beginPath();
      const start = active ? point(active.x + 0.5, active.y + 0.5) : null;
      if (start) ctx.moveTo(start.x, start.y);
      for (const node of path) {
        const p = point((node.x ?? node[0]) + 0.5, (node.y ?? node[1]) + 0.5);
        ctx.lineTo(p.x, p.y);
      }
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = "#e3f1e4";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      path.forEach((node, i) => {
        const p = point((node.x ?? node[0]) + 0.5, (node.y ?? node[1]) + 0.5);
        ctx.fillStyle = "#172c2c";
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = "bold 17px Georgia";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#efe5ba";
        ctx.fillText(
          String(active ? movementCost(active, i + 1) : i + 1),
          p.x,
          p.y,
        );
      });
    }
    ctx.restore();
    function position(u) {
      if (anim?.id === u.id && anim.from && anim.to) {
        const route = anim.path?.length > 1 ? anim.path : [anim.from, anim.to];
        const progress =
          Math.max(0, Math.min(1, anim.progress)) * (route.length - 1);
        const segment = Math.min(route.length - 2, Math.floor(progress));
        const k = progress - segment;
        const from = route[segment],
          to = route[segment + 1];
        const a = point(from[0] + 0.5, from[1] + 0.5),
          z = point(to[0] + 0.5, to[1] + 0.5);
        return {
          ...point(
            from[0] + (to[0] - from[0]) * k + 0.5,
            from[1] + (to[1] - from[1]) * k + 0.5,
          ),
          moving: true,
          gridY: from[1] + (to[1] - from[1]) * k,
          dx: z.x - a.x,
          dy: z.y - a.y,
          step: progress,
        };
      }
      return { ...point(u.x + 0.5, u.y + 0.5), gridY: u.y };
    }
    function unit(u, dyingRecord = null) {
      const p = position(u),
        sprite = Number(u.sprite ?? u.id),
        h =
          (sprite === 1 || sprite === 3 ? 200 : 190) * (0.9 + p.gridY * 0.018),
        w = (h * images.figures.width) / 5 / 710;
      const attackId =
        typeof anim?.attacker === "object" ? anim.attacker.id : anim?.attacker;
      const hitTargetId =
        typeof anim?.target === "object" ? anim.target.id : anim?.target;
      const progress = anim?.progress ?? 0;
      const foe =
        attackId === u.id
          ? b.units.find((v) => v.id === hitTargetId)
          : b.units
              .filter((v) => v.hp > 0 && v.side !== u.side)
              .sort(
                (a, b) =>
                  (a.x - u.x) ** 2 +
                  (a.y - u.y) ** 2 -
                  ((b.x - u.x) ** 2 + (b.y - u.y) ** 2),
              )[0];
      const facing =
        (p.moving
          ? Math.sign(p.dx)
          : foe
            ? Math.sign(position(foe).x - p.x)
            : facings.get(u.id)) ||
        facings.get(u.id) ||
        1;
      facings.set(u.id, facing);
      const hitProgress =
        hitTargetId === u.id && progress >= 0.42 && progress < 0.87
          ? (progress - 0.42) / 0.45
          : null;
      const deathProgress = dyingRecord
        ? Math.min(1, dyingRecord.age / (dyingRecord.duration || 1100))
        : null;
      const pose = poseLibrary.pose(sprite, {
        attack: attackId === u.id ? progress : null,
        heavy: !!anim?.heavy,
        hit: hitProgress,
        death: deathProgress,
      });
      const oldDeath =
        dyingRecord && !pose
          ? deathPose(
              dyingRecord.age,
              dyingRecord.duration,
              dyingRecord.sourceDirection,
            )
          : null;
      const death = dyingRecord
        ? {
            x: oldDeath?.x || 0,
            y: oldDeath?.y || 0,
            angle: oldDeath?.angle || 0,
            alpha: pose ? paintedDeathAlpha(deathProgress) : oldDeath.alpha,
          }
        : null;
      const transient =
        attackId === u.id
          ? attackOffset(progress, facing, sprite === 0, !!anim.heavy)
          : { x: 0, y: 0, phase: "idle" };
      const impact =
        hitTargetId === u.id
          ? hitOffset(progress, -facing, !!anim?.heavy)
          : { x: 0, y: 0 };
      const gain = pose?.painted ? 0.25 : 1,
        offsetX = (transient.x + impact.x) * gain + (death?.x || 0),
        offsetY = (transient.y + impact.y) * gain + (death?.y || 0);
      ctx.save();
      ctx.translate(p.x, p.y);
      const logicalMatrix = ctx.getTransform();
      if (death) ctx.globalAlpha = Math.max(0, death.alpha);
      ctx.fillStyle = "#19241b55";
      ctx.beginPath();
      ctx.ellipse(
        0,
        1,
        pose?.index === 11
          ? ((pose.width * h) / pose.referenceHeight) * 0.35
          : 29,
        9,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      if (!dyingRecord && (u === active || u.id === targetId)) {
        ctx.save();
        ctx.strokeStyle = u.id === targetId ? "#ffd2a1" : "#e9d39a";
        ctx.lineWidth = 2.5;
        ctx.fillStyle = u.id === targetId ? "#b65c424d" : "#58b1ba4d";
        ctx.beginPath();
        ctx.ellipse(0, 2, 34, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      if (p.moving) {
        ctx.translate(0, -Math.abs(Math.sin(p.step * Math.PI * 4)) * 2);
      }
      ctx.translate(offsetX, offsetY);
      if (death?.angle) ctx.rotate(death.angle);
      const nativeFacing = pose ? 1 : sprite === 4 ? -1 : 1;
      ctx.scale(facing / nativeFacing, 1);
      const sheetScale = pose ? h / pose.referenceHeight : null,
        drawW = pose ? pose.width * sheetScale : w,
        drawH = pose ? pose.height * sheetScale : h;
      const drawX = pose ? -pose.anchorX * sheetScale : -w / 2,
        drawY = pose ? -pose.anchorY * sheetScale : -h;
      const envelope = pose?.envelope;
      const stableRect = envelope
        ? [
            envelope.left * sheetScale,
            envelope.top * sheetScale,
            (envelope.right - envelope.left) * sheetScale,
            (envelope.bottom - envelope.top) * sheetScale,
          ]
        : [-w / 2, -h, w, h];
      pickRegions.push({
        id: u.id,
        sprite,
        w,
        h,
        drawX,
        drawY,
        drawW,
        drawH,
        pose,
        stableRect,
        footY: p.y,
        matrix: ctx.getTransform(),
        stableMatrix: logicalMatrix.scale(facing / nativeFacing, 1),
        interactive: !dyingRecord && u.hp > 0,
      });
      if (pose)
        ctx.drawImage(
          pose.image,
          0,
          0,
          pose.width,
          pose.height,
          drawX,
          drawY,
          drawW,
          drawH,
        );
      else
        ctx.drawImage(
          images.figures,
          (sprite * images.figures.width) / 5,
          0,
          images.figures.width / 5,
          710,
          drawX,
          drawY,
          drawW,
          drawH,
        );
      ctx.restore();
      poseState.push({
        id: u.id,
        phase: dyingRecord ? "dying" : pose?.kind || transient.phase,
        logicalX: p.x,
        logicalY: p.y,
        gridY: p.gridY,
        height: h,
        visualX: p.x + offsetX,
        visualY: p.y + offsetY,
        alpha: death?.alpha ?? 1,
        angle: death?.angle ?? 0,
        dying: !!dyingRecord,
        interactive: !dyingRecord && u.hp > 0,
        rigid: true,
        painted: !!pose,
        drawCount: 1,
        sourceIndex: pose?.index ?? null,
        sourceSheet: pose?.sheet ?? "figures",
        sourceRect: pose?.sourceRect || null,
        sheetScale,
        referenceHeight: pose?.referenceHeight || 710,
        contactTip: pose?.contactTip
          ? {
              x:
                p.x +
                offsetX +
                facing * (pose.contactTip.x - pose.anchorX) * sheetScale,
              y:
                p.y + offsetY + (pose.contactTip.y - pose.anchorY) * sheetScale,
            }
          : null,
        muzzle: pose?.muzzle
          ? {
              x:
                p.x +
                offsetX +
                facing * (pose.muzzle.x - pose.anchorX) * sheetScale,
              y: p.y + offsetY + (pose.muzzle.y - pose.anchorY) * sheetScale,
            }
          : null,
      });
      return { ...p, h };
    }
    const live = b.units
      .filter((u) => u.hp > 0)
      .sort((a, b) => position(a).y - position(b).y);
    const bodies = [
      ...live.map((u) => ({ unit: u })),
      ...dying
        .filter(
          (d) =>
            d.age < (d.duration ?? 650) &&
            !live.some((u) => u.id === d.unit.id),
        )
        .map((d) => ({ unit: d.unit, death: d })),
    ].sort((a, b) => position(a.unit).y - position(b.unit).y);
    let occluded = false;
    for (const body of bodies) {
      if (!occluded && position(body.unit).y > 570) {
        ctx.save();
        ctx.clip(cargo);
        ctx.drawImage(images.arena, 0, 0, W, H);
        ctx.restore();
        occluded = true;
      }
      unit(body.unit, body.death);
    }
    if (!occluded) {
      ctx.save();
      ctx.clip(cargo);
      ctx.drawImage(images.arena, 0, 0, W, H);
      ctx.restore();
    }
    effectsState = drawCombatEffects(
      ctx,
      fx.map((e) => {
        if (e.type !== "shot" && e.type !== "melee") return e;
        if (!effectAnchors.has(e)) {
          const source = poseState.find((p) => p.id === e.sourceId),
            target = point(e.x + 0.5, e.y + 0.5);
          effectAnchors.set(e, {
            muzzle: source?.muzzle || null,
            impact:
              e.type === "melee"
                ? source?.contactTip || null
                : { x: target.x, y: target.y - 125 },
          });
        }
        return { ...e, ...effectAnchors.get(e) };
      }),
      point,
    );
    drawStats(live, active, targetId, heldId);
  }
  return {
    render,
    prepareAnimations: () => poseLibrary.prepare(),
    cell,
    portrait,
    setZoom,
    zoom,
    fit,
    pan,
    debugVisualState,
    pick,
  };
}
