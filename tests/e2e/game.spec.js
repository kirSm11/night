import { test, expect } from "@playwright/test";
test("mobile project under /night/: story, deployment, class stats and the reported diagonal shot", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await expect(page.locator("#loading")).toBeHidden();
  await expect(page.locator("#narrator-portrait")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("opening.png") });
  const pages = await page.evaluate(() => window.harborTest.storyCards.length);
  for (let i = 0; i < pages; i++) await page.locator("#next").tap();
  await expect(page.locator("#combat")).toBeVisible();
  await page.waitForTimeout(1200);
  expect(
    await page.evaluate(() =>
      window.harborTest.state.units.map((u) => u.armor),
    ),
  ).toEqual([3, 3, 1, 3, 1]);
  await page.locator("#start").tap();
  await page.waitForFunction(
    () =>
      window.harborTest.state.active?.id === 0 && !window.harborTest.state.busy,
  );
  await page.evaluate(() => {
    let u = window.harborTest.state.units;
    const set = (a, x, y) => Object.assign(a, { x, y, drawX: x, drawY: y });
    set(u[0], 5, 4);
    set(u[1], 5, 3);
    set(u[2], 6, 3);
    set(u[3], 8, 0);
    set(u[4], 8, 4);
    u[2].hp = 6;
    u[2].armor = 0;
  });
  const data = await page.evaluate(() => ({
    c: window.harborTest.cameraFor("battle"),
    g: window.harborTest.geometry,
    shot: window.harborTest.shotStatus(
      window.harborTest.state.units[0],
      window.harborTest.state.units[2],
    ),
  }));
  expect(data.shot.ok).toBe(true);
  const box = await page.locator("#board").boundingBox();
  const tapCell = (x, y) =>
    page.touchscreen.tap(
      box.x +
        ((data.g.OX + (x + 0.5) * data.g.S - data.c.x) / data.c.w) * box.width,
      box.y +
        ((data.g.OY + (y + 0.5) * data.g.S - data.c.y) / data.c.h) * box.height,
    );
  await expect(page.locator("#stats")).toContainText("ОД 3/3");
  await tapCell(6, 3);
  await expect(page.locator("#confirm")).toBeEnabled();
  await page.screenshot({
    path: testInfo.outputPath("point-blank-target.png"),
  });
  await page.locator("#confirm").tap();
  await page.waitForFunction(() => window.harborTest.state.units[2].hp === 2);
  await page.waitForFunction(
    () =>
      window.harborTest.state.active?.id === 0 && !window.harborTest.state.busy,
  );
  await expect(page.locator("#stats")).toContainText("ОД 2/3");
  await tapCell(6, 3);
  await page.locator("#confirm").tap();
  await page.waitForFunction(
    () =>
      window.harborTest.state.units[2].hp === 0 &&
      !window.harborTest.state.busy,
  );
  await expect(page.locator("#stats")).toContainText("ОД 1/3");
  const free = await page.evaluate(() => {
    const api = window.harborTest;
    const steps = [...api.paths(api.state.active).entries()];
    return steps
      .find(([, step]) => step.d === 1)?.[0]
      .split(",")
      .map(Number);
  });
  expect(free).toBeDefined();
  await tapCell(...free);
  await page.waitForFunction(() => window.harborTest.state.active?.id === 1);
  await expect(page.locator("#stats")).toContainText("ОД 2/2");
  await page.screenshot({ path: testInfo.outputPath("shot.png") });
  expect(errors).toEqual([]);
  await page.waitForTimeout(900);
  await page.locator("#back").tap();
  await expect(page.locator("#opening")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  const canvas = await page.locator("#harbor").boundingBox();
  expect(canvas.width).toBe(390);
  expect(canvas.height).toBe(844);
  await page.screenshot({ path: testInfo.outputPath("portrait.png") });
});
