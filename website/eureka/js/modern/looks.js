// How the buildings of 2020 are dressed. Records describe the fronts listed in HAND, and KEPT has a clue from 1921. Other walls are imagined, and so are most colors, windows, doors and the look of the lettering.
import { rgb } from '../kit.js';

/** Layers of textures/2020/walls.webp. They stand where the older years keep similar materials. */
export const SKIN = { lap: 0, weathered: 1, ribbed: 2, wide: 3, bin: 4, brick: 5, block: 6, concrete: 7, asphalt: 8, seam: 9, membrane: 10, deck: 11, stucco: 12, door: 13, paint: 14, window: 15, sign: 16 };
/** Roughness, metal, relief and hold on snow for each layer. */
export const MATTER = [
  [.55, 0, .8, .2], [.92, 0, 1.1, .4], [.42, .12, 1, .2], [.62, 0, .9, .2], [.38, .55, 1, .3], [.9, 0, 1, .2], [.93, 0, 1, .3], [.92, 0, .8, .3],
  [.96, 0, 1, 1], [.4, .15, 1, .9], [.86, 0, .8, 1], [.82, 0, 1, .75], [.94, 0, .9, .3], [.5, 0, 1, .2], [.55, 0, 0, .35], [.06, 0, 0, 0], [.6, 0, 0, .1],
];

const WHITE = rgb(0xf4f4f1), CREAM = rgb(0xe9e1cd), ALMOND = rgb(0xdbcfb4), TAN = rgb(0xc7b594), CLAY = rgb(0xab957a), GRAY = rgb(0xc3c6c6), SLATE = rgb(0x8b959b), BLUE = rgb(0xa9bccb), DEEP = rgb(0x6f8799), SAGE = rgb(0xa8b199), YELLOW = rgb(0xe8d79d), RED = rgb(0x8c4038), BROWN = rgb(0x7d6350);
export const PAINT = { WHITE, CREAM, ALMOND, TAN, CLAY, GRAY, SLATE, BLUE, DEEP, SAGE, YELLOW, RED, BROWN };
/** Pick from [value, weight] pairs. */
export const draw = (rnd, list) => { let n = rnd() * list.reduce((s, q) => s + q[1], 0); for (const [v, w] of list) if ((n -= w) < 0) return v; return list[0][0]; };
export const HOUSES = [[WHITE, 34], [CREAM, 12], [ALMOND, 9], [TAN, 9], [CLAY, 4], [GRAY, 11], [SLATE, 5], [BLUE, 6], [DEEP, 3], [SAGE, 5], [YELLOW, 4], [RED, 2], [BROWN, 3]];
export const STEEL = [[WHITE, 30], [rgb(0xd9d2bf), 22], [rgb(0xb9bdbd), 18], [TAN, 12], [rgb(0x8f9aa0), 6], [rgb(0x5f7a8c), 5], [RED, 5], [rgb(0x55695a), 3]];
export const BRICKS = [[rgb(0xcf937c), 38], [rgb(0xbd7f6d), 20], [rgb(0xf0d9b6), 24], [rgb(0xb18a78), 10], [rgb(0xe3bc9c), 12]];
export const DOORS = [rgb(0xf2f1ec), rgb(0xf2f1ec), rgb(0xf2f1ec), rgb(0x7c2a26), rgb(0x2f4257), rgb(0x54402f), rgb(0x2e4a3b), rgb(0x23262a)];

const BUFF = rgb(0xf3dcb6), RUST = rgb(0xc98672), STUCCO = rgb(0xe6dcc6);
/** The covered porch where David Isaak’s house stood (porch.js), imagined under the measured roof. Plan feet; `rail` and `up` are heights above its floor. */
const PORCH = {
  x0: -323.4, x1: -304.75, back: 339.4, front: 346.65, tread: 1.05,
  steps: [-322.2, -317], door: -319.5, window: -309.4, rail: 2.3, up: 6.75,
  chair: [-310.6, 342.1], posts: [-322.95, -316.75, -305.05],
  bowls: [[-306.0, 340.3], [-306.75, 340.2]], pots: [[-323.0, 347.6, 1], [-316.2, 347.75, .8]], table: [-313.1, 341.2],
  view: { x: -312.5, z: 343, dist: 50, yaw: .1, pitch: .17, stand: [-311, 358.6, 0] }, // from over the street, clear of the trees on its far side, and on the sidewalk
};

