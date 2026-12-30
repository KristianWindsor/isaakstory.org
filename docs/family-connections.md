# Family connections

Open `/family-tree/#connect/c211,c60,c338` to try a cross-branch comparison.
These are public entries in the tree. A selected ancestor stands for that entry
alone. No relationship to an unlisted descendant is implied.

The record-supported steps from c211 reach c117. The route from c60 reaches
c58 on the family chart. The route from c338 reaches c297 using both kinds
of links. In all three lines the next step is uncertain. The root represents
two unresolved traditions, so the comparison cannot name a common ancestor.

For a shared couple, try `/family-tree/#connect/c211,c222,alice1921`.
The first and third lines share the stretch from c210 to c207 and up to
both parents of c207. The second line reaches the same couple through c220.

## Reusing the comparison in a chart

Use `js/connections.js` alongside `js/family.js`. Neither needs the DOM,
the 3D layout or a camera. Use the same tree instance for the entire comparison.

```js
import {familyTree} from './family.js';
import {parseConnection, groupConnection, describeConnection, connectionHash} from './connections.js';

const tree = familyTree(data);
const saved = parseConnection(tree, location.hash);
if (saved?.chart) {
    const group = groupConnection(tree, saved.people);
    const {title, detail} = describeConnection(group);
    const returnHash = connectionHash(group.people);
}
```

- `parseConnection` returns `null` for unrelated fragments, including
  `#person/`. Handle `saved.error` before drawing anything. A malformed,
  duplicate or unavailable selection has no `people`. A valid link returns
  `{people, chart}`. Use `connectionHash(people, true)` for the `/chart` suffix.
  The tree currently opens the comparison for either form.
- `group.people` and `group.lines` follow URL order. Each line starts at
  `line.person`. Each array in `line.routes` follows consecutive graph steps
  to one junction. A null route indicates a missing connection.
- `line.steps` lists each edge once within that line. Use `from`, `person`,
  `role`, `edge` and `possible` to draw it. Two parents can have the same
  child, so use `from` even when it differs from the preceding row.
  `line.limit` is the first disputed or marriage step, if any. Its `from`
  marks the end of the uninterrupted ascent. `evidence(edge)` gives the
  label, including any omitted parent. A gap counts as two generations.
- `group.nodes` and `group.edges` are the union. `group.members.get(edge)`
  lists the one-based line numbers using that step. The extra marriage
  edge `group.couple`, when present, joins shared parents and is separate
  from the steps of descent.
- Only `group.ancestors` identifies nearest shared ancestors, including a
  selected person in direct descent. These paths use parent and grandparent
  links without disputed steps. Some links rely on the family chart alone.
  An empty array means there is no established shared ancestor in the data,
  even if the displayed routes meet. Those routes use a certain marriage
  before a disputed ancestor. Check `group.connected` before drawing
  a complete connection and use `group.kinship` only when populated.
