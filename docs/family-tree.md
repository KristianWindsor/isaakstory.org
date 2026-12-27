# Editing the Isaak family tree

Run `php -S localhost:8000 -t website website/index.php` and open [the tree](http://localhost:8000/family-tree/). The [chart comparison](../research/dossiers/topics/isaak-family-tree.md) explains how the lines were read and which questions remain open.

## Make a correction

Edit [family.json](../website/family-tree/data/family.json). Search the page for a name or entry ID. The panel heading shows that ID. Keep existing IDs stable: `/family-tree/#person/c207` opens David, and an [encyclopedia article](history.md) with `tree: c207` gets a link in his panel. For new people use a unique descriptive ID such as `gottlieb1872`. Each entry is one object in `people`. Sibling order on the page follows the file unless a family has an explicit list in `chartOrder`. The sheet sends several branches to separate sections in the transcription. These lists restore the order at the forks.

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

The branch name opens a focused view. Double-click a limb, double-tap a name or use **Focus on this branch** in a profile to isolate a smaller family. A person without descendants opens the nearest parent’s branch. **Browse** lists the whole group by generation, including people on the far side. **Whole tree** returns to the overview. Search still covers all families and leaves focus mode when necessary.

Selecting a person turns the relevant branch toward the viewer. The camera considers sight lines to the person and their immediate family while framing the route from the root. For a spouse the final step is a marriage. The [pulse](../website/family-tree/js/trail.js) follows the visible sections twice. Reduced motion skips the pulse, glide and camera animation. When two relatives are on opposite sides of the trunk, use **Turn toward** in the connection panel to change sides. The panel lists every step even when the tree hides part of the route.

## How visibility works

The [layout](../website/family-tree/js/layout.js) assigns each generation a fixed height and divides the circumference among the five branches. Each gets a minimum span and a share of the remaining angle based on family size. The camera uses perspective, so relatives at the same height can appear a little higher or lower on screen. The generation guides follow the visible groups.

The [wood and leaves](../website/family-tree/js/wood.js) share their positions with the family graph. Decorative twigs do not add generations. The [WebGL renderer](../website/family-tree/js/mesh.js) uses the existing Three.js module and [procedural bark](../website/family-tree/js/bark.js). Turning the tree changes illumination. The wood stays opaque. The leaf button switches between blue and natural bark. The [Canvas fallback](../website/family-tree/js/paint.js) uses simpler shading and approximate depth ordering.

The [sight-line test](../website/family-tree/js/sight.js) intersects the camera ray with the model triangles. A marker may sit on its own fork. Intervening branches and foliage block the marker, label and click target. The [view rules](../website/family-tree/js/branches.js) show names on the near side of the current family, dots in the middle distance and neither at the back. The same visibility checks apply after a search.

## How names keep their places

[Name placement](../website/family-tree/js/labels.js) remembers where each name sits beside its pin. A name stays there while the tree turns and moves when it runs into another name, a named person’s pin, a control or the edge of the view. It then takes the nearest free spot. Once the view rests, a name may also step off an unrelated pin. Names that lose their space or go behind a limb fade out.

- New names need more room, a clearer sight line and slightly more zoom than names already showing. The difference keeps a small turn from switching a name on and off.
- New names wait until the view pauses or the pins have moved a fair distance. Allegra’s line, the five sons and the selected family return as soon as their pins are clear. During a fast spin nobody else arrives. A name that was up earlier has an edge over one of similar rank.
- The selected path and close family go first. Other names make way for the one under the pointer, a finger or keyboard focus. If that name turns out of view, keyboard focus returns to the tree.
- A flight to a person or a set view ends with a fresh arrangement, so **Reset view** always returns the names to the same places.
- Two people shown with the same name get their dates. Someone without dates gets a parent or spouse instead. If there is no room beside a name already up, only the new one gets them.

[The scene](../website/family-tree/js/scene.js) decides who can be named, their rank and their wording. The placement code works from positions on screen and has no knowledge of the camera. The constants at the top of the file set the timing and margins.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the publication cutoff, reachability, heights, sector boundaries, occlusion, the viewing angle for every person and how often names change during a slow drag. Check both renderers, a complete turn, touch controls, branch isolation and search on desktop and phone layouts after changing the camera or geometry.
