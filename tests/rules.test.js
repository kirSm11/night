import { test } from "node:test";
import assert from "node:assert/strict";
import {
  makeUnit,
  strike,
  refillActions,
  spendAction,
  defend,
  attackCost,
} from "../src/game/rules.js";
import { finishTurn, previewTurns } from "../src/game/initiative.js";
const make = (c, e = "leatherCoat", id = 0) =>
  makeUnit(c, e, { id, x: 0, y: 0 });
test("specified combat roles and budgets", () => {
  const s = make("shooter"),
    h = make("vampire"),
    r = make("raider", "wornCloth"),
    b = make("bruiser", "heavyVest");
  assert.deepEqual([s.hp, h.hp, r.hp, b.hp], [10, 18, 5, 15]);
  assert.deepEqual([s.armor, h.armor, r.armor, b.armor], [3, 3, 5, 8]);
  assert.deepEqual([s.damage, h.damage, r.damage, b.damage], [4, 6, 3, 6]);
  assert.deepEqual([s.heavyDamage, h.heavyDamage], [7, 9]);
  assert.equal(s.range, 5);
  assert.equal(h.speed, 6);
  assert(s.speed > h.speed);
  assert(r.speed > b.speed);
});
test("armor never overflows into health, even at one armor", () => {
  const a = make("vampire"),
    t = make("raider", "wornCloth");
  t.armor = 1;
  strike(a, t, false);
  assert.equal(t.armor, 0);
  assert.equal(t.hp, 5);
  strike(a, t, false);
  assert.equal(t.hp, 0);
});
test("abilities pay direct health cost despite armor", () => {
  for (const [role, cost] of [
    ["shooter", 2],
    ["vampire", 3],
  ]) {
    const a = make(role),
      t = make("bruiser", "heavyVest"),
      hp = a.hp;
    strike(a, t, true);
    assert.equal(a.hp, hp - cost);
    assert.equal(a.armor, 3);
  }
});
test("fatal ability resolves target damage and clamps health", () => {
  const a = make("shooter"),
    t = make("raider", "wornCloth");
  a.hp = 1;
  t.armor = 0;
  strike(a, t, true);
  assert.equal(a.hp, 0);
  assert.equal(t.hp, 0);
});
test("walking spends per cell and repeated actions share the budget", () => {
  const a = make("vampire");
  assert(spendAction(a, 2));
  assert.equal(a.actionsLeft, 4);
  assert(spendAction(a, 1));
  assert(spendAction(a, attackCost()));
  assert.equal(a.actionsLeft, 1);
  assert(!spendAction(a, attackCost()));
  assert(!spendAction(a, 0));
  assert(!spendAction(a, -1));
  assert.equal(a.actionsLeft, 1);
  finishTurn(a);
  refillActions(a);
  assert.equal(a.actionsLeft, 6);
  assert(spendAction(a, attackCost(true)));
  assert.equal(a.actionsLeft, 1);
});
test("defense requires untouched turn and restores only two up to maximum", () => {
  const a = make("vampire");
  a.armor = 0;
  assert(defend(a));
  assert.equal(a.armor, 2);
  assert.equal(a.actionsLeft, 0);
  refillActions(a);
  a.armor = 2;
  assert(defend(a));
  assert.equal(a.armor, 3);
  refillActions(a);
  spendAction(a);
  a.armor = 0;
  assert(!defend(a));
  assert.equal(a.armor, 0);
});
test("initiative is fair independent of AP, dead actors are removed", () => {
  const actors = [
    make("vampire", "leatherCoat", 0),
    make("raider", "wornCloth", 1),
    make("shooter", "leatherCoat", 2),
  ];
  assert.deepEqual(
    previewTurns(actors, 6).map((u) => u.id),
    [0, 1, 2, 0, 1, 2],
  );
  actors[0].hp = 0;
  assert.deepEqual(
    previewTurns(actors, 4).map((u) => u.id),
    [1, 2, 1, 2],
  );
});
