import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANIMATION_TIMING,
  poseIndex,
  paintedDeathAlpha,
} from "../src/render/animation.js";

test("painted attack contact is frame two exactly when game damage occurs", () => {
  assert.deepEqual(ANIMATION_TIMING, {
    normal: 850,
    heavy: 1050,
    contact: 0.42,
    death: 1100,
  });
  for (const heavy of [false, true]) {
    const base = heavy ? 4 : 0;
    for (const [p, index] of [
      [0, 0],
      [0.1499, 0],
      [0.15, 1],
      [0.4199, 1],
      [0.42, 2],
      [0.6799, 2],
      [0.68, 3],
      [1, 3],
    ])
      assert.equal(
        poseIndex({ attack: p, heavy }),
        base + index,
        `${p}, heavy ${heavy}`,
      );
  }
  assert.equal(
    Math.round(ANIMATION_TIMING.normal * ANIMATION_TIMING.contact),
    357,
  );
  assert.equal(
    Math.round(ANIMATION_TIMING.heavy * ANIMATION_TIMING.contact),
    441,
  );
});
test("painted hit reactions and death use separate source poses with terminal lying frame", () => {
  assert.equal(poseIndex({ hit: 0 }), 8);
  assert.equal(poseIndex({ hit: 0.4799 }), 8);
  assert.equal(poseIndex({ hit: 0.48 }), 9);
  assert.equal(poseIndex({ hit: 0.8399 }), 9);
  assert.equal(poseIndex({ hit: 0.84 }), 0);
  assert.equal(poseIndex({ hit: 1 }), 0);
  for (const [p, index] of [
    [0, 8],
    [0.1699, 8],
    [0.17, 10],
    [0.4599, 10],
    [0.46, 11],
    [1, 11],
  ])
    assert.equal(poseIndex({ death: p }), index);
});
test("death and hit poses override attack; idle and out-of-range times stay safe", () => {
  assert.equal(poseIndex(), 0);
  assert.equal(poseIndex({ heavy: true }), 0);
  assert.equal(poseIndex({ attack: 0.9, heavy: true, hit: 0.6 }), 9);
  assert.equal(
    poseIndex({ attack: 0.9, heavy: true, hit: 0.9, death: 0.3 }),
    10,
  );
  assert.equal(poseIndex({ attack: -1 }), 0);
  assert.equal(poseIndex({ attack: 10 }), 3);
  assert.equal(poseIndex({ attack: -1, heavy: true }), 4);
  assert.equal(poseIndex({ attack: 10, heavy: true }), 7);
  assert.equal(poseIndex({ death: -1 }), 8);
  assert.equal(poseIndex({ death: 10 }), 11);
});

test("John recovers through drawn poses before returning to standing, without an abrupt knee-to-idle jump", () => {
  const normal = [
    [0, 0],
    [0.15, 1],
    [0.42, 2],
    [0.6599, 2],
    [0.66, 3],
    [0.8199, 3],
    [0.82, 1],
    [0.9399, 1],
    [0.94, 0],
    [1, 0],
  ];
  const ability = [
    [0, 4],
    [0.15, 5],
    [0.42, 6],
    [0.6099, 6],
    [0.61, 7],
    [0.7499, 7],
    [0.75, 5],
    [0.8499, 5],
    [0.85, 4],
    [0.9399, 4],
    [0.94, 0],
    [1, 0],
  ];
  for (const [attack, index] of normal)
    assert.equal(poseIndex({ sprite: 0, attack }), index);
  for (const [attack, index] of ability)
    assert.equal(poseIndex({ sprite: 0, attack, heavy: true }), index);
  // The brawler keeps its own four-frame sequence; John-specific recovery is isolated.
  assert.equal(poseIndex({ sprite: 1, attack: 0.9, heavy: true }), 7);
});

test("lying painted death fades to zero before removal even at sparse frame times", () => {
  assert.equal(paintedDeathAlpha(0), 1);
  assert.equal(paintedDeathAlpha(0.64), 1);
  assert.equal(paintedDeathAlpha(0.94), 0);
  assert.equal(paintedDeathAlpha(1), 0);
  const sparseTimes = [0, 660, 770, 880, 990, 1050, 1090];
  const alpha = sparseTimes.map((ms) =>
    paintedDeathAlpha(ms / ANIMATION_TIMING.death),
  );
  assert.ok(
    alpha.every((value, index) => index === 0 || value <= alpha[index - 1]),
  );
  assert.ok(
    alpha[4] < 0.06,
    "the final visible low-FPS frame must already be nearly transparent",
  );
  assert.equal(alpha[5], 0);
  assert.equal(alpha[6], 0);
  assert.equal(poseIndex({ death: 1050 / ANIMATION_TIMING.death }), 11);
});
