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
    [0, "Джон", 0, 1, 5, 10, 3, 7, 4, 7, 5, 3, 5],
    [1, "Толстяк", 0, 2, 2, 18, 3, 8, 6, 9, 1, 5, 6],
    [2, "Налётчик", 1, 6, 1, 5, 5, 10, 3, 3, 1, 4, null],
    [3, "Громила", 1, 7, 3, 15, 8, 10, 6, 6, 1, 6, null],
    [4, "Налётчик", 1, 7, 5, 5, 5, 10, 3, 3, 1, 4, null],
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
        damage,
        heavyDamage,
        range,
        attackAp,
        heavyAp,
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
        damage,
        heavyDamage,
        attackAp,
        heavyAp,
        range,
        sprite: id,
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

export function attackCost(u, heavy = false) {
  return heavy ? u.heavyAp : u.attackAp;
}

export function canAttack(b, targetId, heavy = false) {
  const u = active(b),
    target = b.units.find((t) => t.id === targetId);
  if (!u) return { ok: false, reason: "Бой завершён" };
  if (!target || target.hp <= 0 || target.side === u.side)
    return { ok: false, reason: "Выберите живого противника" };
  const cost = attackCost(u, heavy);
  if (cost === null)
    return { ok: false, reason: "У противника нет способности" };
  if (u.ap < cost) return { ok: false, reason: "Недостаточно ОД" };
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

/** Preview and application share this calculation; only attack mutates state.
 * Ordinary attacks stop at armor even when they could break through it.
 * Abilities apply 2/3 direct health damage, then spend their remaining power
 * against armor. Only that ability remainder can overflow into health.
 */
export function attackPreview(b, targetId, heavy = false) {
  const id =
    typeof targetId === "object" && targetId !== null ? targetId.id : targetId;
  const allowed = canAttack(b, id, heavy);
  if (!allowed.ok) return allowed;
  const u = active(b),
    target = b.units.find((t) => t.id === id);
  const power = heavy ? u.heavyDamage : u.damage;
  const armor = target.armor > 0;
  const bypass = heavy && armor ? Math.min(power, u.sprite === 0 ? 2 : 3) : 0;
  const armorDamage = armor ? Math.min(target.armor, power - bypass) : 0;
  const healthDamage = Math.min(
    target.hp,
    heavy || !armor ? power - armorDamage : 0,
  );
  return {
    ok: true,
    armorDamage,
    healthDamage,
    cost: attackCost(u, heavy),
    healthCost: 0,
    damage: armorDamage + healthDamage,
    armor,
    penetration: Math.min(bypass, target.hp),
  };
}

export function attack(b, targetId, heavy = false) {
  const result = attackPreview(b, targetId, heavy);
  if (!result.ok) return result;
  const id =
    typeof targetId === "object" && targetId !== null ? targetId.id : targetId;
  const u = active(b),
    target = b.units.find((t) => t.id === id);
  target.armor -= result.armorDamage;
  target.hp -= result.healthDamage;
  u.ap -= result.cost;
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
