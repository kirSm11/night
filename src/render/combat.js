import { W, H, S, OX, OY, C, R, spriteRects } from "../game/config.js";
import { distance, blocked } from "../game/level.js";
import { createSurface } from "./surface.js";
export function createCombatRenderer({
  assets,
  canvas: cv,
  getState,
  cameraFor,
  paths,
  route,
  shotStatus,
  deployCell,
  dom: $,
}) {
  const { canvas, context: ctx } = createSurface();
  function render(t) {
    const {
      phase,
      active,
      busy,
      moved,
      hover,
      units,
      selected,
      clock,
      paused,
      attackAnim,
      pickedTarget,
    } = getState();
    let { effects } = getState();
    function drawGrid() {
      let canMove =
          phase === "fight" && active && !active.side && !busy && !moved,
        reach = canMove ? paths(active) : new Map();
      for (let y = 0; y < R; y++)
        for (let x = 0; x < C; x++) {
          let px = OX + x * S,
            py = OY + y * S,
            isBlocked = blocked(x, y),
            deploy = phase === "deploy" && deployCell(x, y);
          if (isBlocked) {
            ctx.fillStyle = "#162b2929";
            ctx.fillRect(px, py, S, S);
            continue;
          }
          ctx.fillStyle = deploy
            ? "#d4b76836"
            : reach.has(`${x},${y}`)
              ? "#65bac034"
              : "#0a1f2905";
          ctx.fillRect(px + 1, py + 1, S - 2, S - 2);
          ctx.strokeStyle = "#25342d55";
          ctx.lineWidth = 2;
          ctx.strokeRect(px, py, S, S);
          ctx.strokeStyle = deploy ? "#e4c78ed9" : "#e9dcc15e";
          ctx.lineWidth = 1;
          ctx.strokeRect(px, py, S, S);
          if (hover?.x === x && hover?.y === y) {
            ctx.strokeStyle = "#ffe2a6";
            ctx.lineWidth = 3;
            ctx.strokeRect(px + 2, py + 2, S - 4, S - 4);
            if (canMove && reach.has(`${x},${y}`)) {
              ctx.fillStyle = "#91e3cc33";
              ctx.fillRect(px + 3, py + 3, S - 6, S - 6);
            }
          }
        }
      if (canMove && hover && reach.has(`${hover.x},${hover.y}`)) {
        let routeCells = route(active, hover.x, hover.y);
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = "#e9dcad";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(OX + (active.x + 0.5) * S, OY + (active.y + 0.65) * S);
        routeCells.forEach(([x, y]) =>
          ctx.lineTo(OX + (x + 0.5) * S, OY + (y + 0.65) * S),
        );
        ctx.stroke();
        ctx.restore();
        for (let i = 0; i < routeCells.length; i++) {
          let [x, y] = routeCells[i];
          ctx.fillStyle = "#f0e2ba";
          ctx.font = "16px Georgia";
          ctx.textAlign = "center";
          ctx.fillText(
            String(i + 1),
            OX + (x + 0.5) * S,
            OY + (y + 0.65) * S - 10,
          );
        }
      }
    }
    function visualPosition(u) {
      return { x: OX + (u.drawX + 0.5) * S, y: OY + (u.drawY + 0.79) * S };
    }
    function drawUnit(u, t) {
      let p = visualPosition(u),
        x = p.x,
        y = p.y,
        height = u.id === 1 ? 220 : 210,
        offsetX = 0,
        offsetY = 0,
        angle = 0,
        scaleX = 1,
        scaleY = 1,
        alpha = 1;
      if (!paused) {
        scaleY += Math.sin(clock * 0.0015 + u.id * 2) * 0.003;
      }
      if (attackAnim) {
        let a = attackAnim,
          k = Math.min(1, (t - a.start) / 1150),
          dir = Math.sign(a.t.x - a.a.x) || 1;
        if (u === a.a && u.id !== 0) {
          let lunge =
            k < 0.25
              ? -Math.sin(((k / 0.25) * Math.PI) / 2) * 10
              : k < 0.49
                ? -10 + Math.sin((((k - 0.25) / 0.24) * Math.PI) / 2) * 54
                : k < 0.7
                  ? 44 * (1 - (k - 0.49) / 0.21)
                  : 0;
          offsetX = dir * lunge;
          offsetY = -Math.sin(Math.min(1, k / 0.7) * Math.PI) * 5;
          angle = dir * (k < 0.3 ? -0.04 : k < 0.6 ? 0.12 : 0);
          scaleX = k > 0.25 && k < 0.5 ? 1.035 : 1;
        }
        if (u === a.t && k > 0.43 && k < 0.8) {
          offsetX = Math.sin((k - 0.43) * 40) * (1 - (k - 0.43) / 0.37) * 8;
          angle = dir * 0.05 * Math.sin(((k - 0.43) / 0.37) * Math.PI);
        }
      }
      if (u.hp === 0 && u.diedAt) {
        let death = Math.min(1, (t - u.diedAt) / 650);
        alpha = 1 - death;
        angle += (u.side ? -1 : 1) * death * 0.65;
        offsetY += death * 25;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = "#06141c66";
      ctx.beginPath();
      ctx.ellipse(0, 3, 44, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      let isActive = u === active || (phase === "deploy" && u === selected);
      ctx.strokeStyle = isActive
        ? "#ffdda0"
        : u === pickedTarget
          ? "#ff9b71"
          : u.side
            ? "#d2866e"
            : "#93d1cd";
      ctx.lineWidth = isActive ? 3 : 1.5;
      ctx.fillStyle = u.side ? "#9b4f3d44" : "#61bfb13b";
      ctx.fillRect(-S * 0.42, -S * 0.56, S * 0.84, S * 0.69);
      ctx.strokeRect(-S * 0.42, -S * 0.56, S * 0.84, S * 0.69);
      ctx.translate(offsetX, offsetY);
      ctx.rotate(angle);
      ctx.scale(scaleX, scaleY);
      ctx.globalAlpha = alpha;
      let r = spriteRects[u.id],
        source = assets.sprites;
      if (attackAnim && u === attackAnim.a && u.id !== 0) {
        let k = (t - attackAnim.start) / 1150;
        if (k < 0.73) {
          let row = k < 0.31 ? 0 : 1;
          source = assets.attacks;
          r = [u.id * 354.8, row ? 490 : 40, 354.8, row ? 392 : 420];
          let direction = Math.sign(attackAnim.t.x - u.x) || 1;
          if (direction !== (u.side ? -1 : 1)) ctx.scale(-1, 1);
        }
      }
      if (u.id === 0) {
        source = assets.gun;
        let pose = 0;
        if (attackAnim?.a === u) {
          let k = (t - attackAnim.start) / 1150;
          pose = k < 0.43 ? 1 : k < 0.66 ? 2 : 1;
          if (attackAnim.t.x < u.x) ctx.scale(-1, 1);
          offsetX = 0;
        }
        r = [pose * 724, 0, 724, 724];
        if (pose > 0) ctx.translate(26, 0);
      }
      let width = (height * r[2]) / r[3];
      ctx.drawImage(source, ...r, -width / 2, -height, width, height);
      ctx.restore();
    }
    function drawUnitBadges(u, x, y, isActive) {
      const c = cameraFor("battle");
      const scale = Math.max(
        1,
        (c.h > H ? 10 : 13) / ((22 * cv.getBoundingClientRect().width) / c.w),
      );
      ctx.save();
      const crowded =
        c.h > H &&
        units.some(
          (v) =>
            v !== u &&
            v.hp > 0 &&
            v.y === u.y &&
            Math.abs(v.x - u.x) === 1 &&
            v.id < u.id,
        );
      ctx.translate(x, y - (u.id === 1 ? 250 : 240) - (crowded ? 90 : 0));
      ctx.scale(scale, scale);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 19px Georgia";
      ctx.strokeStyle = "#17251e";
      ctx.lineWidth = 5;
      ctx.strokeText(u.name, 0, -20);
      ctx.fillStyle = isActive ? "#ffe2a6" : "#f4ead6";
      ctx.fillText(u.name, 0, -20);
      const width = 94;
      for (let i = 0; i < 2; i++) {
        const py = i * 19,
          value = i ? u.hp : u.armor;
        const max = i ? u.maxhp || u.hp : u.maxarmor;
        ctx.fillStyle = "#14231fed";
        ctx.fillRect(-width / 2 - 1, py - 1, width + 2, 17);
        const gradient = ctx.createLinearGradient(0, py, 0, py + 15);
        gradient.addColorStop(0, i ? "#bf6551" : "#659aaf");
        gradient.addColorStop(1, i ? "#762e29" : "#2c5868");
        ctx.fillStyle = gradient;
        ctx.fillRect(
          -width / 2,
          py,
          width * Math.min(1, value / (max || 1)),
          15,
        );
        ctx.strokeStyle = isActive ? "#dfbf79" : "#a29274";
        ctx.lineWidth = 1;
        ctx.strokeRect(-width / 2, py, width, 15);
        ctx.font = "bold 16px Georgia";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#14231f";
        const label = (i ? "♥ " : "◆ ") + value;
        ctx.strokeText(label, 0, py + 8);
        ctx.fillStyle = "#fff3d4";
        ctx.fillText(label, 0, py + 8);
      }
      ctx.restore();
    }
    function drawBattle(t) {
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(assets.arena, 0, 0, W, H);
      drawGrid();
      if (pickedTarget && active) {
        let a = visualPosition(active),
          b = visualPosition(pickedTarget),
          status =
            active.id === 0
              ? shotStatus(active, pickedTarget)
              : { ok: distance(active, pickedTarget) === 1 };
        ctx.save();
        ctx.setLineDash([9, 7]);
        ctx.strokeStyle = status.ok ? "#688051" : "#b36a4c";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 100);
        ctx.lineTo(b.x, b.y - 85);
        ctx.stroke();
        ctx.restore();
      }
      units
        .filter(
          (u) =>
            u.hp > 0 ||
            (attackAnim && (u === attackAnim.a || u === attackAnim.t)),
        )
        .sort((a, b) => a.drawY - b.drawY)
        .forEach((u) => drawUnit(u, t));
      for (let u of units.filter((u) => u.hp > 0)) {
        let p = visualPosition(u);
        drawUnitBadges(
          u,
          p.x,
          p.y,
          u === active || (phase === "deploy" && u === selected),
        );
      }
      effects = effects.filter((e) => t - e.start < 1200);
      for (let e of effects) {
        let k = (t - e.start) / 1200,
          x = OX + (e.x + 0.5) * S,
          y = OY + (e.y + 0.3) * S;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.8);
        ctx.textAlign = "center";
        ctx.font = "bold 34px Georgia";
        ctx.lineWidth = 5;
        ctx.strokeStyle = "#0b1821";
        ctx.strokeText(e.text, x, y - 50 - k * 65);
        ctx.fillStyle =
          e.label === "ЗАЩИТА" || e.label === "БРОНЯ" ? "#a2e3dc" : "#f2b79a";
        ctx.fillText(e.text, x, y - 50 - k * 65);
        ctx.font = "13px Georgia";
        ctx.fillText(e.label, x, y - 28 - k * 65);
        if (k < 0.23 && !e.shot) {
          ctx.translate(x, y);
          ctx.rotate(-0.8);
          let flash = 1 - k / 0.23;
          ctx.strokeStyle = `rgba(255,230,180,${flash})`;
          ctx.lineWidth = e.heavy ? 7 : 4;
          ctx.beginPath();
          ctx.moveTo(-50, 0);
          ctx.quadraticCurveTo(10, -35, 55, 0);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, -38);
          ctx.lineTo(0, 38);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    function drawGunFX(t) {
      for (let e of effects) {
        let age = t - e.start;
        if (age > 1000) continue;
        let x = OX + (e.x + 0.5) * S,
          y = OY + (e.y + 0.79) * S - 115;
        ctx.save();
        if (e.shot) {
          let ax = OX + (e.from.x + 0.5) * S,
            ay = OY + (e.from.y + 0.79) * S,
            dir = Math.sign(e.x - e.from.x) || 1,
            mx = ax + dir * 66,
            my = ay - 168;
          if (age < 140) {
            ctx.strokeStyle = `rgba(255,244,194,${1 - age / 140})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(mx, my);
            ctx.lineTo(x, y);
            ctx.stroke();
            ctx.translate(mx, my);
            ctx.fillStyle = "#ffedb9";
            ctx.beginPath();
            for (let i = 0; i < 16; i++) {
              let r = i % 2 ? 5 : 21,
                angle = (i * Math.PI) / 8;
              ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r * 0.5);
            }
            ctx.closePath();
            ctx.fill();
            ctx.translate(-mx, -my);
          }
          for (let i = 0; i < 7; i++) {
            let k = age / 1000;
            ctx.fillStyle = `rgba(191,191,169,${(1 - k) * 0.23})`;
            ctx.beginPath();
            ctx.ellipse(
              mx + dir * (8 + i * 3 + k * 15) + Math.sin(i * 2 + k * 4) * 7,
              my - k * (22 + i * 5),
              5 + i + k * 18,
              4 + i + k * 12,
              -0.3,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        }
        let k = age / 650;
        if (k < 1) {
          for (let i = 0; i < 9; i++) {
            let angle = i * 2.39,
              r = k * (17 + i * 3);
            ctx.globalAlpha = (1 - k) * 0.8;
            ctx.fillStyle = e.shot ? "#a88b60" : "#d0b183";
            ctx.fillRect(
              x + Math.cos(angle) * r,
              y + Math.sin(angle) * r + k * k * 23,
              3.5,
              3.5,
            );
          }
        }
        ctx.restore();
      }
    }

    drawBattle(t);
    drawGunFX(t);
    return effects;
  }
  return { canvas, render };
}
