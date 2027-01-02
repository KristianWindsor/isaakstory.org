<?php
require __DIR__ . '/lib/assets.php';
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// A path with // or .. could reach a file past the rules below, such as an unpublished article
if (!is_string($uri) || preg_match('~//|/\.\.?(/|$)~', $uri)) {
    http_response_code(404);
    exit;
}

// Keep a single copy of the historical plates. Only these filenames have public routes.
if (str_starts_with($uri, '/eureka/archive/')) {
    $name = substr($uri, strlen('/eureka/archive/'));
    require __DIR__ . '/lib/eureka-archive.php';
    $plate = eurekaPlate($name);
    if ($plate === null) {
        http_response_code(404);
        exit;
    }
    serveFile($plate, 'image/jpeg', 'public, max-age=86400');
    exit;
}

// Articles are only served as checked pages, never as files
if (preg_match('~^/history/(?!(?:history\.css|search\.js|links\.(?:js|css))$)~i', $uri)) {
    require __DIR__ . '/lib/history-pages.php';
    serveHistory($uri);
    exit;
}

// The site's first chapter links were /?chapter=chapter06-the-crossing
$asked = in_array($uri, ['/', '/index.php'], true) && is_string($_GET['chapter'] ?? null) ? $_GET['chapter'] : '';

// A folder's page has one address, without the name of its file
if ($asked === '' && preg_match('~^(/(?:[a-z-]+/)?)index\.(?:php|html)$~D', $uri, $match) && is_file(__DIR__ . $uri)) {
    header("Location: $match[1]", true, 301);
    exit;
}

if (is_file(__DIR__ . $uri) && !preg_match('~\.php$~i', $uri)) {
    $type = FILE_TYPES[pathinfo($uri, PATHINFO_EXTENSION)] ?? null;
    if ($type === null) {
        return false;
    }
    serveFile(__DIR__ . $uri, $type);
    exit;
}

ob_start('ob_gzhandler'); // Everything below is a page

$novelDir = __DIR__ . '/novel/';
$slug     = trim($uri, '/');

if ($uri === '/novel' || $uri === '/history') {
    header("Location: $uri/", true, 301);
    exit;
}

// The photo and map galleries, retired in December 2026, lead to the encyclopedia and the border map
$retired = ['photo-gallery' => '/history/', 'map-gallery' => '/borders/'];
if (isset($retired[$slug])) {
    header("Location: {$retired[$slug]}", true, 301);
    exit;
}

// Interactive pages have their own full-screen layout. Any folder with an index.html is one.
$interactive = array_map(fn($f) => basename(dirname($f)), glob(__DIR__ . '/*/index.html'));
if (in_array($slug, $interactive, true)) {
    if ($uri !== "/$slug/") {
        header("Location: /$slug/", true, 301);
        exit;
    }
    echo interactivePage($slug);
    exit;
}

$files = glob($novelDir . 'chapter*.md');
usort($files, function ($a, $b) {
    preg_match('/(\d+)/', basename($a), $ma);
    preg_match('/(\d+)/', basename($b), $mb);
    return (int) $ma[1] - (int) $mb[1];
});
$chapters = array_map(fn($f) => basename($f, '.md'), $files);

if ($uri === '/sitemap.xml') {
    require __DIR__ . '/lib/sitemap.php';
    serveSitemap($interactive, $chapters);
    exit;
}

// The current name of a chapter, whatever its name or number was: null if it was removed, false if there never was one
function currentChapter(string $old, array $chapters): string|false|null
{
    $renamed = require __DIR__ . '/redirects.php';
    $name = preg_match('~^chapter\d+-(.+)$~D', $old, $match) ? $match[1] : "?chapter=$old";
    $name = array_key_exists($name, $renamed) ? $renamed[$name] : $name;
    if ($name === null) {
        return null;
    }
    foreach ($chapters as $chapter) {
        if (preg_replace('~^chapter\d+-~', '', $chapter) === $name) {
            return $chapter;
        }
    }
    return false;
}

