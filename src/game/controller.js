import * as BattleRules from "./rules.js";
import { W, H, S, OX, OY, C, R, config } from "./config.js";
import { blocked, canDeploy, distance } from "./level.js";
import { findPaths, findRoute } from "./pathfinding.js";
import { lineOfSight } from "./line-of-sight.js";
import { finishTurn, nextActor, previewTurns } from "./initiative.js";
import { storyPages, storyCards } from "../content/story.js";
import { assetPaths } from "../content/assets.js";
import { createHarborRenderer } from "../render/harbor.js";
import { createCombatRenderer } from "../render/combat.js";
import { calculateCamera } from "../render/camera.js";
import { presentFrame } from "../render/surface.js";
import {
  shieldSvg,
  dropSvg,
  drawFace,
  drawActionIcons,
} from "../ui/illustrations.js";

export function startGame() {
  const $ = (s) => document.querySelector(s);
  let scene = "opening",
    page = 0,
    storyElapsed = 0,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    clock = 0,
    last = 0,
    ready = false;
  const assets = {};
  const assetsReady = Promise.all(
    Object.entries(assetPaths).map(
      ([name, path]) =>
        new Promise((resolve, reject) => {
          let im = new Image();
          im.onload = () => {
            assets[name] = im;
            resolve();
          };
          im.onerror = () => reject(new Error(path));
          im.src = "assets/" + path;
        }),
    ),
  );
  function renderStory() {
    storyElapsed = 0;
    const story = $("#story");
    story.getAnimations().forEach((a) => a.cancel());
    story.textContent = storyCards[page];
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      story.animate(
        [
          { opacity: 0, transform: "translateY(12px)", filter: "blur(3px)" },
          { opacity: 1, transform: "translateY(0)", filter: "blur(0)" },
        ],
        { duration: 1100, fill: "both", easing: "ease-out" },
      );
    $("#page").textContent = `${page + 1} / ${storyCards.length}`;
    $("#next").textContent =
      page === storyCards.length - 1 ? "Вмешаться →" : "Далее →";
    $("#dots").innerHTML = storyCards
      .map((_, i) => `<i class="${i === page ? "current" : ""}"></i>`)
      .join("");
  }
  renderStory();
  $("#next").onclick = () =>
    page < storyCards.length - 1
      ? (page++, renderStory())
      : transition("combat");
  $("#back").onclick = () => transition("opening");
  $("#help").onclick = () => $("#modal").showModal();
  $("#close").onclick = () => $("#modal").close();
  $("#motion").onclick = () => {
    paused = !paused;
    $("#motion").textContent = paused ? "Продолжить" : "Пауза";
  };
  let transitionBusy = false;
  function transition(to) {
    if (transitionBusy) return;
    transitionBusy = true;
    $("#fade").classList.add("on");
    epoch++;
    setTimeout(() => {
      scene = to;
      $("#opening").hidden = to !== "opening";
      $("#combat").hidden = to !== "combat";
      if (to === "combat") reset();
      $("#fade").classList.remove("on");
      transitionBusy = false;
    }, 670);
  }
  const har = $("#harbor"),
    harOut = har.getContext("2d"),
    harborRenderer = createHarborRenderer(assets);
  let battleZoom = 1,
    panX = 0,
    panY = 0,
    pickedTarget = null,
    cameras = { intro: null, battle: null };
  function cameraFor(kind) {
    return calculateCamera(
      kind,
      (kind === "intro" ? har : cv).getBoundingClientRect(),
      { zoom: battleZoom, panX, panY },
      innerHeight,
    );
  }
  function present(source, out, kind) {
    let c = cameraFor(kind);
    if (kind === "battle") {
      let hit = effects.find(
        (e) => e.heavy && performance.now() - e.start < 100,
      );
      if (hit) c.x += Math.sin((performance.now() - hit.start) * 0.1) * 2;
    }
    cameras[kind] = c;
    presentFrame(source, out, c, assets[kind === "intro" ? "plate" : "arena"]);
  }
  // Combat coordinates are square in both rendering and hit testing.
  const cv = $("#board"),
    boardOut = cv.getContext("2d");
  let units = [],
    selected = null,
    active = null,
    phase = "deploy",
    mode = "normal",
    abilityMenu = false,
    moved = false,
    hover = null,
    busy = false,
    epoch = 0,
    effects = [],
    movement = null,
    attackAnim = null,
    turnToken = 0;
  function occupied(x, y, except) {
    return units.find(
      (u) => u.hp > 0 && u !== except && u.x === x && u.y === y,
    );
  }
  function deployCell(x, y) {
    return canDeploy(selected, x, y);
  }
  function paths(u, limit = u.actionsLeft) {
    return findPaths(u, { blocked, units }, limit);
  }
  function route(u, x, y, limit = u.actionsLeft) {
    return findRoute(u, x, y, { blocked, units }, limit);
  }
  function reset() {
    epoch++;
    turnToken++;
    busy = false;
    effects = [];
    movement = null;
    attackAnim = null;
    units = [
      BattleRules.makeUnit("shooter", "leatherCoat", {
        id: 0,
        name: "Джон",
        x: 2,
        y: 4,
        side: 0,
      }),
      BattleRules.makeUnit("vampire", "leatherCoat", {
        id: 1,
        name: "Толстяк",
        x: 5,
        y: 3,
        side: 0,
      }),
      BattleRules.makeUnit("raider", "wornCloth", {
        id: 2,
        name: "Налётчик",
        x: 6,
        y: 3,
        side: 1,
      }),
      BattleRules.makeUnit("bruiser", "heavyVest", {
        id: 3,
        name: "Громила",
        x: 7,
        y: 1,
        side: 1,
      }),
      BattleRules.makeUnit("raider", "wornCloth", {
        id: 4,
        name: "Налётчик",
        x: 7,
        y: 4,
        side: 1,
      }),
    ];
    battleZoom = 1;
    panX = 0;
    panY = 0;
    pickedTarget = null;
    phase = "deploy";
    selected = units[0];
    active = null;
    mode = "normal";
    $("#start").hidden = false;
    $("#start").textContent = "Отряд готов · Начать бой ⟶";
    $("#phase").textContent = "Помогите господину";
    say(
      "Детектив у подхода. Господин окружён у склада. Выберите позицию или вмешайтесь.",
    );
    panel();
  }
  function say(t) {
    $("#log").textContent = t;
  }
  function queuePreview(n = 7) {
    return previewTurns(units, n);
  }
  function panel() {
    let u = selected;
    $("#unitname").textContent = u?.name || "Отряд";
    $("#unitclass").textContent = u ? u.className.toUpperCase() : "";
    $("#stats").innerHTML = u
      ? `${shieldSvg}<b>${u.armor}</b>${dropSvg}<b>${u.hp}</b><span class="speed" title="Очки действий: скорость задаёт лимит">ОД ${phase === "fight" ? u.actionsLeft : u.speed}/${u.speed}</span>`
      : "";
    $("#unitpanel").title = u
      ? `${u.clothingName}: броня ${u.maxarmor}. Урон ${u.damage}, ход ${u.move}, дальность ${u.range}.`
      : "";
    if (u) drawFace($("#unitface"), u.id, assets);
    $("#actions").hidden = phase !== "fight" || !active || active.side !== 0;
    document.querySelectorAll("[data-action]").forEach((b) => {
      const action = b.dataset.action;
      b.hidden =
        action === "heavy"
          ? !abilityMenu
          : abilityMenu && ["normal", "wait", "defense"].includes(action);
      b.disabled =
        busy ||
        !active?.actionsLeft ||
        (["normal", "heavy"].includes(action) &&
          active.actionsLeft < BattleRules.attackCost(action === "heavy")) ||
        (action === "defense" && active.actionsLeft !== active.speed);
      if (action === "abilities")
        b.querySelector("span").textContent = abilityMenu
          ? "Назад"
          : "Способности";
      if (b.dataset.action === "wait")
        b.querySelector("span").textContent = "Конец хода";
      b.classList.toggle("chosen", b.dataset.action === mode);
      if (b.dataset.action === "normal")
        b.querySelector("span").textContent =
          u?.id === 0 ? "Выстрел · 2 ОД" : "Удар · 2 ОД";
      if (b.dataset.action === "heavy")
        b.querySelector("span").textContent =
          u?.id === 0 ? "Меткий · 5 ОД" : "Мощный · 5 ОД";
    });
    $("#hint").textContent =
      phase === "deploy"
        ? "Выберите героя и позицию в его зоне"
        : phase === "fight"
          ? active.side
            ? "Ход противника"
            : `ОД ${active.actionsLeft}/${active.speed} · Шаг — 1 ОД · Урон ${active.damage}`
          : "Сражение завершено";
    $("#enemy-notice").hidden = phase !== "fight" || !active?.side;
    $("#enemy-notice").textContent = active?.side
      ? `${active.name} · ход противника`
      : "";
    let queue = phase === "deploy" ? units : queuePreview(5);
    $("#turns").innerHTML = queue
      .map(
        (u, i) =>
          `<div class="turn ${u.side ? "enemy" : ""} ${phase === "fight" && i === 0 ? "active" : ""}" title="${u.name} · ${u.speed} ОД за ход"><canvas width="160" height="192" data-id="${u.id}"></canvas><small>${u.speed}</small></div>`,
      )
      .join("");
    $("#turns")
      .querySelectorAll("canvas")
      .forEach((c) => drawFace(c, +c.dataset.id, assets));
    drawActionIcons(u, assets);
    updateTarget();
  }
  function shotStatus(a, t) {
    return lineOfSight(a, t, { blocked, units, cols: C, rows: R });
  }
  function updateTarget() {
    let visible =
      !!pickedTarget &&
      phase === "fight" &&
      active?.side === 0 &&
      active.actionsLeft > 0 &&
      !busy;
    $("#targetbar").hidden = !visible;
    $("#actions").style.visibility = "";
    if (!visible) return;
    let status =
      active.id === 0
        ? shotStatus(active, pickedTarget)
        : {
            ok: distance(active, pickedTarget) === 1,
            reason: "Нужно подойти на соседнюю клетку",
          };
    $("#target-info").textContent =
      `${pickedTarget.name} · ♥ ${pickedTarget.hp} · ◈ ${pickedTarget.armor}${status.ok ? "" : ` · ${status.reason}`}`;
    $("#confirm").disabled =
      !status.ok ||
      active.actionsLeft < BattleRules.attackCost(mode === "heavy");
    $("#confirm").textContent = active.id === 0 ? "Выстрелить" : "Ударить";
  }
  $("#confirm").onclick = () => {
    if (!pickedTarget || busy || active?.side !== 0 || active.actionsLeft <= 0)
      return;
    let t = pickedTarget,
      status =
        active.id === 0
          ? shotStatus(active, t)
          : { ok: distance(active, t) === 1 };
    if (status.ok) {
      pickedTarget = null;
      attack(active, t, mode === "heavy");
    }
  };
  $("#cancel").onclick = () => {
    pickedTarget = null;
    updateTarget();
  };
  $("#start").onclick = () => {
    if (phase === "end") {
      reset();
      return;
    }
    if (busy) return;
    phase = "fight";
    $("#start").hidden = true;
    $("#phase").textContent = "Бой на причале";
    nextTurn();
  };
  function checkEnd() {
    if (
      units.some((u) => u.side === 1 && u.hp > 0) &&
      units.some((u) => u.side === 0 && u.hp > 0)
    )
      return false;
    phase = "end";
    busy = false;
    let won = units.some((u) => !u.side && u.hp > 0);
    $("#phase").textContent = won ? "ПРИЧАЛ НАШ" : "ОТРЯД ПАЛ";
    say(
      won
        ? "Нож упал на камни. За дверью склада кто-то поспешно отодвинул засов."
        : "На мокрых камнях осталось только эхо. Попробуйте другую расстановку.",
    );
    $("#start").hidden = false;
    $("#start").textContent = "Повторить сражение ↶";
    panel();
    return true;
  }
  function nextTurn() {
    if (checkEnd()) return;
    active = nextActor(units);
    BattleRules.refillActions(active);
    turnToken++;
    selected = active;
    pickedTarget = null;
    moved = false;
    mode = "normal";
    abilityMenu = false;
    busy = !!active.side;
    panel();
    say(
      active.side
        ? `${active.name} · ${active.actionsLeft} ОД.`
        : `Ход: ${active.name}. ${active.actionsLeft} ОД, каждая клетка стоит 1 ОД.`,
    );
    if (active.side) scheduleEnemy(720);
  }
  function scheduleEnemy(delay) {
    const token = turnToken;
    const battle = epoch;
    setTimeout(() => {
      if (
        token === turnToken &&
        battle === epoch &&
        scene === "combat" &&
        phase === "fight"
      )
        enemyTurn();
    }, delay);
  }
  function endTurn() {
    if (active) finishTurn(active);
    busy = false;
    nextTurn();
  }
  function afterAction() {
    if (checkEnd()) return;
    if (active.hp <= 0 || active.actionsLeft === 0) {
      endTurn();
    } else if (active.side) {
      busy = true;
      panel();
      scheduleEnemy(270);
    } else {
      busy = false;
      panel();
    }
  }
  function moveUnit(u, x, y, then) {
    let path = route(u, x, y);
    if (!path.length || !BattleRules.spendAction(u, path.length)) return false;
    busy = true;
    let from = [u.x, u.y];
    u.x = x;
    u.y = y;
    movement = {
      u,
      path: [from, ...path],
      start: performance.now(),
      duration: path.length * 210,
      then,
      epoch,
    };
    panel();
    return true;
  }
  function attack(a, t, heavy) {
    if (
      a !== active ||
      t.hp <= 0 ||
      (busy && !a.side) ||
      !BattleRules.spendAction(a, BattleRules.attackCost(heavy))
    )
      return;
    busy = true;
    attackAnim = { a, t, heavy, start: performance.now(), hit: false, epoch };
    say(`${a.name} → ${t.name} · ${heavy ? "ТЯЖЁЛЫЙ УДАР" : "УДАР"}`);
    panel();
  }
  function resolveHit(anim) {
    let { a, t, heavy } = anim,
      result = BattleRules.strike(a, t, heavy),
      { actual, armor } = result;
    if (t.hp === 0) t.diedAt = performance.now();
    if (a.hp === 0) a.diedAt = performance.now();
    effects.push({
      x: t.x,
      y: t.y,
      text: `−${actual}`,
      shot: a.id === 0,
      from: { x: a.x, y: a.y },
      label: armor ? "БРОНЯ" : "ЗДОРОВЬЕ",
      start: performance.now(),
      heavy,
    });
    let price = heavy
      ? ` Цена: −${result.cost} ${result.costType === "armor" ? "брони" : "здоровья"}.`
      : "";
    say(
      `${a.name} ${a.id === 0 ? "выстрелил" : "ударил"}: −${actual} ${armor ? "брони" : "здоровья"}.${price}${t.hp <= 0 ? " Противник повержен." : ""}${a.hp <= 0 ? " Атака выполнена. Герой погиб." : ""}`,
    );
    panel();
  }
  function enemyTurn() {
    let a = active,
      targets = units.filter((u) => !u.side && u.hp > 0);
    let t = targets.sort((u, v) => distance(a, u) - distance(a, v))[0];
    if (!t || a.actionsLeft <= 0) return endTurn();
    if (distance(a, t) === 1 && a.actionsLeft >= 2) {
      attack(a, t, false);
      return;
    }
    if (distance(a, t) === 1) return endTurn();
    let all = paths(a, 50),
      adj = [];
    for (let tar of targets)
      for (let [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        let x = tar.x + dx,
          y = tar.y + dy,
          key = `${x},${y}`;
        if (all.has(key)) adj.push({ x, y, t: tar, d: all.get(key).d });
      }
    adj.sort((u, v) => u.d - v.d);
    if (!adj.length) {
      say(`${a.name}: проход перекрыт.`);
      endTurn();
      return;
    }
    const nearest = adj[0];
    const full = route(a, nearest.x, nearest.y, 50);
    const p = full[Math.min(full.length, a.actionsLeft) - 1];
    if (!p || !moveUnit(a, p[0], p[1], afterAction)) endTurn();
  }

  document.querySelectorAll("[data-action]").forEach(
    (b) =>
      (b.onclick = () => {
        if (busy || phase !== "fight" || active.side) return;
        if (b.dataset.action === "abilities") {
          abilityMenu = !abilityMenu;
          mode = "normal";
          panel();
        } else if (b.dataset.action === "defense") {
          if (BattleRules.defend(active)) {
            say(`${active.name}: оборона, восстановлено до 2 брони.`);
            endTurn();
          }
        } else if (b.dataset.action === "wait") {
          say(`${active.name} завершает ход.`);
          endTurn();
        } else {
          mode = b.dataset.action;
          say(
            mode === "heavy"
              ? `Урон ${active.heavyDamage}. Цена: 5 ОД и ${active.id === 0 ? 2 : 3} здоровья.`
              : `${active.id === 0 ? "Выстрел" : "Удар"}: 2 ОД, урон ${active.damage}. Выберите цель.`,
          );
          panel();
        }
      }),
  );
  function point(e) {
    let r = cv.getBoundingClientRect(),
      c = cameraFor("battle");
    return {
      x: c.x + ((e.clientX - r.left) / r.width) * c.w,
      y: c.y + ((e.clientY - r.top) / r.height) * c.h,
    };
  }
  function cell(e) {
    let p = point(e);
    return { x: Math.floor((p.x - OX) / S), y: Math.floor((p.y - OY) / S) };
  }
  let drag = null,
    suppressTap = false;
  cv.onpointerdown = (e) => {
    drag = { x: e.clientX, y: e.clientY, panX, panY };
    suppressTap = false;
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = (e) => {
    hover = cell(e);
    if (drag) {
      let dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) > 9) {
        suppressTap = true;
        let r = cv.getBoundingClientRect(),
          c = cameraFor("battle");
        panX = Math.max(-500, Math.min(500, drag.panX - (dx / r.width) * c.w));
        panY = Math.max(-250, Math.min(250, drag.panY - (dy / r.height) * c.h));
      }
    }
  };
  cv.onpointerup = () => (drag = null);
  cv.onpointercancel = () => (drag = null);
  $("#zoomin").onclick = () => {
    battleZoom = Math.min(1.8, battleZoom + 0.2);
  };
  $("#zoomout").onclick = () => {
    battleZoom = Math.max(0.8, battleZoom - 0.2);
  };
  cv.onclick = (e) => {
    if (suppressTap) {
      suppressTap = false;
      return;
    }
    let p = cell(e),
      u = occupied(p.x, p.y);
    if (phase === "deploy") {
      if (u && !u.side) {
        selected = u;
        panel();
      } else if (
        deployCell(p.x, p.y) &&
        !blocked(p.x, p.y) &&
        !occupied(p.x, p.y)
      ) {
        selected.x = p.x;
        selected.y = p.y;
        selected.drawX = p.x;
        selected.drawY = p.y;
        say(`${selected.name}: позиция выбрана.`);
      }
      return;
    }
    if (phase !== "fight" || busy || active.side) return;
    if (u?.side) {
      pickedTarget = u;
      updateTarget();
      return;
    }
    if (
      !occupied(p.x, p.y) &&
      active.actionsLeft > 0 &&
      paths(active).has(`${p.x},${p.y}`)
    ) {
      pickedTarget = null;
      moveUnit(active, p.x, p.y, () => {
        say(`${active.name} на позиции. Осталось ${active.actionsLeft} ОД.`);
        afterAction();
      });
    }
  };
  function updateAnimations(t) {
    if (movement) {
      let m = movement;
      if (m.epoch !== epoch) {
        movement = null;
        return;
      }
      let p = Math.max(0, Math.min(1, (t - m.start) / m.duration)),
        f = p * (m.path.length - 1),
        i = Math.min(m.path.length - 2, Math.floor(f)),
        k = f - i;
      let a = m.path[i],
        b = m.path[i + 1];
      m.u.drawX = a[0] + (b[0] - a[0]) * k;
      m.u.drawY = a[1] + (b[1] - a[1]) * k;
      if (p === 1) {
        m.u.drawX = m.u.x;
        m.u.drawY = m.u.y;
        movement = null;
        m.then?.();
      }
    }
    if (attackAnim) {
      let a = attackAnim;
      if (a.epoch !== epoch) {
        attackAnim = null;
        return;
      }
      let k = (t - a.start) / 1150;
      if (k >= 0.44 && !a.hit) {
        a.hit = true;
        resolveHit(a);
      }
      if (k >= 1) {
        attackAnim = null;
        afterAction();
      }
    }
  }
  const combatRenderer = createCombatRenderer({
    assets,
    canvas: cv,
    getState: () => ({
      phase,
      active,
      busy,
      moved,
      hover,
      units,
      selected,
      clock,
      paused,
      attackAnim,
      pickedTarget,
      effects,
    }),
    cameraFor,
    paths,
    route,
    shotStatus,
    deployCell,
    dom: $,
  });
  function frame(t) {
    let dt = last ? Math.min(t - last, 50) : 0;
    last = t;
    if (!paused) clock += dt;
    if (ready) {
      if (scene === "opening") {
        if (!paused && !transitionBusy) storyElapsed += dt;
        if (storyElapsed > [9000, 13000, 30000][page]) {
          storyElapsed = 0;
          if (page < storyCards.length - 1) {
            page++;
            renderStory();
          } else transition("combat");
        }
        harborRenderer.render(clock, page);
        present(harborRenderer.canvas, harOut, "intro");
      } else {
        updateAnimations(t);
        effects = combatRenderer.render(t);
        present(combatRenderer.canvas, boardOut, "battle");
      }
    }
    requestAnimationFrame(frame);
  }
  assetsReady
    .then(() => {
      ready = true;
      $("#loading").hidden = true;
      $("#motion").textContent = paused ? "Играть" : "Пауза";
      requestAnimationFrame(frame);
    })
    .catch((e) => {
      $("#loading").innerHTML =
        "Не удалось загрузить иллюстрации.<small>Обновите страницу.</small>";
      console.error(e);
    });
  // Read-only geometry and live state for regression checks.
  if (import.meta.env.DEV || import.meta.env.MODE === "test")
    window.harborTest = {
      blocked,
      paths,
      route,
      config,
      shotStatus,
      cameraFor,
      storyPages,
      storyCards,
      rules: BattleRules,
      queuePreview,
      geometry: { S, OX, OY, C, R },
      assetsReady,
      get state() {
        return {
          phase,
          units,
          active,
          scene,
          busy,
          movement,
          attackAnim,
          page,
          clock,
          paused,
        };
      },
    };
}
