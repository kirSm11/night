import { test } from "node:test";
import assert from "node:assert/strict";
import { findPaths, findRoute } from "../src/game/pathfinding.js";
import { blocked } from "../src/game/level.js";
import { makeUnit } from "../src/game/rules.js";
test("class movement limits apply and paths avoid cargo and living units", () => {
  for (const cls of ["shooter", "vampire", "raider", "bruiser"]) {
    const u = makeUnit(cls, "leatherCoat", { x: 2, y: 4, id: 0 }),
      other = { x: 3, y: 4, hp: 10 };
    const map = findPaths(u, { blocked, units: [u, other] });
    assert([...map.values()].every((p) => p.d <= u.move));
    assert(!map.has("3,4"));
    assert(
      [...map.keys()].every((k) => {
        const [x, y] = k.split(",").map(Number);
        return !blocked(x, y);
      }),
    );
  }
});
test("long routes go around cargo and retain Manhattan adjacency", () => {
  const u = { x: 2, y: 2, hp: 10, move: 20 },
    route = findRoute(u, 6, 2, { blocked, units: [u] });
  assert(route.length > 4);
  let previous = [u.x, u.y];
  for (const cell of route) {
    assert.equal(
      Math.abs(previous[0] - cell[0]) + Math.abs(previous[1] - cell[1]),
      1,
    );
    assert(!blocked(...cell));
    previous = cell;
  }
  assert.deepEqual(previous, [6, 2]);
});