// Every address a chapter has had leads to the current one. So do those of its Markdown file, once in /story/.
$addresses = '~^/(?|(?:novel/)?(chapter\d+-[^/.]+)/?|(?:novel|story)/(chapter\d+-[^/.]+)(\.md))$~D';
if ($asked !== '' || preg_match($addresses, $uri, $match)) {
    $current = currentChapter($asked !== '' ? $asked : $match[1], $chapters);
    $address = "/novel/$current" . ($match[2] ?? '');
    if ($current === null) {
        http_response_code(410);
        echo '<!DOCTYPE html><html><head><title>Gone</title>', SITE_ICONS,
            '</head><body><h1>This chapter has been removed.</h1><p><a href="/">Return to home</a></p></body></html>';
        exit;
    }
    if ($current !== false && $uri !== $address) {
        header("Location: $address", true, 301);
        exit;
    }
}

$chapter     = null;
$contentFile = null;
$pageType    = 'home';

if ($slug === 'novel') {
    $pageType = 'novel';
} elseif (preg_match('~^novel/(chapter\d+(?:-[a-z0-9]+)*)$~', $slug, $match) && in_array($match[1], $chapters, true)) {
    $chapter     = $match[1];
    $pageType    = 'chapter';
    $contentFile = $novelDir . $chapter . '.md';
} elseif ($slug !== '' || $asked !== '') {
    $pageType = 'missing';
    http_response_code(404);
}

function chapterInfo(string $file): array {
    $lines = file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    $h2 = $h1 = $loc = '';
    foreach ($lines as $line) {
        if (!$h2 && str_starts_with($line, '## ')) { $h2 = substr($line, 3); continue; }
        if (!$h1 && str_starts_with($line, '# '))  { $h1 = substr($line, 2); continue; }
        if ($h1 && !$loc && $line !== '---' && !str_starts_with($line, '!')) {
            $loc = str_replace('**', '', $line);
            break;
        }
    }
    return ['label' => $h2, 'title' => $h1, 'location' => $loc];
}

function renderMarkdown(string $file): string {
    require_once __DIR__ . '/lib/Parsedown.php';
    return (new Parsedown())->text(file_get_contents($file));
}

// Adds a drop cap to the first paragraph after the title block's divider,
// skipping any quotes and lists that come before it. A paragraph whose only
// markup is a single italic phrase gets none.
function addDropCap(string $html): string {
    $opening = '~(<hr />(?:\n<(blockquote|[ou]l)\b.*?\n</\2>)*+.*?)<p>(.*?)</p>~s';
    return preg_replace_callback($opening, function ($match) {
        [$original, $before, , $paragraph] = $match;
        preg_match_all('~<[a-z]+~', $paragraph, $tags);
        return $tags[0] === ['<em'] ? $original : $before . '<p class="drop-cap">' . $paragraph . '</p>';
    }, $html, 1);
}

// The pictures of a chapter load as the reader nears them, so keep their places
function sizeImages(string $html): string {
    $first = true;
    return preg_replace_callback('~<img (src="(/img/[^"]+)")~', function ($match) use (&$first) {
        $size = is_file(__DIR__ . $match[2]) ? getimagesize(__DIR__ . $match[2]) : false;
        if (!$size) {
            return $match[0];
        }
        $scale = min(1, 608 / $size[0]);
        $lazy = $first ? '' : 'loading="lazy" ';
        $first = false;
        return sprintf('<img width="%d" height="%d" %s%s', round($size[0] * $scale), round($size[1] * $scale), $lazy, $match[1]);
    }, $html);
}

$prevChapter = $nextChapter = null;
$prevTitle   = $nextTitle   = '';
$pageTitle   = 'The Isaak Story | IsaakStory.org';
if ($chapter !== null) {
    $info      = chapterInfo($novelDir . $chapter . '.md');
    $pageTitle = $info['title'] . ' | IsaakStory.org';
    $idx = array_search($chapter, $chapters);
    if ($idx > 0) {
        $prevChapter = $chapters[$idx - 1];
        $prevTitle   = chapterInfo($novelDir . $prevChapter . '.md')['title'];
    }
    if ($idx < count($chapters) - 1) {
        $nextChapter = $chapters[$idx + 1];
        $nextTitle   = chapterInfo($novelDir . $nextChapter . '.md')['title'];
    }
} elseif ($pageType === 'novel') {
    $pageTitle = 'The Novel | IsaakStory.org';
} elseif ($pageType === 'missing') {
    $pageTitle = 'Page not found | IsaakStory.org';
}

