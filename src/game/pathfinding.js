export function findPaths(unit, { blocked, units }, limit = unit.move) {
  const queue = [{ x: unit.x, y: unit.y, d: 0 }],
    seen = new Map([[`${unit.x},${unit.y}`, { d: 0, prev: null }]]);
  let head = 0;
  while (head < queue.length) {
    const p = queue[head++];
    if (p.d >= limit) continue;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]) {
      const x = p.x + dx,
        y = p.y + dy,
        key = `${x},${y}`,
        occupied = units.some(
          (u) => u !== unit && u.hp > 0 && u.x === x && u.y === y,
        );
      if (!blocked(x, y) && !occupied && !seen.has(key)) {
        seen.set(key, { d: p.d + 1, prev: `${p.x},${p.y}` });
        queue.push({ x, y, d: p.d + 1 });
      }
    }
  }
  return seen;
}
export function findRoute(unit, x, y, level, limit = unit.move) {
  const map = findPaths(unit, level, limit);
  let key = `${x},${y}`;
  const route = [];
  if (!map.has(key)) return route;
  while (key !== `${unit.x},${unit.y}`) {
    route.unshift(key.split(",").map(Number));
    key = map.get(key).prev;
  }
  return route;
}
