# Editing the Isaak family tree

Run `php -S localhost:8000 -t website website/index.php` and open [the tree](http://localhost:8000/family-tree/). The [chart comparison](../research/dossiers/topics/isaak-family-tree.md) explains how the lines were read and which questions remain open.

## Make a correction

Edit [family.json](../website/family-tree/data/family.json). Search the page for a name or entry ID. The panel heading shows that ID. Keep existing IDs stable: `/family-tree/#person/c207` opens David, and an [encyclopedia article](history.md) with `tree: c207` gets a link in his panel and a mark in the search results, and his name appears early and underlined on the tree. For new people use a unique descriptive ID such as `gottlieb1872`. Each entry is one object in `people`. Children follow the order of the file unless a family has an explicit list in `chartOrder`. The sheet sends several branches to separate sections in the transcription. These lists restore the order at the forks. A child who isn’t listed comes before the others. The place of an added child with a large family shifts the whole crown, so choose one that passes `scripts/check-family-tree.mjs`. The immediate family in the panel goes by year of birth instead, with undated people last in that same order.

- `name` gives the display name. Keep distinct entries for namesakes. Use `aliases` for other searchable forms. Preserve the uncertainty of a partial name.
- `parents` lists the parents identified by the evidence. The first entry anchors the branch in space. List a spouse separately with `partner` referencing the other person. Add the spouse to a child’s parents only where the relationship is supported.
- `grandparents` is reserved for a documented grandchild whose parent cannot be shown. It spans two generations and produces a dotted branch. Never enter the grandparent as a parent.
- `link` describes the relationship to those parents or that partner. Omit it for an ordinary chart reading. Use `record` with supporting `sources` for corroborated links. Use `possible` only when the relationship itself is in doubt, and explain why in `note`. An unknown name or a disputed date alone doesn’t make a relationship doubtful.
- `accounts` preserves the two historical readings under the single Michael Andreas entry. Keep conflicting dates and places in the individual accounts. Search terms for both readings belong in `aliases`.
- `born`, `died`, `birthplace` and `deathplace` are optional text. Give the most precise date the records support. Use `c.` for estimates and reserve `?` for genuinely doubtful readings. Use `mark` only if the written generation differs from the one implied by descent.
- Write the optional `bio` in [plain statements about the person](history.md#tell-what-happened). Reserve `note` for a conflict in the records or a `possible` relationship. Explain it in a sentence or two. Both fields can [link to other people and articles](history.md#links-from-the-rest-of-the-site).
- Add citations by key to the top-level `sources` object, then reference those keys in the person’s `sources` array.
- `photo` selects a captioned photograph from `website/img/photos/`. The filenames and descriptions are in [main.js](../website/family-tree/js/main.js). Use `portrait` for a link to a collection holding pictures. Check identifications and publication rights before adding photographs.

## Who appears

The current public tree ends with generation six. It omits the two seventh-generation entries who died in adolescence to protect their close relatives. Exclude anyone born in 1930 or later unless a source documents their death. Keep uncertain recent cases out when the chart lacks a reliable birth year. An early household may have enough evidence to identify a person as historical without a precise date. Review the evidence for each spouse separately. Keep omitted people out of the JSON, including anonymous placeholders, and out of profile text.

The numeric part of a `c` ID points to the line in the [1952 chart transcription](../research/sources/dakota/isaak-family-tree-1952.md) as preserved in [the original revision](https://github.com/KristianWindsor/isaakstory.org/blob/dff1c2c69b42d3ec13a23697f604b2600c8bab98/research/sources/dakota/isaak-family-tree-1952.md). Keep the IDs stable if the Markdown changes. Suffixes `a` and `b` split unnamed groups, `s` and `t` indicate spouses and `r` marks a spouse added from research.

When a reading changes, check the name, spouse, dates, aliases and profile notes together. Match the branch and household before changing a namesake. Keep documented variants searchable and remove transcription errors. Recheck the publication cutoff before updating the public file. The complete chart stays in the research collection.

## Reading the branches

The first ID in `line` is the root. The remaining IDs follow Karl’s branch to Allegra. The tree presents Michael Andreas Isaak as one person. His profile retains the differing accounts of Johann Michel and Andreas. The five links upward from this root are tentative.

A spouse can have a family of their own. Keep the marriage on the spouse’s entry and add their parents there, as for Louise Schulz. Their family joins the same sector through the marriage. The older generation sits one level below the spouse. The path from the trunk follows the marriage and runs down the limb to the parents. The connection finder still uses the recorded parents for descent.

Someone can also descend from one branch and marry into another, as Eldor Bohrer did. Enter both `partner` and `parents`. They stand beside their spouse. If that is no higher than their own parents, no limb joins them and the close view of either leaves the other out. The panel still lists them, and the connection finder draws a line between them.

## Turning and focusing the tree

Drag sideways to spin the tree on its vertical axis. A quick drag coasts briefly. The arrows beside the current branch name turn to the next of the five families. Hold Shift or choose the pan tool to move across the tree. Zoom with the wheel, pinch gesture or + and − buttons.

Zooming in walks toward whatever is under the pointer or fingers. Turning then goes around that person or fork, and dragging pans to a neighbor. The + button and key move toward the name with keyboard focus, or else the person nearest the center. Zooming out returns to the whole tree or the family in focus. **Reset view** and the Home key go straight there.

The branch name opens a focused view. Double-click a limb, double-tap a name or use **Descendants** in a profile to isolate a smaller family. Double-tapping a person without descendants opens the nearest parent’s branch. **Browse** lists the whole group by generation, including people on the far side. **Whole tree** returns to the overview. Search still covers all families and leaves focus mode when necessary.

Selecting a person moves in on their [immediate family](#the-immediate-family). **Ancestors** in the panel turns the branch toward the viewer and frames the route from the root. For a spouse the final step is a marriage, so the button carries the partner’s name instead. The [pulse](../website/family-tree/js/trail.js) follows the visible sections twice. Reduced motion skips the pulse, glide and camera animation.

Use **Find connection** to compare two people and **Add person** to include more. Select a numbered name to inspect one line, then **Fit all** to see the group again. The panel lists every step even when the tree hides part of the route. **Copy link** shares the [selected entries](family-connections.md).

## The immediate family

Choosing a name, a pin or a search result shows that person’s recorded parents, siblings, partners and children at the fork that joins them. The color of a name, its pin and its limb tells the relation, as in the panel and in the key at the bottom left. The leaves, the twigs and the rest of the tree fade back. The branches never move.

- `household` in [family.js](../website/family-tree/js/family.js) is the only source of these relations, for the tree and the panel alike. Siblings share at least one recorded parent. Never infer a relation, or the sex of a relative, from a name.
- A question mark, dashes and a hollow pin mark a link entered as `possible`. The [panel](../website/family-tree/js/card.js) counts those people apart from the known ones and says when only one parent is recorded. It never calls a list complete.
- [kin.js](../website/family-tree/js/kin.js) decides which limbs belong to the family and where to stand. It tries angles all around at several heights, arranges the names for the best of them with the same code that places them on arrival, and keeps the view that names the most people. Parents count for more than partners, then come siblings and children. Turning costs a little, so moving to a sibling hardly turns the tree.
- Relatives in one generation stand at one height. The raised eye opens that row into a ring.
- Keep this view calm. A large family has more than twenty names, so each stands alone, without dates or a repeated “Sibling”. Pointing at one or reaching it with Tab spells out the relation and dates. Screen readers always hear them. Only the limb of the selected person is fully lit.
- The panel lists one relative per row. A spouse’s group includes only children who name both people as parents. Other children have a separate list. **Relationship evidence** shows which links rest on the chart alone.
- **Siblings** starts closed and stays open when a reader follows a sibling. The selected person keeps a place in birth order but doesn’t count as a sibling. Pointing at someone in the panel, or reaching them with Tab, rings them in the tree even when they are hidden or off screen.
- Leaving a panel notes its camera, the people it lit, the branch in focus and the generations. The back arrow brings all of them back, and finally the tree as it was before anyone was selected.

## How visibility works

The [layout](../website/family-tree/js/layout.js) assigns each generation a fixed height and divides the circumference among the five branches. Each gets a minimum span and a share of the remaining angle based on family size. The camera uses perspective, so relatives at the same height can appear higher or lower on screen. The generation guides follow the visible groups. Up close they mark where each level crosses the subject.

The [wood and leaves](../website/family-tree/js/wood.js) share their positions with the family graph. Decorative twigs do not add generations. The [WebGL renderer](../website/family-tree/js/mesh.js) uses the existing Three.js module and [procedural bark](../website/family-tree/js/bark.js). Turning the tree changes illumination. In evening light, limbs on the far side pale toward the sky behind them. The wood is opaque, except around an immediate family, where leaves, twigs and other limbs fade. Those are drawn last and skip every pixel that shows the family, so they never cover a relative. The hill still hides what is behind it. The leaf button switches to nightfall and the blue tree. The [Canvas fallback](../website/family-tree/js/paint.js) uses simpler shading and approximate depth ordering.

The [sight-line test](../website/family-tree/js/sight.js) intersects the camera ray with the model triangles. A marker may sit on its own fork. Intervening branches and foliage block the marker, label and click target. The [view rules](../website/family-tree/js/branches.js) show names on the near side of the current family, dots in the middle distance and neither at the back. Up close they show the people around the subject from any side. The same visibility checks apply after a search. In a close view of an immediate family only that family’s own limbs can hide anyone, never a leaf. A relative behind one keeps their name and gets a faint, dashed pin.

## How the camera moves

`projection` in [layout.js](../website/family-tree/js/layout.js) is the one lens for the wood, pins, names, trails, sight lines and picking. [camera.js](../website/family-tree/js/camera.js) holds the movements, which know nothing about the page. [The scene](../website/family-tree/js/scene.js) turns input into movements and chooses the subject.

- The camera faces a point, `x`, `y` and `z`, from a distance set by `zoom`. At zoom 1 the eye stands 4,300 units from the trunk. Zooming in brings it closer and widens the lens to nearly twice the angle, then keeps the lens and moves closer still. The branches never move.
- A gesture keeps its subject until the pointer moves away. `refocus` faces a new subject without changing the picture, so a new choice never makes the view jump. It does change `zoom`, so use the lens's `power` to decide how many names to show.
- Turning is about the trunk from afar and about the subject up close, with a blend in between.
- Everyone in a generation shares one height. Up close the eye rests between two generations, below the crown or above the roots, so that relatives at different depths don't line up in a row.
- Leaves and twigs stop growing on screen from 800 units inward and shrink away just in front of the eye. Limbs there dissolve. The sight lines apply the same sizes and distances, so change them together with both renderers.
- The haze, the clearing and the center of the view ease after a change. Reduced motion applies every change at once.

## The place

The tree stands on the hill of Zion Lutheran Cemetery outside Eureka, on a late summer evening, as if nobody had settled there yet. The highest ground inside the cemetery is under the trunk, at 45.7569° N, 99.6261° W. The [cemetery dossier](../research/dossiers/places/zion-lutheran-cemetery-eureka.md) has the history of the place, a measured plan and the evidence that David and Gottlieb are buried there.

[place.js](../website/family-tree/js/place.js) holds the landscape as plain numbers, [prairie.js](../website/family-tree/js/prairie.js) draws it and [air.js](../website/family-tree/js/air.js) has the sky, light and haze that the tree shares. The landscape turns with the tree and works from any camera position.

| Part | Basis |
|---|---|
| Shape of the land, `js/land.js` | Within 700 m, ground points from the [USGS lidar survey](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/SD_CentralNorth_D22/) of 2022. Beyond that, to 15 km, the USGS 3D Elevation Program at 30 m. Heights and distances are true to scale, apart from the slope described below. The bank of Tenth Street, 88 to 128 m east of the tree and up to 2 m high, is leveled between the ground on either side. |
| Lakes, `img/lakes.webp` | Outlines from USGS aerial imagery, unrolled by bearing and distance. Gaps where roads cross the water were closed, and small ponds left out. |
| Sky, [clouds.webp](../website/family-tree/img/clouds.webp) | Original panoramic artwork. Six overlapping views of a passing storm, with the weather near Eureka as a reference. |
| Grass, its colors and the tree | Imagined |

The USGS data is in the public domain. Everything else was made for this site.

Nothing that people have added is shown: no town, roads, fields, planted trees or gravestones. Don’t add a real name or a recognizable stone without a photograph that supports it and permission to use it.

The ground falls away by about 6 m in every 100 on all sides, which the real hill doesn’t. The slope keeps the horizon under the names. Since it is even, the swells keep their shape and nothing is hidden or uncovered by it.

The sky goes around once. Both renderers use the same panorama. North is at the join, east a quarter of the way across. The bottom edge meets the horizon. The rows run evenly in the tangent of the angle above it, up to 0.4 at the top. The upper edge fades into blue for views high in the crown. The sun is just above the western horizon at a bearing of 285.5° and an elevation of 0.83°. The same direction lights the wood, leaves and hill and sets the tree’s shadow.

The full panorama is the master. When replacing it, check the join at north, the disk of the sun against `sun` in [place.js](../website/family-tree/js/place.js) and the heights against `top` and `bottom` in [air.js](../website/family-tree/js/air.js). Make the mobile copy with ImageMagick.

```sh
magick website/family-tree/img/clouds.webp -resize 7168x -strip -quality 89 -define webp:method=6 website/family-tree/img/clouds-small.webp
```

To rebuild `js/land.js`, measure from the point above on the UTM grid (zone 14N, 451304 E, 5067232 N). `relief` has 360 bearings on each ring in `radii`, clockwise from north, as signed bytes. Each is the change from the ring inside, in steps of 10 cm, or 40 cm from 1,000 m outward. Level the road’s bank before encoding. In `lakes.webp` the columns run from north through east and the rows from 60 m to 15 km by the logarithm of the distance.

To review the landscape, open the page and use the arrows beside the branch name. The land and the sky should turn together. Each stop faces a fixed direction. On a narrow screen, drag a little to see the edges of each view.

| Branch | Looking | What to check |
|---|---|---|
| Karl | north-northeast | Clear sky on the left, a sunlit thunderhead and a curtain of rain on the right |
| Johann | west-northwest | The low sun under streaks of gold, shining through the seed heads |
| Christian | southwest | Rain hanging from a dark shelf over a bright horizon |
| Ernst | south-southeast | A sweep of pink cirrus against open blue |
| Johann Michel | east | The shadow of the storm giving way to violet and rose |

With WebGL, gusts travel east through the grass, lifting a few seeds. High clouds drift a little, and broad shadows cross the distant hills. The sun and the horizon stay put. Up close the grass loses contrast so the names stand out. The breeze starts to fade nine seconds after the last movement. About five seconds later the page stops drawing. Reduced motion and the Canvas fallback leave the scene still. A device that can’t keep up loses some of the individual stalks, then all of them.

## Who is named first

The whole tree has room for about fifteen names on a computer and nine on a phone, so it chooses. `namedFrom` and `claim` in [branches.js](../website/family-tree/js/branches.js) set the rules, and the tree tests use the same two functions.

- Each person is named once the camera comes close enough. The overview names the root, the five sons, Allegra’s line, the heads of large families, the top generation, everyone with an encyclopedia article and all of a branch with only a few people, such as Ernst’s. Parents of smaller families, then spouses, then people without descendants follow as the view moves in. A family in focus can be named at any distance.
- When names compete for room, the root, the five sons, Allegra’s line and the people with an article have the strongest claim. A photograph, a written `bio` and a large family each add a little. The view adds how squarely a name faces the reader and how near the middle it is, so an ordinary relative in the middle can still win over someone with an article at the edge.
- A placeholder such as “Unnamed spouse” keeps its pin. It is named only in the close view of its family, on a connection or under the pointer. Begin such an entry’s `name` with “Unnamed”. A partial or doubtful name, such as “Edith” or “Gladys Sierwald?”, counts as a name.
- The tree reads the articles from `/history/index.json` before it starts, so a new article changes the order without any edit here. If the list takes longer than one and a half seconds, the tree starts without it. An underline marks those names, and the help panel explains it.

## How names keep their places

[Name placement](../website/family-tree/js/labels.js) remembers where each name sits beside its pin. A name stays there while the tree turns and moves when it runs into another name, a named person’s pin, a control or the edge of the view. It then takes the nearest free spot. Once the view rests, a name may also step off an unrelated pin. Names that lose their space or go behind a limb fade out.

- New names need more room, a clearer sight line and slightly more zoom than names already showing. The difference keeps a small turn from switching a name on and off.
- New names wait until the view pauses or the pins have moved a fair distance. Allegra’s line, the five sons and the selected family return as soon as their pins are clear. During a fast spin nobody else arrives. A name that was up earlier has an edge over one of similar rank.
- The selected person, path and close family go first. Other names make way for the one under the pointer, a finger or keyboard focus. If that name turns out of view, keyboard focus returns to the tree.
- A flight to a person or a set view ends with a fresh arrangement, so **Reset view** always returns the names to the same places.
- Two people shown with the same name get their dates. Someone without dates gets a parent or spouse instead. If there is no room beside a name already up, only the new one gets them.

[The scene](../website/family-tree/js/scene.js) applies `namedFrom` and `claim` to each view and decides the wording. The placement code works from positions on screen and has no knowledge of the camera. The constants at the top of the file set the timing and margins.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the publication cutoff, reachability, heights, sector boundaries, occlusion, the viewing angle for every person, how often names change during a slow drag, and how the camera approaches, turns, backs out and flies. They also check that the roots meet the ground and the horizon stays below the names. Check both renderers, day and night, a complete turn, touch controls, branch isolation and search on desktop and phone layouts after changing the camera or geometry.
