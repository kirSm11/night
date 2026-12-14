export const CONTACT = 0.42;
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
export function attackOffset(progress, direction, shot, heavy) {
  const p = clamp(progress),
    weight = heavy ? 1.55 : 1;
  if (p < 0.27)
    return {
      x: -direction * smooth(p / 0.27) * (shot ? 3 : 6) * weight,
      y: 0,
      phase: "anticipation",
    };
  if (p < CONTACT) {
    const drive = clamp((p - 0.27) / (CONTACT - 0.27));
    const k = shot ? smooth(drive) : drive * drive;
    return {
      x: direction * ((shot ? -3 : -6) + (shot ? 1 : 24) * k) * weight,
      y: shot ? 0 : -2 * k,
      phase: "drive",
    };
  }
  const hold = heavy && !shot ? 0.055 : 0.018;
  const k = smooth((p - CONTACT - hold) / (1 - CONTACT - hold));
  return {
    x: direction * (shot ? -6 : 18) * (1 - k) * weight,
    y: shot ? -Math.sin(k * Math.PI) * 1.5 : -2 * (1 - k),
    phase: "recovery",
  };
}
export function hitOffset(progress, direction, heavy) {
  const t = (progress - CONTACT) / 0.34;
  if (t <= 0 || t >= 1) return { x: 0, y: 0 };
  const response =
    t < 0.18
      ? 1 - Math.pow(1 - t / 0.18, 3)
      : t < 0.29
        ? 1
        : 1 - smooth((t - 0.29) / 0.71);
  return {
    x: direction * response * (heavy ? 12 : 6.5),
    y: response * (heavy ? 2.5 : 1),
  };
}
export function deathPose(age, duration = 650, direction = 1) {
  const k = clamp(age / duration),
    settle = smooth(k / 0.65);
  return {
    x: direction * settle * 7,
    y: settle * 18,
    angle: direction * settle * 0.19,
    alpha: 1 - smooth((k - 0.12) / 0.88),
    progress: k,
  };
}
export function drawCombatEffects(ctx, effects, project) {
  const states = [];
  for (const e of effects) {
    const age = e.age || 0,
      t = age / 1000,
      type =
        e.type ||
        (e.shot ? "shot" : e.text?.startsWith("+") ? "defend" : "melee");
    if (age > 900) continue;
    const p = project(e.x + 0.5, e.y + 0.5),
      power = e.heavy ? 1.5 : 1;
    const armor = (e.armorDamage ?? (e.armor ? 1 : 0)) > 0,
      health = (e.healthDamage ?? (!e.armor ? 1 : 0)) > 0;
    const blocked =
      type !== "defend" &&
      type !== "cost" &&
      e.armorDamage === 0 &&
      e.healthDamage === 0;
    const color = blocked ? "#b1c6ce" : armor ? "#b8e3ee" : "#ffc296";
    states.push({
      type,
      heavy: !!e.heavy,
      age,
      sourceId: e.sourceId,
      targetId: e.targetId,
      armor,
      health,
      blocked,
    });
    ctx.save();
    if (type === "defend") {
      const k = clamp(t / 0.65);
      ctx.globalAlpha = (1 - k) * 0.85;
      ctx.strokeStyle = "#b8e4ed";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3, 28 + k * 30, 9 + k * 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (type !== "cost") {
      const impact = e.impact || { x: p.x, y: p.y - 92 };
      if (type === "shot" && e.from && age < 130) {
        const origin = project(e.from.x + 0.5, e.from.y + 0.5),
          direction = Math.sign(impact.x - origin.x) || 1;
        const muzzle = e.muzzle || {
          x: origin.x - direction * 34,
          y: origin.y - 52,
        };
        const k = clamp(t / 0.13);
        ctx.globalAlpha = 1 - k;
        ctx.lineCap = "round";
        const gradient = ctx.createLinearGradient(
          muzzle.x,
          muzzle.y,
          impact.x,
          impact.y,
        );
        gradient.addColorStop(0, "#f8e6ab00");
        gradient.addColorStop(0.7, "#fff0c8b0");
        gradient.addColorStop(1, "#fff8d8");
        ctx.strokeStyle = gradient;
        ctx.lineWidth = e.heavy ? 3 : 1.8;
        ctx.beginPath();
        ctx.moveTo(muzzle.x, muzzle.y);
        ctx.lineTo(impact.x, impact.y);
        ctx.stroke();
        ctx.fillStyle = "#ffedb5";
        const angle = Math.atan2(impact.y - muzzle.y, impact.x - muzzle.x),
          flame = (e.heavy ? 23 : 17) * (1 - k);
        ctx.save();
        ctx.translate(muzzle.x, muzzle.y);
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(-3, -3);
        ctx.lineTo(flame * 0.33, -flame * 0.36);
        ctx.lineTo(flame * 0.44, -flame * 0.1);
        ctx.lineTo(flame, -flame * 0.02);
        ctx.lineTo(flame * 0.49, flame * 0.12);
        ctx.lineTo(flame * 0.28, flame * 0.34);
        ctx.lineTo(-3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#fff9dc";
        ctx.beginPath();
        ctx.arc(muzzle.x, muzzle.y, 3.5 * (1 - k), 0, Math.PI * 2);
        ctx.fill();
      }
      if (type === "melee" && e.from && age < 180) {
        const origin = project(e.from.x + 0.5, e.from.y + 0.5),
          k = clamp(t / 0.18);
        ctx.globalAlpha = (1 - k) * 0.65;
        ctx.strokeStyle = e.heavy ? "#ffe2a5" : "#e9d8b6";
        ctx.lineWidth = (e.heavy ? 6 : 3) * (1 - k) + 0.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(origin.x + (impact.x - origin.x) * 0.24, origin.y - 100);
        ctx.quadraticCurveTo(
          (origin.x + impact.x) / 2,
          Math.min(origin.y - 100, impact.y) - 24,
          impact.x,
          impact.y,
        );
        ctx.stroke();
      }
      if (age < 240) {
        const k = clamp(t / 0.24);
        ctx.globalAlpha = (1 - k) * 0.45;
        const r = (9 + k * 18) * power;
        const glow = ctx.createRadialGradient(
          impact.x,
          impact.y,
          0,
          impact.x,
          impact.y,
          r,
        );
        glow.addColorStop(0, color);
        glow.addColorStop(1, armor ? "#82d1ed00" : "#ffb07800");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(impact.x, impact.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.heavy && age < 230) {
        const k = clamp(t / 0.23);
        ctx.globalAlpha = (1 - k) * 0.9;
        ctx.strokeStyle = "#ffe0a6";
        ctx.lineWidth = 3.5 * (1 - k) + 0.7;
        ctx.beginPath();
        ctx.ellipse(
          impact.x,
          impact.y,
          12 + k * 43,
          7 + k * 22,
          -0.18,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      if (age < 360) {
        const k = clamp(t / 0.36),
          count = blocked ? 5 : e.heavy ? 16 : 7;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = blocked ? "#b3c0c6" : armor ? "#c5ecf2" : "#ffe0ab";
        ctx.lineWidth = armor ? 2.3 : 1.6;
        ctx.lineCap = "round";
        for (let i = 0; i < count; i++) {
          const angle = i * 2.399963 + (e.targetId || 0) * 0.71;
          const travel = (9 + 30 * k) * power;
          const x = impact.x + Math.cos(angle) * travel,
            y = impact.y + Math.sin(angle) * travel * 0.7 + 24 * k * k;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(
            x + Math.cos(angle) * (armor ? 4 : 6),
            y + Math.sin(angle) * 3,
          );
          ctx.stroke();
        }
      }
      if (e.heavy && age < 400) {
        const k = clamp(t / 0.4);
        ctx.globalAlpha = (1 - k) * 0.6;
        ctx.strokeStyle = armor ? "#9ddce8" : "#eec18b";
        ctx.lineWidth = 2.5 * (1 - k) + 0.5;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 1, 19 + k * 56, 6 + k * 17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (e.heavy && armor && health && age < 300) {
        const k = clamp(t / 0.3);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = "#ffe0b0";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(impact.x, impact.y, 12 + k * 21, -1.2, 0.9);
        ctx.stroke();
      }
    }
    const k = clamp(t / 0.85);
    ctx.globalAlpha = 1 - k;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${e.heavy ? 29 : 25}px Georgia`;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = "#1b2827";
    ctx.fillStyle =
      type === "cost" ? "#ffc6b8" : type === "defend" ? "#b8e4ed" : color;
    if (e.text) {
      ctx.strokeText(e.text, p.x + 44, p.y - 42 - k * 25);
      ctx.fillText(e.text, p.x + 44, p.y - 42 - k * 25);
    }
    ctx.restore();
  }
  return states;
}
