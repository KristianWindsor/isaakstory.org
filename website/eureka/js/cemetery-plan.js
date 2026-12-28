// The road south of Eureka and the grounds to its west. Feet from Main and Second.
// See the measured plan in research/dossiers/places/zion-lutheran-cemetery-eureka.md.
// Distances within Zion start on 10th Street, opposite the middle drive.
export const X = -910, Z = 4576, SOUTH = 5300;
export const at = (west, south) => [X - west, Z + south];
// Keep the original monument as the landmark. The photographs give the
// order of the other stones around it, but the directory gives only lots.
export const family = at(223, 252);
export const fromStone = (east, north) => [family[0] + east, family[1] - north];
export const david = fromStone(9, 8), walter = fromStone(0, 17);
export const rose = fromStone(17, 12), richards = fromStone(17, 18);
export const couple = fromStone(26, 11);
export const stump = fromStone(-15, 55), pole = fromStone(-9, 70);
export const firstAcre = [X - 310, Z + 30, 165, 264];
const turning = at(122, 260);

// The southbound driver has to pick up the other half of 10th at K Avenue.
export function directions({ x, z, yaw }) {
  const south = Math.cos(yaw) < -.55, west = Math.sin(yaw) > .55;
  if (south && Math.abs(x + 732) < 44 && z > 820 && z < 1265) return 'Turn right at K Avenue';
  if (west && Math.abs(z - 1245) < 40 && x > -920 && x < -727) return 'First left onto gravel';
  if (south && Math.abs(x - X) < 35 && z > 3990 && z < Z + 10) return 'Turn right at the steel gateway';
  return '';
}

export function cemetery(year) {
  if (year < 1894) return null;
  const modern = year === 2026;
  // Ten by sixteen square rods, placed to include the early Block 2 burials.
  const lawn = modern ? [X - 407, Z - 260, 390, 615] : firstAcre;
  const approach = modern ? [[-905.5, 2600], at(0, -600), at(0, 1576)]
    : [...(year < 1913 ? [[-732, 1040], [-732, 1254]] : []), [-895, 1254], [-905.5, 2600], at(0, -600), at(0, 0)];
  const drive = (...points) => points.map(([w, s]) => at(w, s));
  const lines = modern ? [
    drive([0, 0], [115, 3], [365, 0]),
    drive([0, -232], [320, -224], [337, -221], [352, -212], [362, -196], [365, -179],
      [365, 295], [362, 309], [353, 319], [338, 325], [0, 340]),
  ] : [[...drive([0, 0], [100, 0], [116, 6], [122, 22]), turning]];
  return { lawn, roads: [
    { name: modern ? '10th Street' : 'Cemetery road', width: modern ? 22 : 16, lines: [approach], since: 1898 },
    { name: 'Zion Lutheran Cemetery', width: 13, lines, since: 1898 },
  ] };
}

export function cemeteryView(year) {
  const modern = year === 2026;
  return { x: X - (modern ? 180 : 207), z: Z + (modern ? 48 : 153), dist: modern ? 795 : 476, mapSize: modern ? 900 : 510, yaw: 1.08, pitch: .61,
    stand: modern ? [X + 17, Z, Math.PI / 2, .1] : [...turning, 1.12, -.06] };
}

// Give the country road its own narrow strip of the ground mask. Extending
// the town's full-resolution pictures this far would more than double them.
const strip = [-1420, 1024, 768, 5376];
export const readStrip = /* glsl */`
  vec2 uvZion = ( w - vec2( ${strip[0]}.0, ${strip[1]}.0 ) ) / vec2( ${strip[2]}.0, ${strip[3]}.0 );
  vec3 zion = texture2D( uZion, uvZion ).rgb * step( 0.0, min( min( uvZion.x, uvZion.y ), min( 1.0 - uvZion.x, 1.0 - uvZion.y ) ) );
`;

/** Also used for the route between the sheets in the atlas. */
export function traceRoads(g, roads, draw) {
  for (const road of roads) for (const line of road.lines) {
    g.beginPath();
    for (const [x, z] of line) g.lineTo(x, z);
    draw(road.width);
  }
}

/** Red is bare ground, green is wheel wear and blue is mown grass. */
export function paintStrip(year, scale = 1) {
  const plan = cemetery(year), canvas = document.createElement('canvas');
  if (!plan) { canvas.width = canvas.height = 1; return canvas; }
  const [x, z, w, d] = strip;
  canvas.width = w * scale; canvas.height = d * .75 * scale;
  const g = canvas.getContext('2d', { alpha: false });
  g.scale(scale, .75 * scale);
  g.translate(-x, -z);
  g.lineJoin = g.lineCap = 'round';
  g.fillStyle = '#0000ff'; g.fillRect(...plan.lawn);
  const stroke = (width, color) => { g.lineWidth = width; g.strokeStyle = color; g.stroke(); };
  if (year === 2026) {
    for (const west of [145, 275]) {
      g.beginPath(); g.moveTo(...at(west, 0)); g.lineTo(...at(west, 332)); stroke(10, '#3b20cc');
    }
    for (const south of [-232, 0, 340]) {
      g.beginPath(); g.moveTo(...at(0, south)); g.lineTo(...at(23, south));
      stroke(24, '#ce3800');
    }
  } else {
    g.beginPath(); g.arc(...turning, 21, 0, Math.PI * 2); g.fillStyle = '#a44000'; g.fill();
  }
  traceRoads(g, plan.roads.slice().reverse(), width => {
    if (width === 22) {
      stroke(width + 3, '#913200'); stroke(width, '#eb1600'); stroke(16, '#ff5800'); stroke(9, '#f12400'); stroke(5, '#ff5800');
    } else {
      stroke(width, '#9d2800'); stroke(8, '#ff7800'); stroke(3, '#52407a');
    }
  });
  return canvas;
}
