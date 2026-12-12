import { test } from "node:test";
import assert from "node:assert/strict";
import { blocked } from "../src/game/level.js";
import { findRoute } from "../src/game/pathfinding.js";
import { lineOfSight } from "../src/game/line-of-sight.js";
import { C, R } from "../src/game/config.js";
test("cargo blocks gunfire while both flanks remain traversable", () => {
  const s = { x: 2, y: 1, hp: 10, range: 5 },
    t = { x: 6, y: 1, hp: 5 };
  assert.equal(
    lineOfSight(s, t, { blocked, units: [s, t], cols: C, rows: R }).ok,
    false,
  );
  const top = findRoute(s, 6, 0, { blocked, units: [s, t] }, 50);
  const lower = findRoute(
    { x: 2, y: 3, hp: 10 },
    6,
    3,
    { blocked, units: [] },
    50,
  );
  assert(top.length > 0);
  assert(lower.length > 0);
  for (const cell of [...top, ...lower]) assert(!blocked(...cell));
});
