import { test } from "node:test";
import assert from "node:assert/strict";
import { makeUnit, strike, interval } from "../src/game/rules.js";
import { nextActor, previewTurns } from "../src/game/initiative.js";
const make = (c, e, id = 0) => makeUnit(c, e, { id, x: 0, y: 0 });
test("class roles and clothing define real stats", () => {
  let a = make("shooter", "leatherCoat"),
    b = make("vampire", "leatherCoat"),
    c = make("raider", "wornCloth"),
    d = make("bruiser", "heavyVest");
  assert.deepEqual([a.hp, b.hp, c.hp, d.hp], [10, 24, 6, 20]);
  assert.deepEqual([a.armor, b.armor, c.armor, d.armor], [3, 3, 1, 3]);
  assert(a.range > b.range);
  assert(a.move < c.move);
  assert(b.damage > d.damage && d.damage > c.damage);
});
test("armor absorbs the first hit without overflow; heavyweight then defeats the exposed raider", () => {
  let a = make("vampire", "leatherCoat"),
    b = make("raider", "wornCloth");
  strike(a, b, false);
  assert.equal(b.armor, 0);
  assert.equal(b.hp, 6);
  strike(a, b, false);
  assert.equal(b.hp, 0);
});
test("fatal heavy shot lands before its health cost", () => {
  let a = make("shooter", "leatherCoat"),
    b = make("raider", "wornCloth");
  a.hp = 1;
  a.armor = 0;
  b.armor = 0;
  strike(a, b, true);
  assert.equal(a.hp, 0);
  assert.equal(b.hp, 0);
});
test("speed determines recurring frequency, not movement or one-off order", () => {
  let actors = [
      make("vampire", "leatherCoat", 0),
      make("raider", "wornCloth", 1),
    ],
    counts = [0, 0];
  for (;;) {
    let u = nextActor(actors);
    if (u.time > 100 + 1e-8) break;
    counts[u.id]++;
    u.time += interval(u);
  }
  assert.deepEqual(counts, [7, 15]);
  actors[0].hp = 0;
  assert(previewTurns(actors, 5).every((u) => u.id === 1));
});
