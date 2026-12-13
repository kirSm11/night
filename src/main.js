import "./style.css";
import * as Engine from "./game/engine.js";
import { createBoard } from "./render/board.js";
import { CONTACT } from "./render/combat-effects.js";

const $ = (s) => document.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const paragraphs = [
  "Едва сойдя с корабля, вы замечаете на набережной хорошо одетого господина.",
  "Путь ему преграждает человек весьма подозрительного вида. Вскоре из-за угла склада появляются ещё двое.",
  "Обрывки их разговора теряются в шуме прибоя и скрипе корабельных снастей, но по резким жестам становится ясно, что беседа принимает скверный оборот. Один из незнакомцев хватает господина за воротник, другой бросается на него с кулаками. Прохожие спешат отвернуться. Вы же решаете вмешаться.",
];
let images = {},
  board,
  battle,
  scene = "story",
  page = 0,
  storyTime = 0,
  last = 0;
let busy = false,
  menu = false,
  mode = null,
  targetId = null,
  hover = null,
  heldId = null,
  anim = null,
  fx = [],
  dying = [],
  token = 0;
const roles = ["Стрелок", "Тяжеловес", "Налётчик", "Громила", "Налётчик"];
const field = $("#field");

function paintStory(canvas, index) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  const g = canvas.getContext("2d");
  g.fillStyle = "#202827";
  g.fillRect(0, 0, canvas.width, canvas.height);
  const image = images.story,
    sh = image.height / 3;
  const scale = Math.max(canvas.width / image.width, canvas.height / sh);
  const w = image.width * scale,
    h = sh * scale;
  const y = index === 0 ? 0 : (canvas.height - h) / 2;
  const focal = index === 0 ? 0.62 : 0.58;
  const x = Math.max(
    canvas.width - w,
    Math.min(0, canvas.width * 0.5 - w * focal),
  );
  g.drawImage(image, 0, sh * index, image.width, sh, x, y, w, h);
}
function showPage(next) {
  const old = page;
  page = next;
  storyTime = 0;
  paintStory($("#story-before"), old);
  paintStory($("#story-art"), page);
  $("#prose").textContent = reduced ? paragraphs[page] : "";
  $("#continue").innerHTML =
    page === 2 ? "Вмешаться <span>→</span>" : "Далее <span>→</span>";
  if (!reduced)
    $("#story-before").animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 1500,
      easing: "ease-in-out",
      fill: "forwards",
    });
}
function nextPage() {
  if (page < 2) showPage(page + 1);
  else startBattle();
}
$("#continue").onclick = nextPage;
function startBattle() {
  token++;
  scene = "battle";
  battle = Engine.createBattle();
  board.fit();
  busy = false;
  menu = false;
  mode = null;
  targetId = null;
  hover = null;
  anim = null;
  fx = [];
  dying = [];
  $("#story-scene").hidden = true;
  $("#battle-scene").hidden = false;
  $("#battle-scene").classList.add("entering");
  setTimeout(() => $("#battle-scene").classList.remove("entering"), 1500);
  $("#result").hidden = true;
  update();
  scheduleAI();
}
function startStory() {
  token++;
  scene = "story";
  busy = false;
  anim = null;
  fx = [];
  dying = [];
  $("#battle-scene").hidden = true;
  $("#story-scene").hidden = false;
  page = 0;
  showPage(0);
}
$("#replay-story").onclick = startStory;
$("#replay").onclick = startBattle;

