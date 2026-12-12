import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lineOfSight,
  segmentCrossesCellInterior,
} from "../src/game/line-of-sight.js";
const unit = (id, x, y, extra = {}) => ({
  id,
  x,
  y,
  hp: 10,
  name: id === 1 ? "Вампир" : "Боец",
  range: 6,
  ...extra,
});
function world(units = [], cells = []) {
  return {
    units,
    cols: 9,
    rows: 5,
    blocked: (x, y) => cells.some(([cx, cy]) => cx === x && cy === y),
  };
}
test("regression: point-blank diagonal in user screenshot does not cross vampire cell", () => {
  const detective = unit(0, 5, 4),
    target = unit(2, 6, 3),
    vampire = unit(1, 5, 3);
  assert.equal(
    lineOfSight(detective, target, world([detective, target, vampire])).ok,
    true,
  );
  assert.equal(
    lineOfSight(target, detective, world([detective, target, vampire])).ok,
    true,
  );
});
test("all 8 neighboring targets remain shootable with units in the other neighboring cells", () => {
  const shooter = unit(0, 4, 2);
  const offsets = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ];
  for (let i = 0; i < offsets.length; i++) {
    const units = offsets.map(([x, y], j) =>
      unit(j + 1, shooter.x + x, shooter.y + y),
    );
    assert.equal(
      lineOfSight(shooter, units[i], world([shooter, ...units])).ok,
      true,
      `direction ${offsets[i]}`,
    );
  }
});
test("an ally actually between shooter and target blocks firing", () => {
  const shooter = unit(0, 5, 4),
    target = unit(2, 5, 2),
    ally = unit(1, 5, 3);
  const result = lineOfSight(shooter, target, world([shooter, target, ally]));
  assert.equal(result.ok, false);
  assert.equal(result.blocker.id, 1);
});
test("cargo interior blocks; mere corner touch does not", () => {
  assert.equal(
    lineOfSight(unit(0, 2, 2), unit(2, 7, 2), world([], [[4, 2]])).ok,
    false,
  );
  assert.equal(
    lineOfSight(
      unit(0, 5, 4),
      unit(2, 6, 3),
      world(
        [],
        [
          [5, 3],
          [6, 4],
        ],
      ),
    ).ok,
    true,
  );
});
test("dead units do not obstruct; source and target cells are excluded", () => {
  const a = unit(0, 1, 1),
    b = unit(2, 4, 1),
    dead = unit(1, 2, 1, { hp: 0 });
  assert.equal(
    lineOfSight(
      a,
      b,
      world(
        [a, b, dead],
        [
          [1, 1],
          [4, 1],
        ],
      ),
    ).ok,
    true,
  );
});
test("range and dead-target checks still apply at short distances", () => {
  assert.equal(lineOfSight(unit(0, 0, 0), unit(2, 8, 4), world()).ok, false);
  assert.equal(
    lineOfSight(unit(0, 1, 1), unit(2, 2, 1, { hp: 0 }), world()).ok,
    false,
  );
});
test("geometry excludes corner/edge touches but detects short real interior intersections", () => {
  assert.equal(
    segmentCrossesCellInterior({ x: 5.5, y: 4.5 }, { x: 6.5, y: 3.5 }, 5, 3),
    false,
  );
  assert.equal(
    segmentCrossesCellInterior({ x: 0, y: 0 }, { x: 4, y: 0 }, 1, 0),
    false,
  );
  assert.equal(
    segmentCrossesCellInterior({ x: 0, y: -1 }, { x: 4, y: -1 }, 1, 0),
    false,
  );
  assert.equal(
    segmentCrossesCellInterior(
      { x: 0.5, y: 0.5 },
      { x: 1.50001, y: 1.49999 },
      1,
      0,
    ),
    true,
  );
  assert.equal(
    segmentCrossesCellInterior({ x: 0.5, y: 0.5 }, { x: 3.5, y: 3.5 }, 1, 1),
    true,
  );
});
