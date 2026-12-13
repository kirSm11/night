export const COLS = 9;
export const ROWS = 7;
const ORDER = [0, 2, 1, 3, 4];
const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

export function blocked(x, y) {
  return (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= COLS ||
    y >= ROWS ||
    (x >= 3 && x <= 5 && y >= 2 && y <= 4)
  );
}

export function createBattle() {
  const specs = [
    // id, name, side, x, y, strength, armor, AP, break, range, attack AP
    [0, "Джон", 0, 1, 5, 6, 3, 7, 2, 5, 3],
    [1, "Толстяк", 0, 2, 2, 10, 6, 8, 5, 1, 5],
    [2, "Налётчик", 1, 6, 1, 5, 3, 10, 3, 1, 4],
    [3, "Громила", 1, 7, 3, 10, 10, 10, 5, 1, 6],
    [4, "Налётчик", 1, 7, 5, 5, 3, 10, 3, 1, 4],
  ];
  return {
    units: specs.map(
      ([
        id,
        name,
        side,
        x,
        y,
        hp,
        armor,
        ap,
        breakDamage,
        range,
        attackAp,
      ]) => ({
        id,
        name,
        side,
        x,
        y,
        hp,
        maxHp: hp,
        armor,
        maxArmor: armor,
        ap,
        maxAp: ap,
        moveLimit: id === 2 || id === 4 ? 6 : 3,
        stepsMoved: 0,
        breakDamage,
        range,
        attackAp,
        sprite: id,
        will: 0,
        maxWill: side === 0 ? 3 : 0,
        abilityName:
          side === 0 ? (id === 0 ? "Прицельный выстрел" : "Мощный удар") : null,
        abilityCost: side === 0 ? 3 : null,
        abilityWillCost: side === 0 ? 3 : null,
        abilityAp: side === 0 ? attackAp : null,
        abilityBonus: side === 0 ? (id === 0 ? 5 : 8) : 0,
        heavyAp: side === 0 ? attackAp : null,
        // HP is current strength, not a second pool. Legacy damage follows it.
        get strength() {
          return this.hp;
        },
        set strength(value) {
          this.hp = value;
        },
        get maxStrength() {
          return this.maxHp;
        },
        set maxStrength(value) {
          this.maxHp = value;
        },
        get damage() {
          return this.hp;
        },
      }),
    ),
    turn: 0,
    round: 1,
    status: "playing",
  };
}

export function active(b) {
  if (b.status !== "playing") return null;
  for (let offset = 0; offset < ORDER.length; offset++) {
    const u = b.units.find(
      (unit) => unit.id === ORDER[(b.turn + offset) % ORDER.length],
    );
    if (u?.hp > 0) return u;
  }
  return null;
}

const occupant = (b, x, y, except) =>
  b.units.find((u) => u !== except && u.hp > 0 && u.x === x && u.y === y);
const distance = (a, t) => Math.abs(a.x - t.x) + Math.abs(a.y - t.y);

// Charge by cumulative distance so splitting a route never changes its price.
export function movementCost(u, steps) {
  const total = (n) => Math.ceil((n * u.maxAp) / u.moveLimit);
  return total(u.stepsMoved + steps) - total(u.stepsMoved);
}

export function remainingMovement(u) {
  let n = 0;
  while (u.stepsMoved + n < u.moveLimit && movementCost(u, n + 1) <= u.ap) n++;
  return n;
}

export function paths(b, u = active(b)) {
  const found = new Map();
  if (b.status !== "playing" || !u || u.hp <= 0) return found;
  found.set(`${u.x},${u.y}`, []);
  const limit = remainingMovement(u);
  const queue = [[u.x, u.y]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const route = found.get(`${x},${y}`);
    if (route.length >= limit) continue;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx,
        ny = y + dy,
        key = `${nx},${ny}`;
      if (found.has(key) || blocked(nx, ny) || occupant(b, nx, ny, u)) continue;
      found.set(key, [...route, [nx, ny]]);
      queue.push([nx, ny]);
    }
  }
  return found;
}

export function move(b, x, y) {
  const u = active(b);
  if (!u) return { ok: false, reason: "Бой завершён" };
  const path = paths(b, u).get(`${x},${y}`);
  if (!path?.length) return { ok: false, reason: "Клетка недоступна" };
  u.x = x;
  u.y = y;
  const cost = movementCost(u, path.length);
  u.ap -= cost;
  u.stepsMoved += path.length;
  return { ok: true, path, cost };
}

// Clip a ray between cell centers against an open cell interior. Merely touching
// a corner never blocks a shot; intersecting any length inside cover does.
function crosses(a, t, x, y) {
  let near = 0,
    far = 1;
  for (const [start, finish, min] of [
    [a.x + 0.5, t.x + 0.5, x],
    [a.y + 0.5, t.y + 0.5, y],
  ]) {
    const delta = finish - start;
    if (!delta) {
      if (start <= min || start >= min + 1) return false;
    } else {
      const p = (min - start) / delta,
        q = (min + 1 - start) / delta;
      near = Math.max(near, Math.min(p, q));
      far = Math.min(far, Math.max(p, q));
    }
  }
  return far - near > 1e-9;
}

