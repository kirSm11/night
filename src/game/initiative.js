const compare = (a, b) => a.turnsTaken - b.turnsTaken || a.id - b.id;

export function nextActor(units) {
  return units.filter((u) => u.hp > 0).sort(compare)[0];
}

export function finishTurn(unit) {
  unit.actionsLeft = 0;
  unit.turnsTaken++;
}

export function previewTurns(units, count = 7) {
  const queue = units
      .filter((u) => u.hp > 0)
      .map((unit) => ({ id: unit.id, unit, turnsTaken: unit.turnsTaken })),
    out = [];
  while (queue.length && out.length < count) {
    queue.sort(compare);
    const actor = queue[0];
    out.push(actor.unit);
    actor.turnsTaken++;
  }
  return out;
}
