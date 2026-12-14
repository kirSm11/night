import "./style.css";
import * as Engine from "./game/engine.js";
import { createBoard } from "./render/board.js";
import { ANIMATION_TIMING } from "./render/animation.js";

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
  attackMenu = false,
  mode = null,
  targetId = null,
  hover = null,
  heldId = null,
  anim = null,
  pendingContact = null,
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
  attackMenu = false;
  mode = null;
  targetId = null;
  hover = null;
  anim = null;
  pendingContact = null;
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
  pendingContact = null;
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
  $("#health").title =
    "Сила — одновременно здоровье и основа урона по силе врага";
  $("#break").textContent = u.breakDamage;
  $("#will").hidden = !u.maxWill;
  $("#will-value").textContent = `Воля ${u.will}/${u.maxWill}`;
  $("#will-pips").replaceChildren();
  for (let i = 0; i < u.maxWill; i++) {
    const pip = document.createElement("span");
    pip.className = `will-pip ${i < u.will ? "filled" : ""}`;
    $("#will-pips").append(pip);
  }
  const selectedAttack =
    player && ["strength", "armor", "ability"].includes(mode);
  const ability = mode === "ability";
  const cost = Engine.attackCost(u, mode || "strength");
  const ready = u.maxWill > 0 && u.will >= u.abilityCost;
  $(".context").hidden =
    !(selectedAttack || menu || attackMenu) || battle.status !== "playing";
  $("#action-help").textContent = selectedAttack
    ? mode === "armor"
      ? `Разрушение ${u.breakDamage} · ${cost} ОД`
      : ability
        ? `${u.abilityName} · ${cost} ОД + ${u.abilityCost} воли`
        : `Сила ${u.hp} − броня цели · ${cost} ОД`
    : menu
      ? `Приём: сила ${u.hp} + ${u.abilityBonus} − броня цели`
      : "Выберите: по силе или по броне";
  $("#notice").textContent =
    notice ||
    (menu && !selectedAttack
      ? ready
        ? "Заряд полон — приём готов"
        : `Обычное попадание: +1 воля. Ещё ${Math.max(0, u.abilityCost - u.will)}.`
      : ability
        ? `Сила ${u.hp} + ${u.abilityBonus} − броня цели`
        : selectedAttack
          ? "+1 воля за результативную атаку"
          : "");
  const actions = $("#actions");
  actions.replaceChildren();
  const locked = busy || !player || battle.status !== "playing";
  if (menu) {
    actions.append(
      actionButton(
        "ability",
        u.sprite === 0 ? "Прицельный" : "Мощный удар",
        u.sprite === 0 ? 1 : 2,
        `${u.abilityCost} воли · ${u.attackAp} ОД`,
        locked || !ready || u.ap < u.attackAp,
      ),
      actionButton("back", "Назад", 4, "", locked),
    );
  } else if (attackMenu) {
    actions.append(
      actionButton(
        "strength",
        "В силу",
        u.sprite === 0 ? 1 : 0,
        `${u.attackAp} ОД`,
        locked || u.ap < u.attackAp,
      ),
      actionButton(
        "armor",
        "В броню",
        3,
        `${u.attackAp} ОД`,
        locked || u.ap < u.attackAp,
      ),
      actionButton("back", "Назад", 4, "", locked),
    );
  } else {
    const special = actionButton(
      "abilities",
      "Способности",
      2,
      `${u.will}/${u.maxWill} воли`,
      locked || !u.maxWill,
    );
    special.classList.toggle("will-ready", ready);
    actions.append(
      actionButton(
        "normal",
        u.sprite === 0 ? "Выстрел" : "Удар",
        u.sprite === 0 ? 1 : 0,
        `${u.attackAp} ОД`,
        locked || u.ap < u.attackAp,
      ),
      special,
      actionButton(
        "defense",
        "Оборона",
        3,
        "+2 брони",
        locked || u.ap !== u.maxAp,
      ),
      actionButton("wait", "Пропуск", 4, "Конец хода", locked),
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
    card.title = `${v.name}: ${v.maxAp} ОД, броня ${v.armor}, сила ${v.hp}`;
    card.innerHTML =
      '<canvas width="120" height="140"></canvas><div class="turn-values"><span class="turn-armor"></span><span class="turn-health"></span></div>';
    card.dataset.unitId = v.id;
    card.setAttribute(
      "aria-label",
      `${v.name}: броня ${v.armor}, сила ${v.hp}`,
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
      `${t.name} · броня ${t.armor} · сила ${t.hp} · разрушение ${t.breakDamage}`;
    $("#confirm").hidden = true;
    return;
  }
  $("#confirm").hidden = false;
  const kind = mode || "strength";
  const preview = Engine.attackPreview(battle, t.id, kind);
  const loss = preview.ok
    ? [
        preview.armorDamage ? `−${preview.armorDamage} брони` : "",
        preview.healthDamage ? `−${preview.healthDamage} силы` : "",
        preview.damage === 0
          ? kind === "armor"
            ? "Броня уже разрушена"
            : "0 урона — сначала ослабьте броню"
          : "",
        preview.willGain ? `+${preview.willGain} воли` : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : preview.reason;
  $("#target-text").textContent =
    `${t.name} · ◆ ${t.armor} · ♥ ${t.hp} · ${loss}`;
  $("#confirm").disabled = !preview.ok;
  $("#confirm").textContent =
    kind === "ability"
      ? u.sprite === 0
        ? "Прицельный"
        : "Мощный удар"
      : kind === "armor"
        ? "Разрушить броню"
        : u.sprite === 0
          ? "Выстрелить"
          : "Ударить";
}
function chooseAction(action) {
  const u = Engine.active(battle);
  if (busy || !u || u.side || battle.status !== "playing") return;
  if (action === "normal") {
    attackMenu = true;
    menu = false;
    mode = null;
    targetId = null;
    update();
    return;
  }
  if (action === "abilities") {
    menu = true;
    attackMenu = false;
    mode = null;
    targetId = null;
    update();
    return;
  }
  if (action === "back") {
    menu = false;
    attackMenu = false;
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
      attackMenu = false;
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
  mode = action;
  update();
}
$("#cancel").onclick = () => {
  targetId = null;
  mode = null;
  update();
};
$("#confirm").onclick = () => doAttack(targetId, mode || "strength");
function doAttack(id, kind = "strength") {
  const heavy = kind === "ability";
  const u = Engine.active(battle),
    t = battle.units.find((v) => v.id === id);
  if (!t || busy || battle.status !== "playing") return;
  const status = Engine.canAttack(battle, id, kind);
  if (!status.ok) {
    update(status.reason);
    return;
  }
  busy = true;
  targetId = null;
  const localToken = token;
  const duration = reduced
    ? 30
    : heavy
      ? ANIMATION_TIMING.heavy
      : ANIMATION_TIMING.normal;
  anim = {
    attacker: u.id,
    target: t.id,
    progress: 0,
    heavy,
    start: performance.now(),
    duration,
  };
  update();
  pendingContact = () => {
    if (localToken !== token) return;
    const before = { ...t };
    const result = Engine.attack(battle, id, kind);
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
        duration: reduced ? 30 : ANIMATION_TIMING.death,
        sourceDirection: Math.sign(t.x - u.x) || 1,
      });
    update();
  };
  function completeAttack() {
    if (localToken !== token) return;
    if (pendingContact || (anim?.attacker === u.id && anim.progress < 1)) {
      requestAnimationFrame(completeAttack);
      return;
    }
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

function resolveAttackContact() {
  const apply = pendingContact;
  pendingContact = null;
  apply?.();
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
  attackMenu = false;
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
  const choices = [];
  for (const enemy of enemies)
    for (const kind of ["strength", "armor"]) {
      const preview = Engine.attackPreview(battle, enemy.id, kind);
      if (!preview.ok || !preview.damage) continue;
      const score =
        (preview.healthDamage >= enemy.hp ? 1000 : 0) +
        preview.healthDamage * 1.35 +
        preview.armorDamage;
      choices.push({ id: enemy.id, kind, score });
    }
  choices.sort((a, b) => b.score - a.score);
  if (choices.length) {
    doAttack(choices[0].id, choices[0].kind);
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
    if (u.side && !mode) {
      mode = "strength";
      attackMenu = true;
      menu = false;
    }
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
    if (anim) {
      if (anim.attacker !== undefined) {
        // Keep every painted phase visible when a frame is late; normal frame
        // rates retain the authored timing, background pauses do not skip poses.
        const step = Math.max(
          0,
          Math.min(80, now - (anim.lastFrame ?? anim.start)),
        );
        anim.lastFrame = now;
        anim.elapsed = (anim.elapsed || 0) + step;
        anim.progress = Math.min(1, anim.elapsed / anim.duration);
      } else {
        anim.progress = Math.max(
          0,
          Math.min(1, (now - anim.start) / anim.duration),
        );
      }
    }
    fx.forEach((v) => (v.age += dt));
    dying.forEach((v) => (v.age += dt));
    dying = dying.filter((v) => v.age < v.duration);
    fx = fx.filter((v) => v.age < 1200);
    // Contact, damage and the painted impact pose share the same rendered frame.
    if (
      anim?.attacker !== undefined &&
      anim.progress >= ANIMATION_TIMING.contact
    )
      resolveAttackContact();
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
  [
    "arena",
    "story",
    "figures",
    "icons",
    "anim-john",
    "anim-fat",
    "anim-cap",
    "anim-brute",
    "anim-enforcer",
  ].map(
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
  .then(async () => {
    board = createBoard(field, images);
    await board.prepareAnimations();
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
            attackMenu,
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
