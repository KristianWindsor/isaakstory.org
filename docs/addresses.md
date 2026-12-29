# Keeping old links working

An address that has been public keeps working. It opens the page, redirects once (301) to the page that replaced it, or says that the page was removed (410). Anything else is a 404. `scripts/check.sh` tests this with [old-urls.txt](../scripts/old-urls.txt), the list of addresses that have moved or gone since April 2026. In a full clone it also looks through Git for everything `main` has published that had an address: pages, pictures, sections of articles, and the people, places, photographs, buildings and stops that the interactive pages open.

## Rename or remove a chapter

The [router](../website/index.php) finds a chapter by the words after its number, so `/chapter06-the-crossing` opens The Crossing at any number. Two chapters can't share those words, and a new one can't take words that redirects.php lists. When they change:

1. In [redirects.php](../website/redirects.php), add the old words with the current ones, or with `null` if nothing replaces the chapter. Point earlier entries straight to the current words too.
2. In old-urls.txt, change the old words in the second column. Add the address that has just been retired.

Choose the successor by reading both texts. If a chapter was split, that is usually the part with its opening scenes.

## Everything else

- **Articles:** list an old slug under `formerly` and an old section under `moved`, in the article's [front matter](history.md#optional-details).
- **The family tree, the 3D town, the globe and the border map:** the server never sees what follows `#`, so each page handles its own. Keep the IDs of people, places, buildings, photographs and stops on the journey. If a year of the town is replaced, add it to [address.js](../website/eureka/js/address.js).
- **A section, person or building with no successor:** add its address to old-urls.txt as `missing`. The page still opens, with nothing selected.
- **Other pages:** redirect in the router and add the old address to old-urls.txt.

## Add a page

The [router](../website/index.php) finds chapters, articles, galleries (`website/img/*.md`) and any folder with an `index.html` by itself, and `/sitemap.xml` lists what it finds. Only a page of another kind needs a route in the router and a line in [sitemap.php](../website/lib/sitemap.php). Every page names its own address in a canonical link, which an `index.html` has to include itself.

The homepage doesn’t find new pages. [Add an entry](homepage.md#add-an-entry) in the same pull request, with a picture. `scripts/check.sh` fails if a page at the top level isn’t linked there. The novel is left out on purpose, and [check-urls.php](../scripts/check-urls.php) names it as the exception.
