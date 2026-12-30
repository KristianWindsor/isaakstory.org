# Keeping old links working

An address that has been public keeps working. It opens the page, redirects once (301) to the page that replaced it, or says that the page was removed (410). Anything else is a 404. `scripts/check.sh` tests this with [old-urls.txt](../scripts/old-urls.txt), the list of addresses that have moved or gone since April 2026. In a full clone it also looks through Git for everything `main` has published that had an address: pages, pictures, sections of articles, and the people, places, photographs, buildings and stops that the interactive pages open.

## The novel

The novel was retired on December 30, 2026, and its last version is in Git at [1eace02](https://github.com/KristianWindsor/isaakstory.org/tree/1eace02a464f02acaeb010b02dbbada6ac08dbf8/website/novel). The [router](../website/index.php) answers every address of the kind its chapters had with 410 Gone: `/novel/…`, `/chapter06-…`, `/story/chapter…` and `/?chapter=…`.

## Moving or removing a page

- **Articles:** list an old slug under `formerly` and an old section under `moved`, in the article's [front matter](history.md#optional-details).
- **The family tree, the 3D town, the globe and the border map:** the server never sees what follows `#`, so each page handles its own. Keep the IDs of people, places, buildings, photographs and stops on the journey. If a year of the town is replaced, add it to [address.js](../website/eureka/js/address.js).
- **A section, person or building with no successor:** add its address to old-urls.txt as `missing`. The page still opens, with nothing selected.
- **Other pages:** redirect in the router and add the old address to old-urls.txt.

## Add a page

The [router](../website/index.php) finds articles and any folder with an `index.html` by itself, and `/sitemap.xml` lists what it finds. Only a page of another kind needs a route in the router and a line in [sitemap.php](../website/lib/sitemap.php). Every page names its own address in a canonical link, which an `index.html` has to include itself.

The homepage doesn’t find new pages. [Add an entry](homepage.md#add-an-entry) in the same pull request, with a picture. `scripts/check.sh` fails if a page at the top level isn’t linked there.
