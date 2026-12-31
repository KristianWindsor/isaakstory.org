# Editing the Eureka reconstruction

Run `php -S localhost:8000 -t website website/index.php` and open [the town](http://localhost:8000/eureka/). Start with the [research dossier](../research/dossiers/places/eureka-south-dakota.md#reconstructing-the-town), [Sanborn sheets](../research/sources/dakota/eureka-sanborn-fire-insurance-maps-1893-1921.md) and [town plats](../research/sources/dakota/eureka-town-plats.md). The dates are snapshots. An outline’s first appearance could reflect a newly mapped block.

## Change a place

Visitors can bookmark a named place by year, for example [the store in October 1898](http://localhost:8000/eureka/#1898/store). Any other building goes by its ID in that survey, like [the Bank of Eureka](http://localhost:8000/eureka/#1898/market-229). Keep place IDs stable when editing a title. [Encyclopedia articles](history.md) name both kinds of ID under `eureka`, and the panel then links to the article. The stories, captions and tour can [link to articles](history.md#links-from-the-rest-of-the-site) too.

Find searches the published article titles as well as the places and the current survey. For a building without a place entry, give it a `name` in the survey file only when the records support that name for that year. Keep the surveyor’s `use` in the map details. In [1898](../website/eureka/data/1898.json), for example, both 201 and 229 Market say “Bank”. Their names were German Bank and Bank of Eureka. The [German Bank’s article](../website/history/first-national-bank-eureka.md) uses its later name.

The editable files are in [website/eureka/data](../website/eureka/data/). To change a house, locate its entry in `places.json` and follow the year’s building ID into the survey file. For example, in October 1898 Gottlieb’s lot is linked to `pfeffer-408` on sheet 2. November 1893 has no such link. Keep that gap unless you find evidence for it.

- `surveys.json` orders the surveys, sets the initial date and supplies the timeline text. Each year has an independent file of plans, railway lines, features, coverage and sheet alignments. [2026](#the-2026-file) is measured from the air and drawn by [its own code](#how-the-2026-town-is-drawn).
- `places.json` links stories to buildings by year. `spot` locates an area or a site beyond coverage. `always` lists years to mark a place without a building, such as the market. `pins` can override the short label by year. Name the site on the pin. If the original building may be gone, label the lot and explain what survives in `years`. `today` says where to look now, and every place needs it. `certainty` describes the family’s connection to the site. Distinguish ownership from occupancy. Use `years` for dated details and `model` for specific assumptions.
- Cite sources by key in `sources.json` with either a URL or a path from the repository root. Give photographs alt text, a caption and a credit. An optional `years` list limits when an image is shown. Check publication rights first.
- `town.json` holds the street grid, alleys and park. `since` is the first survey using a segment in the model. `today` is an approximate modern alignment. `lake` is the artificial lake west of town, with the shoreline on the key map of June 1921, whose east side was redrawn in 1939. The `lake` photograph corrects its south shore. It appears from the survey in `since` onward, and [the dossier](../research/dossiers/places/eureka-south-dakota.md#the-lake) gives the reasons. `pictured` lists trees, poles and lamps placed from photographs, with a height for each survey. `railway` carries the track past the edges of the surveys, traced from the lidar ([how](../research/dossiers/places/eureka-south-dakota.md#the-railway-beyond-the-surveys)). Each line starts where the surveys’ main track stops, and a year shows it from `since` until the year in `until`. [railway.js](../website/eureka/js/railway.js) joins it to the year’s own tracks out to `REACH`, about a mile north and south of Main, with rails, ties and the telegraph line. Beyond that, the lines marked `far` are painted on the ground to the horizon. `wires` lists the lines strung on the poles beside the track, each with its years and source. Two wires hang on a short crossarm, one on a pin at the pole top. `terrain.json` holds three nested grids from USGS 3DEP lidar (2022). Later earthworks are filled, and heights near matched photographs were adjusted by a few feet to agree with them. A camera’s height counts from the ground under it, so a change to the ground also moves cameras and floors. The model infers fields, wheel tracks, trees, traffic, weather and lighting.
- `continuity.json` lists the buildings that stand on more than one survey. [A script writes it](#one-building-through-the-years).
- `looks.json` specifies individual visual decisions, with reasons. An optional `sources` list cites pictures behind them. `pitch` sets a roof’s slope. [Heights measured in a photograph](#what-a-photograph-shows) go here too. The renderer supplies period finishes and a small set of custom structures, including the store in [landmarks.js](../website/eureka/js/landmarks.js).

For [buildings in the jubilee book](../research/dossiers/places/eureka-south-dakota.md#golden-jubilee-photographs), `jubilee.years` limits the model and its guide note to the matching surveys. The same ID can refer to different structures. Try the [wooden school](http://localhost:8000/eureka/#1898/school), then select 1913. The brick school uses the ID of an earlier wooden building next door.

`form` selects a function through `jubileeForms` in [landmarks.js](../website/eureka/js/landmarks.js). Set `viewFrom` to the bearing **from the building to the viewer**, clockwise from north in degrees. Both the initial view and **Walk here** use it. Give the book page and any uncertainty in `why`. A plate may carry the date of the building or the congregation. Check the surrounding text and the footprint before assigning a survey.

### Zion Lutheran Cemetery

Open [Zion in 2026](http://localhost:8000/eureka/#2026/cemetery) and choose **Drive from the church**. Follow 10th Street south, turn right on K Avenue and take the first left onto gravel. The gate is on the right at the middle drive. The car belongs to the ordinary traffic, so the button is available while it’s parked at the church.

[The plan](../website/eureka/js/cemetery-plan.js) starts at the middle drive on 10th Street. Its roads supply the ground textures, the ride’s street names, the dashboard and the dashed line between the aerial photographs. The [2022 USDA photograph](../research/dossiers/places/zion-lutheran-cemetery-eureka.md#measured-plan) covers the grounds beyond the edge of the 2025 photograph. The elevation samples in [ground.js](../website/eureka/js/ground.js) follow the [USGS grid](../research/dossiers/places/zion-lutheran-cemetery-eureka.md#terrain).

Harr gave one acre in March 1894. The [earlier scenes](../website/eureka/js/cemetery.js) use a rectangle ten by sixteen rods that includes the early burials in Block 2. Its boundaries and the route are estimates. The [directory](../research/sources/dakota/zion-lutheran-cemetery-eureka-isaak-entries.md) gives lot numbers. The [August 2026 views](../research/dossiers/places/zion-lutheran-cemetery-eureka.md#the-family-plots-in-august-2026) give the inscriptions, relative positions of the family stones and shape of the west tree line.

The model places the ISAAK monument 223 feet west and 252 feet south of the road at the middle drive. The nearby markers use offsets from that stone. The two central spruces follow the 2022 aerial. The stump in the later views doesn't establish which tree was cut. The small white shed follows older ground photographs and its position by the eastern trees is tentative.

## Match a photograph

Open [the 1892 wheat market over the 1893 survey](http://localhost:8000/eureka/#1893/photo/wheat). Drag across the granary at left, or press and hold the picture to see the town behind it. Check the door, roof ridge and post line against the [camera notes](../research/dossiers/places/eureka-south-dakota.md#photographs-and-camera-positions). In the town, look for a field camera or use **Photos**. The survey changes only if the current one is outside a view’s `years`. A link with an unsuitable year opens the first suitable one.

Each record in [views.json](../website/eureka/data/views.json) links a photograph to a `place` or mapped `building`, a `source` and one or more comparison surveys. Keep the photograph’s date and the confidence of the match separate. Use the same `src` as the place panel. The largest available scan opens from **Full photograph**.

- `size` is the width and height of the scan in pixels. The town lines up with it before the picture has loaded.
- `position` is east, south, then height above local grade in feet. `bearing` is clockwise from north. `pitch` is positive up and `roll` rotates about the camera’s local Z axis. All angles are in degrees.
- `fov` covers the height of the entire scan. `center` (default 0.5) and `shift` give the optical center as fractions from the left and top. Optional `print` bounds give left, top, width and height as fractions of that same scan. Adjust these to exclude a mount from the comparison without altering the source.
- A photograph may need a different camera in a second survey. In `cameras`, use the year as the key and give a `position` and `fov`. For Frey and Straub the 1898 plan moves the porch and narrows the front. The camera comes closer to stay clear of a pole, then takes in a wider angle. The 1893 comparison keeps the original fit.
- Every view gets a photographer. For one indoors (`inside`) or on a roof (`elevated`), `stand` is the height of the footing in feet and `stand_on` the building underneath. `boards` is the compass direction of planks laid level on a sloping roof. Without `stand_on` they become a platform on posts with a ladder, as at the mill. A photographer on a boxcar needs the car in the scene’s `rigs`, right under the tripod, and a `stand` of 13.03 feet, the top of its roof walk, as at the depot.
- A link starts just behind the photographer and moves up to the lens. For a roof it starts from `overlook` instead: a point in feet ahead, right and up from the lens (`from`), and the spot to look toward, in feet ahead and right. `narrow` does the same for a phone held upright. **Find the photographer** goes there too. Check the start, **Walk from here** and the close button in every linked survey.
- An optional `building` ID adds a comparison link to a specific mapped building, such as the raised granary in the wheat market photograph.
- Use `spots` in `places.json` for a year-specific alternative to a site’s `spot`. The 1893 wheat pin marks the probable yard in the photograph.

### How the photograph meets the town

There is one town and one camera. [viewfinder.js](../website/eureka/js/viewfinder.js) borrows the visitor’s camera, moves it to the lens and hands it back. [lens.js](../website/eureka/js/lens.js) turns a record into the lens for the whole window, so that the print’s rectangle shows what the calibrated camera saw and the town continues past its edges. `scripts/check-photographs.mjs` tests that arithmetic for every view at several window sizes.

- The camera travels only along a short, clear path. From farther away, through a building, after a turn of more than about 115° or with reduced motion, the views dissolve.
- The photographer, passing traffic and other pictures’ groups leave the scene while a photograph is open. `stage()` decides this afresh every frame, so nothing needs putting back.
- Closing returns to the visitor’s earlier place. **Walk from here**, a movement key or a drag beside the picture goes on from next to the tripod.
- Other controls can call `album.open(view, year)`, `album.close()` and `album.close('walk')`, in any order. The year is optional. `close` hands the controls back before it returns, though the camera may still be gliding. `album.dialog` is open exactly while a photograph is, and fires `close` a moment later.

### What a photograph shows

Open [Main Street in 1913](http://localhost:8000/eureka/#1913/photo/main-west) and press and hold the picture. The awnings and the heights of the fronts come from it. The survey files keep what the map says, so put a measurement here instead, with a `why`. Give it to every survey in which the same building stands, so that a shop or an elevator doesn’t change shape from year to year:

- **Shopfronts.** In `looks.json`, `cornice` gives the top of a front for each survey and `awning` a canvas awning (`top`, `edge` and how far `out`). Both are feet above the ground at the front. `floors` draws upstairs windows where a map counts one storey but a picture shows two. `until` ends a color with the last survey before another building took the place.
- **Elevators and plain gabled buildings.** `measured` gives the `eaves`, roof `pitch` and `top` of the cupola, in feet above the ground at the middle of the body. Give the height of the `ridge` instead of the `pitch` where one map draws the body deeper than another. `cupola` moves its middle, and `turned` runs its ridge the other way. `plan` is a single outline for a body and sheds under one roof. A granary that a photograph shows with a cupola gets the `kind`, `tower` and `eaves` of an elevator, and a `note` that says so.
- **Trees, poles and lamps.** Add them to `pictured` in `town.json`. A `lamp` is a lantern on a post and a `standard` has a globe. Carry a row of lamps to its end. `guard` is the height of the slats around a young tree, `arm` the width of a crossarm and `head` the size of a lantern.
- **Bell turrets.** `bells` in `looks.json` puts a small open turret on a roof, with its place, `top` and width.
- **One tree in every year.** A tree keeps its limbs from survey to survey, and only its height and leaves change. `wide` sets the spread of the crown, `forks` how often the limbs divide and `lean` how far the trunk tips. `bare` keeps a tree without leaves in every season, for one that its photograph shows in winter.
- **The town stays the same.** Opening a photograph brings its people and wagons and nothing else. Buildings, trees and lamps never change for it. If no survey matches, choose the year that fits best. A building that went up soon after that survey can stand there for good. Copy it from the next survey, list the photograph and the map in `added`, as keys of `sources.json`, and explain it in a `note`, which the building’s panel shows. Two elevators in 1893 came about this way, because the elevator row was photographed between the maps of 1893 and 1898. Let the view’s `text` say what still differs.

### People and things in a photograph

[scenes.json](../website/eureka/data/scenes.json) sets out who and what stood in front of each camera, one scene per view. Its `about` line explains the vocabulary, and `why` says what each group is based on. To place someone, find where their feet touch the ground in the photograph and follow that line of sight from the estimated viewpoint down to the street. Place wagons by their wheels. Then compare the figures with the picture, since moving a camera shifts everyone in front of it.

- Keep `who` a description (“Man in a bow tie”). A name needs a source that says which person it is.
- A scene uses all the comparison years of its photograph unless you list fewer in the scene’s `years`. The men and benches on Frey and Straub’s porch fit the 1893 plan. For 1898 we show the building without that group.
- A train goes in `rigs` too, as `boxcar`, `coach` and `engine`. Clear the track where it stands, and the everyday train at the depot stays away in that survey. The station photograph’s train stands only in 1898, because the tracks east of the depot moved a few feet between the maps.
- Pose and dress people from the photograph. Faces and colors are imagined, and the captions say so.
- `crowd` fills in teams that are too dense to count, and `others` does the same for people. Phones leave both out. `plain` draws someone far from the camera with fewer details.
- Whoever has an `on` of more than 3 feet beside a wagon stands on it and goes where it goes. So does an upright `sack`.
- `clear` keeps the everyday town out of the picture. `building` ties someone to a roof or stair, so they disappear if the ride knocks it over.
- A person’s `on` is feet above grade, or `stairs` or `floor` at the store. The measured walk in front of the store is `walk` in `looks.json`.

### Everyone moves until the camera arrives

What scenes.json describes is the moment of the photograph. The rest of the time the people in it stroll, talk and look about, and the wagons pull up and back. While the camera is on its way, where somebody stands follows from the seconds it still needs, so that everybody is on their mark when it gets there. They hold still for as long as the photograph is open.

- [players.js](../website/eureka/js/players.js) moves the people in the photographs. It finds each of them two places nearby that they can reach without walking into anyone or anything. Someone who sits, holds on to something or stands in a dense crowd only turns their head or shifts their weight. So does anyone up on a step or a bench. `stay` keeps anyone else in place. `floors` gives the part of a porch or a step where people may walk, as west, north, east and south in feet.
- `stroll` is a closed walk for people who go together, like the women with the baby carriage. It has to pass through their marks. `strolls` puts a person or a thing on it, and `walks` is their place in the party, in feet ahead and to the right.
- [bustle.js](../website/eureka/js/bustle.js) moves the wagons and the everyday townspeople. Each of the `rounds` names a wagon by its place in `rigs`, counting from 0 and on into `crowd`. `up` backs it up so many feet and brings it forward again. `wide`, `on` and `back` send it round a loop instead, with a `left` turn if asked.
- The graphics card bends the limbs. [figures.js](../website/eureka/js/figures.js) and [posed.js](../website/eureka/js/posed.js) mark which part of the body each corner belongs to as they draw it. Whatever moves has its shadow in a second, smaller map that is drawn afresh in every frame.
- Nobody sets out on a `stroll` or a long round while the tour’s camera is flying, because the visitor may turn back. If somebody still needs longer to get to their mark, [viewfinder.js](../website/eureka/js/viewfinder.js) slows the flight a little.
- With reduced motion everyone stays as in the photographs.

Run `scripts/check-people.mjs`, with a year for a single town, after moving anyone. It lets the towns run for a while and brings the camera to every photograph, and fails if somebody walks through a wall, a wagon or a neighbor, jumps, or misses a mark. It also fails if somebody with an `on` stands above or inside the floor there, as after a change to the ground.

## The guided tour

**Take a guided tour** walks a visitor through the stops in [tour.json](../website/eureka/data/tour.json). [tour.js](../website/eureka/js/tour.js) runs them with the town’s own surveys, camera and photographs, so a stop holds no pictures or plans of its own. The visitor can wander off at any point. The card then folds into **Resume the tour**, which returns to the same stop.

Use one list of `stops`, one for each outdoor photograph. **Back** and **Resume the tour** follow that same order and count. **Back** on the first stop goes to the last, and the last stop’s button, **Back to the first stop**, starts over. The ← and → keys do the same. The visitor leaves with ×.

The 1893 town opens above the tracks. Drop to the first photographer, climb to the roof over the wheat market and follow Main past the hotel and the Isaak store. Stop at the firemen on the way to Zion, then look back at the tower from Fourth. Follow Pfeffer past the wooden school to Straub’s shop. From the mill go north to the Catholic church and west to the tracks. Look past Solomon’s elevator to the depot, then move closer to see the train arriving. Walk over to Parkhurst’s restaurant and follow Market south to the two banks on the same corner. Look west before crossing to the college. From there, pull back across town to the far side of the lake. The two photographers faced the same way. Come back by the Congregational and Baptist churches. Find the old school again at the creamery before following the store awning to the hunters. Finish across from the stairs to Allegra’s home.

Follow the surveys forward in time. There’s one deliberate look back. The [grain elevator](http://localhost:8000/eureka/#1913/photo/grain-house) was built in 1910 and needs the 1913 survey. The [emigrants at the depot](http://localhost:8000/eureka/#1898/photo/station) need the earlier track layout. Their stop names the preceding stop in `lookBackFrom`. The check rejects an unmarked reversal or a marker left behind after a reorder. Name the change of year on the way out and on arrival. Stay in 1898 through the restaurant and the wooden bank. The restaurant photograph also opens in 1904, when the jeweler next door matches the picture. We’re back in 1913 when the brick bank replaces the wooden one, and in 1921 on leaving the college. A photograph’s date can differ from the survey year. Keep the distinction on the card.

On a long flight the lens opens out over the streets. To keep a landmark in sight, add a direction to `crossings`. Give the neighboring photo IDs in `between`, a compass `bearing` and a `pitch` in degrees (negative looks down). The camera faces that way halfway through the flight in either direction.

- `midpoint` sets the halfway position in feet east and south of Main and Second. At Zion it takes the camera between the church and the water tower. From the elevator row it leads around the cupola behind the photographer.
- `rise` is the height at that point in feet above the straight line between the two lenses. Stay low along Main and climb high enough to see the whole town on the way to the lake.
- `seconds` sets the flight time. Set `cruise` to true for a steady pace through the middle of a long crossing or wide turn. The camera still eases away from each photograph and comes to rest at the next.

- `place` is where the visitor stands, by name from `places`. Omit it for a street photograph to leave the visitor beside the tripod, facing the same way as **Walk from here**. Give a rooftop photograph an explicit place. One in the air has `x`, `z`, `dist`, `yaw` and `pitch`, and one on the street has `x`, `z`, `yaw` and `look`. The angles are in radians and `yaw` runs counterclockwise from north. `medium` replaces some values in a window under 1,200 pixels wide, where the card leaves less room, and `narrow` on a phone held upright. Leaving a photograph returns here, so keep it near the lens.
- `year` must be one of the photograph’s `years`. When the survey changes, the camera comes to rest and the old town dissolves into the new one before it sets off. The town opens in the first stop’s year (`start` in `surveys.json`), so that the first click only moves the camera. The card gives the photograph’s date and the year of the town separately.
- `try` asks the visitor to find something, and `found` is the answer. `ring` marks it on the print and `loupe` enlarges it over an empty part, both in fractions of the whole scan. With `"when": "model"` the answer appears once the visitor has uncovered the town there.
- `next` names what the next button leads to. Cite `sources` by key.
- `minutes` on the invitation covers the whole tour. Allow time to read the cards, look for the details and fly between photographs.

Between stops the camera makes one flight, from wherever it is straight to the next photograph. It moves only through the live town, as when someone walks. A frozen frame hides what changes at once, a closing photograph or the last survey, and it fades while the camera stands still. The people of a photograph change halfway along a longer flight, and under the fade otherwise. `flight` in [viewfinder.js](../website/eureka/js/viewfinder.js) picks a path that swings round what the camera faces and clears the roofs. Run `scripts/check-crashes.mjs` after changing a flight. It checks clearance, the starting and ending cameras and the midpoint in both directions. Visitors who prefer reduced motion see a dissolve instead of each flight.

From the photographs the tour uses `album.open(view, year)`, `close()`, `mix()`, `mark()` and `about()`, and reads `views`, `view`, `ready`, `split`, `showing` and `dialog`. From the viewfinder it uses `hold()` and `release()`, reads `held`, `move` and `view`, and sets `touring` while it has the camera. Another way of comparing photographs that offers the same will inherit the stops.

### Change the tour

Reorder, add or drop stops with [tour.mjs](../scripts/tour.mjs). It builds the towns without a browser and flies every move in a second or two. The `edit-tour` skill gives Claude and Codex the same steps.

```sh
deno run --allow-read --allow-write --allow-env --allow-run scripts/tour.mjs order 1-4,6-7,5,8-26
```

This example tries the firemen after the two Zion stops. Add `--write` to save a change. Name every stop in its new order, by ID or by its present number, and ranges such as `8-26`. For a new photograph, add its stop to tour.json first. To drop a stop, add `--drop` and take its photograph out of views.json, since every outdoor photograph has to be in the tour. Then the script:

- chooses each stop’s year among its photograph’s years. It keeps the years in order except for a deliberate return marked by `lookBackFrom`. That stop must follow the one it names and land in an earlier year. If you move the two apart, review the marker and the text before saving. Of the valid choices the script prefers the one with the least visible change. `--keep-years` keeps the years and still checks the direction.
- drops crossings between stops that are no longer neighbors, and adds one where a move would show no town for more than about half a second either way. A new crossing may pan only a little more, and turn only a little faster, than the flight as it is. Crossings set by hand stay unless asked to `--replace` them, and then keep their midpoint, rise, seconds and cruise.
- checks the result as `scripts/check-crashes.mjs` would, and saves it only if every year exists, the town opens in the first stop’s year, the opening view leads to the first stop, and every move flies both ways without a jump and keeps its crossing’s midpoint, rise and seconds. The saved file must read back as exactly that tour, or nothing is saved.
- reports every move both ways, and lists the text written for other neighbors or another year: the opening sentence, the button, an answer that leads on, any “Remember” or “We’ll see”, and sentences that name a year.

Reword what it lists. Reworded lines drop off the list. `tour.mjs diff` then compares the tour with the approved one on main. Moves that are unchanged, the same two stops and photographs in the same years with the same cameras and crossing, are marked ✓ and set aside. Changes to the scenes, the surveys or the flight code don’t show there, so after those, film the moves they touch. Every changed move shows the old figures beside the new, and totals sum up the whole tour. The old figures fly the old tour with its own cameras, in the town and with the flight code as they are now. Film only the changed moves with [record-tour.mjs](../scripts/record-tour.mjs): `deno run --allow-all scripts/record-tour.mjs changed` films them both ways from a copy of the site at http://localhost:8000, and `3-6` films the moves between stops 3 and 6. It films only a site that serves the worktree’s own data and scripts, and only into a new or empty folder. Without `--write`, `order`, `years` and `crossings` save nothing. `tour.mjs check` runs with the other checks.

The report gives each direction of a move four figures. “Pan” is how far the camera turns in all on the way, and “turning” its fastest turn. On the approved tour no move turns faster than 44° a second. More than 60 counts as a spin, and so does panning more than 90° beyond the turn from one lens to the next. “Change” is how much of the screen beside the card changes as the old frame, photograph and all, dissolves into the town of the next year. More than 8% is a visible jump, as at the bank on purpose. “No town” is how long the camera shows no building large enough to notice. The measures know the buildings’ outlines and heights, but not trees, people or paint, so look at the film before calling a move smooth. `--since` names the approved version, by default `origin/main`, and `--tour` reads another file.

## Read a plan

Plan points are feet east and south of the centre of Main and Second. In 3D these become X and Z, with Y up. At Second, the north edge of 100-foot Main is at −50 and the west edge of 66-foot Second at −33. Check against the plats, especially across the railroad and where the grid shifts.

A `building` has a stable `id`, a descriptive `use`, a rendering `kind`, optional map `address` and `faces`, and a list of `parts`. Sanborn numbers can change. Matching IDs across surveys are working associations, without proof of continuity. The tracings simplify edges, align nearby walls and sometimes reuse a matching plan. Decimal coordinates support drawing and do not indicate survey precision.

Each part has a polygon (`poly`) without a repeated endpoint. Keep projections and porches separate when the map distinguishes them. `bay` marks a bay window, which gets a sash in each side and its own small roof. Use `storeys` for the large numeral, `height` for a printed dimension in feet, `height_from: [year, feet]` for a height borrowed from a comparable plan and `height_photo: [source, feet]` for one estimated from a photograph. The renderer estimates missing heights. Check `note` on elevators where the drawing departs from a printed height. `eaves` and `tower.top` are separate levels.

The default wall and roof readings are frame and shingle. Other wall codes are `iron`, `brick`, `stone`, `concrete` and `tile`. Iron can mean cladding. Roof code `metal` retains the open circle’s slate-or-tin ambiguity in the guide. The model uses tin. `composition` represents a dot. Check the edition’s own key and distinguish an X across a stable from a small roof symbol.

## One building through the years

The maps leave paint, siding, roof shape, most windows and many heights open. The model invents them once for each building and keeps them from survey to survey. What a map does record still changes with the year: outlines, wings, porches, storeys, printed heights, walls and roof coverings.

[match-buildings.mjs](../scripts/match-buildings.mjs) decides which plans are one building, from their outlines, walls, storeys and uses, and writes [continuity.json](../website/eureka/data/continuity.json). Run it after editing a survey file. `scripts/check.sh` fails if you forget.

```sh
deno run --no-config --no-lock --allow-read --allow-write --allow-env scripts/match-buildings.mjs
```

- **The survey files stay as traced.** The script only reads them. [continuity.js](../website/eureka/js/continuity.js) applies the matches when a town is built.
- **Outlines.** Two sheets can draw one unchanged wall a few feet apart. Where the main part differs by 4 feet or less, the model draws one outline in every year, unless that would distort a wing or run into a neighbor. The building’s panel says so and gives the size on that year’s map, and the map view shows that year’s tracing. Larger differences stay.
- **Roofs.** A roof that a map marks with shingles needs a slope, so it stays pitched under tin or tar paper. A house that still stands takes the shape and slope measured on [its roof of 2026](#the-2026-file).
- **Heights.** A part without a printed height borrows one from another map if the storeys agree. If no map prints one, a house that closely fits its outline of 2026 takes the height measured there.
- **Uses.** A building keeps the paint and height of its most common use. If a map shows a shop where others show a home or a barn, it gets a shopfront and a sign that year. A change from one kind of shop to another changes only the sign. Stables and garages get the doors they need.
- **Fronts.** The door is on the side of that year’s address. A map without one borrows it from the others.
- **2026.** A house that fits its 1921 outline has one paint in every year. A record or a street-level picture of today decides it where there is one, and otherwise it is imagined. Nothing shows the colors of 1921.
- **Earlier surveys.** The two-storey bank and the Isaak elevator have a separate `viewFrom` in [looks.json](../website/eureka/data/looks.json) for 1913 and 1921. The bank’s windows, bands, column and height are measured once, as `BANK` in [market.js](../website/eureka/js/market.js), and drawn alike in 1913, 1921 and 2026. They come from the matched camera of the `german-bank` postcard, so compare that view after changing them. `ridgeWithCupola` aligns the main ridge with the cupola on those plans. Treat details carried back from the present as estimates unless a period source confirms them.
- **Houses seen from the street.** `stands` in [looks.json](../website/eureka/data/looks.json) gives earlier surveys a house’s windows, doors and chimney. An opening gives the position east or south, height above the ground, width and height in feet. A chimney gives east, south, width and optionally height above grade.

### Comparing 1921 and 2026

Open [115 Main](http://localhost:8000/eureka/#2026/main-401-b) or [David and Hannah’s lot](http://localhost:8000/eureka/#2026/david), turn the view, then choose **Compare with 1921**. Both that button and the timeline keep the same framing. The two surveys use different ground elevations. [The field notes](../research/dossiers/places/eureka-south-dakota.md#from-the-street-in-august-2026) distinguish the standing buildings from the estimates for 1921.

- For these comparisons, `stands.view` supplies one camera for both dates. The 2026 drawing uses the first match in `match_1921` to find the earlier record, even when the two IDs differ. This leaves the original match score and IDs intact.
- `align1921` gives one polygon per part in survey order. The matching script checks that each coordinate stays within four feet of its tracing. The map and measurements use the original outlines. `align2026` corrects the bank at 229 Market in the same way, because the laser survey notched a wall that photographs show straight. `crossGable` gives the wall height to the eaves and the two ridge heights above grade at 501 Pfeffer. The earlier house omits the later rear rooms.
- `shingles` supplies a common roof color. The 2026 renderer also accepts an individual roof color on a building in `SEEN`. At close range the gold selection tint fades so dark roofs and glass retain their color.

A match says that the plans look like one building. It is no proof of it. A frame building replaced in brick is never matched.

## Compare with the original

The Map button loads the preserved quarter-size JPEGs on demand. Each entry in `sheets` clips to an `area` in town feet. Read `turned` as clockwise degrees, then apply `px_to_ft` to **full-size** rotated pixel coordinates. For coefficients `[a,b,c,d,e,f]`, east is `a·u + b·v + c` and south is `d·u + e·v + f`. Each inset has its own placement. The first matching area wins. Where present, `rms_ft` describes a fit at control points. The linear overlay can differ from the adjusted outlines by several feet.

`moved: [east, south]` marks an outline placed away from its own sheet to agree with other surveys, in feet. The 1893 sheets draw the main track 13–20 feet west of where later ones do, so the buildings beside it moved east. In 1921 the blocks west of Fourth moved 16–19 feet west. In 1913 the lots along Schnuerle Avenue moved up to 18 feet north. The building’s panel says so. Remove it if you return an outline to its sheet. An unmarked outline can still sit up to 8 feet from its sheet where an unchanged building keeps one plan.

`coverage` marks the approximate limits of detailed plans, independently of the paper edges. Sheet 1 of 1921 includes corrections dated June 1939. Keep `read_through_1939_patch` on tentative readings beneath the paper and `revised_inset` on the separate campus group. The map view displays the later paper intact.

Run `scripts/check.sh` after an edit. Also open the changed site in both views, switch dates with the panel open and test a narrow touchscreen layout. Verify map alignment, legible labels, source links and a clear street-level approach.

## The 2026 file

[2026.json](../website/eureka/data/2026.json) describes [the town in December 2026](http://localhost:8000/eureka/#2026/store), dressed for July. It was measured for July 2020 and then brought up to date. The [dossier](../research/dossiers/places/eureka-south-dakota.md#the-town-in-2026) gives the sources, the method and the findings. Lines under `about` in the file repeat the essentials. Older links to `#2020` open this year.

Plan feet, `poly`, `kind`, `faces` and `coverage` work as they do for the fire maps. The rest differs.

- **Measured heights.** In a part, `height` is feet from the ground beside it to the eaves, and `top` is the ridge or the high side. The lidar dates from April 2022. A newer building has its height from its shadow or a guess, and its `note` says which. `storeys` is an estimate unless a record gives it. The grain elevator’s `tower` is its cupola, and the crib’s `top` is where its two slopes would meet inside it.
- **Roofs.** `poly` follows the edge of the roof, a foot or two past the walls. `roof_shape` is `flat`, `shed`, `gable`, `gambrel`, `hip` or `arch`. `ridge` is a line in plan feet, and a hip without one rises to a point. `falls` is the bearing a one-way roof slopes toward. `open` marks a roof on posts. At 808 G Avenue, `porch` also lets visitors walk underneath. The drawing sets `_soffit` to the underside’s elevation so a tap can reach the ground. `roof_color` comes from the July 2025 photograph, or from the year in `roof_color_year`.
- **Blank means unknown.** Without `wall` or `roof`, a part isn’t assumed to be frame or shingle. `address`, `built` and `facade` appear only where a record gives them. Private houses carry no address.
- **Links to 1921.** `match_1921` lists the 1921 plans that fit a roof, each with [a score](../research/dossiers/places/eureka-south-dakota.md#how-the-score-works) from 0 to 1. A third entry, `main part`, means the score is for the plan’s largest part alone, because a smaller wing has gone or changed. From 0.70 a building takes the 1921 ID. `same_1921` marks one that photographs of both periods identify. The grain elevator and the old bank at 610 7th Street have theirs on other evidence. Other IDs use a street number (`7th-613`) or a position. `house-1555e-1196n` stands 1,555 feet east and 1,196 north of Main and Second. An open panel follows these links between 1921 and 2026.
- **Records.** `records` at the top names the sources. Buildings and features cite them by key. A record needs a web address or a file in this repository. A building without `records` rests on the lidar and the photographs alone, and its `use` is a judgment from size and setting.
- **Streets.** Each has a paved `width` in feet and a `surface`. `renewed` says when a street got a new one, and it then shows no cracks or tar. The chip seal of September 2026 is [inferred from satellite pictures](../research/dossiers/places/eureka-south-dakota.md#bringing-it-to-2026). `center` is `solid` where Highway 47 has a double yellow line. `curb` names the sides that have one, `both`, `left` or `right`, looking along the line. `cuts` lists where driveways lower it, on the `left` and `right`, as pairs of distances from the start of the line. `marks` are the painted lines visible in the photograph, in groups with a `color` and a `width`. Those on G Avenue west of 8th Street are left out, because the seal would have covered them. Each of a group’s `lines` is `[east, south, east, south]`.
- **Posts, tanks and signs.** `features` hold the water tower and reservoir, tanks, piers, street lights, ball-field lights, one tall mast, two flagpoles, welcome signs, a windmill and other landmarks by the museum, a few hydrants, road signs and propane tanks, and the utility poles that the lidar or a street-level picture caught. Many more poles exist. `toward` is the bearing a lamp or sign faces, or a flag blows, and `bearing` the way something long lies. `wood` marks a lamp on a wooden pole, `lid` the color of a tank’s dome, `lines` the words on a welcome sign, `second` a flag under the first, and `face` what a road sign shows: `school` or a speed limit. A hydrant’s `colors` run from the bottom up. `stone_wall`, `garden_gate`, `retaining_wall` and `steps` have a `line`. The last four feet of the garden fence form the gate. A retaining wall faces left along it, and may `lean` back by some feet or carry a `rail`. What cites only `street` was placed by eye, to within a few feet.
- **Trees.** East, south, height and crown radius. The height is from the April 2022 lidar and the crown from the photographs. A fifth number, 1, marks a tree whose color suggests an evergreen.
- **Ground.** `terrain` is the ground as it is now, on the zero of `terrain.json`, with a `town` and a `near` grid. Take the `far` grid from `terrain.json`. The shared `town` and `near` grids have later earthworks filled in and [follow the old photographs](../research/dossiers/places/eureka-south-dakota.md#cameras-matched-to-the-jubilee-book) near Zion and the mill, so don’t mix them with these. `lots` are raised yards whose bank is too steep for the grid: `poly` is the top edge, `level` gives the height at three points, and `bank` is the width of the slope along each side, or 0 at a wall. `patches` correct the ground cover, as `grass`, `gravel` or `concrete` with a `color`.

The map view uses two aerial photographs in `sheets`, [Eureka in 2025](../research/sources/dakota/eureka-aerial-photograph-2025.md) and [Zion Lutheran Cemetery in 2022](#zion-lutheran-cemetery). Each `image` names the file. Its `px_to_ft` counts four units to each pixel of the file, as the fire-map scans do. `scripts/check-eureka.php` checks the IDs, shapes, heights, materials, streets, records, places and links to 1921.

### How the 2026 town is drawn

A survey with its own `terrain` loads [js/modern/](../website/eureka/js/modern/), which visitors to the older years never download. [index.js](../website/eureka/js/modern/index.js) hands [town.js](../website/eureka/js/town.js) another builder, ground, set of walls and traffic. The camera, guide, map, labels and rides stay the same.

- **Streets.** [streets.js](../website/eureka/js/modern/streets.js) turns the lines into pavement with rounded corners, gutters, curbs and ramps. [ground.js](../website/eureka/js/modern/ground.js) draws them. The pictures in [textures/2026](../website/eureka/textures/2026/) were made from [aerial and satellite photographs](../research/dossiers/places/eureka-south-dakota.md#bringing-it-to-2026). `cover` marks hard and loose ground (crop rows and lakeshore that looked like concrete were taken out), `pavement` and `lawns` give their colors, and `country` and `water` cover the 48,000 feet around. Cracks, grit and blades of grass are computed. A finer mesh covers the raised `lots`, and the `patches` are painted over the pictures when the page loads.
- **Buildings.** [buildings.js](../website/eureka/js/modern/buildings.js) follows the measured roofs, and everything on the walls is made up unless a record describes it. Set a recorded front in `HAND` in [looks.js](../website/eureka/js/modern/looks.js), a wall kept from the 1921 map in `KEPT` and a business name in `SIGNS`. `walls` and `walls-height` are computed patterns.
- **Fronts seen from the street.** [seen.js](../website/eureka/js/modern/seen.js) includes [visit.js](../website/eureka/js/modern/visit.js). Together they draw 36 buildings from [street views](../research/dossiers/places/eureka-south-dakota.md#bringing-it-to-2026) and [the August 2026 visit](../research/dossiers/places/eureka-south-dakota.md#from-the-street-in-august-2026). Look for `visit` in a building’s `records`. The photographs clarify a few roof shapes, including the gable on David’s lot. Positions on a wall are in feet east or south of Main and Second. Heights are feet above local grade.
- **Street viewpoints.** Try [the elevator](http://localhost:8000/eureka/#2026/elevator) and choose **From the southeast**. An optional `view` in `SEEN` frames a building when selected. Its `stand` sets the position for **Walk here**. For another angle add a button under `modernWalks` in [places.json](../website/eureka/data/places.json). Both use `[east, south, yaw, look]` in feet and radians. Yaw is counterclockwise from north and look is positive up. Check the line of sight on foot and the framing with the panel open on both a phone and a desktop.
- **Cars.** [cars.js](../website/eureka/js/modern/cars.js) holds five models: a new Kia K5, and a sedan, SUV, pickup and van that copy no particular make. `long`, `across`, `tall`, `axles` and `track` set the size in feet. [life.js](../website/eureka/js/modern/life.js) parks a new K5 by the store and five cars where the photograph of Monday, 14 July 2025 shows cars on G Avenue. The others, on driveways and along curbs, are made up, and so is every model. [routes.js](../website/eureka/js/modern/routes.js) plans the rounds of the four that drive. A visitor can take any of them.
- **Trees, people and signs.** Trees stand where they were measured, moved behind the curb if a trunk would land in the street. Branches, people, street-name signs and stop signs are imagined. [works.js](../website/eureka/js/modern/works.js) draws the `features`. The council’s minutes mention the flagpole at City Hall and the two “City of Eureka” signs, but their exact places and looks are guesses.
- **The porch on David’s lot.** Open [David and Hannah’s lot](http://localhost:8000/eureka/#2026/david) and try **From H Avenue** and **Behind the house**. The front gable, lower porch and rear entry follow the [August views](../research/dossiers/places/eureka-south-dakota.md#from-the-street-in-august-2026). The woman in the rocking chair and her twelve cats are imagined and portray nobody. `PORCH` in [looks.js](../website/eureka/js/modern/looks.js) is the layout, and [porch.js](../website/eureka/js/modern/porch.js) builds it. [cats.js](../website/eureka/js/modern/cats.js) decides where the cats go: `WANT` says how many belong in the lap, on the sill, the porch, the sidewalk and the lawn, and `HABITS` what they do there. [cat.js](../website/eureka/js/modern/cat.js) holds their coats and poses, [rocker.js](../website/eureka/js/modern/rocker.js) the woman and her chair, and [household.js](../website/eureka/js/modern/household.js) draws them all with their own small shadow map. With reduced motion they hold still.
- **Detail.** Cars and trees near the visitor are drawn in full and the rest as plain shells. Phones get fewer parked cars and a coarser ground. `scripts/check-modern-town.mjs` tests that traffic stays on the road and stops in time, that every parked car can be driven away, and that the cats keep moving without crossing walls or the street.

## Light, sky and ground

Open [Main Street in 1898](http://localhost:8000/eureka/#1898), choose **Walk** and press the button with the setting sun. Nothing of the light or the sky is downloaded. The visitor’s graphics card works it out, most of it once when a town is built.

- **A survey’s day.** `LOOKS` in [season.js](../website/eureka/js/season.js) gives the month, day and hour, the haze, the clouds and the colors of the land. The sun’s place and color, the sky and the haze follow from that. `exposure` sets how bright the picture is. The evening is derived from the same entry. A photograph or the tour brings the day back.
- **Sky.** [sky.js](../website/eureka/js/sky.js) follows sunlight through air and clouds and paints what it finds once, all round the horizon. This picture also lights the shade and shows in windows and on the lake. The wind pushes it along. After a little more than a minute it is painted anew, one strip in each frame.
- **Light in the shade.** [bounce.js](../website/eureka/js/bounce.js) draws the new town from above and sends rays over that relief from six heights, until the light has bounced twice. The result fits into two small blocks of color. A material for the town or the ground has to look up its light there with `AROUND`, and to answer with its color and height while `uPlan` is set.
- **Brightness.** Sunlight is worth 4 to 5, and about a third of that in the evening. Anything drawn without light, such as smoke, has to be multiplied by `uSunlight` or `uHeaven`, or it glows at sunset.
- **Reflections.** [reflections.js](../website/eureka/js/reflections.js) shows the sky in metal and glass. A window near the visitor also shows the houses across the street. [water.js](../website/eureka/js/water.js) draws the lake.
- **Ground and plants.** [build-eureka-ground.py](../scripts/build-eureka-ground.py) computes the ground’s tiles, those for phones too. From about 400 feet away, the ground comes from a picture of itself, taken from above when the town was built. [grass.js](../website/eureka/js/grass.js) puts blades around a walker in town and in the cemetery, wherever the masks of streets, yards and tracks leave grass. [foliage.js](../website/eureka/js/foliage.js) draws leaves.
- **Finish.** [darkroom.js](../website/eureka/js/darkroom.js) draws every frame onto a sheet of its own. Then it adds the shade in corners, sunbeams in the dust, glow, blur while the camera flies or rides (but not on the ride itself), the far shore on the lake and the final colors. The sheet’s alpha says how much of a surface’s light comes from all around it, because corners darken only that. 0 marks water.
- **Slow devices.** `Pace` in the same file draws fewer pixels when frames take too long. Before comparing two versions, switch it off in the browser’s console with `Object.assign(eureka.finder.darkroom.pace, { level: 0, done: true })`.
- **Lost graphics card.** A phone may take it away from a page in the background and give it back empty. Whatever is worked out only once has to be worked out again in `restore` in [main.js](../website/eureka/js/main.js).
- **Limits.** Many phones allow a shader 16 textures, and the ground uses 15. The top of [wash.js](../website/eureka/js/wash.js) explains two habits that keep shaders quick to compile on Windows.

## Ride physics

The riding game uses [cannon-es 0.20.0](https://www.npmjs.com/package/cannon-es/v/0.20.0) under its [MIT license](../website/eureka/vendor/cannon-es-LICENSE.txt). The browser loads the local bundle. Everything that stands on the ground follows [one set of rules](../website/eureka/js/town-physics.js): buildings, trees, cars, wagons, animals, people, poles, fences, tanks and stacks of lumber. Tracks, turntables, platforms, ramps and piers are part of the ground.

An average building has a mass of 1. The lighter something is, the less speed it takes to knock it loose and the less it slows the ride. People, signs, hydrants and saplings fly at any speed. Most trees take a third to a half of the speed that a building does. Whatever is loose bounces, can be hit again and can knock over what it lands on. The masses, launch speeds and restitution are game settings. With reduced motion nothing comes loose.

[things.js](../website/eureka/js/things.js) describes what each kind of thing needs. Anything new that stands in the town should be added to `life.fixtures` or `life.actors` with a mass, a footprint and a way to draw it alone. Most things are part of a larger mesh, and `Cuts` in [kit.js](../website/eureka/js/kit.js) records where each one begins and ends. Resetting restores the original instances, triangle indices and collision footprints. `scripts/check-crashes.mjs` knocks over everything in all six towns and compares each town afterwards.

To reproduce the bundle in a scratch directory, extract the release tarball, put the following line in `entry.js` beside the extracted `package/` directory and run `deno bundle --platform browser --no-config --no-lock --minify entry.js --output cannon-es-0.20.0.min.js`. The checked-in copy used Deno 2.9.8.

```js
export { World, SAPBroadphase, Body, Material, ContactMaterial, Vec3, Quaternion, Box, Heightfield, Plane } from './package/dist/cannon-es.js';
```

## Ride sounds

[RideSound](../website/eureka/js/ride-sound.js) loads short [mono MP3s](../website/eureka/audio/) on mounting. The engine joins stretches without speech from 3:45–4:00 of *Model T Driving Instructions*. The first 0.93 seconds include the crank. The loop ends at 5.045 seconds, before the encoder padding. Update both points if replacing that clip.

The gallop runs at about 2.45 strides per second. Slower gaits use four separate 200 ms hoof strikes cut from the same recording. A building hit plays falling debris, with a metal impact for the car. A pedestrian hit plays the Wilhelm scream. **M** mutes the ride and **H** sounds the horn or neigh.

The cars of 2026 use no recordings for the engine and horn. [engine.js](../website/eureka/js/modern/engine.js) computes both.

The [old car horn](https://freesound.org/people/craigsmith/sounds/480002/) and [horse whinny](https://freesound.org/people/craigsmith/sounds/437110/) are excerpts from Craig Smith’s CC0 recordings on Freesound.

## Other visitors

Whoever rides is seen by everyone else who has the same year open, and so are the buildings that the ride knocks loose. Anyone who rides can hit those as well. [others.js](../website/eureka/js/others.js) reports one’s own ride to [a small service](../multiplayer/server.php) and shows the rides that it hears of. [wreckage.js](../website/eureka/js/wreckage.js) shows the buildings. The service is [deployed separately](deployment.md#the-multiplayer-service).

- **What is shared:** the kind and color of the ride, its place, heading, speed, steering, jumps and somersaults, and where its loose buildings are. Each ride gets a random number, and nothing is stored. There are no names, accounts or messages.
- **What stays in one’s own town:** people, wagons, trees and everything else that a crash moves, and the ambient traffic. Another visitor’s car can therefore drive through a wagon. It can’t be hit or mounted, and the car that they took still stands at the curb.
- **Whose a building is.** The browser of whoever hit it last works out how it flies, and everyone else’s only shows it. In the [physics](../website/eureka/js/town-physics.js) of the others it is a guest: their own loose buildings bounce off it, and once their ride hits or pushes it, it becomes theirs. A guest that hardly moves is as firm as the ground. Otherwise two buildings of different owners that lie on each other would keep each other trembling.
- **When buildings return.** Resetting the town puts back one’s own buildings, for everyone. So does getting off, changing the year or closing the page. Once no ride has moved for a minute, every page puts back its own, and the whole town is reset. Whoever walks doesn’t count, because nobody else hears of them. If somebody stands or drives where a building comes back, they are moved out of its walls.
- **Where the town stays whole:** in photographs, on the guided tour and with reduced motion. Photographs also hide other riders along with the rest of the traffic.
- **Without the service** the town is as it was for one visitor alone. The page tries again after a few seconds, then less and less often, down to once every two minutes. It says nothing about it, except in the browser’s console.

To try it, run the service 1,000 ports above the site and open the town in two browsers:

```sh
php -S localhost:8000 -t website website/index.php
php multiplayer/server.php localhost:9000
```

For a phone in the same network, use `0.0.0.0` instead of `localhost` in both commands and open the computer’s address on the phone.

The two sides exchange short JSON messages over a WebSocket at `/eureka/live`:

| From | Message | Meaning |
|---|---|---|
| Page | `{"year":1913}` | It shows this year. It repeats this every 15 seconds to see that the line still works. |
| Service | `{"year":1913,"start":7,"hands":[…],"loose":[…]}` | The first answer: how often buildings have changed hands so far, and all that are loose |
| Service | `{"year":1913}` | Any later answer |
| Page | `{"ride":["auto",10048565,81234,-63.5,31.2,-1.47,25.3,0.4,0,1]}` | Its own ride: kind, color, milliseconds since it began, feet east and south of Main and Second, heading in radians to the left of north, speed in feet per second, steering from −1 to 1, feet above the ground and somersaults so far. This comes ten times a second, or once a second if nothing moves. `null` means that the visitor got off. |
| Page | `{"ride":[…],"at":7,"loose":[[34,-61,22.5,40,0,0,0,1,60,12,0]]}` | The same with the loose buildings that have moved: number in the survey, center (feet east, up and south), rotation as a quaternion and velocity. `at` is the last count of changes that the page has heard. |
| Page | `{"reset":true}` | The visitor has put their buildings back. |
| Service | `{"year":1913,"rides":[[5,"auto",…]],"gone":[3]}` | The rides that have moved, each after its number, and those that are over |
| Service | `{"year":1913,"at":8,"hands":[[34,5]],"loose":[[34,81234,…]]}` | Building 34 now belongs to ride 5, or has gone home if that is 0. A loose building’s number is followed by the time of its ride. Empty lists are left out. |
| Service | `{"year":1913,"full":true}` | There is no room for this ride at the moment, so nobody hears of it. |

**Two riders can hit the same building at once.** The first report to arrive counts. Whoever reports somebody else’s building takes it over, unless it has changed hands since the `at` that the page gives. The page then hears whose it is and lets go of it.

A ride is shown about a fifth of a second late, so that it can move evenly from one report to the next. Its buildings go by the same clock. Between two reports, `between()` in `wreckage.js` works out where a building has bounced. On a slow connection the page waits longer by itself. A ride that isn’t reported for four seconds is over. A page also removes any ride that it hasn’t heard of for five seconds. A year holds 16 rides and 120 loose buildings, and the service 200 visitors. Nobody else sees a seventeenth ride or a 121st building until there is room, which is why a page repeats every five seconds where its buildings lie. Any further visitor has the town to themselves.

If a page loses its line, it soon has a new one and reports its buildings again. They go home only if the service still took the old line for alive, as it may for up to four seconds after a phone has changed networks.

`scripts/check-multiplayer.php` tests the service, `scripts/check-multiplayer.mjs` the page and `scripts/check-shared-crashes.mjs` three visitors who knock over the same buildings. Add a number to the last command for another course of events. All three are part of `scripts/check.sh`.
