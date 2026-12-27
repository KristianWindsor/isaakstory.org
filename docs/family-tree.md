# Editing the Isaak family tree

Run `php -S localhost:8000 -t website website/index.php` and open [the tree](http://localhost:8000/family-tree/). The [chart comparison](../research/dossiers/topics/isaak-family-tree.md) explains how the lines were read and which questions remain open.

## Make a correction

Edit [family.json](../website/family-tree/data/family.json). Search the page for a name or entry ID. The panel heading shows that ID. Keep existing IDs stable. For new people use a unique descriptive ID such as `gottlieb1872`. Each entry is one object in `people`. Sibling order on the page follows the file unless a family has an explicit list in `chartOrder`. The sheet sends several branches to separate sections in the transcription. These lists restore the order at the forks.

- `name` gives the display name. Keep distinct entries for namesakes. Use `aliases` for other searchable forms. Preserve the uncertainty of a partial name.
- `parents` lists the parents identified by the evidence. The first entry anchors the branch in space. List a spouse separately with `partner` referencing the other person. Add the spouse to a child’s parents only where the relationship is supported.
- `grandparents` is reserved for a documented grandchild whose parent cannot be shown. It spans two generations and produces a dotted branch. Never enter the grandparent as a parent.
- `link` describes the relationship to those parents or that partner. Omit it for an ordinary chart reading. Use `record` with supporting `sources` for corroborated links. Use `possible` and explain the doubt in `note` for disputed or tentative readings. Dates have their own uncertainty, independent of this field.
- `accounts` preserves the two historical readings under the single Michael Andreas entry. Keep conflicting dates and places in the individual accounts. Search terms for both readings belong in `aliases`.
- `born`, `died`, `birthplace`, `deathplace` and `bio` are optional text. Keep doubtful dates marked with a question mark. Use `mark` only if the written generation differs from the one implied by descent. Add citations by key to the top-level `sources` object, then reference those keys in the person’s `sources` array.
- `photo` selects a captioned image in the site gallery. The filenames and descriptions are in [main.js](../website/family-tree/js/main.js). Use `portrait` for a link to a collection holding pictures. Check identifications and publication rights before adding photographs.

## Who appears

The current public tree ends with generation six. It omits the two seventh-generation entries who died in adolescence to protect their close relatives. Exclude anyone born in 1930 or later unless a source documents their death. Keep uncertain recent cases out when the chart lacks a reliable birth year. An early household may have enough evidence to identify a person as historical without a precise date. Review the evidence for each spouse separately. Keep omitted people out of the JSON, including anonymous placeholders, and out of profile text.

The numeric part of a `c` ID points to the line in the [1952 chart transcription](../research/sources/dakota/isaak-family-tree-1952.md) as preserved in [the original revision](https://github.com/KristianWindsor/isaakstory.org/blob/dff1c2c69b42d3ec13a23697f604b2600c8bab98/research/sources/dakota/isaak-family-tree-1952.md). Keep the IDs stable if the Markdown changes. Suffixes `a` and `b` split unnamed groups, `s` and `t` indicate spouses and `r` marks a spouse added from research.

When a reading changes, check the name, spouse, dates, aliases and profile notes together. Match the branch and household before changing a namesake. Keep documented variants searchable and remove transcription errors. Recheck the publication cutoff before updating the public file. The complete chart stays in the research collection.

## Reading the branches

The first ID in `line` is the root. The remaining IDs follow Karl’s branch to Allegra. The tree presents Michael Andreas Isaak as one person. His profile retains the differing accounts of Johann Michel and Andreas. The five links upward from this root are tentative.

## Turning and focusing the tree

Drag sideways to spin the tree on its vertical axis. A quick drag coasts briefly. The arrows beside the current branch name turn to the next of the five families. Hold Shift or choose the pan tool to move across the tree. Zoom with the wheel, pinch gesture or + and − buttons.

Zooming in walks toward whatever is under the pointer or fingers. Turning then goes around that person or fork, and dragging pans to a neighbor. The + button and key move toward the name with keyboard focus, or else the person nearest the center. Zooming out returns to the whole tree or the family in focus. **Reset view** and the Home key go straight there.

The branch name opens a focused view. Double-click a limb, double-tap a name or use **Focus on this branch** in a profile to isolate a smaller family. A person without descendants opens the nearest parent’s branch. **Browse** lists the whole group by generation, including people on the far side. **Whole tree** returns to the overview. Search still covers all families and leaves focus mode when necessary.

Selecting a person turns the relevant branch toward the viewer. The camera considers sight lines to the person and their immediate family while framing the route from the root. For a spouse the final step is a marriage. The [pulse](../website/family-tree/js/trail.js) follows the visible sections twice. Reduced motion skips the pulse, glide and camera animation. When two relatives are on opposite sides of the trunk, use **Turn toward** in the connection panel to change sides. The panel lists every step even when the tree hides part of the route.

## How visibility works

The [layout](../website/family-tree/js/layout.js) assigns each generation a fixed height and divides the circumference among the five branches. Each gets a minimum span and a share of the remaining angle based on family size. The camera uses perspective, so relatives at the same height can appear higher or lower on screen. The generation guides follow the visible groups. Up close they mark where each level crosses the subject.

The [wood and leaves](../website/family-tree/js/wood.js) share their positions with the family graph. Decorative twigs do not add generations. The [WebGL renderer](../website/family-tree/js/mesh.js) uses the existing Three.js module and [procedural bark](../website/family-tree/js/bark.js). Turning the tree changes illumination. The wood stays opaque. By day, limbs on the far side pale toward the sky behind them. The leaf button switches to nightfall and the blue tree. The [Canvas fallback](../website/family-tree/js/paint.js) uses simpler shading and approximate depth ordering.

The [sight-line test](../website/family-tree/js/sight.js) intersects the camera ray with the model triangles. A marker may sit on its own fork. Intervening branches and foliage block the marker, label and click target. The [view rules](../website/family-tree/js/branches.js) show names on the near side of the current family, dots in the middle distance and neither at the back. Up close they show the people around the subject from any side. The same visibility checks apply after a search.

## How the camera moves

`projection` in [layout.js](../website/family-tree/js/layout.js) is the one lens for the wood, pins, names, trails, sight lines and picking. [camera.js](../website/family-tree/js/camera.js) holds the movements, which know nothing about the page. [The scene](../website/family-tree/js/scene.js) turns input into movements and chooses the subject.

- The camera faces a point, `x`, `y` and `z`, from a distance set by `zoom`. At zoom 1 the eye stands 4,300 units from the trunk. Zooming in brings it closer and widens the lens to nearly twice the angle, then keeps the lens and moves closer still. The branches never move.
- A gesture keeps its subject until the pointer moves away. `refocus` faces a new subject without changing the picture, so a new choice never makes the view jump. It does change `zoom`, so use the lens's `power` to decide how many names to show.
- Turning is about the trunk from afar and about the subject up close, with a blend in between.
- Everyone in a generation shares one height. Up close the eye rests between two generations, below the crown or above the roots, so that relatives at different depths don't line up in a row.
- Leaves and twigs stop growing on screen from 800 units inward and shrink away just in front of the eye. Limbs there dissolve. The sight lines apply the same sizes and distances, so change them together with both renderers.
- The haze, the clearing and the center of the view ease after a change. Reduced motion applies every change at once.

## The place

The tree stands in Zion Lutheran Cemetery outside Eureka, on a clear afternoon in mid-September at about half past five. [place.js](../website/family-tree/js/place.js) holds the landscape as plain numbers, [prairie.js](../website/family-tree/js/prairie.js) draws it and [air.js](../website/family-tree/js/air.js) has the light, sky and haze that the tree shares. The landscape turns with the tree and works from any camera position outside the graves. It loads no pictures or models.

| Part | Basis |
|---|---|
| Position | An index of the cemetery puts it in Section 2, T126N R73W, [about two-thirds of a mile south of Eureka](https://sdgenweb.atwebpages.com/mcpherson/Cemetery_Photos/zion_lutheran_cemetery.html). [The federal place-name listing](https://topoquest.com/place-detail.php?id=1266942) gives 45.757° N, 99.626° W. The church is a separate place, in town. |
| Rise and fall of the land | Elevations from the USGS 3D Elevation Program, averaged on ten rings |
| Lakes, spruce row, 10th Street | USGS aerial imagery, placed by eye |
| Water tower | Bearing and distance worked out from its [coordinates](https://www.waymarking.com/waymarks/WM937J_Watertower_Eureka_South_Dakota). Its shape is simplified. |
| Grain elevator | Bearing and distance measured on USGS aerial imagery. Its shape and the smaller one beside it are imagined. |
| Kinds of marker, gravel lane, sign over the gate | Photographs in the cemetery index. The sign is seen from inside, so its lettering doesn’t show. |
| Plots of 16½ feet | The size set in 1894, in the [jubilee book](../research/sources/dakota/eureka-1887-1937.md) |
| Sun | Its position for the date, hour and latitude |

The rest is imagined: the tree itself, the place, shape and color of every stone, the houses, trees and steeple in town, the fields and the weather. No stone has an inscription or stands for a known grave. Distances are shortened and the town is narrower than it would look. The hill falls away on every side, which keeps the horizon below the names. In the survey the ground near the cemetery is almost level. It drops about 10 meters to the lakes in the west and rises a little toward the town.

That David and Gottlieb lie here comes from the site author’s own visit. The burial index and the newspaper report in the research collection don’t name a cemetery for either of them.

The USGS data is in the public domain. The photographs were only looked at, and nothing was copied from them. Don’t add a real name or a recognizable stone without a photograph that supports it and permission to use it.

To review the landscape, open the page and use the arrows beside the branch name. Each stop faces a fixed direction:

| Branch | Looking | What to check |
|---|---|---|
| Karl | north-northeast | Eureka left of the trunk |
| Johann Michel | east | The gate and 10th Street |
| Ernst | south-southeast | Open prairie |
| Christian | southwest | Toward the sun, with the stones in shade |
| Johann | west-northwest | Spruces and lakes |

The breeze moves only the grass. It starts to fade nine seconds after the last movement. About five seconds later the page stops drawing. Reduced motion leaves the breeze out. A device that can’t keep up loses some of the grass, then all of it.

## How names keep their places

[Name placement](../website/family-tree/js/labels.js) remembers where each name sits beside its pin. A name stays there while the tree turns and moves when it runs into another name, a named person’s pin, a control or the edge of the view. It then takes the nearest free spot. Once the view rests, a name may also step off an unrelated pin. Names that lose their space or go behind a limb fade out.

- New names need more room, a clearer sight line and slightly more zoom than names already showing. The difference keeps a small turn from switching a name on and off.
- New names wait until the view pauses or the pins have moved a fair distance. Allegra’s line, the five sons and the selected family return as soon as their pins are clear. During a fast spin nobody else arrives. A name that was up earlier has an edge over one of similar rank.
- The selected path and close family go first. Other names make way for the one under the pointer, a finger or keyboard focus. If that name turns out of view, keyboard focus returns to the tree.
- A flight to a person or a set view ends with a fresh arrangement, so **Reset view** always returns the names to the same places.
- Two people shown with the same name get their dates. Someone without dates gets a parent or spouse instead. If there is no room beside a name already up, only the new one gets them.

[The scene](../website/family-tree/js/scene.js) decides who can be named, their rank and their wording. The placement code works from positions on screen and has no knowledge of the camera. The constants at the top of the file set the timing and margins.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the publication cutoff, reachability, heights, sector boundaries, occlusion, the viewing angle for every person, how often names change during a slow drag, and how the camera approaches, turns, backs out and flies. They also check that the roots meet the ground and the horizon stays below the names. Check both renderers, day and night, a complete turn, touch controls, branch isolation and search on desktop and phone layouts after changing the camera or geometry.