/** Fronts that a record describes: siding and the few features worth building. Where it names no color, the color is a guess. The porch is the one exception. */
export const HAND = {
  'building-3281w-1974n': { wall: 'wide', color: rgb(0x9a3b30), trim: WHITE, roof: 'asphalt', barn: true },
  'garage-1435e-1251n': { wall: 'lap', color: WHITE }, 'house-1555e-1196n': { wall: 'lap', color: CREAM, over: 2.4 },
  'house-801w-1114n': { wall: 'lap', color: WHITE }, 'house-51e-1056n': { wall: 'lap', color: WHITE, shutters: rgb(0x2e4a3b) }, 'house-800w-1335n': { wall: 'lap', color: WHITE, hood: 'arch' },
  'third-22': { wall: 'lap', color: ALMOND }, 'house-306w-881n': { wall: 'stucco', color: WHITE, hood: 'gable', symmetric: true }, 'house-676w-859n': { wall: 'lap', color: TAN, trim: rgb(0x5b4030), timber: true, brace: true },
  'house-586w-712n': { wall: 'stucco', color: STUCCO, trim: rgb(0x5b4030), band: true }, 'house-460w-720n': { wall: 'stucco', color: WHITE }, 'house-583w-324n': { wall: 'wide', color: CLAY, upper: TAN, brace: true, hood: 'gable' },
  'house-1824e-263n': { wall: 'lap', color: WHITE }, 'main-540': { wall: 'lap', color: WHITE }, 'house-59w-314s': { wall: 'stucco', color: STUCCO, trim: rgb(0x5b4030), brace: true, hood: 'gable' },
  'pfeffer-565': { wall: 'lap', color: WHITE }, 'house-1416e-947s': { wall: 'stucco', color: STUCCO, trim: rgb(0x6b4a36), brace: true, hood: 'gable' }, 'house-423w-1191s': { wall: 'lap', color: WHITE, hood: 'gable' },
  'house-627w-1320s': { wall: 'lap', color: GRAY, hood: 'gable' }, 'house-348e-1458s': { wall: 'stucco', color: STUCCO, trim: rgb(0x6b4a36), brace: true, hood: 'gable', over: 2.2 },
  'house-313w-321s': { porch: PORCH },
  '9th-410': { wall: 'brick', color: RUST }, 'f-310': { wall: 'brick', color: rgb(0xbd7b68) }, 'g-909': { wall: 'brick', color: rgb(0xc27a66), spire: [-665.2, 107.1, 27] },
  'market-107-108': { wall: 'block', color: WHITE, front: 'block' }, 'market-109-b': { wall: 'brick', color: BUFF, front: 'panel', panel: rgb(0xd99a83), arches: true }, '7th-606': { wall: 'brick', color: BUFF, front: 'panel', panel: WHITE, arches: true },
  'market-111': { wall: 'ribbed', color: WHITE, front: 'panel', panel: rgb(0x7f97ac), awning: 'shingle', awningColor: rgb(0x9a3b30) }, 'market-113-b': { wall: 'brick', color: RUST, front: 'bank' },
  'g-804': { wall: 'stucco', color: STUCCO, face: 'brick', faceColor: BUFF, front: 'pair', deco: true }, 'g-805': { wall: 'block', color: rgb(0xd9d6cc), face: 'brick', faceColor: RUST, front: 'solid', band: true },
  '9th-706': { wall: 'brick', color: rgb(0xc98a74), front: 'school' }, '8th-705': { wall: 'brick', color: rgb(0xbf9079), front: 'tall' }, 'h-703': { wall: 'stucco', color: STUCCO },
};

