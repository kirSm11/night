export const ANIMATION_TIMING = {
  normal: 850,
  heavy: 1050,
  contact: 0.42,
  death: 1100,
};
const SHEETS = [
  "anim-john",
  "anim-fat",
  "anim-cap",
  "anim-brute",
  "anim-enforcer",
];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function paintedDeathAlpha(progress) {
  const t = clamp((progress - 0.64) / 0.3);
  return 1 - t * t * (3 - 2 * t);
}
function prepareSheet(image, sprite) {
  const width = image.width,
    height = image.height,
    canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const rgba = g.getImageData(0, 0, width, height).data,
    seen = new Uint8Array(width * height),
    queue = new Uint32Array(width * height);
  const groups = Array.from({ length: 12 }, () => []);
  for (let seed = 0; seed < seen.length; seed++) {
    if (seen[seed] || rgba[seed * 4 + 3] < 24) continue;
    let read = 0,
      write = 1,
      sumX = 0,
      sumY = 0;
    queue[0] = seed;
    seen[seed] = 1;
    const pixels = [];
    while (read < write) {
      const n = queue[read++],
        x = n % width,
        y = Math.floor(n / width);
      pixels.push(n);
      sumX += x;
      sumY += y;
      for (const next of [
        x > 0 ? n - 1 : -1,
        x < width - 1 ? n + 1 : -1,
        y > 0 ? n - width : -1,
        y < height - 1 ? n + width : -1,
      ])
        if (next >= 0 && !seen[next] && rgba[next * 4 + 3] >= 24) {
          seen[next] = 1;
          queue[write++] = next;
        }
    }
    if (pixels.length < 6) continue;
    const col = clamp(Math.floor(sumX / pixels.length / (width / 4)), 0, 3),
      row = clamp(Math.floor(sumY / pixels.length / (height / 3)), 0, 2);
    groups[row * 4 + col].push(pixels);
  }
  const frames = groups.map((components, index) => {
    components.sort((a, b) => b.length - a.length);
    const main = components[0];
    if (!main || main.length < 100) return null;
    // One connected painted silhouette per pose; detached atlas noise is discarded.
    let left = width,
      top = height,
      right = 0,
      bottom = 0;
    for (const n of main) {
      const x = n % width,
        y = Math.floor(n / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const w = right - left + 1,
      h = bottom - top + 1,
      out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const context = out.getContext("2d", { willReadFrequently: true }),
      pixels = context.createImageData(w, h);
    for (const n of main) {
      const x = (n % width) - left,
        y = Math.floor(n / width) - top;
      pixels.data.set(rgba.subarray(n * 4, n * 4 + 4), (y * w + x) * 4);
    }
    context.putImageData(pixels, 0, 0);
    let contactTip = null;
    if (index === 2 || index === 6) {
      const limit = Math.max(1, Math.floor(h * 0.72));
      let tipX = -1;
      for (let y = 0; y < limit; y++)
        for (let x = 0; x < w; x++)
          if (pixels.data[(y * w + x) * 4 + 3] > 100) tipX = Math.max(tipX, x);
      const ys = [];
      for (let y = 0; y < limit; y++)
        for (let x = Math.max(0, tipX - 3); x <= tipX; x++)
          if (pixels.data[(y * w + x) * 4 + 3] > 100) ys.push(y);
      ys.sort((a, b) => a - b);
      if (ys.length) contactTip = { x: tipX, y: ys[Math.floor(ys.length / 2)] };
    }
    const muzzle = sprite === 0 ? contactTip : null;
    return {
      image: out,
      muzzle,
      contactTip,
      pixels: pixels.data,
      width: w,
      height: h,
      anchorX: (((index % 4) + 0.5) * width) / 4 - left,
      anchorY: h,
      index,
      sourceRect: { x: left, y: top, width: w, height: h },
      pixelCount: main.length,
    };
  });
  const referenceHeight =
    frames[0]?.height ||
    Math.max(
      ...frames
        .slice(0, 10)
        .filter(Boolean)
        .map((f) => f.height),
      1,
    );
  const upright = frames.slice(0, 10).filter(Boolean);
  const envelope = {
    left: Math.min(...upright.map((f) => -f.anchorX)),
    right: Math.max(...upright.map((f) => f.width - f.anchorX)),
    top: Math.min(...upright.map((f) => -f.anchorY)),
    bottom: 0,
  };
  return { frames, referenceHeight, envelope };
}
export function poseIndex({
  attack = null,
  heavy = false,
  hit = null,
  death = null,
  sprite = null,
} = {}) {
  if (death !== null) {
    const p = clamp(death);
    return p < 0.17 ? 8 : p < 0.46 ? 10 : 11;
  }
  if (hit !== null) return hit < 0.48 ? 8 : hit < 0.84 ? 9 : 0;
  if (attack !== null) {
    const p = clamp(attack),
      base = heavy ? 4 : 0;
    if (sprite === 0 && heavy)
      return p < 0.15
        ? 4
        : p < 0.42
          ? 5
          : p < 0.61
            ? 6
            : p < 0.75
              ? 7
              : p < 0.85
                ? 5
                : p < 0.94
                  ? 4
                  : 0;
    if (sprite === 0 && !heavy)
      return p < 0.15
        ? 0
        : p < 0.42
          ? 1
          : p < 0.66
            ? 2
            : p < 0.82
              ? 3
              : p < 0.94
                ? 1
                : 0;
    return (
      base +
      (p < 0.15 ? 0 : p < ANIMATION_TIMING.contact ? 1 : p < 0.68 ? 2 : 3)
    );
  }
  return 0;
}
export function createPoseLibrary(images) {
  const cache = new Map();
  function sheet(id) {
    const image = images[SHEETS[id]];
    if (!image) return null;
    if (!cache.has(image)) cache.set(image, prepareSheet(image, id));
    return cache.get(image);
  }
  async function prepare() {
    for (let id = 0; id < 5; id++) {
      await new Promise((r) => setTimeout(r, 0));
      sheet(id);
    }
  }
  function pose(id, state = {}) {
    const atlas = sheet(id),
      index = poseIndex({ ...state, sprite: id }),
      frame = atlas?.frames[index];
    if (!frame) return null;
    const kind =
      state.death !== null && state.death !== undefined
        ? "death"
        : state.hit !== null && state.hit !== undefined
          ? "hit"
          : state.attack !== null && state.attack !== undefined
            ? state.heavy
              ? "ability"
              : "attack"
            : "idle";
    return {
      ...frame,
      referenceHeight: atlas.referenceHeight,
      envelope: atlas.envelope,
      sheet: SHEETS[id],
      kind,
      painted: true,
      nativeFacing: 1,
    };
  }
  function describe() {
    return SHEETS.map((name, id) => {
      const s = sheet(id);
      return {
        id,
        sheet: name,
        available: !!s,
        frames: s?.frames.filter(Boolean).length || 0,
        referenceHeight: s?.referenceHeight || 0,
        packing: s?.frames.map((f) => f?.sourceRect) || [],
      };
    });
  }
  return { prepare, pose, describe };
}
