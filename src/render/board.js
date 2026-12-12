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
  let frame = { scale: 1, x: 0, y: 0 };
  function viewport(width, height) {
    const portrait = width < height;
    const short = height < 600 && !portrait;
    if (short) {
      const scale = Math.min(width / W, (height - 104) / 690);
      return { scale, x: (width - W * scale) / 2, y: -110 * scale };
    }
    const bottom = portrait ? 210 : short ? 104 : 0;
    const top = portrait ? 120 : short ? 28 : 0;
    const space = Math.max(100, height - bottom - top);
    const scale = Math.min(width / W, space / H);
    return {
      scale,
      x: (width - W * scale) / 2,
      y: top + (space - H * scale) / 2,
    };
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
      hover = null,
      targets = new Map(),
      path = [],
      anim = null,
      fx = [],
      mode = "move",
    } = {},
  ) {
    resize();
    ctx.drawImage(images.arena, 0, 0, W, H);
    const active =
      typeof selected === "object"
        ? selected
        : b.units.find((u) => u.id === selected);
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
        ctx.fillText(String(i + 1), p.x, p.y);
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
        return point(
          from[0] + (to[0] - from[0]) * k + 0.5,
          from[1] + (to[1] - from[1]) * k + 0.5,
        );
      }
      return point(u.x + 0.5, u.y + 0.5);
    }
    function unit(u) {
      const p = position(u),
        sprite = Number(u.sprite ?? u.id),
        h = (sprite === 1 || sprite === 3 ? 178 : 166) * (0.9 + u.y * 0.018),
        w = (h * images.figures.width) / 5 / 710;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = "#19241b55";
      ctx.beginPath();
      ctx.ellipse(0, 1, 29, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      const attackId =
        typeof anim?.attacker === "object" ? anim.attacker.id : anim?.attacker;
      const targetId =
        typeof anim?.target === "object" ? anim.target.id : anim?.target;
      const progress = anim?.progress ?? 0;
      if (attackId === u.id) {
        const target = b.units.find((v) => v.id === targetId),
          tp = target ? position(target) : p;
        const k = Math.sin(progress * Math.PI);
        ctx.translate(
          Math.sign(tp.x - p.x) * k * (sprite === 0 ? -5 : 23),
          -k * 3,
        );
        ctx.rotate(
          sprite === 0 ? -k * 0.025 : Math.sign(tp.x - p.x) * k * 0.055,
        );
      }
      if (targetId === u.id && progress > 0.4 && progress < 0.85)
        ctx.translate(Math.sin(progress * 65) * (1 - progress) * 8, 0);
      ctx.drawImage(
        images.figures,
        (sprite * images.figures.width) / 5,
        0,
        images.figures.width / 5,
        710,
        -w / 2,
        -h,
        w,
        h,
      );
      ctx.restore();
      return { ...p, h };
    }
    const live = b.units
      .filter((u) => u.hp > 0)
      .sort((a, b) => position(a).y - position(b).y);
    const poses = new Map();
    let occluded = false;
    for (const u of live) {
      if (!occluded && position(u).y > 570) {
        ctx.save();
        ctx.clip(cargo);
        ctx.drawImage(images.arena, 0, 0, W, H);
        ctx.restore();
        occluded = true;
      }
      poses.set(u.id, unit(u));
    }
    if (!occluded) {
      ctx.save();
      ctx.clip(cargo);
      ctx.drawImage(images.arena, 0, 0, W, H);
      ctx.restore();
    }
    const labelBoxes = [];
    const screenScale = frame.scale / frame.dpr;
    const labelScale = Math.max(1, 0.6 / screenScale);
    for (const u of live) {
      const p = poses.get(u.id);
      let y = p.y - p.h - 19,
        x = p.x;
      const adjacent = live.some(
        (v) =>
          v !== u && v.y === u.y && Math.abs(v.x - u.x) === 1 && v.id < u.id,
      );
      if (adjacent) y -= 25;
      if (screenScale < 0.5) {
        const minY = (85 - frame.y / frame.dpr) / screenScale;
        if (y < minY) {
          x += 65 * labelScale;
          y = minY;
        }
        for (
          let tries = 0;
          tries < 5 &&
          labelBoxes.some(
            (box) =>
              Math.abs(box.x - x) < 90 * labelScale &&
              Math.abs(box.y - y) < 53 * labelScale,
          );
          tries++
        )
          y += 55 * labelScale;
      }
      labelBoxes.push({ x, y });
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(labelScale, labelScale);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 18px Georgia";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#263026";
      const displayName =
        screenScale < 0.5 && u.name.length > 6
          ? u.name.slice(0, 5) + "."
          : u.name;
      ctx.strokeText(displayName, 0, -12);
      ctx.fillStyle = u === active ? "#ffe6ac" : "#f4eedc";
      ctx.fillText(displayName, 0, -12);
      for (let i = 0; i < 2; i++) {
        const py = i * 16,
          val = i ? u.hp : u.armor,
          max = i ? u.maxHp : u.maxArmor;
        ctx.fillStyle = "#26271edb";
        ctx.fillRect(-43, py, 86, 14);
        const g = ctx.createLinearGradient(0, py, 0, py + 14);
        g.addColorStop(0, i ? "#c65e4e" : "#81b5c5");
        g.addColorStop(1, i ? "#84382f" : "#396b80");
        ctx.fillStyle = g;
        ctx.fillRect(
          -42,
          py + 1,
          84 * Math.max(0, Math.min(1, val / (max || 1))),
          12,
        );
        ctx.strokeStyle = "#c8ad77";
        ctx.lineWidth = 1;
        ctx.strokeRect(-43, py, 86, 14);
        ctx.font = "bold 14px Georgia";
        ctx.strokeStyle = "#162a29";
        ctx.lineWidth = 3;
        const text = (i ? "♥ " : "◆ ") + val;
        ctx.strokeText(text, 0, py + 7);
        ctx.fillStyle = "#fff4d8";
        ctx.fillText(text, 0, py + 7);
      }
      ctx.restore();
    }
    for (const e of fx) {
      const age = e.age > 5 ? e.age / 1000 : e.age,
        k = Math.max(0, Math.min(1, age / 1.1));
      if (k >= 1) continue;
      const p = point(e.x + 0.5, e.y + 0.5);
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.textAlign = "center";
      ctx.font = "bold 30px Georgia";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#1b2827";
      ctx.strokeText(e.text, p.x, p.y - 130 - k * 45);
      ctx.fillStyle = e.armor ? "#b8e4ed" : "#ffd2a8";
      ctx.fillText(e.text, p.x, p.y - 130 - k * 45);
      if (k < 0.22) {
        ctx.strokeStyle = "#ffedbb";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - 22, p.y - 80);
        ctx.lineTo(p.x + 22, p.y - 110);
        ctx.moveTo(p.x - 13, p.y - 114);
        ctx.lineTo(p.x + 13, p.y - 74);
        ctx.stroke();
      }
      if (e.shot && e.from && k < 0.18) {
        const from = point(
          (e.from.x ?? e.from[0]) + 0.5,
          (e.from.y ?? e.from[1]) + 0.5,
        );
        ctx.strokeStyle = "#fff0bb";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(from.x + 20, from.y - 95);
        ctx.lineTo(p.x, p.y - 85);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  return { render, cell, portrait };
}
