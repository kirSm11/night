import { test } from "node:test";
import assert from "node:assert/strict";
import {
  makeUnit,
  strike,
  refillActions,
  spendAction,
} from "../src/game/rules.js";
import { finishTurn, nextActor, previewTurns } from "../src/game/initiative.js";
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
test("speed sets actions, not the turn order or movement limit", () => {
  const actors = [
    make("vampire", "leatherCoat", 0),
    make("raider", "wornCloth", 1),
    make("shooter", "leatherCoat", 2),
  ];
  assert.deepEqual(
    actors.map((u) => u.speed),
    [2, 4, 3],
  );
  assert.deepEqual(
    actors.map((u) => u.move),
    [2, 4, 2],
  );
  assert.deepEqual(
    previewTurns(actors, 6).map((u) => u.id),
    [0, 1, 2, 0, 1, 2],
  );
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const u = nextActor(actors);
    seen.push(u.id);
    refillActions(u);
    for (let j = 0; j < u.speed; j++) {
      assert(spendAction(u));
      assert.equal(nextActor(actors), u);
    }
    assert.equal(u.actionsLeft, 0);
    assert(!spendAction(u));
    finishTurn(u);
  }
  assert.deepEqual(seen, [0, 1, 2, 0, 1, 2]);
  actors[0].hp = 0;
  assert.deepEqual(
    previewTurns(actors, 4).map((u) => u.id),
    [1, 2, 1, 2],
  );
  assert(!spendAction(actors[0]));
});

test("ending a turn discards unspent points; next turn refills, not accumulates", () => {
  const u = make("shooter", "leatherCoat");
  spendAction(u);
  assert.equal(u.actionsLeft, 2);
  finishTurn(u);
  assert.equal(u.actionsLeft, 0);
  assert.equal(u.turnsTaken, 1);
  refillActions(u);
  assert.equal(u.actionsLeft, 3);
});
