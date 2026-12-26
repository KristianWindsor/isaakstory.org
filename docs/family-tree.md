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

Exclude anyone born in 1930 or later unless a source documents their death. Keep uncertain recent cases out when the chart lacks a reliable birth year. An early household may have enough evidence to identify a person as historical without a precise date. Review the evidence for each spouse separately. Keep omitted people out of the JSON, including anonymous placeholders, and out of profile text.

The numeric part of a `c` ID locates a line in the original transcription. Suffixes `a` and `b` split unnamed groups, `s` and `t` indicate spouses and `r` marks a spouse added from research.

## Reading the branches

The first ID in `line` is the root. The remaining IDs follow Karl’s branch to Allegra. The tree presents Michael Andreas Isaak as one person. His profile retains the differing accounts of Johann Michel and Andreas. The five links upward from this root are tentative.

The [layout](../website/family-tree/js/layout.js) gives each generation a fixed height. The five main limbs occupy sectors around the trunk. Siblings share a branch and their placement is deterministic. Any overlapping branches in a particular view can be separated by rotating. Use the count below the title to limit visible generations. Reset view restores them all.

[Wood geometry](../website/family-tree/js/wood.js) follows the same paths as the relationship graph. Additional forks, roots and leaves are decorative. The [WebGL renderer](../website/family-tree/js/mesh.js) uses the existing Three.js module and [procedural bark](../website/family-tree/js/bark.js). The leaf button changes the material without moving anyone. A [Canvas renderer](../website/family-tree/js/paint.js) uses the same positions when WebGL 2 is unavailable.

Selecting a person lights their route from the root. For a spouse the last step is a marriage. A dotted path through an omitted parent spans two generations. The [pulse](../website/family-tree/js/trail.js) moves along the highlighted route twice and stays off when the browser requests reduced motion.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the publication cutoff, reachability, heights, radial distribution, roots, routes and geometry. Check rotation, pan, pinch, labels, the two materials and path highlighting on desktop and phone layouts after changing rendering code.
