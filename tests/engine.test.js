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
test("both abilities charge their own AP and HP despite intact armor", () => {
  for (const [id, price, power, apCost] of [
    [0, 2, 7, 6],
    [1, 3, 9, 8],
  ]) {
    const b = createBattle();
    b.turn = id === 0 ? 0 : 2;
    const u = active(b),
      t = b.units[2];
    put(u, 6, 1);
    put(t, 7, 1);
    t.armor = 0;
    t.hp = 15;
    const hp = u.hp,
      ap = u.ap;
    const hit = attack(b, t.id, true);
    assert(hit.ok);
    assert.equal(hit.damage, power);
    assert.equal(hit.healthCost, price);
    assert.equal(u.hp, hp - price);
    assert.equal(u.armor, 3);
    assert.equal(hit.cost, apCost);
    assert.equal(u.ap, ap - apCost);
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
test("victory, defeat, and suicidal ability damage resolve immediately and prevent further actions", () => {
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
  assert.equal(sacrifice.units[0].hp, 0);
  assert.equal(sacrifice.units[4].hp, 0);
  assert.equal(active(sacrifice).id, 2);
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
