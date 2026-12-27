# Editing the 1880 settlement map

Run `php -S localhost:8000 -t website website/index.php` and open [the map](http://localhost:8000/dakota/). The [research dossier](../research/dossiers/topics/milltown-settlement-1880.md) explains the matches and what is still open.

The address keeps the filters and the household, as in [both filters with August Radke](http://localhost:8000/dakota/#near+mosel/radke). Keep each `id` stable.

## Change a household

Everything researched is in [settlement.json](../website/dakota/data/settlement.json). Record the evidence in the dossier first.

- `households` are the 51 households of June 1880. `people` copies the census: name, age, relationship and birthplace.
- `near` says whether the family lived near the Isaaks in Bessarabia, and why. The filter counts `documented` and `probable`. It leaves out `village` (a shared village and nothing more), `none` and `unknown`.
- `stays` lists the family’s villages in order. Add `"sure": false` to an uncertain one.
- `voyage` names one of the `voyages`. The *Mosel* filter counts `mosel-1878-04` alone. Leave out `id` when the ship isn’t known.
- `home` says how the map places the household. `village` means the census lists it in Milltown. `land` puts it on a later grant, and `unknown` keeps it off the map but in the list.
- `land` lists patents that went to the family, and `maybeLand` those that may have.
- `shipmates` are the April party members not found in the township.
- `sources` holds the links. A reference is a source, a place in it and, if there is one, a link straight to the page.

[patents.json](../website/dakota/data/patents.json) has the tracts from the [patent table](../research/sources/dakota/federal-land-patents-milltown-township.md). [base.json](../website/dakota/data/base.json) has the survey grid, the river and the Bessarabian coast. All positions are longitude and latitude.

## Check it

Run `scripts/check.sh`. If a match changes on purpose, update the expected households in [check-dakota.mjs](../scripts/check-dakota.mjs). Then try both filters, a search and a few households on a wide screen and a phone.