export function attackMode(mode = "strength") {
  if (mode === false || mode === "normal") return "strength";
  if (mode === true || mode === "heavy") return "ability";
  return mode;
}

export function attackCost(u, mode = "strength") {
  return attackMode(mode) === "ability" && !u.maxWill ? null : u.attackAp;
}

export function canAttack(b, targetId, mode = "strength") {
  mode = attackMode(mode);
  const u = active(b),
    id =
      typeof targetId === "object" && targetId !== null
        ? targetId.id
        : targetId,
    target = b.units.find((t) => t.id === id);
  if (!u) return { ok: false, reason: "Бой завершён" };
  if (!["armor", "strength", "ability"].includes(mode))
    return { ok: false, reason: "Неизвестный тип атаки" };
  if (!target || target.hp <= 0 || target.side === u.side)
    return { ok: false, reason: "Выберите живого противника" };
  if (mode === "ability" && !u.maxWill)
    return { ok: false, reason: "У противника нет способности" };
  if (mode === "ability" && u.will < u.abilityCost)
    return { ok: false, reason: "Недостаточно воли" };
  if (u.ap < attackCost(u, mode))
    return { ok: false, reason: "Недостаточно ОД" };
  if (distance(u, target) > u.range || distance(u, target) === 0)
    return {
      ok: false,
      reason:
        u.range === 1 ? "Нужна соседняя клетка" : "Цель дальше пяти клеток",
    };
  if (u.range > 1) {
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if ((x === u.x && y === u.y) || (x === target.x && y === target.y))
          continue;
        if (!crosses(u, target, x, y)) continue;
        if (blocked(x, y))
          return { ok: false, reason: "Ящики перекрывают выстрел" };
        if (occupant(b, x, y))
          return { ok: false, reason: "Боец перекрывает выстрел" };
      }
  }
  return { ok: true };
}

function checkStatus(b) {
  if (!b.units.some((u) => u.side === 0 && u.hp > 0)) b.status = "lost";
  else if (!b.units.some((u) => u.side === 1 && u.hp > 0)) b.status = "won";
}

/** Strength is simultaneously health and the current base health damage.
 * Armor strikes never overflow. Abilities spend will and never generate it.
 * Preview is the single source of truth used by both UI and application.
 */
export function attackPreview(b, targetId, mode = "strength") {
  mode = attackMode(mode);
  const allowed = canAttack(b, targetId, mode);
  if (!allowed.ok) return allowed;
  const id =
      typeof targetId === "object" && targetId !== null
        ? targetId.id
        : targetId,
    u = active(b),
    target = b.units.find((t) => t.id === id);
  let armorDamage = 0,
    healthDamage = 0;
  if (mode === "armor") armorDamage = Math.min(target.armor, u.breakDamage);
  else if (mode === "strength")
    healthDamage = Math.min(target.hp, Math.max(0, u.hp - target.armor));
  else
    healthDamage = Math.min(
      target.hp,
      Math.max(0, u.hp + u.abilityBonus - target.armor),
    );
  const damage = armorDamage + healthDamage;
  const willCost = mode === "ability" ? u.abilityCost : 0;
  const willGain =
    mode !== "ability" && damage > 0
      ? Math.max(0, Math.min(1, u.maxWill - u.will))
      : 0;
  return {
    ok: true,
    mode,
    armorDamage,
    healthDamage,
    cost: attackCost(u, mode),
    healthCost: 0,
    willCost,
    willGain,
    damage,
    armor: armorDamage > 0,
    penetration: 0,
  };
}

export function attack(b, targetId, mode = "strength") {
  const result = attackPreview(b, targetId, mode);
  if (!result.ok) return result;
  const id =
      typeof targetId === "object" && targetId !== null
        ? targetId.id
        : targetId,
    u = active(b),
    target = b.units.find((t) => t.id === id);
  target.armor -= result.armorDamage;
  target.hp -= result.healthDamage;
  u.ap -= result.cost;
  u.will = u.will - result.willCost + result.willGain;
  checkStatus(b);
  return result;
}

export function defend(b) {
  const u = active(b);
  if (!u) return { ok: false, reason: "Бой завершён" };
  if (u.ap !== u.maxAp)
    return { ok: false, reason: "Оборона требует полного запаса ОД" };
  const restored = Math.min(2, u.maxArmor - u.armor);
  u.armor += restored;
  u.ap = 0;
  endTurn(b);
  return { ok: true, restored };
}

export function endTurn(b) {
  if (b.status !== "playing") return;
  const previous = b.units.find((u) => u.id === ORDER[b.turn]);
  if (previous) previous.ap = 0;
  for (let i = 0; i < ORDER.length; i++) {
    b.turn = (b.turn + 1) % ORDER.length;
    if (b.turn === 0) b.round++;
    const next = b.units.find((u) => u.id === ORDER[b.turn]);
    if (next?.hp > 0) {
      next.ap = next.maxAp;
      next.stepsMoved = 0;
      return;
    }
  }
  checkStatus(b);
}
