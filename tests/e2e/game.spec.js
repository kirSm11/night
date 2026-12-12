import { test, expect } from "@playwright/test";
test.setTimeout(180000);
test.use({ reducedMotion: "reduce" });
async function loaded(page) {
  await page.goto("./");
  await page.waitForFunction(() => !!window.nightTest);
  await expect(page.locator("#loading")).toBeHidden();
}
async function storyToBattle(page) {
  const fragments = [
    "Едва сойдя с корабля",
    "Путь ему преграждает",
    "Обрывки их разговора",
  ];
  for (let i = 0; i < 3; i++) {
    await expect(page.locator("#prose")).toContainText(fragments[i]);
    await page.locator("#continue").tap();
  }
  await expect(page.locator("#battle-scene")).toBeVisible();
  await page.waitForFunction(() => !window.nightTest.state.busy);
}
async function idle(page, id) {
  await page.waitForFunction(
    (id) =>
      !window.nightTest.state.busy &&
      window.nightTest.Engine.active(window.nightTest.battle)?.id === id,
    id,
  );
}
async function tapCell(page, x, y) {
  const point = await page.evaluate(
    ({ x, y }) => {
      const field = document.querySelector("#field"),
        box = field.getBoundingClientRect(),
        points = [];
      for (let sy = Math.ceil(box.top) + 2; sy < box.bottom; sy += 4)
        for (let sx = Math.ceil(box.left) + 2; sx < box.right; sx += 4) {
          const cell = window.nightTest.board.cell(sx, sy);
          if (
            cell?.x === x &&
            cell.y === y &&
            document.elementFromPoint(sx, sy) === field
          )
            points.push([sx, sy]);
        }
      if (!points.length) return null;
      const center = points.reduce(
        (p, v) => [p[0] + v[0] / points.length, p[1] + v[1] / points.length],
        [0, 0],
      );
      points.sort(
        (a, b) =>
          Math.hypot(a[0] - center[0], a[1] - center[1]) -
          Math.hypot(b[0] - center[0], b[1] - center[1]),
      );
      return points[0];
    },
    { x, y },
  );
  expect(point, `cell ${x},${y} must be visible and clickable`).not.toBeNull();
  await page.touchscreen.tap(...point);
}
test("new artwork, three scenes and complete combat mechanics", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loaded(page);
  const assets = await page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((e) => e.name)
      .filter((url) => url.includes("/assets/") && url.endsWith(".png")),
  );
  expect(assets.map((url) => url.split("/").pop()).sort()).toEqual([
    "arena.png",
    "figures.png",
    "icons.png",
    "story.png",
  ]);
  await page.screenshot({ path: testInfo.outputPath("new-story.png") });
  await storyToBattle(page);
  expect(
    await page.evaluate(() =>
      window.nightTest.battle.units.map((u) => [u.hp, u.armor, u.ap]),
    ),
  ).toEqual([
    [10, 3, 8],
    [18, 3, 6],
    [5, 5, 8],
    [15, 8, 5],
    [5, 5, 8],
  ]);
  await page.evaluate(() => {
    const u = window.nightTest.battle.units,
      set = (a, x, y) => Object.assign(a, { x, y });
    set(u[0], 6, 1);
    set(u[1], 2, 1);
    set(u[2], 7, 1);
    set(u[3], 8, 3);
    set(u[4], 8, 5);
    u[2].armor = 1;
  });
  await tapCell(page, 7, 1);
  await expect(page.locator("#confirm")).toBeVisible();
  await page.locator("#confirm").tap();
  await idle(page, 0);
  expect(
    await page.evaluate(() => [
      window.nightTest.battle.units[2].armor,
      window.nightTest.battle.units[2].hp,
      window.nightTest.battle.units[0].ap,
    ]),
  ).toEqual([0, 5, 6]);
  await expect(page.locator('[data-action="defense"]')).toBeDisabled();
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator('[data-action="normal"]')).toHaveCount(0);
  await expect(page.locator('[data-action="heavy"]')).toBeVisible();
  await page.locator('[data-action="heavy"]').tap();
  await tapCell(page, 7, 1);
  await page.locator("#confirm").tap();
  await idle(page, 0);
  expect(
    await page.evaluate(() => [
      window.nightTest.battle.units[2].hp,
      window.nightTest.battle.units[0].hp,
      window.nightTest.battle.units[0].armor,
      window.nightTest.battle.units[0].ap,
    ]),
  ).toEqual([0, 8, 3, 1]);
  await expect(page.locator('[data-action="heavy"]')).toBeDisabled();
  await page.locator('[data-action="abilities"]').tap();
  await tapCell(page, 6, 0);
  await idle(page, 1);
  expect(await page.evaluate(() => window.nightTest.battle.units[0].ap)).toBe(
    0,
  );
  await page.evaluate(() => {
    window.nightTest.battle.units[1].armor = 0;
  });
  await page.locator('[data-action="defense"]').tap();
  expect(
    await page.evaluate(() => window.nightTest.battle.units[1].armor),
  ).toBe(2);
  await idle(page, 0);
  expect(await page.evaluate(() => window.nightTest.battle.round)).toBe(2);
  await expect(page.locator("#ap")).toHaveText("ОД: 8/8");
  await page.screenshot({ path: testInfo.outputPath("new-combat.png") });
  expect(errors).toEqual([]);
});
test("actual shots win the battle and replay restores all units", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await loaded(page);
  await storyToBattle(page);
  await page.evaluate(() => {
    const u = window.nightTest.battle.units,
      set = (a, x, y) => Object.assign(a, { x, y });
    set(u[0], 6, 1);
    set(u[1], 2, 1);
    set(u[2], 7, 0);
    set(u[3], 7, 1);
    set(u[4], 8, 1);
    for (const enemy of u.filter((v) => v.side)) {
      enemy.armor = 0;
      enemy.hp = 4;
    }
  });
  for (const [x, y] of [
    [7, 0],
    [7, 1],
    [8, 1],
  ]) {
    await tapCell(page, x, y);
    await expect(page.locator("#confirm")).toBeVisible();
    await expect(page.locator("#confirm")).toBeEnabled();
    await page.locator("#confirm").tap();
    await page.waitForFunction(() => !window.nightTest.state.busy);
  }
  await expect(page.locator("#result-title")).toHaveText("Причал наш");
  expect(await page.evaluate(() => window.nightTest.battle.status)).toBe("won");
  await page.locator("#replay").tap();
  expect(
    await page.evaluate(() => window.nightTest.battle.units.map((u) => u.hp)),
  ).toEqual([10, 18, 5, 15, 5]);
  expect(await page.evaluate(() => window.nightTest.battle.status)).toBe(
    "playing",
  );
  expect(errors).toEqual([]);
});