/** Walls that no record of 2020 gives, for buildings that still fit their outline on the 1921 map: the same kind as that map marks. Bare hollow tile gets brick, as two of its neighbors have it now. The store’s white is a guess. */
export const KEPT = {
  'main-310': ['ribbed', WHITE],
  'market-229': 'brick', 'market-230': 'brick', 'market-201': 'brick', 'market-205-206': 'brick', 'second-302-304': 'brick', 'market-115-116': 'block', 'main-314-315': 'block', 'main-e-401': 'stucco',
  'schnuerle-605': 'block', 'main-316': 'ribbed', 'market-203-204': 'ribbed',
};

/** Lettering on buildings whose names the records give. A second line is smaller. `ink` alone means letters fixed to the wall. */
export const SIGNS = {
  'b-402': ['EUREKA MANUFACTURING'], '327th-11149': ['KAUK’S', 'MEAT MARKET', '#8c1f1f', '#f7f3e8'], 'f-602': ['ART’S BODY SHOP', null, '#f4f2ec', '#1f3350'], 'f-310': ['EUREKA REFORMED CHURCH'], 'f-418': ['EUREKA FIRE DEPT.', null, null, '#a31d1d'],
  'market-107-108': ['EUREKA PLUMBING & HEATING', null, '#f4f2ec', '#1f4a7a'], '2nd-602': ['ST. JOSEPH’S CATHOLIC CHURCH'], 'market-113-b': ['V. F. W.', null, null, '#2b2b2b'], 'main-324-b': ['LES’S STANDARD', 'REPAIR & PARTS', '#f4f2ec', '#1d3f7a'],
  'g-718': ['SENIOR CENTER', null, '#efe9da', '#3a3027'], '7th-613': ['CITY HALL', 'LIBRARY · AMBULANCE', null, '#2c2c2c'], 'g-804': ['EUREKA CHIROPRACTIC CLINIC', null, null, '#2c2c2c'], 'g-709': ['UNITED STATES POST OFFICE', 'EUREKA, SOUTH DAKOTA 57437', null, '#1f2d4d'],
  'market-229': ['GREAT PLAINS BANK', null, null, '#1f3d36'], 'g-909': ['ZION AMERICAN LUTHERAN CHURCH'], 'g-805': ['LYRIC LANES', 'BOWLING · RESTAURANT', '#1d2b45', '#f5d66b'],
  '8th-702': ['CARLSEN FUNERAL HOME'], 'g-603': ['DAKOTA COUNTRY STORE', null, '#5a3b26', '#f3e6c4'], '7th-712': ['PHARMACY', null, '#f4f2ec', '#0f6a4a'], 'g-503': ['LAKESIDE LUMBER', null, '#f4f2ec', '#1d5a3c'], '7th-719': ['PRIME TIME', 'BAR & RESTAURANT', '#23252a', '#f0b429'],
  '9th-706': ['EUREKA SCHOOL', null, null, '#e9e6dd'], '8th-705': ['NORTHWEST G. F. MUTUAL INSURANCE', null, null, '#2c2c2c'], 'market-240-241': ['KEN’S FOOD FAIR', null, '#b3231f', '#fbf7ec'], '8th-802': ['FIRST BAPTIST CHURCH'], 'j-200': ['EUREKA COMMUNITY HEALTH SERVICES', null, null, '#1f3d66'],
  'j-1708': ['EUREKA PIONEER MUSEUM', null, '#5a3b26', '#f3e6c4'], '8th-808': ['UNITED METHODIST CHURCH'], 'market-220': ['PREMIER EQUIPMENT', null, '#f4f2ec', '#a31d1d'], '7th-813': ['KARY’S 66', 'TIRE SERVICE', '#f4f2ec', '#b3231f'], '10th-818': ['ST. PAUL’S UNITED CHURCH OF CHRIST'],
  'j-1603': ['RON’S SERVICE CENTER', null, '#f4f2ec', '#1d3f7a'], 'j-1403': ['LAKEVIEW MOTEL', null, '#1f4a7a', '#f7f3e8'], '7th-901': ['FIRST STATE BANK OF ROSCOE', null, null, '#24423a'], 'j-203': ['DOLLAR GENERAL', null, '#f3d02f', '#1b1b1b'], 'walnut-11103': ['CHS', null, null, '#1b3f7a'],
};
export { WHITE };
