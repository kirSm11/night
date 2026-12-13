import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createBattle,
  active,
  paths,
  movementCost,
  remainingMovement,
  move,
  attack,
  canAttack,
  attackPreview,
  defend,
  endTurn,
  blocked,
  COLS,
  ROWS,
} from "../src/game/engine.js";
const put = (u, x, y) => Object.assign(u, { x, y });
const clearShot = () => {
  const b = createBattle();
  put(b.units[0], 6, 5);
  put(b.units[4], 8, 5);
  return b;
};
test("all requested role statistics and five valid starting positions", () => {
  const b = createBattle();
  assert.deepEqual(
    b.units.map((u) => [u.hp, u.armor, u.ap, u.damage, u.heavyDamage, u.range]),
    [
      [10, 3, 7, 4, 7, 5],
      [18, 3, 8, 6, 9, 1],
      [5, 5, 10, 3, 3, 1],
      [15, 8, 10, 6, 6, 1],
      [5, 5, 10, 3, 3, 1],
    ],
  );
  assert.equal(b.status, "playing");
  assert.equal(b.round, 1);
  assert.equal(active(b).id, 0);
  const occupied = new Set();
  for (const u of b.units) {
    assert(!blocked(u.x, u.y));
    occupied.add(`${u.x},${u.y}`);
  }
  assert.equal(occupied.size, 5);
  assert.equal(COLS, 9);
  assert.equal(ROWS, 7);
});
test("central nine cargo cells are solid and boundaries reject fractional coordinates", () => {
  for (let x = 3; x <= 5; x++)
    for (let y = 2; y <= 4; y++) assert(blocked(x, y));
  assert(blocked(-1, 0));
  assert(blocked(9, 3));
  assert(blocked(1, 7));
  assert(blocked(1.5, 2));
  assert(!blocked(3, 1));
  assert(!blocked(3, 5));
});
test("BFS respects total movement and shared AP across split routes", () => {
  const b = createBattle(),
    u = active(b),
    routes = paths(b);
  assert.deepEqual(routes.get("1,5"), []);
  assert(!routes.has("3,3"));
  assert(!routes.has("2,2"));
  for (const [key, route] of routes) {
    let prev = [u.x, u.y];
    assert(route.length <= u.moveLimit);
    for (const cell of route) {
      assert.equal(
        Math.abs(prev[0] - cell[0]) + Math.abs(prev[1] - cell[1]),
        1,
      );
      assert(!blocked(...cell));
      prev = cell;
    }
    assert.equal(prev.join(","), key);
  }
  assert(move(b, 2, 5).ok);
  assert.equal(u.ap, 4);
  assert(move(b, 2, 4).ok);
  assert.equal(u.ap, 2);
  assert(move(b, 2, 3).ok);
  assert.equal(u.ap, 0);
  assert.equal(u.stepsMoved, 3);
  const before = JSON.stringify(b);
  assert(!move(b, 3, 4).ok);
  assert.equal(JSON.stringify(b), before);
});
test("full pool buys exactly 3 cells, or 6 for the two raiders", () => {
  const b = createBattle();
  assert.deepEqual(
    b.units.map((u) => u.moveLimit),
    [3, 3, 6, 3, 6],
  );
  const u = active(b);
  for (const pool of [3, 6, 8]) {
    u.ap = u.maxAp = pool;
    assert.equal(movementCost(u, 1), Math.ceil(pool / 3));
    assert.equal(movementCost(u, 3), pool);
    assert.equal(remainingMovement(u), 3);
    assert(!paths(b).has("1,1"));
  }
  for (const fast of [b.units[2], b.units[4]]) {
    assert.equal(remainingMovement(fast), 6);
    assert.equal(movementCost(fast, 6), 10);
    assert([...paths(b, fast).values()].some((path) => path.length === 6));
  }
});
test("attacks leave fewer cells and next turn resets distance", () => {
  const b = clearShot(),
    u = active(b);
  assert(attack(b, 4).ok);
  assert.equal(remainingMovement(u), 1);
  assert(move(b, 6, 6).ok);
  assert.equal(remainingMovement(u), 0);
  assert.equal(u.stepsMoved, 1);
  for (let i = 0; i < 5; i++) endTurn(b);
  assert.equal(active(b), u);
  assert.equal(u.stepsMoved, 0);
  assert.equal(remainingMovement(u), 3);
});
test("range uses Manhattan cells and cover prevents all shots through cargo", () => {
  const b = createBattle(),
    u = b.units[0],
    t = b.units[2];
  put(u, 2, 3);
  put(t, 6, 3);
  assert.match(canAttack(b, t.id).reason, /Ящики/);
  put(u, 0, 0);
  put(t, 4, 2);
  assert(!canAttack(b, t.id).ok);
  put(t, 4, 1);
  assert(canAttack(b, t.id).ok);
  put(b.units[1], 2, 0);
  put(t, 4, 0);
  assert.match(canAttack(b, t.id).reason, /Боец/);
});
test("diagonal corner touches do not falsely count as cover", () => {
  const b = createBattle();
  put(b.units[0], 2, 1);
  put(b.units[2], 3, 0);
  assert(canAttack(b, 2).ok);
});
test("ordinary shots cost three AP; armor absorbs full blow without health overflow", () => {
  const b = clearShot(),
    u = active(b),
    t = b.units[4];
  t.armor = 1;
  const hit = attack(b, t.id);
  assert.deepEqual(hit, {
    ok: true,
    damage: 1,
    armor: true,
    cost: 3,
    healthCost: 0,
    armorDamage: 1,
    healthDamage: 0,
    penetration: 0,
  });
  assert.equal(t.hp, 5);
  assert.equal(t.armor, 0);
  assert.equal(u.ap, 4);
  attack(b, t.id);
  assert.equal(t.hp, 1);
  assert.equal(u.ap, 1);
  const before = JSON.stringify(b);
  assert(!attack(b, u.id).ok);
  assert.equal(JSON.stringify(b), before);
});
test("abilities use extra AP without sacrificing health", () => {
  for (const [turn, power, cost] of [
    [0, 7, 5],
    [2, 9, 6],
  ]) {
    const b = createBattle();
    b.turn = turn;
    const u = active(b),
      t = b.units[2];
    put(u, 6, 1);
    put(t, 7, 1);
    t.armor = 0;
    t.hp = 15;
    const hp = u.hp,
      ap = u.ap;
    const result = attack(b, t.id, true);
    assert(result.ok);
    assert.equal(result.damage, power);
    assert.equal(result.healthCost, 0);
    assert.equal(result.cost, cost);
    assert.equal(u.ap, ap - cost);
    assert.equal(u.hp, hp);
    assert.equal(u.armor, 3);
  }
});
test("insufficient AP, dead targets, allies and nonadjacent melee are rejected without mutations", () => {
  const b = createBattle();
  b.turn = 2;
  const u = active(b);
  u.ap = 1;
  const before = JSON.stringify(b);
  assert(!attack(b, 2).ok);
  assert.equal(JSON.stringify(b), before);
  u.ap = 6;
  assert(!canAttack(b, 2).ok);
  assert(!canAttack(b, 0).ok);
  b.units[2].hp = 0;
  assert(!canAttack(b, 2).ok);
});
test("defense requires untouched AP, restores at most two armor and ends turn", () => {
  const b = createBattle(),
    u = active(b);
  u.armor = 0;
  assert.deepEqual(defend(b), { ok: true, restored: 2 });
  assert.equal(u.armor, 2);
  assert.equal(u.ap, 0);
  assert.equal(active(b).id, 2);
  const fresh = createBattle();
  fresh.units[0].armor = 2;
  assert.equal(defend(fresh).restored, 1);
  const moved = createBattle();
  move(moved, 2, 5);
  assert(!defend(moved).ok);
  assert.equal(active(moved).id, 0);
});
test("turns alternate initially and skip dead actors; AP resets and round increments on wrap", () => {
  const b = createBattle(),
    ids = [];
  for (let i = 0; i < 5; i++) {
    ids.push(active(b).id);
    active(b).ap = 1;
    endTurn(b);
  }
  assert.deepEqual(ids, [0, 2, 1, 3, 4]);
  assert.equal(b.round, 2);
  assert.equal(active(b).ap, 7);
  b.units[2].hp = 0;
  endTurn(b);
  assert.equal(active(b).id, 1);
  assert.equal(active(b).ap, 8);
});
test("victory and defeat resolve immediately; abilities cannot kill their user", () => {
  const won = clearShot();
  won.units[2].hp = 0;
  won.units[3].hp = 0;
  won.units[4].armor = 0;
  won.units[4].hp = 4;
  assert(attack(won, 4).ok);
  assert.equal(won.status, "won");
  assert.equal(active(won), null);
  assert(!move(won, 0, 0).ok);
  const lost = createBattle();
  lost.turn = 1;
  lost.units[1].hp = 0;
  lost.units[0].hp = 2;
  lost.units[0].armor = 0;
  put(lost.units[0], 6, 2);
  assert(attack(lost, 0).ok);
  assert.equal(lost.status, "lost");
  const sacrifice = clearShot();
  sacrifice.units[0].hp = 1;
  sacrifice.units[4].armor = 0;
  sacrifice.units[4].hp = 5;
  assert(attack(sacrifice, 4, true).ok);
  assert.equal(sacrifice.units[0].hp, 1);
  assert.equal(sacrifice.units[4].hp, 0);
  assert.equal(active(sacrifice).id, 0);
});

