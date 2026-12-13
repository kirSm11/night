export const johnTile = {
  width: 260,
  height: 252,
  anchorX: 92,
  anchorY: 230,
  bodyHeight: 200,
};
export const johnClips = {
  normal: {
    asset: "john-normal.webp",
    cols: 3,
    duration: 733,
    impact: 500,
    muzzle: { x: 130, y: 51 },
    frames: [0, 500, 567],
  },
  aimed: {
    asset: "john-aimed.webp",
    cols: 5,
    duration: 1600,
    impact: 1267,
    muzzle: { x: 131, y: 55 },
    frames: [
      0, 267, 333, 400, 467, 533, 600, 667, 733, 800, 867, 933, 1000, 1067,
      1267, 1367, 1433, 1500, 1567,
    ],
  },
  hit: {
    asset: "john-hit.webp",
    cols: 3,
    duration: 567,
    impact: 0,
    frames: [0, 67, 233],
  },
};