$behind = [];
$content = '';
if ($contentFile !== null) {
    require_once __DIR__ . '/lib/history.php';
    $behind = historyBehind($chapter);
    $content = screenCopies(sizeImages(addDropCap(renderMarkdown($contentFile))));
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($pageTitle) ?></title>
<?= SITE_ICONS ?>

<?php if ($pageType !== 'missing'): ?>
    <link rel="canonical" href="https://isaakstory.org<?= $uri ?>">
<?php endif; ?>
    <link rel="stylesheet" href="<?= assetUrl('/style.css') ?>">
<?php if ($pageType === 'home'): ?>
    <meta name="description" content="How Allegra McBirney’s family came from Prussia through Poland and Bessarabia to Eureka, South Dakota, told through a 3D town, a family tree, maps and photographs.">
    <link rel="preload" href="<?= assetUrl('/home/fonts/fraunces-bold.woff2') ?>" as="font" type="font/woff2" crossorigin>
    <link rel="preload" href="<?= assetUrl('/home/fonts/fraunces-italic.woff2') ?>" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="<?= assetUrl('/home/home.css') ?>">
    <style>
        /* Only the homepage uses these faces. The drop cap needs just the opening M. */
        @font-face { font-family: Fraunces; src: url(<?= assetUrl('/home/fonts/fraunces.woff2') ?>); font-display: swap; }
        @font-face { font-family: Fraunces; src: url(<?= assetUrl('/home/fonts/fraunces-italic.woff2') ?>); font-style: italic; font-display: swap; }
        @font-face { font-family: Fraunces; src: url(<?= assetUrl('/home/fonts/fraunces-bold.woff2') ?>); font-weight: 700; font-display: swap; }
        @font-face { font-family: Lora; src: url(<?= assetUrl('/home/fonts/lora.woff2') ?>); font-display: swap; }
        @font-face { font-family: Lora; src: url(<?= assetUrl('/home/fonts/lora-italic.woff2') ?>); font-style: italic; font-display: swap; }
        @font-face { font-family: 'DM Sans'; src: url(<?= assetUrl('/home/fonts/dm-sans.woff2') ?>); font-display: swap; }
        @font-face { font-family: 'DM Sans'; src: url(<?= assetUrl('/home/fonts/dm-sans-bold.woff2') ?>); font-weight: 700; font-display: swap; }
        @font-face { font-family: 'Cormorant Garamond'; src: url(<?= assetUrl('/home/fonts/cormorant-garamond-m.woff2') ?>); unicode-range: U+004D; font-display: swap; }
        .home {
            --paper: url(<?= assetUrl('/home/paper.webp') ?>);
            --arrow: url(<?= assetUrl('/home/arrow.svg') ?>);
            --wheat: url(<?= assetUrl('/favicon.svg') ?>);
        }
    </style>
<?php endif; ?>
    <?= FETCH_ON_HOVER ?>

</head>
<body<?= $pageType === 'home' ? ' class="home"' : '' ?>>
<?php if ($pageType !== 'home'): ?>
    <nav class="top-nav">
        <a class="home-link" href="/">IsaakStory.org</a>
        <?php if ($pageType === 'chapter'): ?>
            <a class="home-link" href="/novel/">The Novel</a>
        <?php endif; ?>
    </nav>
<?php endif; ?>
<?php if ($contentFile !== null): ?>
    <div id="content"><?= $content ?></div>
    <?php if ($behind): ?>
    <aside class="behind">
        <h2>The history behind this chapter</h2>
        <p><?= implode(' · ', array_map(fn($article) => "<a href=\"/history/{$article['slug']}\">{$article['titleHtml']}</a>", $behind)) ?></p>
    </aside>
    <?php endif; ?>
    <?php if ($pageType === 'chapter'): ?>
    <nav class="bottom-nav">
        <?php if ($prevChapter): ?>
            <a class="nav-btn prev" href="/novel/<?= $prevChapter ?>">
                <span class="nav-label">Previous chapter</span>
                <span class="nav-title"><?= htmlspecialchars($prevTitle) ?></span>
            </a>
        <?php endif; ?>
        <a class="home-link" href="/novel/">All chapters</a>
        <?php if ($nextChapter): ?>
            <a class="nav-btn next" href="/novel/<?= $nextChapter ?>">
                <span class="nav-label">Next chapter</span>
                <span class="nav-title"><?= htmlspecialchars($nextTitle) ?></span>
            </a>
        <?php endif; ?>
    </nav>
    <?php endif; ?>
<?php elseif ($pageType === 'home'): ?>
    <div class="paper" aria-hidden="true">
        <span></span><span></span><span></span><span></span><span></span><span></span>
    </div>
    <header id="top">
        <!-- Remove the painting's cream tint before printing it over the paper. -->
        <svg width="0" height="0" aria-hidden="true">
            <filter id="paper-white" color-interpolation-filters="sRGB">
                <feComponentTransfer>
                    <feFuncR type="linear" slope="1.012"/>
                    <feFuncG type="linear" slope="1.067"/>
                    <feFuncB type="linear" slope="1.192"/>
                </feComponentTransfer>
            </filter>
        </svg>
        <div class="heading">
            <p class="eyebrow">A family history</p>
            <h1><em>The</em> Isaak Story</h1>
            <p>From eighteenth-century Prussia through Poland and Bessarabia to the Dakota prairie.</p>
        </div>
        <div class="crossing" data-sea="<?= assetUrl('/home/previews/crossing-sea.webp') ?>" data-ship="<?= assetUrl('/home/previews/crossing-ship.webp') ?>">
            <picture>
                <source media="(max-width: 760px)" srcset="<?= assetUrl('/home/crossing-small.webp') ?>">
                <img src="<?= assetUrl('/home/crossing.webp') ?>" width="2100" height="700" fetchpriority="high"
                     alt="The Mosel steaming across the Atlantic beneath a rust-red sun, between a village and the Dakota railway.">
            </picture>
        </div>
    </header>
    <main aria-label="Explore the story">
        <section class="entry">
            <figure>
                <div class="still" data-split="51.875" data-flight="<?= assetUrl('/home/previews/eureka.mp4') ?>" data-left="<?= assetUrl('/home/previews/eureka-photo.webp') ?>"
                     data-right="<?= assetUrl('/home/previews/eureka-model.webp') ?>" data-divider="<?= assetUrl('/home/previews/eureka-divider.webp') ?>">
                    <img src="/home/eureka.webp" width="960" height="720"
                         alt="The Mewing &amp; Isaak hardware store, half in an old photograph and half in the 3D model, seen from the same spot.">
                </div>
                <figcaption><span>Photograph, early 1890s</span> <span>3D model</span></figcaption>
            </figure>
            <div>
                <h2><a href="/eureka/">Walk Through Eureka in 3D</a></h2>
                <p>I rebuilt my grandmother’s hometown from fire insurance maps and old
                    photographs. Explore it from 1893 to 1921 and again in 2026, and stand
                    where a photographer stood outside the family store.</p>
            </div>
        </section>
        <section class="entry">
            <figure class="still" data-film="<?= assetUrl('/home/previews/globe.mp4') ?>">
                <img src="/home/globe.webp" width="960" height="720" loading="lazy"
                     alt="A steamship on a globe, heading west into the Atlantic. A red line marks her way from Bremerhaven past Southampton.">
            </figure>
            <div>
                <h2><a href="/globe/">From Prussia to Dakota</a></h2>
                <p>Follow the family’s journey on a 3D globe. Cross the Atlantic with them
                    aboard the <em>Mosel</em> in 1878, and see at each stop why they moved on.</p>
            </div>
        </section>
        <section class="entry">
            <figure class="still" data-split="50" data-left="<?= assetUrl('/home/previews/dakota-1880.webp') ?>"
                 data-right="<?= assetUrl('/home/previews/dakota-today.webp') ?>" data-divider="<?= assetUrl('/home/previews/dakota-divider.webp') ?>">
                <img src="/home/dakota.webp" width="960" height="720" loading="lazy"
                     alt="Gottlieb and August Isaak’s neighborhood, half on a map of 1880 with a name on each farm and half in an aerial photograph of today.">
            </figure>
            <div>
                <h2><a href="/dakota/">Who Lived Here in 1880?</a></h2>
                <p>Find the Isaaks’ farms on the Dakota prairie and the neighbors who had
                    crossed the ocean with them. Then see the same land today.</p>
            </div>
        </section>
        <section class="entry">
            <figure class="still" data-film="<?= assetUrl('/home/previews/family-tree.mp4') ?>">
                <img src="/home/family-tree.webp" width="960" height="720" loading="lazy"
                     alt="A tree in tall green grass beneath a sunlit storm cloud. A gold line climbs through Karl, Gottlieb, David and Albert to Allegra McBirney.">
            </figure>
            <div>
                <h2><a href="/family-tree/">The Family Tree</a></h2>
                <p>Follow the gold line from Karl Isaak up to Allegra, or pick any two relatives
                    and see how they are connected.</p>
            </div>
        </section>
        <section class="entry" id="encyclopedia">
            <figure class="still" aria-hidden="true">
                <img src="/home/encyclopedia.webp" width="480" height="320" loading="lazy" alt="">
            </figure>
            <div>
                <h2><a href="/history/">The Encyclopedia</a></h2>
                <p>Look up the people, places and events behind the family’s story.</p>
            </div>
        </section>
        <section class="entry">
            <figure class="still" data-film="<?= assetUrl('/home/previews/borders.mp4') ?>" data-years="2026 1700 24">
                <img src="/home/borders.webp" width="960" height="720" loading="lazy"
                     alt="A map of Europe in 2026, showing Germany, Poland, Romania, Russia and Turkey in different colors.">
            </figure>
            <div>
                <h2><a href="/borders/">The World’s Changing Borders</a></h2>
                <p>In little more than twenty years, Pabianice passed from Poland to Prussia,
                    to Napoleon’s Duchy of Warsaw, and then to the tsar. Turn the globe and slide
                    through three centuries to see who ruled each place the family lived, from
                    Prussia to Dakota.</p>
            </div>
        </section>
    </main>
    <section class="about" aria-labelledby="about-heading">
        <div class="closing">
            <div>
                <h2 id="about-heading">About the project</h2>
                <p>My grandmother, Allegra McBirney, grew up above her family’s hardware store
                    in the small town of Eureka, South Dakota. The story of how they came to be
                    there begins in <span>eighteenth-century</span> Prussia and passes through Poland and the
                    German colonies of Bessarabia. This site is my ongoing effort to reconstruct
                    and preserve that history.</p>
                <div class="signature">
                    <i>— Kristian Windsor</i>
                    <a href="/about/" aria-label="Read more about the project">Read more</a>
                </div>
            </div>
            <figure>
                <img src="/img/photos/1930-allegra-roesch-grandparents.jpg" width="1441" height="1091"
                     loading="lazy" alt="Rosina holds Allegra and Friedrich holds a lamb as a sheep rushes past.">
                <figcaption>Allegra Isaak with her grandparents Rosina and Friedrich Roesch, 1930.
                    <span>McBirney family collection, digitally restored.</span></figcaption>
            </figure>
        </div>
    </section>
    <footer>
        <a href="#top" class="brand">The Isaak Story</a>
        <a href="#top">Back to top <span aria-hidden="true">↑</span></a>
    </footer>
    <script type="module">
        // Once this page has loaded, fetch in the background what the pages it leads to start with, in the order they are
        // listed here. If the mouse comes near a link first, its page goes first. See docs/loading.md.
        const links = [...document.querySelectorAll('.entry a')], fetched = new Map();
        const get = (address, signal) => fetch(address, { priority: 'low', signal });
        // The moving pictures come last, and not for a visitor who has asked for less motion
        const calm = matchMedia('(prefers-reduced-motion: reduce)');
        let leaving = false, pictures, previews, pointer, fetchedAhead = false;

        /** The styles, scripts, data and pictures that a page's own HTML lists for a screen like this one. */
        async function contents(address, signal) {
            const page = new DOMParser().parseFromString(await (await get(address, signal)).text(), 'text/html');
            const parts = [page, ...Array.from(page.querySelectorAll('template'), later => later.content)];
            const files = parts.flatMap(part => [...part.querySelectorAll('link[rel=stylesheet], link[rel$=preload], link[rel=prefetch], script[src]')]);
            const fitting = files.filter(({ media }) => !media || matchMedia(media).matches);
            return [...new Set(fitting.map(file => new URL(file.getAttribute('href') ?? file.getAttribute('src'), address).href))];
        }

        /** Everything that a page starts with, once the pictures that this page is loading are there. Not all of it at once,
            or a click on a slow connection would come before any file is complete. */
        async function fetchPage(address, signal) {
            const files = await contents(address, signal);
            await pictures;
            await Promise.all(Array.from({ length: 16 }, async () => {
                while (files.length) await (await get(files.shift(), signal)).arrayBuffer();
            }));
        }
        function ahead({ href }) {
            if (!fetched.has(href)) {
                const stop = new AbortController();
                fetched.set(href, { stop, done: fetchPage(href, stop.signal).catch(() => fetched.delete(href)) });
            }
            return fetched.get(href).done;
        }

        const load = images => Promise.all(images.map(image => { image.loading = 'eager'; return image.decode().catch(() => {}); }));

        // Not for a visitor who has asked the browser to save data
        if (!navigator.connection?.saveData) {
            addEventListener('load', () => {
                for (const link of links) for (const sign of ['mouseenter', 'focus']) link.addEventListener(sign, () => ahead(link));
            });
            async function preview() {
                if (leaving || !fetchedAhead || calm.matches) return;
                previews ??= import('<?= assetUrl('/home/previews.js') ?>');
                try {
                    const module = await previews;
                    if (!leaving && !calm.matches) module.start(pointer);
                } catch { previews = undefined; }
            }
            calm.addEventListener('change', () => {
                if (calm.matches) previews?.then(module => module.pause(), () => {});
                else preview();
            });
            // A mouse already resting on a picture starts it as soon as it arrives
            addEventListener('pointermove', ({ pointerType, clientX: x, clientY: y }) => {
                if (pointerType !== 'touch') pointer = { x, y };
            }, { passive: true });
            // After loading, and again when the visitor comes back to this page
            addEventListener('pageshow', async () => {
                leaving = false;
                // The pictures that the visitor can soon scroll to come before the first page, and the others before the rest.
                pictures = load([...document.images].filter(image => image.getBoundingClientRect().top < innerHeight + 1250));
                await ahead(links[0]);
                pictures = load([...document.images]);
                for (const link of links) if (!leaving) await ahead(link);
                await Promise.allSettled([...fetched.values()].map(page => page.done));
                fetchedAhead = !leaving;
                preview();
            });
            // Whoever clicks on a link needs the whole connection for that page.
            addEventListener('click', ({ target, metaKey, ctrlKey, shiftKey }) => {
                const link = target.closest('a');
                if (!link || link.hash === '#top' || metaKey || ctrlKey || shiftKey) return;
                leaving = true;
                for (const [address, { stop }] of fetched) if (address !== link.href) stop.abort();
                previews?.then(module => module.pause(), () => {});
            });
        }
    </script>
<?php elseif ($pageType === 'novel'): ?>
    <header class="site-header">
        <h1 class="site-title">The Novel</h1>
        <p>This historical novel begins in 1812 with Karl Isaak, Allegra McBirney’s
            great-great-grandfather, and follows several generations of the Isaak
            family from Poland through Bessarabia to America. It remains a work in progress.</p>
        <p>A family tree tells us when our ancestors were born, whom they married, and
            when they died. I wanted to know what it was like to live alongside them.
            What did they eat? Who were their closest friends? What persuaded them to
            leave everything they knew for a country they had never seen? This novel
            is my attempt to answer those questions, drawing as closely as possible
            on <a href="/history/">the historical record</a> while imagining some of the
            scenes and conversations in between.</p>
    </header>
    <ul>
    <?php foreach ($chapters as $name):
        $info = chapterInfo($novelDir . $name . '.md');
    ?>
        <li>
            <a href="/novel/<?= $name ?>">
                <span class="chapter-label"><?= htmlspecialchars($info['label']) ?></span>
                <span class="chapter-title"><?= htmlspecialchars($info['title']) ?></span>
                <?php if ($info['location']): ?>
                <span class="chapter-location"><?= htmlspecialchars($info['location']) ?></span>
                <?php endif; ?>
            </a>
        </li>
    <?php endforeach; ?>
    </ul>
<?php else: ?>
    <div id="content">
        <h1>Page not found</h1>
        <p>There is no page at this address. You may find what you’re looking for in
            <a href="/novel/">the novel</a>, <a href="/history/">the encyclopedia</a>
            or on <a href="/">the home page</a>.</p>
    </div>
<?php endif; ?>
</body>
</html>
