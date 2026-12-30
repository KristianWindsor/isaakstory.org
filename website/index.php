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

// The novel, retired in December 2026: every address its chapters had, from the first, /?chapter=chapter6-the-crossing,
// to /novel/chapter15-the-crossing. Ahead of the files, so that drafts left in a checkout aren't served either.
$novel = isset($_GET['chapter']) && in_array($uri, ['/', '/index.php'], true)
    || preg_match('~^/(?:novel(?:/.*)?|story/chapter.*|chapter\d.*)$~Ds', $uri);

// A folder's page has one address, without the name of its file
if (!$novel && preg_match('~^(/(?:[a-z-]+/)?)index\.(?:php|html)$~D', $uri, $match) && is_file(__DIR__ . $uri)) {
    header("Location: $match[1]", true, 301);
    exit;
}

if (!$novel && is_file(__DIR__ . $uri) && !preg_match('~\.php$~i', $uri)) {
    $type = FILE_TYPES[pathinfo($uri, PATHINFO_EXTENSION)] ?? null;
    if ($type === null) {
        return false;
    }
    serveFile(__DIR__ . $uri, $type);
    exit;
}

ob_start('ob_gzhandler'); // Everything below is a page

$slug = trim($uri, '/');

if ($uri === '/history') {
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

if ($uri === '/sitemap.xml') {
    require __DIR__ . '/lib/sitemap.php';
    serveSitemap($interactive);
    exit;
}

$pageType  = 'home';
$pageTitle = 'The Isaak Family Story | IsaakStory.org';
if ($novel) {
    $pageType  = 'novel';
    $pageTitle = 'The novel has been retired | IsaakStory.org';
    http_response_code(410);
} elseif ($slug !== '') {
    $pageType  = 'missing';
    $pageTitle = 'Page not found | IsaakStory.org';
    http_response_code(404);
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($pageTitle) ?></title>
<?php if ($pageType === 'home'): ?>
    <link rel="canonical" href="https://isaakstory.org<?= $uri ?>">
<?php endif; ?>
    <link rel="stylesheet" href="<?= assetUrl('/style.css') ?>">
<?php if ($pageType === 'home'): ?>
    <meta name="description" content="How Allegra McBirney’s family came from Prussia through Poland and Bessarabia to Eureka, South Dakota, told through a 3D town, a family tree, maps and photographs.">
    <link rel="stylesheet" href="<?= assetUrl('/home/home.css') ?>">
<?php endif; ?>
    <?= FETCH_ON_HOVER ?>

</head>
<body<?= $pageType === 'home' ? ' class="home"' : '' ?>>
<?php if ($pageType !== 'home'): ?>
    <nav class="top-nav">
        <a class="home-link" href="/">IsaakStory.org</a>
    </nav>
<?php endif; ?>
<?php if ($pageType === 'home'): ?>
    <header>
        <h1>The Isaak Family Story</h1>
        <p>My grandmother, Allegra McBirney, grew up above her family’s hardware store
            in the small town of Eureka, South Dakota. The story of how they came to be
            there begins in eighteenth-century Prussia and passes through Poland and the
            German colonies of Bessarabia. This site is my ongoing effort to reconstruct
            and preserve that history.</p>
    </header>
    <main>
        <section class="entry">
            <figure>
                <img src="/home/eureka.webp" width="960" height="720" fetchpriority="high"
                     alt="The Mewing &amp; Isaak hardware store, half in an old photograph and half in the 3D model, seen from the same spot.">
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
            <img src="/home/globe.webp" width="960" height="720" loading="lazy"
                 alt="A steamship on a globe, heading west into the Atlantic. A red line marks her way from Bremerhaven past Southampton.">
            <div>
                <h2><a href="/globe/">From Prussia to Dakota</a></h2>
                <p>Follow the family’s journey on a 3D globe. Cross the Atlantic with them
                    aboard the <em>Mosel</em> in 1878, and see at each stop why they moved on.</p>
            </div>
        </section>
        <section class="entry">
            <img src="/home/dakota.webp" width="960" height="720" loading="lazy"
                 alt="Gottlieb and August Isaak’s neighborhood, half on a map of 1880 with a name on each farm and half in an aerial photograph of today.">
            <div>
                <h2><a href="/dakota/">Who Lived Here in 1880?</a></h2>
                <p>Find the Isaaks’ farms on the Dakota prairie and the neighbors who had
                    crossed the ocean with them. Then see the same land today.</p>
            </div>
        </section>
        <section class="entry">
            <img src="/home/family-tree.webp" width="960" height="720" loading="lazy"
                 alt="A tree in tall green grass beneath a sunlit storm cloud. A gold line climbs through Karl, Gottlieb, David and Albert to Allegra McBirney.">
            <div>
                <h2><a href="/family-tree/">The Family Tree</a></h2>
                <p>Follow the gold line from Karl Isaak up to Allegra, or pick any two relatives
                    and see how they are connected.</p>
            </div>
        </section>
        <section class="entry">
            <img src="/home/encyclopedia.webp" width="960" height="720" loading="lazy"
                 alt="A catalog card for Gottlieb Isaak (1834–1921) with a family portrait and references to Kulm, Louise Schulz and the steamship Mosel.">
            <div>
                <h2><a href="/history/">The Encyclopedia</a></h2>
                <p>Look up the people, places and events behind the family’s story.</p>
            </div>
        </section>
        <section class="entry">
            <img src="/home/borders.webp" width="960" height="720" loading="lazy"
                 alt="Map of central Europe in 1815 above a year slider. Pins mark Pabianice in the Kingdom of Poland and Kulm in the Russian Empire.">
            <div>
                <h2><a href="/borders/">Europe’s Changing Borders</a></h2>
                <p>In little more than twenty years, Pabianice passed from Poland to Prussia,
                    to Napoleon’s Duchy of Warsaw, and then to the tsar. Slide through three
                    centuries to see who ruled the places the family left behind.</p>
            </div>
        </section>
    </main>
    <template id="ahead">
        <?= fetchAhead('eureka') ?>

<?php foreach (['-small' => '(max-width: 800px), (pointer: coarse)', '' => '(min-width: 801px) and (pointer: fine)'] as $size => $screen): ?>
<?php foreach (['walls', 'ground'] as $texture): ?>
        <link rel="prefetch" href="/eureka/textures/<?= $texture . $size ?>.webp" as="image" media="<?= $screen ?>">
        <link rel="prefetch" href="/eureka/textures/<?= $texture . $size ?>-height.webp" as="image" media="<?= $screen ?>">
<?php endforeach; ?>
<?php endforeach; ?>
    </template>
    <script>
        // Once this page has loaded, fetch the 3D town's files in the background, unless data is slow or being saved
        addEventListener('load', () => {
            const { saveData, effectiveType = '4g' } = navigator.connection ?? {};
            if (saveData || effectiveType !== '4g') return;
            for (const link of document.getElementById('ahead').content.querySelectorAll('link')) {
                if (matchMedia(link.media).matches) document.head.append(link); // prefetching itself ignores media
            }
        });
    </script>
<?php elseif ($pageType === 'novel'): ?>
    <div id="content">
        <h1>The novel has been retired</h1>
        <p>The historical novel that appeared here is no longer published. The family’s history is told in
            <a href="/history/">the encyclopedia</a> and on <a href="/">the home page</a>.</p>
    </div>
<?php else: ?>
    <div id="content">
        <h1>Page not found</h1>
        <p>There is no page at this address. You may find what you’re looking for in
            <a href="/history/">the encyclopedia</a> or on <a href="/">the home page</a>.</p>
    </div>
<?php endif; ?>
</body>
</html>
