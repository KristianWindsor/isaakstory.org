// Everything the town of 2020 has that the fire-map years don't: measured ground, paved streets, modern houses and traffic.
import { Streets } from './streets.js';
import { ModernGround, pictures } from './ground.js';
import { ModernBuilder } from './buildings.js';
import { Life as ModernLife } from './life.js';
import { MATTER } from './looks.js';
import { hardness } from './routes.js';
import { ModernSigns } from './signs.js';
import { works } from './works.js';
import { skins as cut } from '../materials.js';

export class Modern {
  static async load(survey, { townData, far, skins, small }) {
    const [pics, walls] = await Promise.all([pictures(), cut('/eureka/textures/2020/walls', 4, 4, 512, 8)]);
    return new Modern(survey, { townData, far, skins, small, pics, walls });
  }
  constructor(survey, { townData, far, skins, small, pics, walls }) {
    this.streets = new Streets(survey, far, { px: small ? 4 : 2 });
    this.ground = new ModernGround(survey, this.streets, skins, pics, { small });
    this.small = small;
    this.walls = walls;
    this.hard = hardness(this.ground.textures[0]);
    const modern = this;
    this.trades = {
      Builder: class extends ModernBuilder { constructor(...rest) { super(...rest); this.hard = modern.hard; } },
      works: (m, year, ground, site, looks, signs) => works(m, year, ground, signs), Signs: ModernSigns, skins: walls, matter: MATTER,
    };
    this.Life = class extends ModernLife { constructor(...rest) { super(modern, ...rest); } };
    // the older years name their streets in town.json, and draw one name over several lines
    const named = new Map();
    for (const s of survey.streets) {
      const key = s.name + s.width;
      if (!named.has(key)) named.set(key, { name: s.name, width: s.width, since: 0, lines: [] });
      named.get(key).lines.push(s.line);
    }
    this.place = { ...townData, streets: [...named.values()], alleys: [], scenes: [] };
  }
  dispose() { this.ground.dispose(); this.walls.color.dispose(); this.walls.relief.dispose(); }
}
