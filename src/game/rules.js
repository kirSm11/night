export const clothing = {
  leatherCoat: { name: "Плотный кожаный сюртук", armor: 3 },
  wornCloth: { name: "Ветхая куртка", armor: 1 },
  heavyVest: { name: "Плотный жилет", armor: 3 },
};
export const classes = {
  shooter: {
    name: "Стрелок",
    hp: 10,
    damage: 4,
    heavyDamage: 6,
    speed: 3,
    move: 2,
    range: 6,
  },
  vampire: {
    name: "Тяжеловес",
    hp: 24,
    damage: 6,
    heavyDamage: 9,
    speed: 2,
    move: 2,
    range: 1,
  },
  raider: {
    name: "Налётчик",
    hp: 6,
    damage: 2,
    heavyDamage: 3,
    speed: 4,
    move: 4,
    range: 1,
  },
  bruiser: {
    name: "Тяжеловес",
    hp: 20,
    damage: 5,
    heavyDamage: 8,
    speed: 3,
    move: 2,
    range: 1,
  },
};
export function makeUnit(classId, equipment, extra) {
  let c = classes[classId],
    dress = clothing[equipment];
  return {
    ...c,
    ...extra,
    classId,
    className: c.name,
    equipment,
    clothingName: dress.name,
    armor: dress.armor,
    maxarmor: dress.armor,
    maxhp: c.hp,
    turnsTaken: 0,
    actionsLeft: c.speed,
    drawX: extra.x,
    drawY: extra.y,
  };
}
export function strike(a, t, heavy) {
  const damage = heavy ? a.heavyDamage : a.damage,
    armor = t.armor > 0,
    actual = Math.min(damage, armor ? t.armor : t.hp);
  if (armor) t.armor = Math.max(0, t.armor - damage);
  else t.hp = Math.max(0, t.hp - damage);
  let cost = 0,
    costType = null;
  if (heavy) {
    costType = a.armor > 0 ? "armor" : "hp";
    cost = Math.min(a[costType], 2);
    a[costType] = Math.max(0, a[costType] - 2);
  }
  return { damage, actual, armor, cost, costType };
}

// Speed is the action budget, not the turn frequency.
export function refillActions(unit) {
  unit.actionsLeft = unit.speed;
}

export function spendAction(unit) {
  if (unit.hp <= 0 || unit.actionsLeft <= 0) return false;
  unit.actionsLeft--;
  return true;
}
