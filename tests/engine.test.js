import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COLS,
  ROWS,
  createBattle,
  active,
  blocked,
  paths,
  move,
  movementCost,
  remainingMovement,
  attackCost,
  attackPreview,
  canAttack,
  attack,
  defend,
  endTurn,
} from "../src/game/engine.js";
const order = [0, 2, 1, 3, 4];
const put = (u, x, y) => Object.assign(u, { x, y });
function duel(id = 0) {
  const b = createBattle();
  b.turn = order.indexOf(id);
  const u = active(b),
    t = b.units[u.side ? 0 : 2];
  put(u, 6, 1);
  put(t, 7, 1);
  t.hp = t.maxHp = 30;
  return { b, u, t };
}
test("exact armor/current strength/break/AP stats with no separate damage pool", () => {
  const b = createBattle();
  assert.deepEqual(
    b.units.map((u) => [u.armor, u.hp, u.breakDamage, u.maxAp, u.attackAp]),
    [
      [3, 6, 2, 7, 3],
      [6, 10, 5, 8, 5],
      [3, 5, 3, 10, 4],
      [10, 10, 5, 10, 6],
      [3, 5, 3, 10, 4],
    ],
  );
  assert.deepEqual(
    b.units.map((u) => [u.will, u.maxWill]),
    [
      [0, 3],
      [0, 3],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
  );
  assert.deepEqual(
    b.units.map((u) => u.moveLimit),
    [3, 3, 6, 3, 6],
  );
  for (const u of b.units) {
    assert.equal(u.hp, u.strength);
    assert.equal(u.maxHp, u.maxStrength);
    assert.equal(u.damage, u.hp);
    u.hp--;
    assert.equal(u.damage, u.hp);
    assert.equal(u.strength, u.hp);
    assert(!blocked(u.x, u.y));
  }
  assert.equal(COLS, 9);
  assert.equal(ROWS, 7);
  assert.equal(b.status, "playing");
});
test("strength versus equal armor is exactly zero and never scratches armor", () => {
  const { b, u, t } = duel();
  t.armor = 6;
  const p = attackPreview(b, t.id, "strength");
  assert.equal(p.healthDamage, 0);
  assert.equal(p.armorDamage, 0);
  assert.equal(p.willGain, 0);
  const hp = u.hp;
  assert(attack(b, t.id, "strength").ok);
  assert.equal(t.hp, 30);
  assert.equal(t.armor, 6);
  assert.equal(u.will, 0);
  assert.equal(u.ap, 4);
  assert.equal(u.hp, hp);
});
test("ordinary strength strikes use current health minus armor without changing armor", () => {
  const { b, u, t } = duel();
  t.armor = 3;
  const p = attack(b, t.id, "strength");
  assert.equal(p.healthDamage, 3);
  assert.equal(t.hp, 27);
  assert.equal(t.armor, 3);
  assert.equal(u.will, 1);
  u.ap = 7;
  u.hp = 4;
  assert.equal(attackPreview(b, t.id, "strength").healthDamage, 1);
  u.hp = 1;
  assert.equal(attackPreview(b, t.id, "strength").healthDamage, 0);
});
test("break is fixed even for a wounded attacker and has no health overflow", () => {
  for (const id of order) {
    const { b, u, t } = duel(id);
    u.hp = 1;
    t.armor = 1;
    const hit = attack(b, t.id, "armor");
    assert.equal(hit.armorDamage, 1);
    assert.equal(hit.healthDamage, 0);
    assert.equal(t.hp, 30);
    assert.equal(t.armor, 0);
    u.ap = u.maxAp;
    t.armor = 10;
    assert.equal(attackPreview(b, t.id, "armor").armorDamage, u.breakDamage);
  }
});
test("hard-coded damage tables cover armor thresholds for all five roles and three modes", () => {
  const armors = [0, 1, 3, 6, 10];
  const strength = {
    0: [6, 5, 3, 0, 0],
    1: [10, 9, 7, 4, 0],
    2: [5, 4, 2, 0, 0],
    3: [10, 9, 7, 4, 0],
    4: [5, 4, 2, 0, 0],
  };
  const breaks = {
    0: [0, 1, 2, 2, 2],
    1: [0, 1, 3, 5, 5],
    2: [0, 1, 3, 3, 3],
    3: [0, 1, 3, 5, 5],
    4: [0, 1, 3, 3, 3],
  };
  const abilityHp = { 0: [11, 10, 8, 5, 1], 1: [18, 17, 15, 12, 8] };
  for (const id of order)
    for (let i = 0; i < armors.length; i++)
      for (const targetHp of [1, 5, 15])
        for (const mode of ["strength", "armor", "ability"]) {
          const { b, u, t } = duel(id);
          u.will = u.maxWill;
          t.armor = armors[i];
          t.hp = targetHp;
          const before = JSON.stringify(b);
          const preview = attackPreview(b, t, mode);
          assert.equal(JSON.stringify(b), before);
          if (mode === "ability" && u.side) {
            assert(!preview.ok);
            assert(!attack(b, t.id, mode).ok);
            assert.equal(JSON.stringify(b), before);
            continue;
          }
          const a = mode === "armor" ? breaks[id][i] : 0;
          const hp =
            mode === "armor"
              ? 0
              : mode === "ability"
                ? abilityHp[id][i]
                : strength[id][i];
          assert.equal(
            preview.armorDamage,
            a,
            `${id},${mode},armor ${t.armor}`,
          );
          assert.equal(preview.healthDamage, Math.min(targetHp, hp));
          const oldAp = u.ap,
            oldHp = u.hp,
            oldWill = u.will;
          assert.deepEqual(attack(b, t.id, mode), preview);
          assert.equal(t.armor, armors[i] - a);
          assert.equal(t.hp, targetHp - Math.min(targetHp, hp));
          assert.equal(u.ap, oldAp - preview.cost);
          assert.equal(u.hp, oldHp);
          assert.equal(u.will, oldWill - preview.willCost + preview.willGain);
          assert.equal(preview.healthCost, 0);
        }
});
test("normal actual damage grants one will per action, capped at three and not proportional to damage", () => {
  for (const mode of ["armor", "strength"]) {
    const { b, u, t } = duel(1);
    t.armor = mode === "armor" ? 30 : 0;
    for (let i = 0; i < 5; i++) {
      u.ap = u.maxAp;
      const hit = attack(b, t.id, mode);
      assert(hit.damage > 0);
      assert.equal(hit.willGain, i < 3 ? 1 : 0);
      assert.equal(u.will, Math.min(3, i + 1));
      t.hp = 30;
    }
  }
});
test("no will farming on zero damage, movement, defense or passing; foes never charge will", () => {
  const { b, u, t } = duel();
  t.armor = 10;
  assert.equal(attack(b, t.id, "strength").willGain, 0);
  assert.equal(u.will, 0);
  u.ap = 7;
  t.armor = 0;
  assert.equal(attack(b, t.id, "armor").willGain, 0);
  assert.equal(u.will, 0);
  const fresh = createBattle(),
    hero = active(fresh);
  assert(move(fresh, 2, 5).ok);
  assert.equal(hero.will, 0);
  endTurn(fresh);
  assert.equal(hero.will, 0);
  const defended = createBattle();
  defend(defended);
  assert.equal(defended.units[0].will, 0);
  for (const id of [2, 3, 4]) {
    const { b, u, t } = duel(id);
    t.armor = 0;
    assert(attack(b, t.id, "strength").damage > 0);
    assert.equal(u.will, 0);
    assert.equal(u.maxWill, 0);
    assert(!canAttack(b, t.id, "ability").ok);
  }
});
test("abilities require and spend three will plus normal AP, never generate will or charge own health", () => {
  for (const id of [0, 1]) {
    const { b, u, t } = duel(id);
    t.armor = 3;
    const before = JSON.stringify(b);
    assert.match(attack(b, t.id, "ability").reason, /воли/);
    assert.equal(JSON.stringify(b), before);
    u.will = 2;
    assert(!canAttack(b, t.id, "ability").ok);
    u.will = 3;
    const hp = u.hp,
      ap = u.ap;
    const result = attack(b, t.id, "ability");
    assert.equal(result.willCost, 3);
    assert.equal(result.willGain, 0);
    assert.equal(u.will, 0);
    assert.equal(u.hp, hp);
    assert.equal(u.ap, ap - u.attackAp);
    assert.equal(result.cost, u.attackAp);
  }
});
test("abilities add strength bonus five/eight, respect all armor and never destroy it", () => {
  for (const [id, bonus] of [
    [0, 5],
    [1, 8],
  ]) {
    const { b, u, t } = duel(id);
    u.will = 3;
    t.armor = 10;
    assert.equal(u.abilityBonus, bonus);
    const p = attackPreview(b, t.id, "ability");
    assert.equal(p.armorDamage, 0);
    assert.equal(p.healthDamage, id === 0 ? 1 : 8);
    assert.equal(p.penetration, 0);
    u.hp = 2;
    assert.equal(attackPreview(b, t.id, "ability").healthDamage, 0);
    u.hp = 3;
    t.armor = 6;
    assert.equal(attack(b, t.id, "ability").healthDamage, id === 0 ? 2 : 5);
    assert.equal(t.armor, 6);
  }
});
test("zero damage ability still spends will and cannot secretly refund or charge it", () => {
  const { b, u, t } = duel();
  u.will = 3;
  t.armor = 12;
  const hit = attack(b, t.id, "ability");
  assert.equal(hit.damage, 0);
  assert.equal(hit.willCost, 3);
  assert.equal(hit.willGain, 0);
  assert.equal(u.will, 0);
});
test("break then strength combo uses separate choices and accumulated will persists across turns", () => {
  const { b, u, t } = duel();
  t.armor = 6;
  const first = attack(b, t.id, "armor");
  assert.equal(first.armorDamage, 2);
  assert.equal(t.armor, 4);
  assert.equal(u.will, 1);
  const second = attack(b, t.id, "strength");
  assert.equal(second.healthDamage, 2);
  assert.equal(t.armor, 4);
  assert.equal(u.will, 2);
  assert.equal(u.ap, 1);
  for (let i = 0; i < 5; i++) endTurn(b);
  assert.equal(active(b), u);
  assert.equal(u.will, 2);
  assert.equal(u.ap, 7);
  assert.equal(u.stepsMoved, 0);
  assert(attack(b, t.id, "armor").ok);
  assert.equal(u.will, 3);
  u.ap = 7;
  assert(attack(b, t.id, "ability").ok);
  assert.equal(u.will, 0);
  const replay = createBattle();
  assert(replay.units.every((u) => u.will === 0));
  assert.equal(replay.units[0].hp, 6);
});
test("ceiling movement costs remain cumulative with exactly three or six cells per full pool", () => {
  for (const id of order) {
    const b = createBattle();
    b.turn = order.indexOf(id);
    const u = active(b);
    for (const other of b.units) if (other !== u) other.hp = 0;
    put(u, 0, 0);
    const count = u.moveLimit;
    assert.equal(remainingMovement(u), count);
    assert.equal(movementCost(u, count), u.maxAp);
    for (let i = 1; i <= count; i++) {
      assert(move(b, 0, i % 2).ok);
      assert.equal(u.ap, u.maxAp - Math.ceil((i * u.maxAp) / count));
      assert.equal(u.stepsMoved, i);
      assert.equal(remainingMovement(u), count - i);
    }
    assert.equal(u.ap, 0);
    assert(!move(b, 1, u.y).ok);
    assert.equal(paths(b).size, 1);
  }
  const split = createBattle(),
    joined = createBattle();
  assert(move(split, 2, 5).ok);
  assert(move(split, 2, 4).ok);
  assert(move(joined, 2, 4).ok);
  assert.equal(split.units[0].ap, joined.units[0].ap);
  assert.equal(split.units[0].stepsMoved, joined.units[0].stepsMoved);
});
test("shared attack/movement AP and blocked BFS cannot cross cargo or living fighters", () => {
  const b = createBattle();
  assert(!paths(b).has("3,3"));
  assert(!paths(b).has("2,2"));
  assert.deepEqual(paths(b).get("1,5"), []);
  const { b: shot, u, t } = duel();
  t.armor = 0;
  assert(attack(shot, t.id, "strength").ok);
  assert.equal(remainingMovement(u), 1);
  assert(move(shot, 6, 0).ok);
  assert.equal(remainingMovement(u), 0);
  const before = JSON.stringify(shot);
  assert(!move(shot, 3, 3).ok);
  assert.equal(JSON.stringify(shot), before);
});
test("line of sight and Manhattan five-cell range apply to armor, strength and ability alike", () => {
  const { b, u, t } = duel();
  u.will = 3;
  for (const mode of ["armor", "strength", "ability"]) {
    put(u, 2, 3);
    put(t, 6, 3);
    assert.match(canAttack(b, t.id, mode).reason, /Ящики/);
    put(u, 0, 0);
    put(t, 4, 2);
    assert(!canAttack(b, t.id, mode).ok);
    put(t, 4, 1);
    assert(canAttack(b, t.id, mode).ok);
    put(b.units[1], 2, 0);
    put(t, 4, 0);
    assert.match(canAttack(b, t.id, mode).reason, /Боец/);
    put(b.units[1], 2, 2);
  }
  put(u, 2, 1);
  put(t, 3, 0);
  assert(canAttack(b, t.id, "strength").ok);
});
test("invalid targets, modes, missing AP and terminal battles reject preview/application without mutations", () => {
  const { b, u, t } = duel();
  u.will = 3;
  for (const [target, mode] of [
    [u.id, "strength"],
    [999, "armor"],
    [t.id, "unknown"],
  ]) {
    const before = JSON.stringify(b);
    assert.deepEqual(attackPreview(b, target, mode), attack(b, target, mode));
    assert.equal(JSON.stringify(b), before);
  }
  u.ap = 2;
  assert.match(canAttack(b, t.id, "strength").reason, /ОД/);
  assert.match(canAttack(b, t.id, "ability").reason, /ОД/);
  b.status = "lost";
  const before = JSON.stringify(b);
  assert(!attack(b, t.id, "armor").ok);
  assert(!move(b, 0, 0).ok);
  assert.equal(JSON.stringify(b), before);
});
test("ordinary aliases and ability booleans remain compatible but strength is the default", () => {
  const { b, u, t } = duel();
  u.will = 3;
  assert.deepEqual(
    attackPreview(b, t.id, false),
    attackPreview(b, t.id, "strength"),
  );
  assert.deepEqual(attackPreview(b, t.id, "normal"), attackPreview(b, t.id));
  assert.deepEqual(
    attackPreview(b, t.id, true),
    attackPreview(b, t.id, "ability"),
  );
  assert.equal(attackCost(u, "armor"), 3);
  assert.equal(attackCost(u, "ability"), 3);
});
test("defense requires untouched AP, restores only two up to original armor, and ends turn", () => {
  const b = createBattle(),
    u = active(b);
  u.armor = 0;
  assert.equal(defend(b).restored, 2);
  assert.equal(u.armor, 2);
  assert.equal(active(b).id, 2);
  const full = createBattle();
  full.units[0].armor = 2;
  assert.equal(defend(full).restored, 1);
  const moved = createBattle();
  move(moved, 2, 5);
  assert(!defend(moved).ok);
});
test("turns skip dead fighters and reset AP/distance while strength zero ends combat", () => {
  const b = createBattle(),
    seen = [];
  for (let i = 0; i < 5; i++) {
    seen.push(active(b).id);
    endTurn(b);
  }
  assert.deepEqual(seen, order);
  assert.equal(b.round, 2);
  b.units[2].hp = 0;
  endTurn(b);
  assert.equal(active(b).id, 1);
  const won = duel();
  won.t.armor = 0;
  won.t.hp = 1;
  won.b.units[3].hp = won.b.units[4].hp = 0;
  assert(attack(won.b, won.t.id, "strength").ok);
  assert.equal(won.b.status, "won");
  assert.equal(active(won.b), null);
  const lost = duel(3);
  lost.t.hp = 1;
  lost.t.armor = 0;
  lost.b.units[1].hp = 0;
  assert(attack(lost.b, lost.t.id, "strength").ok);
  assert.equal(lost.b.status, "lost");
});
