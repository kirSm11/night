import { C, R } from "./config.js";
export function blocked(x, y) {
  return (
    x < 0 || x >= C || y < 0 || y >= R || (x >= 3 && x <= 5 && y >= 1 && y <= 2)
  );
}
export function canDeploy(unit, x, y) {
  return unit?.id === 1
    ? x === 5 && (y === 3 || y === 4)
    : x >= 0 && x <= 2 && y >= 3 && y <= 4;
}

export function distance(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}
