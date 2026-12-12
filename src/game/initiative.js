import { interval } from "./rules.js";
export function nextActor(units) {
  return units
    .filter((u) => u.hp > 0)
    .sort((a, b) => a.time - b.time || a.id - b.id)[0];
}
export function previewTurns(units, count = 7) {
  const queue = units
      .filter((u) => u.hp > 0)
      .map((u) => ({ unit: u, time: u.time })),
    out = [];
  while (queue.length && out.length < count) {
    queue.sort((a, b) => a.time - b.time || a.unit.id - b.unit.id);
    const actor = queue[0];
    out.push(actor.unit);
    actor.time += interval(actor.unit);
  }
  return out;
}
