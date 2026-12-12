export const clothing = {
  leatherCoat: { name: "Плотный кожаный сюртук", armor: 3 },
  wornCloth: { name: "Ветхая куртка", armor: 5 },
  heavyVest: { name: "Плотный жилет", armor: 8 },
};
export const classes = {
  shooter: {
    name: "Стрелок",
    hp: 10,
    damage: 4,
    heavyDamage: 7,
    speed: 8,
    move: 8,
    range: 5,
  },
  vampire: {
    name: "Тяжеловес",
    hp: 18,
    damage: 6,
    heavyDamage: 9,
    speed: 6,
    move: 6,
    range: 1,
  },
  raider: {
    name: "Налётчик",
    hp: 5,
    damage: 3,
    heavyDamage: 3,
    speed: 8,
    move: 8,
    range: 1,
  },
  bruiser: {
    name: "Тяжеловес",
    hp: 15,
    damage: 6,
    heavyDamage: 6,
    speed: 5,
    move: 5,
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
    costType = "hp";
    const price = a.classId === "shooter" ? 2 : 3;
    cost = Math.min(a.hp, price);
    a.hp = Math.max(0, a.hp - price);
  }
  return { damage, actual, armor, cost, costType };
}

// Speed is the action budget, not the turn frequency.
export function refillActions(unit) {
  unit.actionsLeft = unit.speed;
}

export function spendAction(unit, amount = 1) {
  if (
    unit.hp <= 0 ||
    amount <= 0 ||
    !Number.isInteger(amount) ||
    unit.actionsLeft < amount
  )
    return false;
  unit.actionsLeft -= amount;
  return true;
}

export const attackCost = (heavy = false) => (heavy ? 5 : 2);
export function defend(unit) {
  if (unit.hp <= 0 || unit.actionsLeft !== unit.speed) return false;
  unit.armor = Math.min(unit.maxarmor, unit.armor + 2);
  unit.actionsLeft = 0;
  return true;
}
