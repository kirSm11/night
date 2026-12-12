import { test, expect } from "@playwright/test";

async function enterBattle(page) {
  await page.goto("./");
  await page.waitForFunction(() => !!window.harborTest);
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#story")).toContainText("Едва сойдя с корабля");
  const cards = await page.evaluate(() => window.harborTest.storyCards);
  expect(cards).toHaveLength(3);
  for (const card of cards) {
    await expect(page.locator("#story")).toHaveText(card);
    await page.locator("#next").tap();
  }
  await expect(page.locator("#combat")).toBeVisible();
  await page.locator("#start").tap();
  await page.waitForFunction(
    () =>
      window.harborTest.state.active?.id === 0 && !window.harborTest.state.busy,
  );
}
async function tapCell(page, x, y) {
  const { c, g } = await page.evaluate(() => ({
    c: window.harborTest.cameraFor("battle"),
    g: window.harborTest.geometry,
  }));
  const box = await page.locator("#board").boundingBox();
  await page.touchscreen.tap(
    box.x + ((g.OX + (x + 0.5) * g.S - c.x) / c.w) * box.width,
    box.y + ((g.OY + (y + 0.5) * g.S - c.y) / c.h) * box.height,
  );
}
async function idle(page, id) {
  await page.waitForFunction(
    (id) =>
      window.harborTest.state.active?.id === id &&
      !window.harborTest.state.busy,
    id,
  );
}

test("story, armor absorption, ability menu, per-cell AP, defense and enemy turns", async ({
  page,
}, testInfo) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await enterBattle(page);
  expect(
    await page.evaluate(() =>
      window.harborTest.state.units.map((u) => [u.armor, u.hp, u.speed]),
    ),
  ).toEqual([
    [3, 10, 8],
    [3, 18, 6],
    [5, 5, 8],
    [8, 15, 5],
    [5, 5, 8],
  ]);
  await expect(page.locator("#stats")).toContainText("ОД 8/8");
  await page.evaluate(() => {
    const u = window.harborTest.state.units;
    const set = (a, x, y) => Object.assign(a, { x, y, drawX: x, drawY: y });
    set(u[0], 5, 4);
    set(u[1], 5, 3);
    set(u[2], 6, 3);
    set(u[3], 8, 0);
    set(u[4], 8, 4);
    u[2].armor = 1;
  });
  await tapCell(page, 6, 3);
  await expect(page.locator("#confirm")).toBeEnabled();
  await page.locator("#confirm").tap();
  await idle(page, 0);
  expect(
    await page.evaluate(() => [
      window.harborTest.state.units[2].armor,
      window.harborTest.state.units[2].hp,
    ]),
  ).toEqual([0, 5]);
  await expect(page.locator("#stats")).toContainText("ОД 6/8");
  await expect(page.locator('[data-action="defense"]')).toBeDisabled();
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator('[data-action="heavy"]')).toBeVisible();
  await expect(page.locator('[data-action="normal"]')).toBeHidden();
  await expect(page.locator('[data-action="wait"]')).toBeHidden();
  await page.locator('[data-action="heavy"]').tap();
  await tapCell(page, 6, 3);
  await page.locator("#confirm").tap();
  await idle(page, 0);
  expect(
    await page.evaluate(() => [
      window.harborTest.state.units[2].hp,
      window.harborTest.state.units[0].hp,
      window.harborTest.state.units[0].armor,
    ]),
  ).toEqual([0, 8, 3]);
  await expect(page.locator("#stats")).toContainText("ОД 1/8");
  await expect(page.locator('[data-action="heavy"]')).toBeDisabled();
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator('[data-action="normal"]')).toBeVisible();
  await tapCell(page, 4, 4);
  await idle(page, 1);
  await expect(page.locator("#stats")).toContainText("ОД 6/6");
  await page.evaluate(() => {
    window.harborTest.state.active.armor = 0;
  });
  await expect(page.locator('[data-action="defense"]')).toBeEnabled();
  await page.locator('[data-action="defense"]').tap();
  expect(
    await page.evaluate(() => window.harborTest.state.units[1].armor),
  ).toBe(2);
  await idle(page, 0);
  expect(
    await page.evaluate(() =>
      window.harborTest.state.units
        .filter((u) => u.hp > 0)
        .every((u) => u.turnsTaken === 1),
    ),
  ).toBe(true);
  await expect(page.locator("#stats")).toContainText("ОД 8/8");
  await page.screenshot({ path: testInfo.outputPath("combat-accepted.png") });
  expect(errors).toEqual([]);
  await page.locator("#back").tap();
  await expect(page.locator("#opening")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#harbor")).toHaveJSProperty("clientWidth", 390);
  await page.screenshot({ path: testInfo.outputPath("portrait.png") });
});

test("victory and replay complete through actual attack controls", async ({
  page,
}) => {
  await enterBattle(page);
  await page.evaluate(() => {
    const u = window.harborTest.state.units;
    const set = (a, x, y) => Object.assign(a, { x, y, drawX: x, drawY: y });
    set(u[0], 6, 2);
    set(u[1], 5, 3);
    set(u[2], 7, 1);
    set(u[3], 7, 2);
    set(u[4], 8, 2);
    for (const enemy of u.filter((a) => a.side)) {
      enemy.armor = 0;
      enemy.hp = 4;
    }
  });
  for (const [x, y] of [
    [7, 1],
    [7, 2],
    [8, 2],
  ]) {
    await tapCell(page, x, y);
    await expect(page.locator("#confirm")).toBeEnabled();
    await page.locator("#confirm").tap();
    await page.waitForFunction(() => !window.harborTest.state.busy);
  }
  await expect(page.locator("#phase")).toHaveText("ПРИЧАЛ НАШ");
  await expect(page.locator("#start")).toBeVisible();
  await page.locator("#start").tap();
  expect(await page.evaluate(() => window.harborTest.state.phase)).toBe(
    "deploy",
  );
  expect(
    await page.evaluate(() => window.harborTest.state.units.map((u) => u.hp)),
  ).toEqual([10, 18, 5, 15, 5]);
});
