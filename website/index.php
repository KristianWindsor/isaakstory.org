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
if (preg_match('~^/(?:eureka|borders|family-tree)/(?:data|vendor|js)/[a-z0-9.-]+\.(js|json)$~D', $uri, $asset) && is_file(__DIR__ . $uri)) {
    header('Content-Type: ' . ($asset[1] === 'js' ? 'text/javascript' : 'application/json'));
    header('Vary: Accept-Encoding');
    if (function_exists('ob_gzhandler')) {
        ob_start('ob_gzhandler');
    }
    readfile(__DIR__ . $uri);
    exit;
}

// Articles are only served as checked pages, never as files
if (preg_match('~^/history/(?!history\.css$|search\.js$)~i', $uri)) {
    require __DIR__ . '/lib/history-pages.php';
    serveHistory($uri);
    exit;
}

if (is_file(__DIR__ . $uri)) {
    return false;
}

$novelDir = __DIR__ . '/novel/';
$imgDir   = __DIR__ . '/img/';
$slug     = trim($uri, '/');

if ($uri === '/novel' || $uri === '/history') {
    header("Location: $uri/", true, 301);
    exit;
}

// Interactive pages have their own full-screen layout.
if ($uri === '/eureka' || $uri === '/borders' || $uri === '/family-tree') {
    header("Location: $uri/", true, 301);
    exit;
}
if ($uri === '/eureka/' || $uri === '/borders/' || $uri === '/family-tree/') {
    readfile(__DIR__ . $uri . 'index.html');
    exit;
}

$files = glob($novelDir . 'chapter*.md');
usort($files, function ($a, $b) {
    preg_match('/(\d+)/', basename($a), $ma);
    preg_match('/(\d+)/', basename($b), $mb);
    return (int) $ma[1] - (int) $mb[1];
});
$chapters = array_map(fn($f) => basename($f, '.md'), $files);

// Keep direct links to the original Markdown files working.
if (preg_match('~^story/([^/]+)\.md$~', $slug, $match) && in_array($match[1], $chapters, true)) {
    header('Location: /novel/' . $match[1] . '.md', true, 301);
    exit;
}

$redirects = require __DIR__ . '/redirects.php';
if (array_key_exists($slug, $redirects) && $redirects[$slug] === null) {
    http_response_code(410);
    echo '<!DOCTYPE html><html><head><title>Gone</title></head><body><h1>This chapter has been removed.</h1><p><a href="/">Return to home</a></p></body></html>';
    exit;
}
if (isset($redirects[$slug]) || in_array($slug, $chapters, true)) {
    header('Location: /novel/' . ($redirects[$slug] ?? $slug), true, 301);
    exit;
}

$chapter     = null;
$contentFile = null;
$pageType    = 'home';

if ($slug === 'photo-gallery') {
    $pageType    = 'gallery';
    $contentFile = $imgDir . 'photo-gallery.md';
} elseif ($slug === 'map-gallery') {
    $pageType    = 'gallery';
    $contentFile = $imgDir . 'map-gallery.md';
} elseif ($slug === 'novel') {
    $pageType = 'novel';
} elseif (preg_match('~^novel/(chapter\d+(?:-[a-z0-9]+)*)$~', $slug, $match) && in_array($match[1], $chapters, true)) {
    $chapter     = $match[1];
    $pageType    = 'chapter';
    $contentFile = $novelDir . $chapter . '.md';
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
$pageTitle   = 'IsaakStory.org';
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
} elseif ($slug === 'photo-gallery') {
    $pageTitle = 'Photo Gallery | IsaakStory.org';
} elseif ($slug === 'map-gallery') {
    $pageTitle = 'Map Gallery | IsaakStory.org';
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
    <link rel="stylesheet" href="/style.css">
</head>
<body>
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
    <header class="site-header">
        <h1 class="site-title">IsaakStory.org</h1>
        <p class="subtitle">The Ancestral Journey of Allegra McBirney and the Isaak Family</p>
    </header>
    <p>My grandmother, Allegra McBirney, grew up above her family’s hardware store
        in the small town of Eureka, South Dakota. The story of how her family came
        to be there stretches back more than two centuries, to the German countryside
        of eighteenth-century Prussia.</p>
    <p>IsaakStory is my ongoing effort to reconstruct and preserve that history.
        It follows generations of the Isaak family through Poland during the Napoleonic
        Wars, the German colonies of Bessarabia in the Russian Empire, and the
        settlement of the American Dakotas.</p>
    <nav aria-label="Explore IsaakStory">
        <ul>
            <li><a href="/novel/">The Novel</a></li>
            <?php require __DIR__ . '/lib/history.php'; if (historyArticles()): ?>
            <li><a href="/history/">The Encyclopedia</a></li>
            <?php endif; ?>
            <li><a href="/family-tree/">Isaak Family Tree</a></li>
            <li><a href="/eureka/">Eureka in 3D</a></li>
            <li><a href="/borders/">Borders of Europe, 1700–2000</a></li>
            <li><a href="/photo-gallery">Photo Gallery</a></li>
            <li><a href="/map-gallery">Map Gallery</a></li>
        </ul>
    </nav>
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
            on the historical record while imagining some of the scenes and
            conversations in between.</p>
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
<?php endif; ?>
</body>
</html>