test("each fighter uses its own ordinary attack price and movement budget", () => {
  for (const [turn, id, budget, cost, moveLimit] of [
    [0, 0, 7, 3, 3],
    [1, 2, 10, 4, 6],
    [2, 1, 8, 5, 3],
    [3, 3, 10, 6, 3],
    [4, 4, 10, 4, 6],
  ]) {
    const b = createBattle();
    b.turn = turn;
    const u = active(b);
    const target = b.units[u.side ? 0 : 2];
    assert.equal(u.id, id);
    assert.equal(u.ap, budget);
    assert.equal(remainingMovement(u), moveLimit);
    assert.equal(movementCost(u, moveLimit), budget);
    put(u, 6, 1);
    put(target, 7, 1);
    u.ap = cost - 1;
    assert.equal(attack(b, target.id).reason, "Недостаточно ОД");
    u.ap = budget;
    assert.equal(attack(b, target.id).cost, cost);
    assert.equal(u.ap, budget - cost);
  }
});

test("previews are pure and match actual split damage at every armor breakpoint", () => {
  const heavyTables = {
    0: [
      [0, 7],
      [1, 6],
      [3, 4],
      [5, 2],
      [5, 2],
    ],
    1: [
      [0, 9],
      [1, 8],
      [3, 6],
      [5, 4],
      [6, 3],
    ],
  };
  const armorValues = [0, 1, 3, 5, 8];
  const order = [0, 2, 1, 3, 4];
  for (const id of order)
    for (const heavy of [false, true])
      for (const hp of [1, 5, 15])
        for (let index = 0; index < armorValues.length; index++) {
          const b = createBattle();
          b.turn = order.indexOf(id);
          const u = active(b),
            t = b.units[u.side ? 0 : 2];
          put(u, 6, 1);
          put(t, 7, 1);
          t.armor = armorValues[index];
          t.hp = hp;
          const before = JSON.stringify(b);
          const preview = attackPreview(b, t, heavy);
          assert.equal(
            JSON.stringify(b),
            before,
            "preview must never spend AP or change health",
          );
          if (heavy && u.side) {
            assert(!preview.ok);
            assert(!attack(b, t.id, true).ok);
            assert.equal(JSON.stringify(b), before);
            continue;
          }
          const [expectedArmor, uncappedHp] = heavy
            ? heavyTables[id][index]
            : t.armor > 0
              ? [Math.min(t.armor, u.damage), 0]
              : [0, u.damage];
          assert.equal(
            preview.armorDamage,
            expectedArmor,
            `${u.name}, armor ${t.armor}, heavy ${heavy}`,
          );
          assert.equal(preview.healthDamage, Math.min(hp, uncappedHp));
          assert.equal(
            preview.damage,
            preview.armorDamage + preview.healthDamage,
          );
          assert.equal(preview.healthCost, 0);
          const originalArmor = t.armor,
            originalHp = t.hp,
            originalAp = u.ap,
            actorHp = u.hp;
          const applied = attack(b, t.id, heavy);
          assert.deepEqual(applied, preview);
          assert.equal(t.armor, originalArmor - preview.armorDamage);
          assert.equal(t.hp, originalHp - preview.healthDamage);
          assert.equal(u.ap, originalAp - preview.cost);
          assert.equal(u.hp, actorHp);
        }
});
test("only abilities overflow armor; guarantees are capped at actual remaining health", () => {
  for (const [turn, targetArmor, armorLoss, hpLoss, penetration] of [
    [0, 1, 1, 6, 2],
    [0, 8, 5, 2, 2],
    [2, 1, 1, 8, 3],
    [2, 8, 6, 3, 3],
  ]) {
    const b = createBattle();
    b.turn = turn;
    const u = active(b),
      t = b.units[2];
    put(u, 6, 1);
    put(t, 7, 1);
    t.armor = targetArmor;
    t.hp = 15;
    const p = attackPreview(b, t.id, true);
    assert.equal(p.armorDamage, armorLoss);
    assert.equal(p.healthDamage, hpLoss);
    assert.equal(p.penetration, penetration);
    t.hp = 1;
    assert.equal(attackPreview(b, t.id, true).penetration, 1);
  }
});
test("ordinary attacks retain finishing and repositioning advantages", () => {
  for (const [turn, cost, abilityCost, power] of [
    [0, 3, 5, 4],
    [2, 5, 6, 6],
  ]) {
    const b = createBattle();
    b.turn = turn;
    const u = active(b),
      t = b.units[2];
    put(u, 6, 1);
    put(t, 7, 1);
    t.armor = 0;
    t.hp = power;
    const normal = attackPreview(b, t.id),
      heavy = attackPreview(b, t.id, true);
    assert.equal(normal.healthDamage, heavy.healthDamage);
    assert.equal(normal.cost, cost);
    assert.equal(heavy.cost, abilityCost);
    const heavyBattle = structuredClone(b);
    attack(heavyBattle, t.id, true);
    assert.equal(remainingMovement(active(heavyBattle)), 0);
    attack(b, t.id);
    assert.equal(remainingMovement(u), 1);
  }
  const john = createBattle().units[0];
  assert.equal(Math.floor(john.maxAp / john.attackAp) * john.damage, 8);
  assert.equal(Math.floor(john.maxAp / john.heavyAp) * john.heavyDamage, 7);
});
test("ability kill thresholds distinguish armored and unarmored weak enemies", () => {
  const cases = [
    [0, 0, true],
    [0, 1, true],
    [0, 3, false],
    [0, 5, false],
    [0, 8, false],
    [2, 0, true],
    [2, 1, true],
    [2, 3, true],
    [2, 5, false],
    [2, 8, false],
  ];
  for (const [turn, armor, killed] of cases) {
    const b = createBattle();
    b.turn = turn;
    const u = active(b),
      t = b.units[2];
    put(u, 6, 1);
    put(t, 7, 1);
    t.armor = armor;
    t.hp = 5;
    attack(b, t.id, true);
    assert.equal(t.hp === 0, killed, `turn ${turn}, armor ${armor}`);
  }
});
test("invalid previews and attacks are identical, do not consume AP, and cannot revive terminal combat", () => {
  const b = createBattle();
  const before = JSON.stringify(b);
  assert.deepEqual(attackPreview(b, 1, true), attack(b, 1, true));
  assert.equal(JSON.stringify(b), before);
  b.units[0].ap = 4;
  assert.match(attackPreview(b, 2, true).reason, /ОД/);
  b.status = "lost";
  const lost = JSON.stringify(b);
  assert(!attackPreview(b, 2).ok);
  assert(!attack(b, 2, true).ok);
  assert.equal(JSON.stringify(b), lost);
});
