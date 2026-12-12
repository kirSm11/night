const EPSILON = 1e-9;
/** A corner/edge touch has no interior length and must not obstruct a shot. */
export function segmentCrossesCellInterior(from, to, x, y) {
  let enter = 0,
    exit = 1;
  for (const axis of ["x", "y"]) {
    const direction = to[axis] - from[axis],
      min = axis === "x" ? x : y,
      max = min + 1;
    if (Math.abs(direction) < EPSILON) {
      if (from[axis] <= min + EPSILON || from[axis] >= max - EPSILON)
        return false;
      continue;
    }
    let near = (min - from[axis]) / direction,
      far = (max - from[axis]) / direction;
    if (near > far) [near, far] = [far, near];
    enter = Math.max(enter, near);
    exit = Math.min(exit, far);
    if (exit - enter <= EPSILON) return false;
  }
  return exit - enter > EPSILON;
}
/** Cell centers define the actual firing ray; sprite overlap never blocks it. */
export function lineOfSight(shooter, target, { blocked, units, cols, rows }) {
  if (!target || target.hp <= 0)
    return { ok: false, reason: "Цель недоступна" };
  if (shooter.x === target.x && shooter.y === target.y)
    return { ok: false, reason: "Стрелок и цель находятся в одной клетке" };
  const range = shooter.range ?? 6;
  if (Math.hypot(shooter.x - target.x, shooter.y - target.y) > range)
    return { ok: false, reason: `Вне дальности: максимум ${range} клеток` };
  const from = { x: shooter.x + 0.5, y: shooter.y + 0.5 },
    to = { x: target.x + 0.5, y: target.y + 0.5 };
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (
        (x === shooter.x && y === shooter.y) ||
        (x === target.x && y === target.y)
      )
        continue;
      if (!segmentCrossesCellInterior(from, to, x, y)) continue;
      if (blocked(x, y))
        return {
          ok: false,
          reason: "Ящики перекрывают линию огня",
          blocker: { kind: "terrain", x, y },
        };
      const unit = units.find(
        (u) =>
          u !== shooter && u !== target && u.hp > 0 && u.x === x && u.y === y,
      );
      if (unit)
        return {
          ok: false,
          reason: `Линию огня перекрывает ${unit.name.toLowerCase()}`,
          blocker: { kind: "unit", id: unit.id, x, y },
        };
    }
  return { ok: true, reason: "Линия огня свободна" };
}