function drawIcon(canvas, index) {
  const g = canvas.getContext("2d"),
    im = images.icons;
  // Five tiles occupy the central horizontal band of the newly drawn atlas.
  const sw = im.width / 5,
    sy = im.height * 0.16,
    sh = im.height * 0.64;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.drawImage(im, index * sw, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}
function actionButton(action, label, icon, cost, disabled = false) {
  const button = document.createElement("button");
  button.className = "action";
  button.dataset.action = action;
  button.disabled = disabled;
  if (mode === action) button.classList.add("chosen");
  button.innerHTML = `<canvas width="140" height="140" aria-hidden="true"></canvas><span>${label}</span><small>${cost}</small>`;
  drawIcon(button.querySelector("canvas"), icon);
  button.onclick = () => chooseAction(action);
  return button;
}
function update(notice = "") {
  if (!battle) return;
  const u =
      Engine.active(battle) ||
      battle.units.find((v) => !v.side && v.hp > 0) ||
      battle.units[0],
    player = u.side === 0;
  $("#name").textContent = u.name;
  $("#role").textContent = roles[u.sprite];
  $("#armor").textContent = `◆ ${u.armor}/${u.maxArmor}`;
  $("#health").textContent = `♥ ${u.hp}/${u.maxHp}`;
  $("#ap").textContent = `ОД ${u.ap}/${u.maxAp}`;
  board.portrait($("#face"), u.sprite);
  const selectedAttack = player && (mode === "normal" || mode === "heavy");
  const heavyPreview = mode === "heavy";
  const normalCost = Engine.attackCost(u);
  const heavyCost = Engine.attackCost(u, true);
  $(".context").hidden = !selectedAttack || battle.status !== "playing";
  $("#action-help").textContent = selectedAttack
    ? `${heavyPreview ? u.heavyDamage : u.damage} урона · ${heavyPreview ? heavyCost : normalCost} ОД`
    : "";
  $("#notice").textContent =
    notice ||
    (selectedAttack
      ? [
          u.range === 1 ? "Соседняя клетка" : `До ${u.range} клеток`,
          heavyPreview
            ? `Пробитие ${u.sprite === 0 ? 2 : 3} HP · перелив урона`
            : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "");
  const actions = $("#actions");
  actions.replaceChildren();
  const locked = busy || !player || battle.status !== "playing";
  if (menu) {
    actions.append(
      actionButton(
        "heavy",
        u.sprite === 0 ? "Прицельный выстрел" : "Мощный удар",
        u.sprite === 0 ? 1 : 2,
        heavyCost === null ? "" : `${heavyCost} ОД`,
        locked || u.ap < heavyCost,
      ),
      actionButton("abilities", "Назад", 4, "", locked),
    );
  } else {
    actions.append(
      actionButton(
        "normal",
        u.sprite === 0 ? "Выстрел" : "Удар",
        u.sprite === 0 ? 1 : 0,
        `${normalCost} ОД`,
        locked || u.ap < normalCost,
      ),
      actionButton(
        "abilities",
        "Способности",
        2,
        heavyCost === null ? "" : `${heavyCost} ОД`,
        locked || u.ap < heavyCost,
      ),
      actionButton(
        "defense",
        "Оборона",
        3,
        "+2 брони",
        locked || u.ap !== u.maxAp,
      ),
      actionButton("wait", "Пропустить", 4, "Конец хода", locked),
    );
  }
  $("#queue").replaceChildren();
  const order = [0, 2, 1, 3, 4];
  const living = battle.units
    .filter((v) => v.hp > 0)
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const current = living.findIndex((v) => v.id === u.id);
  const ordered = [...living.slice(current), ...living.slice(0, current)];
  for (const v of ordered) {
    const card = document.createElement("div");
    card.className = `turn-card ${v.side ? "enemy" : ""} ${v.id === u.id ? "active" : ""}`;
    card.title = `${v.name}: ${v.maxAp} ОД, броня ${v.armor}, здоровье ${v.hp}`;
    card.innerHTML =
      '<canvas width="120" height="140"></canvas><div class="turn-values"><span class="turn-armor"></span><span class="turn-health"></span></div>';
    card.dataset.unitId = v.id;
    card.setAttribute(
      "aria-label",
      `${v.name}: броня ${v.armor}, здоровье ${v.hp}`,
    );
    card.querySelector(".turn-armor").textContent = `◆ ${v.armor}`;
    card.querySelector(".turn-health").textContent = `♥ ${v.hp}`;
    board.portrait(card.querySelector("canvas"), v.sprite);
    $("#queue").append(card);
  }
  updateTarget();
  if (battle.status !== "playing" && !busy) {
    $("#result").hidden = false;
    $("#result-title").textContent =
      battle.status === "won" ? "Причал наш" : "Отряд пал";
    $("#result-prose").textContent =
      battle.status === "won"
        ? "Нападавшие больше не преграждают путь. Господин поправляет воротник и с благодарностью смотрит на вас."
        : "На камнях причала стихли шаги. Попробуйте удержаться вместе и использовать груз как укрытие.";
  }
}
function updateTarget() {
  const u = Engine.active(battle),
    t = battle.units.find((v) => v.id === targetId);
  const visible =
    t && t.hp > 0 && u && !u.side && !busy && battle.status === "playing";
  $("#target").hidden = !visible;
  if (!visible) return;
  if (!t.side) {
    $("#target-text").textContent =
      `${t.name} · ◆ ${t.armor}/${t.maxArmor} · ♥ ${t.hp}/${t.maxHp}`;
    $("#confirm").hidden = true;
    return;
  }
  $("#confirm").hidden = false;
  const status = Engine.canAttack(battle, t.id, mode === "heavy");
  const preview = status.ok
    ? Engine.attackPreview(battle, t.id, mode === "heavy")
    : null;
  const losses = preview
    ? [
        preview.armorDamage ? `−${preview.armorDamage} брони` : "",
        preview.healthDamage ? `−${preview.healthDamage} здоровья` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : status.reason;
  $("#target-text").textContent =
    `${t.name} · ◆ ${t.armor} · ♥ ${t.hp} · ${losses}`;
  $("#confirm").disabled = !status.ok;
  $("#confirm").textContent =
    mode === "heavy"
      ? u.sprite === 0
        ? "Прицельный выстрел"
        : "Мощный удар"
      : u.sprite === 0
        ? "Выстрелить"
        : "Ударить";
}
function chooseAction(action) {
  const u = Engine.active(battle);
  if (busy || !u || u.side || battle.status !== "playing") return;
  if (action === "abilities") {
    menu = !menu;
    mode = null;
    targetId = null;
    update();
    return;
  }
  if (action === "wait") {
    finishTurn();
    return;
  }
  if (action === "defense") {
    const result = Engine.defend(battle);
    if (result.ok) {
      targetId = null;
      menu = false;
      mode = null;
      fx.push({
        x: u.x,
        y: u.y,
        text: `+${result.restored} ◆`,
        age: 0,
        armor: true,
        type: "defend",
      });
      update();
      scheduleAI();
    }
    return;
  }
  mode = mode === action ? null : action;
  if (!mode) targetId = null;
  update();
}
$("#cancel").onclick = () => {
  targetId = null;
  mode = null;
  update();
};
$("#confirm").onclick = () => doAttack(targetId, mode === "heavy");
function doAttack(id, heavy = false) {
  const u = Engine.active(battle),
    t = battle.units.find((v) => v.id === id);
  if (!t || busy || battle.status !== "playing") return;
  const status = Engine.canAttack(battle, id, heavy);
  if (!status.ok) {
    update(status.reason);
    return;
  }
  busy = true;
  targetId = null;
  const localToken = token;
  const duration = reduced ? 30 : heavy ? 1050 : 850;
  const contact = CONTACT;
  anim = {
    attacker: u.id,
    target: t.id,
    progress: 0,
    heavy,
    start: performance.now(),
    duration,
  };
  update();
  setTimeout(
    () => {
      if (localToken !== token) return;
      const before = { ...t };
      const result = Engine.attack(battle, id, heavy);
      if (!result.ok) return;
      const text = [
        result.armorDamage ? `−${result.armorDamage} ◆` : "",
        result.healthDamage ? `−${result.healthDamage} ♥` : "",
      ]
        .filter(Boolean)
        .join(" · ");
      fx.push({
        x: t.x,
        y: t.y,
        text,
        age: 0,
        type: u.sprite === 0 ? "shot" : "melee",
        heavy,
        armor: result.armorDamage > 0 && result.healthDamage === 0,
        armorDamage: result.armorDamage,
        healthDamage: result.healthDamage,
        from: { x: u.x, y: u.y },
        sourceId: u.id,
        targetId: t.id,
      });
      if (t.hp === 0)
        dying.push({
          unit: { ...before, hp: 0 },
          age: 0,
          duration: reduced ? 30 : 650,
          sourceDirection: Math.sign(t.x - u.x) || 1,
        });
      update();
    },
    Math.round(duration * contact),
  );
  function completeAttack() {
    if (localToken !== token) return;
    const remaining = Math.max(0, ...dying.map((d) => d.duration - d.age));
    if (remaining > 0) {
      setTimeout(completeAttack, remaining + 20);
      return;
    }
    anim = null;
    busy = false;
    if (u.hp <= 0 && battle.status === "playing") finishTurn();
    else afterAction();
  }
  setTimeout(completeAttack, duration + 40);
}

function doMove(x, y) {
  const u = Engine.active(battle),
    from = [u.x, u.y],
    result = Engine.move(battle, x, y);
  if (!result.ok) {
    if (!u.side) update(result.reason);
    return false;
  }
  const route = result.path || [],
    localToken = token;
  busy = true;
  targetId = null;
  anim = {
    id: u.id,
    from,
    to: [x, y],
    path: [from, ...route],
    progress: 0,
    start: performance.now(),
    duration: reduced ? 20 : Math.max(180, route.length * 150),
  };
  const duration = anim.duration;
  update();
  setTimeout(() => {
    if (localToken !== token) return;
    anim = null;
    busy = false;
    afterAction();
  }, duration + 30);
  return true;
}
function afterAction() {
  if (battle.status !== "playing") {
    update();
    return;
  }
  if (Engine.active(battle).ap === 0 || Engine.active(battle).hp <= 0)
    finishTurn();
  else {
    update();
    scheduleAI();
  }
}
function finishTurn() {
  Engine.endTurn(battle);
  menu = false;
  mode = null;
  targetId = null;
  hover = null;
  update();
  scheduleAI();
}
function scheduleAI() {
  if (
    scene !== "battle" ||
    battle.status !== "playing" ||
    !Engine.active(battle).side
  )
    return;
  const localToken = token;
  setTimeout(
    () => {
      if (localToken === token && !busy && scene === "battle") aiStep();
    },
    reduced ? 30 : 580,
  );
}
function aiStep() {
  const u = Engine.active(battle);
  if (!u || !u.side || battle.status !== "playing") return;
  const enemies = battle.units.filter((v) => !v.side && v.hp > 0);
  const attackable = enemies
    .filter((v) => Engine.canAttack(battle, v.id).ok)
    .sort((a, b) => a.hp - b.hp);
  if (attackable.length) {
    doAttack(attackable[0].id);
    return;
  }
  if (!Engine.remainingMovement(u)) {
    finishTurn();
    return;
  }
  const paths = Engine.paths(battle, u);
  let best = null,
    score = Infinity;
  for (const [key, path] of paths) {
    if (!path.length) continue;
    const [x, y] = key.split(",").map(Number);
    const dist = Math.min(
      ...enemies.map((v) => Math.abs(v.x - x) + Math.abs(v.y - y)),
    );
    const candidate = dist * 100 + path.length;
    if (candidate < score) {
      score = candidate;
      best = [x, y];
    }
  }
  const now = Math.min(
    ...enemies.map((v) => Math.abs(v.x - u.x) + Math.abs(v.y - u.y)),
  );
  if (!best || Math.floor(score / 100) >= now) {
    finishTurn();
    return;
  }
  if (!doMove(...best)) finishTurn();
}
let drag = null,
  dragged = false,
  heldClick = false,
  holdTimer = 0;
function clearHold() {
  clearTimeout(holdTimer);
  heldId = null;
}
field.onpointerdown = (e) => {
  if (scene !== "battle" || drag || e.button !== 0) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  dragged = heldClick = false;
  const unitId = board.pick(e.clientX, e.clientY);
  if (unitId !== null) {
    holdTimer = setTimeout(() => {
      if (drag?.id === e.pointerId && !dragged && scene === "battle") {
        heldId = unitId;
        heldClick = true;
      }
    }, 330);
  }
  field.setPointerCapture(e.pointerId);
};
field.onpointermove = (e) => {
  if (scene !== "battle" || (drag && drag.id !== e.pointerId)) return;
  hover = board.cell(e.clientX, e.clientY);
  if (drag) {
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (dragged || Math.hypot(dx, dy) > 7) {
      if (heldClick) return;
      clearHold();
      dragged = true;
      board.pan(dx, dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  }
};
function releasePointer(e) {
  if (drag?.id !== e.pointerId) return;
  drag = null;
  clearHold();
}
field.onpointerup = releasePointer;
field.onlostpointercapture = releasePointer;
field.onpointercancel = (e) => {
  if (drag?.id !== e.pointerId) return;
  releasePointer(e);
  dragged = true;
};
field.oncontextmenu = (e) => e.preventDefault();
field.onpointerleave = () => (hover = null);
field.onclick = (e) => {
  if (dragged || heldClick) {
    dragged = heldClick = false;
    return;
  }
  if (
    scene !== "battle" ||
    busy ||
    battle.status !== "playing" ||
    Engine.active(battle)?.side !== 0
  )
    return;
  const pickedId = board.pick(e.clientX, e.clientY);
  const p = board.cell(e.clientX, e.clientY);
  const u =
    pickedId !== null
      ? battle.units.find((v) => v.id === pickedId)
      : p
        ? battle.units.find((v) => v.hp > 0 && v.x === p.x && v.y === p.y)
        : null;
  if (u) {
    targetId = u.id;
    if (u.side && !mode) mode = "normal";
    update();
    return;
  }
  if (p) doMove(p.x, p.y);
};
function frame(now) {
  const dt = last ? Math.min(now - last, 80) : 0;
  last = now;
  if (scene === "story") {
    storyTime += dt;
    const full = paragraphs[page];
    const text = reduced ? full : full.slice(0, Math.floor(storyTime / 25));
    if ($("#prose").textContent !== text) $("#prose").textContent = text;
    if (storyTime > full.length * 25 + 6500) nextPage();
  } else if (battle) {
    if (anim) anim.progress = Math.min(1, (now - anim.start) / anim.duration);
    fx.forEach((v) => (v.age += dt));
    dying.forEach((v) => (v.age += dt));
    dying = dying.filter((v) => v.age < v.duration);
    fx = fx.filter((v) => v.age < 1200);
    const u = Engine.active(battle);
    const reachable =
      !busy && u && !u.side && battle.status === "playing"
        ? Engine.paths(battle, u)
        : new Map();
    const route = hover ? reachable.get(`${hover.x},${hover.y}`) : null;
    board.render(battle, {
      selected: u,
      targetId,
      heldId,
      hover,
      targets: reachable,
      path: route || [],
      anim,
      fx,
      dying,
      mode,
    });
  }
  requestAnimationFrame(frame);
}
Promise.all(
  ["arena", "story", "figures", "icons"].map(
    (name) =>
      new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          images[name] = image;
          resolve();
        };
        image.onerror = () => reject(new Error(name));
        image.src = `${import.meta.env.BASE_URL}assets/${name}.png`;
      }),
  ),
)
  .then(() => {
    board = createBoard(field, images);
    paintStory($("#story-art"), 0);
    $("#loading").hidden = true;
    requestAnimationFrame(frame);
    addEventListener("resize", () => {
      if (scene === "story") paintStory($("#story-art"), page);
    });
    if (import.meta.env.DEV || import.meta.env.MODE === "test")
      window.nightTest = {
        Engine,
        startBattle,
        startStory,
        board,
        get battle() {
          return battle;
        },
        get state() {
          return {
            scene,
            page,
            busy,
            mode,
            menu,
            targetId,
            heldId,
            anim,
            fx,
            dying,
          };
        },
      };
  })
  .catch((error) => {
    $("#loading").textContent =
      "Не удалось загрузить новые иллюстрации. Обновите страницу.";
    console.error(error);
  });
