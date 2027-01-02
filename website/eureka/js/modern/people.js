// A few people out on a summer day. They are made up: nobody in Eureka is portrayed. They are drawn like the people of the old
// photographs (posed.js), in the clothes of 2026, and move like the everyday town (figures.js).
import { dressed } from '../figures.js';

const SKINS = [0xd3a184, 0xc68f70, 0xe0b496, 0xb98263];

/** Clothes for each kind of person, in the words of scenes.json. "own" is the color given to that one figure's shirt. */
export const OUTFITS = {
  jeans: { tall: 5.8, legs: 'denim trousers', shirt: 'own', short: true, collar: 'none', hat: 'olive visor', hair: 'brown', skin: SKINS[0], shoes: 'grey' },
  shorts: { tall: 5.75, legs: 'tan shorts', shirt: 'own', short: true, collar: 'none', hair: 'grey', skin: SKINS[1], shoes: 'white' },
  work: { tall: 5.85, legs: 'denim trousers', shirt: 'own', hat: 'rust visor', hair: 'brown', skin: SKINS[1], shoes: 'brown', beard: 'moustache' },
  blouse: { tall: 5.4, woman: true, legs: 'charcoal trousers', shirt: 'own', collar: 'none', hair: 'brown', hairdo: 'long', skin: SKINS[2], shoes: 'black' },
  summer: { tall: 5.35, woman: true, legs: 'white shorts', shirt: 'own', short: true, collar: 'none', hair: 'straw', hairdo: 'tail', skin: SKINS[0], shoes: 'white' },
  elder: { tall: 5.2, woman: true, legs: 'grey trousers', shirt: 'own', hair: 'white', skin: SKINS[2], shoes: 'white' },
  child: { tall: 3.9, legs: 'navy shorts', shirt: 'own', short: true, collar: 'none', hair: 'brown', skin: SKINS[2], shoes: 'white' },
  girl: { tall: 4.1, woman: true, legs: 'plum shorts', shirt: 'own', short: true, collar: 'none', hair: 'straw', hairdo: 'tail', skin: SKINS[2], shoes: 'white' },
};

/** One figure at x, y, z, facing +x. */
export function resident(m, { outfit = 'jeans', seated = false, alarmed = false, driving = false, x = 0, y = 0, z = 0 } = {}) {
  const o = { ...OUTFITS[outfit], seated: seated || driving };
  const hands = alarmed ? [[.12, 6.05, -1.2], [.12, 6.05, 1.2]] : driving ? ['reins', 'reins'] : seated ? ['lap', 'lap'] : ['down', 'down'];
  dressed(m, o, hands, { x, y, z, swing: !seated && !driving, arms: alarmed ? 6.35 : null, nod: false });
}
