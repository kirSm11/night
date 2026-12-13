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
    async ({ x, y }) => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      const occupant = window.nightTest.battle.units.find(
        (u) => u.hp > 0 && u.x === x && u.y === y,
      );
      const field = document.querySelector("#field"),
        box = field.getBoundingClientRect(),
        points = [];
      for (let sy = Math.ceil(box.top) + 2; sy < box.bottom; sy += 4)
        for (let sx = Math.ceil(box.left) + 2; sx < box.right; sx += 4) {
          const cell = window.nightTest.board.cell(sx, sy);
          const pickedId =
            cell?.x === x && cell.y === y
              ? window.nightTest.board.pick(sx, sy)
              : null;
          if (
            cell?.x === x &&
            cell.y === y &&
            (pickedId === null || pickedId === occupant?.id) &&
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
async function expectFullBleed(page, selector, background) {
  const edges = await page.locator(selector).evaluate((canvas, background) => {
    const ctx = canvas.getContext("2d"),
      w = canvas.width,
      h = canvas.height;
    const samples = [0.01, 0.25, 0.5, 0.75, 0.99];
    const point = (x, y) => [
      ...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data,
    ];
    return [
      samples.map((t) => point(t * (w - 1), 1)),
      samples.map((t) => point(t * (w - 1), h - 2)),
      samples.map((t) => point(1, t * (h - 1))),
      samples.map((t) => point(w - 2, t * (h - 1))),
    ].map((edge) => ({
      opaque: edge.every((p) => p[3] === 255),
      painted: edge.filter((p) =>
        p.slice(0, 3).some((c, i) => c !== background[i]),
      ).length,
    }));
  }, background);
  for (const edge of edges) {
    expect(edge.opaque).toBe(true);
    expect(edge.painted).toBeGreaterThan(1);
  }
}
async function expectQueueStats(page) {
  const data = await page.evaluate(() => ({
    units: window.nightTest.battle.units
      .filter((u) => u.hp > 0)
      .map((u) => ({ id: u.id, armor: u.armor, hp: u.hp })),
    cards: [...document.querySelectorAll("#queue .turn-card")].map((card) => ({
      id: Number(card.dataset.unitId),
      armor: card.querySelector(".turn-armor")?.textContent,
      hp: card.querySelector(".turn-health")?.textContent,
      visible: [
        card,
        card.querySelector(".turn-armor"),
        card.querySelector(".turn-health"),
      ].every((el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect(),
          style = getComputedStyle(el);
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.left >= 0 &&
          r.top >= 0 &&
          r.right <= innerWidth &&
          r.bottom <= innerHeight &&
          style.visibility !== "hidden" &&
          Number(style.opacity) > 0
        );
      }),
    })),
  }));
  expect(data.cards).toHaveLength(data.units.length);
  for (const unit of data.units) {
    const card = data.cards.find((c) => c.id === unit.id);
    expect(card).toBeDefined();
    expect(card.visible).toBe(true);
    expect(Number(card.armor?.match(/\d+/)?.[0])).toBe(unit.armor);
    expect(Number(card.hp?.match(/\d+/)?.[0])).toBe(unit.hp);
  }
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
    [10, 3, 7],
    [18, 3, 8],
    [5, 5, 10],
    [15, 8, 10],
    [5, 5, 10],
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
  await expectQueueStats(page);
  expect(
    await page.evaluate(() => [
      window.nightTest.battle.units[2].armor,
      window.nightTest.battle.units[2].hp,
      window.nightTest.battle.units[0].ap,
    ]),
  ).toEqual([0, 5, 4]);
  await expect(page.locator('[data-action="defense"]')).toBeDisabled();
  await expect(page.locator('[data-action="abilities"]')).toBeDisabled();
  await page.locator('[data-action="wait"]').tap();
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
  await expectQueueStats(page);
  expect(await page.evaluate(() => window.nightTest.battle.round)).toBe(2);
  await expect(page.locator("#ap")).toHaveText("ОД 7/7");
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
    u[4].hp = 0;
  });
  for (const [x, y] of [
    [7, 0],
    [7, 1],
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

for (const viewport of [
  { width: 1536, height: 612, minimumField: 0.99 },
  { width: 1280, height: 590, minimumField: 0.99 },
  { width: 844, height: 390, minimumField: 0.99 },
  { width: 390, height: 844, minimumField: 0.99 },
]) {
  test(`field and interface stay separate at ${viewport.width}×${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await loaded(page);
    await expectFullBleed(page, "#story-art", [32, 40, 39]);
    await storyToBattle(page);
    await expectFullBleed(page, "#field", [23, 35, 33]);
    await expectQueueStats(page);
    const rects = await page.evaluate(() => {
      const rect = (selector) => {
        const r = document.querySelector(selector).getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        };
      };
      return {
        hero: rect(".hero-panel"),
        actionPanel: rect(".action-panel"),
        arena: rect("#arena-stage"),
        field: rect("#field"),
        queue: rect("#queue"),
        actions: rect("#actions"),
      };
    });
    const overlaps = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 1;
    await expect(
      page.locator("#topbar, #turn-message, .top-tools"),
    ).toHaveCount(0);
    expect(overlaps(rects.hero, rects.actionPanel)).toBe(false);
    expect(overlaps(rects.queue, rects.hero)).toBe(false);
    expect(rects.hero.x).toBe(0);
    expect(rects.hero.bottom).toBe(viewport.height);
    expect(rects.actionPanel.right).toBe(viewport.width);
    expect(rects.actionPanel.bottom).toBe(viewport.height);
    expect(rects.hero.width).toBeLessThanOrEqual(171);
    expect(rects.hero.height).toBeLessThan(104);
    expect(rects.hero.right).toBeLessThan(viewport.width / 2);
    expect(rects.actionPanel.x).toBeGreaterThan(viewport.width / 2);
    expect(rects.queue.width).toBeLessThan(56);
    expect(rects.field.height).toBeGreaterThanOrEqual(
      viewport.height * viewport.minimumField,
    );
    expect(rects.field.width).toBeGreaterThanOrEqual(viewport.width - 2);
    for (const rect of Object.values(rects)) {
      expect(rect.x).toBeGreaterThanOrEqual(-1);
      expect(rect.y).toBeGreaterThanOrEqual(-1);
      expect(rect.right).toBeLessThanOrEqual(viewport.width + 1);
      expect(rect.bottom).toBeLessThanOrEqual(viewport.height + 1);
    }
    await page.screenshot({
      path: testInfo.outputPath(`initial-field-${viewport.width}.png`),
    });
    // Every fighter keeps visible numeric armor and health, even in a crowd.
    const visual = await page.evaluate(async () => {
      const api = window.nightTest;
      [
        [6, 1],
        [6, 2],
        [7, 1],
        [7, 2],
        [8, 1],
      ].forEach(([x, y], i) => Object.assign(api.battle.units[i], { x, y }));
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return {
        state: api.board.debugVisualState(),
        units: api.battle.units.filter((u) => u.hp > 0),
      };
    });
    const badges = visual.state.statBadges.map((b) => ({ ...b, ...b.rect }));
    const visibleFigures = visual.state.figureBounds.filter(
      (r) =>
        r.x < rects.field.width &&
        r.y < rects.field.height &&
        r.x + r.width > 0 &&
        r.y + r.height > 0,
    );
    if (viewport.width > viewport.height)
      expect(badges).toHaveLength(visual.units.length);
    expect(new Set(badges.map((b) => b.id)).size).toBe(badges.length);
    for (const figure of visibleFigures)
      expect(badges.find((b) => b.id === figure.id)).toBeDefined();
    for (const badge of badges) {
      expect(visibleFigures.some((figure) => figure.id === badge.id)).toBe(
        true,
      );
      const unit = visual.units.find((u) => u.id === badge.id);
      expect(badge.armor).toBe(unit.armor);
      expect(badge.hp).toBe(unit.hp);
      expect(badge.width).toBeGreaterThan(0);
      expect(badge.height).toBeGreaterThan(0);
      expect(badge.x).toBeGreaterThanOrEqual(-1);
      expect(badge.y).toBeGreaterThanOrEqual(-1);
      expect(badge.x + badge.width).toBeLessThanOrEqual(rects.field.width + 1);
      expect(badge.y + badge.height).toBeLessThanOrEqual(
        rects.field.height + 1,
      );
      const normalized = (r) => ({
        ...r,
        right: r.x + r.width,
        bottom: r.y + r.height,
      });
      for (const panel of [rects.hero, rects.actionPanel, rects.queue])
        expect(overlaps(normalized(badge), panel)).toBe(false);
      for (const figure of [
        ...visual.state.figureBounds,
        ...visual.state.headBounds,
      ])
        expect(overlaps(normalized(badge), normalized(figure))).toBe(false);
      for (const other of badges.filter((other) => other.id !== badge.id))
        expect(overlaps(normalized(badge), normalized(other))).toBe(false);
    }
    for (const facing of visual.state.facings)
      expect(facing.facing).toBe(facing.id <= 1 ? 1 : -1);
    await page.screenshot({
      path: testInfo.outputPath(`clear-field-${viewport.width}.png`),
    });
    // Facing changes with positions, including the cap sprite originally drawn facing left.
    const crossed = await page.evaluate(async () => {
      const api = window.nightTest;
      Object.assign(api.battle.units[0], { x: 8, y: 1 });
      Object.assign(api.battle.units[2], { x: 6, y: 1 });
      Object.assign(api.battle.units[4], { x: 8, y: 4 });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return api.board.debugVisualState().facings;
    });
    expect(crossed.find((u) => u.id === 0).facing).toBe(-1);
    expect(crossed.find((u) => u.id === 2).facing).toBe(1);
  });
}

test("holding a fighter highlights their badge and cannot select or attack", async ({
  page,
}) => {
  await loaded(page);
  await storyToBattle(page);
  const position = await page.evaluate(() => {
    const test = window.nightTest;
    const field = document.querySelector("#field").getBoundingClientRect();
    const head = test.board
      .debugVisualState()
      .headBounds.find((b) => b.id === 3);
    for (let dy = 0; dy < head.height; dy += 2)
      for (let dx = 0; dx < head.width; dx += 2) {
        const x = field.left + head.x + dx;
        const y = field.top + head.y + dy;
        if (test.board.pick(x, y) === 3) return { x, y };
      }
    return null;
  });
  expect(position).not.toBeNull();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [position],
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.nightTest.board
          .debugVisualState()
          .statBadges.filter((b) => b.highlighted)
          .map((b) => b.id),
      ),
    )
    .toEqual([3]);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect
    .poll(() => page.evaluate(() => window.nightTest.state.heldId))
    .toBeNull();
  expect(await page.evaluate(() => window.nightTest.state.targetId)).toBeNull();
  await expect(page.locator("#ap")).toHaveText("ОД 7/7");
});

test("attack details appear only for a chosen attack and show real prices", async ({
  page,
}) => {
  await loaded(page);
  await storyToBattle(page);
  await expect(page.locator(".context")).toBeHidden();
  await expect(page.locator(".action.chosen")).toHaveCount(0);
  await page.locator('[data-action="normal"]').tap();
  await expect(page.locator("#action-help")).toHaveText("4 урона · 3 ОД");
  await expect(page.locator("#notice")).toHaveText("До 5 клеток");
  await page.locator('[data-action="normal"]').tap();
  await expect(page.locator(".context")).toBeHidden();
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator(".context")).toBeHidden();
  await page.locator('[data-action="heavy"]').tap();
  await expect(page.locator("#action-help")).toHaveText("7 урона · 5 ОД");
  await expect(page.locator("#notice")).toHaveText(
    "До 5 клеток · Пробитие 2 HP · перелив урона",
  );
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator(".context")).toBeHidden();
});

test("rounded screen keeps HUD content inside safe area while both frames stay at the corners", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await loaded(page);
  await storyToBattle(page);
  await page.locator('[data-action="normal"]').tap();
  const corners = await page.evaluate(() => {
    const scene = document.querySelector("#battle-scene");
    scene.style.setProperty("--device-safe-left", "47px");
    scene.style.setProperty("--device-safe-right", "47px");
    scene.style.setProperty("--device-safe-bottom", "21px");
    const box = (sel) => {
      const { left, right, bottom } = document
        .querySelector(sel)
        .getBoundingClientRect();
      return { left, right, bottom };
    };
    return {
      hero: box(".hero-panel"),
      controls: box(".action-panel"),
      portrait: box("#face"),
      hint: box("#notice"),
      actions: box("#actions"),
    };
  });
  expect(corners.hero).toMatchObject({ left: 0, bottom: 390 });
  expect(corners.controls).toMatchObject({ right: 844, bottom: 390 });
  expect(corners.portrait.left).toBeGreaterThanOrEqual(47);
  expect(corners.hint.left).toBeGreaterThanOrEqual(47);
  expect(corners.hint.bottom).toBeLessThanOrEqual(369);
  expect(corners.actions.right).toBeLessThanOrEqual(797);
  expect(corners.actions.bottom).toBeLessThanOrEqual(369);
});

test("fresh turn allows John's aimed shot and shows the brawler's own prices without loading the removed clips", async ({
  page,
}) => {
  await loaded(page);
  await storyToBattle(page);
  await page.evaluate(() => {
    const u = window.nightTest.battle.units;
    Object.assign(u[0], { x: 6, y: 1 });
    Object.assign(u[2], { x: 7, y: 1, armor: 0 });
  });
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator('[data-action="heavy"] small')).toHaveText(
    "5 ОД · пробитие",
  );
  await page.locator('[data-action="heavy"]').tap();
  await tapCell(page, 7, 1);
  await page.locator("#confirm").tap();
  await idle(page, 0);
  expect(
    await page.evaluate(() =>
      window.nightTest.battle.units.map((u) => [u.hp, u.ap]).slice(0, 3),
    ),
  ).toEqual([
    [10, 2],
    [18, 8],
    [0, 10],
  ]);
  await page.locator('[data-action="abilities"]').tap();
  await page.locator('[data-action="wait"]').tap();
  await idle(page, 1);
  await expect(page.locator("#ap")).toHaveText("ОД 8/8");
  await expect(page.locator('[data-action="normal"] small')).toHaveText("5 ОД");
  await page.locator('[data-action="abilities"]').tap();
  await expect(page.locator('[data-action="heavy"] small')).toHaveText(
    "6 ОД · пробитие",
  );
  expect(
    await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some(({ name }) => /john-(normal|aimed|hit)\.webp/.test(name)),
    ),
  ).toBe(false);
});

test.describe("full-motion combat impact and death", () => {
  test.use({ reducedMotion: "no-preference" });
  async function beginTrace(page) {
    await page.evaluate(() => {
      window.__impactTrace = [];
      window.__impactRecording = true;
      function capture() {
        if (!window.__impactRecording) return;
        const api = window.nightTest,
          s = api.state,
          v = api.board.debugVisualState();
        window.__impactTrace.push({
          time: performance.now(),
          busy: s.busy,
          status: api.battle.status,
          progress: s.anim?.progress,
          dying: s.dying.map((d) => ({
            id: d.unit.id,
            age: d.age,
            duration: d.duration,
          })),
          poses: v.poses,
          badges: v.statBadges,
          effects: v.effects,
          resultVisible: !document.querySelector("#result").hidden,
        });
        requestAnimationFrame(capture);
      }
      requestAnimationFrame(capture);
    });
  }
  async function finishTrace(page) {
    return page.evaluate(() => {
      window.__impactRecording = false;
      const trace = window.__impactTrace;
      delete window.__impactTrace;
      delete window.__impactRecording;
      return trace;
    });
  }
  test("four attack effects keep numeric indicators fixed through contact and make heavy impacts stronger", async ({
    page,
  }, testInfo) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loaded(page);
    const amplitudes = {};
    for (const [actor, heavy] of [
      [0, false],
      [0, true],
      [1, false],
      [1, true],
    ]) {
      await page.evaluate(
        ({ actor }) => {
          const api = window.nightTest;
          api.startBattle();
          const b = api.battle;
          b.turn = actor === 0 ? 0 : 2;
          [
            [2, 1],
            [6, 2],
            [7, 1],
            [8, 4],
            [8, 5],
          ].forEach(([x, y], i) => Object.assign(b.units[i], { x, y }));
          Object.assign(b.units[actor], { x: 6, y: 1 });
          if (actor === 0) Object.assign(b.units[1], { x: 2, y: 2 });
          Object.assign(b.units[2], { hp: 30, maxHp: 30, armor: 5 });
        },
        { actor },
      );
      if (heavy) {
        await page.locator('[data-action="abilities"]').tap();
        await page.locator('[data-action="heavy"]').tap();
      } else await page.locator('[data-action="normal"]').tap();
      await tapCell(page, 7, 1);
      const preview = await page.evaluate(
        ({ heavy }) =>
          window.nightTest.Engine.attackPreview(
            window.nightTest.battle,
            2,
            heavy,
          ),
        { heavy },
      );
      await expect(page.locator("#target-text")).toContainText(
        `−${preview.armorDamage} брони`,
      );
      if (preview.healthDamage)
        await expect(page.locator("#target-text")).toContainText(
          `−${preview.healthDamage} здоровья`,
        );
      await beginTrace(page);
      await page.locator("#confirm").tap();
      await idle(page, actor);
      const trace = await finishTrace(page),
        contact = trace.filter((f) => f.progress > 0.1 && f.progress < 0.95);
      expect(contact.length).toBeGreaterThan(5);
      const first = contact[0].badges;
      for (const frame of contact)
        for (const badge of first) {
          const actual = frame.badges.find((b) => b.id === badge.id);
          expect(actual).toBeDefined();
          for (const key of ["x", "y", "width", "height"])
            expect(actual.rect[key]).toBeCloseTo(badge.rect[key], 4);
          expect(actual.anchor.x).toBeCloseTo(badge.anchor.x, 4);
          expect(actual.anchor.y).toBeCloseTo(badge.anchor.y, 4);
        }
      expect(contact.some((f) => f.progress < 0.42)).toBe(true);
      expect(contact.some((f) => f.progress > 0.42)).toBe(true);
      const effect = trace
        .flatMap((f) => f.effects)
        .find((e) => e.sourceId === actor && e.targetId === 2);
      expect(effect).toMatchObject({
        type: actor === 0 ? "shot" : "melee",
        heavy,
        armor: true,
        health: heavy,
      });
      const poses = trace.flatMap((f) => f.poses).filter((p) => p.id === actor);
      amplitudes[`${actor}-${heavy}`] = Math.max(
        ...poses.map((p) => Math.abs(p.visualX - p.logicalX)),
      );
      expect(amplitudes[`${actor}-${heavy}`]).toBeGreaterThan(2);
      const final = await page.evaluate(() => ({
        target: window.nightTest.battle.units[2],
        actor: window.nightTest.Engine.active(window.nightTest.battle),
      }));
      expect(final.target.armor).toBe(5 - preview.armorDamage);
      expect(final.target.hp).toBe(30 - preview.healthDamage);
      expect(final.actor.hp).toBe(actor === 0 ? 10 : 18);
      expect(final.actor.ap).toBe(final.actor.maxAp - preview.cost);
      await page.screenshot({
        path: testInfo.outputPath(`impact-${actor}-${heavy}.png`),
      });
    }
    expect(amplitudes["0-true"]).toBeGreaterThan(amplitudes["0-false"] * 1.2);
    expect(amplitudes["1-true"]).toBeGreaterThan(amplitudes["1-false"] * 1.2);
    expect(errors).toEqual([]);
  });
  test("a fatal hit visibly fades its victim for 650ms before results and cannot interact", async ({
    page,
  }, testInfo) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await loaded(page);
    await page.evaluate(() => {
      const api = window.nightTest;
      api.startBattle();
      const u = api.battle.units;
      Object.assign(u[0], { x: 6, y: 1 });
      Object.assign(u[1], { x: 2, y: 1 });
      Object.assign(u[2], { x: 7, y: 1, armor: 0, hp: 4 });
      u[3].hp = 0;
      u[4].hp = 0;
    });
    await page.locator('[data-action="normal"]').tap();
    await tapCell(page, 7, 1);
    const deathPoint = await page.evaluate(() => {
      const b = window.nightTest.board
          .debugVisualState()
          .figureBounds.find((b) => b.id === 2),
        r = document.querySelector("#field").getBoundingClientRect();
      return [r.left + b.x + b.width / 2, r.top + b.y + b.height / 2];
    });
    await beginTrace(page);
    await page.locator("#confirm").tap();
    await page.waitForFunction(() => window.nightTest.state.dying.length > 0);
    await expect(page.locator("#result")).toBeHidden();
    const dead = await page.evaluate(() => {
      const api = window.nightTest,
        v = api.board.debugVisualState(),
        body = v.figureBounds.find((p) => p.id === 2),
        stage = document.querySelector("#field").getBoundingClientRect();
      return {
        duration: api.state.dying[0].duration,
        point: body
          ? [
              stage.left + body.x + body.width / 2,
              stage.top + body.y + body.height / 2,
            ]
          : null,
        snapshot: JSON.stringify(api.battle),
      };
    });
    expect(dead.duration).toBe(650);
    if (dead.point || deathPoint) {
      await page.mouse.click(...(dead.point || deathPoint));
      expect(
        await page.evaluate(() => JSON.stringify(window.nightTest.battle)),
      ).toBe(dead.snapshot);
    }
    await expect(page.locator("#result-title")).toHaveText("Причал наш");
    const trace = await finishTrace(page),
      dyingFrames = trace.filter((f) =>
        f.poses.some((p) => p.id === 2 && p.dying),
      );
    expect(dyingFrames.length).toBeGreaterThan(3);
    for (const frame of dyingFrames) {
      expect(frame.resultVisible).toBe(false);
      expect(frame.busy).toBe(true);
      expect(frame.poses.find((p) => p.id === 2).interactive).toBe(false);
    }
    const alphas = dyingFrames.map(
      (f) => f.poses.find((p) => p.id === 2).alpha,
    );
    expect(Math.max(...alphas)).toBeGreaterThan(0.8);
    expect(Math.min(...alphas)).toBeLessThan(0.25);
    expect(
      Math.max(...dyingFrames.flatMap((f) => f.dying.map((d) => d.age))),
    ).toBeGreaterThan(550);
    const last = await page.evaluate(() =>
      window.nightTest.board.debugVisualState(),
    );
    expect(last.poses.some((p) => p.id === 2)).toBe(false);
    await page.screenshot({
      path: testInfo.outputPath("victory-after-death.png"),
    });
    expect(errors).toEqual([]);
  });
});
