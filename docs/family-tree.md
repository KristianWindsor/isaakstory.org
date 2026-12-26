# Editing the Isaak family tree

Run `php -S localhost:8000 -t website website/index.php` and open [the tree](http://localhost:8000/family-tree/). The [chart comparison](../research/dossiers/topics/isaak-family-tree.md) explains how the lines were read and which questions remain open.

## Make a correction

Edit [family.json](../website/family-tree/data/family.json). Search the page for a name or entry ID. The panel heading shows that ID. Keep existing IDs stable. For new people use a unique descriptive ID such as `gottlieb1872`. Each entry is one object in `people`. Sibling order on the page follows the file unless a family has an explicit list in `chartOrder`. The sheet sends several branches to separate sections in the transcription. These lists restore the order at the forks.

- `name` gives the display name. Keep distinct entries for namesakes. Use `aliases` for other searchable forms. Preserve the uncertainty of a partial name.
- `parents` lists the parents identified by the evidence. The first entry anchors the branch in space. List a spouse separately with `partner` referencing the other person. Add the spouse to a child’s parents only where the relationship is supported.
- `grandparents` is reserved for a documented grandchild whose parent cannot be shown. It spans two generations and produces a dotted branch. Never enter the grandparent as a parent.
- `link` describes the relationship to those parents or that partner. Omit it for an ordinary chart reading. Use `record` with supporting `sources` for corroborated links. Use `possible` and explain the doubt in `note` for disputed or tentative readings. Dates have their own uncertainty, independent of this field.
- `alternative` identifies a competing father where the chart lists one father. Both links must remain tentative while the choice is open. For Karl and the younger Johann Michel the competing father is Andreas. The route finder cannot use a shared candidate child to join the two men.
- `born`, `died`, `birthplace`, `deathplace` and `bio` are optional text. Keep doubtful dates marked with a question mark. Use `mark` only if the written generation differs from the one implied by descent. Add citations by key to the top-level `sources` object, then reference those keys in the person’s `sources` array.
- `photo` selects a captioned image in the site gallery. The filenames and descriptions are in [main.js](../website/family-tree/js/main.js). Use `portrait` for a link to a collection holding pictures. Check identifications and publication rights before adding photographs.

## Who appears

Exclude anyone born in 1930 or later unless a source documents their death. Keep uncertain recent cases out when the chart lacks a reliable birth year. An early household may have enough evidence to identify a person as historical without a precise date. Review the evidence for each spouse separately. Keep omitted people out of the JSON, including anonymous placeholders, and out of profile text.

The numeric part of a `c` ID locates a line in the original transcription. Suffixes `a` and `b` split unnamed groups, `s` and `t` indicate spouses and `r` marks a spouse added from research.

## Reading the branches

The `line` array runs from Karl to Allegra. The first pair of candidates comes from Karl’s parent links. The [layout](../website/family-tree/js/layout.js) follows the sheet from the base upward. It lays out the five principal branches in order, groups siblings at each height and bends the tiers into a crown. Depth varies by family. Rotating and zooming move the camera around the fixed 3D branches. The straight-on view uses parallel projection to keep generations aligned.

Select the count under the page title to show successive generations. The same positions are used at each step. Searching for someone beyond the current limit reveals their generation. Reset view returns to the entire tree.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the cutoff, source references, disputed routes, skipped generations, branch order and intersections in the opening projection. Check both phone and desktop views when changing the camera or labels.
