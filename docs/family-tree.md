# Editing the Isaak family tree

Run `php -S localhost:8000 -t website website/index.php` and open [the tree](http://localhost:8000/family-tree/). The [chart comparison](../research/dossiers/topics/isaak-family-tree.md) explains how the lines were read and which questions remain open.

## Make a correction

Edit [family.json](../website/family-tree/data/family.json). Search the page for a name or entry ID. The panel heading shows that ID. Keep existing IDs stable. For new people use a unique descriptive ID such as `gottlieb1872`. Each entry is one object in `people`. Its order on disk has no genealogical meaning.

- `name` gives the display name. Keep distinct entries for namesakes. Use `aliases` for other searchable forms. Preserve the uncertainty of a partial name.
- `parents` lists the parents identified by the evidence. The first entry anchors the branch in space. List a spouse separately with `partner` referencing the other person. Add the spouse to a child’s parents only where the relationship is supported.
- `link` describes the relationship to those parents or that partner. Omit it for an ordinary chart reading. Use `record` with supporting `sources` for corroborated links. Use `possible` and explain the doubt in `note` for disputed or tentative readings. Dates have their own uncertainty, independent of this field.
- `alternative` identifies a competing father where the chart lists one father. Both links must remain tentative while the choice is open. For Karl and the younger Johann Michel the competing father is Andreas. The route finder cannot use a shared candidate child to join the two men.
- `born`, `died`, `birthplace`, `deathplace` and `bio` are optional text. Keep doubtful dates marked with a question mark. Use `mark` only if the written generation differs from the one implied by descent. Add citations by key to the top-level `sources` object, then reference those keys in the person’s `sources` array.
- `photo` selects a captioned image in the site gallery. The filenames and descriptions are in [main.js](../website/family-tree/js/main.js). Use `portrait` for a link to a collection holding pictures. Check identifications and publication rights before adding photographs.

The `line` array runs from Karl to Allegra. The earliest candidates are derived from Karl’s parent links. The [layout](../website/family-tree/js/layout.js) gives a few large branches extra room. New relatives are placed automatically. If future evidence resolves the earliest generation, revisit the fork label and tests along with the links.

## Reading the family copy

The public file preserves positions for people who may be living, with `private: true` and no identifying fields. Keep private names and dates out of all public files and Git history. From the help button, a reader with the matching Markdown transcription can select it to see the fuller entries in memory. Reloading returns to the public edition. The reader does not upload the file or save it in browser storage.

The numeric part of a `c` ID locates the corresponding line in the original transcription. Suffixes `a` and `b` split unnamed groups, `s` and `t` indicate spouses and `r` marks a spouse added from research. The [reader](../website/family-tree/js/family.js) checks anchor entries and uses the fixed IDs to match the chart. A revised transcription with different line breaks would need a new mapping.

Run `scripts/check.sh` after changes. The [tree tests](../scripts/check-family-tree.mjs) cover the original positions, references, disputed routes, named branches, search and stable 3D layout. Check both phone and desktop views when changing the camera or labels.
