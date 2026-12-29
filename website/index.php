<?php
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
    header('Content-Type: image/jpeg');
    header('Cache-Control: public, max-age=86400');
    readfile($plate);
    exit;
}

// Compress interactive data and JavaScript on the PHP server.
if (preg_match('~^/(?:eureka|borders|dakota|family-tree|globe)/(?:data|vendor|js)/[a-z0-9.-]+\.(js|json|geojson)$~D', $uri, $asset) && is_file(__DIR__ . $uri)) {
    header('Content-Type: ' . (['js' => 'text/javascript', 'json' => 'application/json', 'geojson' => 'application/geo+json'][$asset[1]]));
    header('Vary: Accept-Encoding');
    if (function_exists('ob_gzhandler')) {
        ob_start('ob_gzhandler');
    }
    readfile(__DIR__ . $uri);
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
    return false;
}

$novelDir = __DIR__ . '/novel/';
$imgDir   = __DIR__ . '/img/';
$slug     = trim($uri, '/');

if ($uri === '/novel' || $uri === '/history') {
    header("Location: $uri/", true, 301);
    exit;
}

// Interactive pages have their own full-screen layout. Any folder with an index.html is one.
$interactive = array_map(fn($f) => basename(dirname($f)), glob(__DIR__ . '/*/index.html'));
if (in_array($slug, $interactive, true)) {
    if ($uri !== "/$slug/") {
        header("Location: /$slug/", true, 301);
        exit;
    }
    readfile(__DIR__ . "/$slug/index.html");
    exit;
}

// Any Markdown file beside the pictures is a gallery
$galleries = array_map(fn($f) => basename($f, '.md'), glob($imgDir . '*.md'));

$files = glob($novelDir . 'chapter*.md');
usort($files, function ($a, $b) {
    preg_match('/(\d+)/', basename($a), $ma);
    preg_match('/(\d+)/', basename($b), $mb);
    return (int) $ma[1] - (int) $mb[1];
});
$chapters = array_map(fn($f) => basename($f, '.md'), $files);

if ($uri === '/sitemap.xml') {
    require __DIR__ . '/lib/sitemap.php';
    serveSitemap($interactive, $chapters, $galleries);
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
        echo '<!DOCTYPE html><html><head><title>Gone</title></head><body><h1>This chapter has been removed.</h1><p><a href="/">Return to home</a></p></body></html>';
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

if (in_array($slug, $galleries, true)) {
    $pageType    = 'gallery';
    $contentFile = "$imgDir$slug.md";
} elseif ($slug === 'novel') {
    $pageType = 'novel';
} elseif (preg_match('~^novel/(chapter\d+(?:-[a-z0-9]+)*)$~', $slug, $match) && in_array($match[1], $chapters, true)) {
    $chapter     = $match[1];
    $pageType    = 'chapter';
    $contentFile = $novelDir . $chapter . '.md';
} elseif ($slug !== '' || $asked !== '') {
    $pageType = 'missing';
    http_response_code(404);
}

if ($pageType === 'gallery' && $uri !== "/$slug") {
    header("Location: /$slug", true, 301);
    exit;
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

$prevChapter = $nextChapter = null;
$prevTitle   = $nextTitle   = '';
$pageTitle   = 'The Isaak Family Story | IsaakStory.org';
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
} elseif ($pageType === 'gallery') {
    $pageTitle = ucwords(str_replace('-', ' ', $slug)) . ' | IsaakStory.org';
} elseif ($pageType === 'missing') {
    $pageTitle = 'Page not found | IsaakStory.org';
}

// The homepage lists a few of the encyclopedia's articles, and a chapter those on its history
$articleTitles = $behind = [];
if ($pageType === 'home' || $pageType === 'chapter') {
    require_once __DIR__ . '/lib/history.php';
    if ($pageType === 'home') {
        $articleTitles = array_column(historyPreviews(), 'title');
    } else {
        $behind = historyBehind($chapter);
    }
}

$content = '';
if ($contentFile !== null) {
    $content = renderMarkdown($contentFile);
    if ($pageType === 'chapter') {
        $content = addDropCap($content);
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($pageTitle) ?></title>
<?php if ($pageType !== 'missing'): ?>
    <link rel="canonical" href="https://isaakstory.org<?= $uri ?>">
<?php endif; ?>
    <link rel="stylesheet" href="/style.css">
<?php if ($pageType === 'home'): ?>
    <meta name="description" content="How Allegra McBirney’s family came from Prussia through Poland and Bessarabia to Eureka, South Dakota, told through a 3D town, a family tree, a novel, maps and photographs.">
    <link rel="stylesheet" href="/home/home.css">
<?php endif; ?>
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
            <img src="/home/family-tree.webp" width="960" height="720" loading="lazy"
                 alt="A tree in tall green grass beneath a sunlit storm cloud. A gold line climbs through Karl, Gottlieb, David and Albert to Allegra McBirney.">
            <div>
                <h2><a href="/family-tree/">The Family Tree</a></h2>
                <p>Follow the gold line from Karl Isaak up to Allegra, or pick any two relatives
                    and see how they are connected.</p>
            </div>
        </section>
        <section class="entry">
            <ul class="titles" aria-label="Some of the articles">
            <?php foreach (array_slice($articleTitles, 0, 5) as $title): ?>
                <li><?= htmlspecialchars($title) ?></li>
            <?php endforeach; ?>
            </ul>
            <div>
                <h2><a href="/history/">The Encyclopedia</a></h2>
                <p>Look up the people, places and events behind the family’s story.</p>
            </div>
        </section>
        <section class="entry">
            <figure>
                <img src="/home/novel.webp" width="960" height="720" loading="lazy"
                     alt="A pale castle with a jagged parapet, standing in the snow.">
                <figcaption>Pabianice Castle, digitally reconstructed</figcaption>
            </figure>
            <div>
                <h2><a href="/novel/">The Novel</a></h2>
                <p>What was it like to live alongside them? My historical novel, still in
                    progress, opens near Pabianice, Poland, in 1812, as Napoleon prepares to
                    invade Russia.</p>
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
        <section class="entry">
            <img src="/home/photographs.webp" width="960" height="720" loading="lazy"
                 alt="Little Allegra in her grandmother’s arms, beside her grandfather holding a lamb. A sheep blurs past in front of them.">
            <div>
                <h2><a href="/photo-gallery">Photographs</a></h2>
                <p>Allegra in her grandmother’s arms, the town band her father played in, and
                    a wheat market crowded with wagons.</p>
            </div>
        </section>
    </main>
<?php if (is_file($imgDir . 'map-gallery.md')): ?>
    <footer><a href="/map-gallery">Map Gallery</a></footer>
<?php endif; ?>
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
