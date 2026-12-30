<?php
// Serves everything under /history/ except its stylesheets and scripts
require_once __DIR__ . '/assets.php';
require_once __DIR__ . '/history.php';

function serveHistory(string $uri): void
{
    if (function_exists('ob_gzhandler')) {
        ob_start('ob_gzhandler');
    }
    if ($uri === '/history/') {
        $query = is_string($_GET['q'] ?? null) ? trim($_GET['q']) : '';
        historyPage('The Encyclopedia', fn() => historyIndex($query), [
            'description' => 'The people, places and events of the Isaak family’s journey from Prussia to the Dakotas.',
            'path' => '/history/',
        ]);
        return;
    }
    if ($uri === '/history/index.json') {
        header('Content-Type: application/json');
        echo json_encode(historyPreviews(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        return;
    }

    $name = preg_replace('~(\.md|/)$~D', '', substr($uri, strlen('/history/')));
    $slug = historySlug($name);
    if ($slug === null) {
        http_response_code(404);
        historyPage('Article not found', fn() => historyMissing($name));
    } elseif ($uri !== "/history/$slug") {
        header("Location: /history/$slug", true, 301);
    } else {
        $article = historyArticles()[$slug];
        [$body, $facts] = (new ArticleMarkdown())->article($article);
        preg_match('/<img [^>]*src="([^"]*)"/', $body, $image);
        historyPage(historyLabel($article), fn() => historyArticle($article, screenCopies($body), $facts), [
            'description' => $article['summary'],
            'path' => "/history/$slug",
            'image' => html_entity_decode($image[1] ?? ''),
        ]);
    }
}

function historyPage(string $title, callable $content, array $about = []): void
{
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?= htmlspecialchars($title) ?> | IsaakStory.org</title>
<?= SITE_ICONS ?>

<?php if ($about): $url = 'https://isaakstory.org' . $about['path']; ?>
    <meta name="description" content="<?= htmlspecialchars($about['description']) ?>">
    <link rel="canonical" href="<?= $url ?>">
    <meta property="og:title" content="<?= htmlspecialchars($title) ?>">
    <meta property="og:description" content="<?= htmlspecialchars($about['description']) ?>">
    <meta property="og:url" content="<?= $url ?>">
<?php if (!empty($about['image'])): ?>
    <meta property="og:image" content="<?= htmlspecialchars('https://isaakstory.org' . $about['image']) ?>">
<?php endif; ?>
<?php endif; ?>
    <link rel="stylesheet" href="<?= assetUrl('/style.css') ?>">
    <link rel="stylesheet" href="<?= assetUrl('/history/history.css') ?>">
    <?= FETCH_ON_HOVER ?>

</head>
<body>
    <nav class="top-nav" aria-label="Site">
        <a class="home-link" href="/">IsaakStory.org</a>
<?php if ($title !== 'The Encyclopedia'): ?>
        <a class="home-link" href="/history/">The Encyclopedia</a>
<?php endif; ?>
    </nav>
    <main>
<?php $content(); ?>
    </main>
</body>
</html>
<?php
}

function historySearchForm(string $query = ''): void
{
    ?>
    <form id="search" action="/history/" role="search">
        <label for="q">Find an article</label>
        <input id="q" name="q" type="search" value="<?= htmlspecialchars($query) ?>" maxlength="100" autocomplete="off" spellcheck="false">
        <button>Search</button>
    </form>
<?php
}

function historyIndex(string $query): void
{
    ?>
    <h1>The Encyclopedia</h1>
    <p>The people, places and events of the Isaak family’s journey from Prussia to the Dakotas.
        These articles follow the historical record. <a href="/novel/">The novel</a> imagines the scenes in between.</p>
<?php
    historySearchForm($query);
    [$named, $mentions] = historySearch($query);
    echo '    <p id="found" role="status">';
    if ($query !== '') {
        $count = count($named) + count($mentions);
        echo $count === 0 ? 'No articles match' : ($count === 1 ? '1 article matches' : "$count articles match"),
            ' “', htmlspecialchars($query), '”. <a href="/history/">Show all articles</a>';
    }
    echo "</p>\n    <div id=\"articles\">\n";
    $query === '' ? historyBrowse() : historyResults($named, $mentions);
    echo "    </div>\n    <script defer src=\"" . assetUrl('/history/search.js') . "\"></script>\n";
}

function historyResults(array $named, array $mentions): void
{
    if (!$named && !$mentions) {
        echo "    <p>Try a shorter name or another spelling. <a href=\"/family-tree/\">The family tree</a> has many relatives without an article.</p>\n";
    }
    if ($named) {
        historyList($named);
    }
    if ($mentions) {
        echo "    <h2>Mentioned in</h2>\n";
        historyList($mentions);
    }
}

// Sections by kind. Long ones become a line per article, with links to each letter.
function historyBrowse(): void
{
    $sections = [];
    foreach (historyArticles() as $slug => $article) {
        $sections[$article['kind'] ?? ''][$slug] = $article;
    }
    $sections = array_filter(array_merge(array_fill_keys([...array_keys(HISTORY_KINDS), ''], []), $sections));
    $names = HISTORY_KINDS + ['' => 'More articles'];
    if (count($sections) > 1) {
        echo "    <nav class=\"jumps\" aria-label=\"Kinds of article\">\n";
        foreach ($sections as $kind => $articles) {
            echo '        <a href="#', $kind ?: 'more', '">', $names[$kind], ' <span>', count($articles), "</span></a>\n";
        }
        echo "    </nav>\n";
    }
    foreach ($sections as $kind => $articles) {
        $id = $kind ?: 'more';
        echo count($sections) > 1 ? "    <h2 id=\"$id\">$names[$kind]</h2>\n" : '';
        if (count($articles) <= 24) {
            historyList($articles);
            continue;
        }
        $letters = [];
        foreach ($articles as $slug => $article) {
            $letters[mb_strtoupper(mb_substr(historyFold($article['title']), 0, 1))][$slug] = $article;
        }
        echo "    <nav class=\"jumps letters\" aria-label=\"$names[$kind] by letter\">\n";
        foreach (array_keys($letters) as $letter) {
            echo "        <a href=\"#$id-$letter\">$letter</a>\n";
        }
        echo "    </nav>\n";
        foreach ($letters as $letter => $group) {
            echo "    <h3 id=\"$id-$letter\">$letter</h3>\n";
            historyList($group, 'brief');
        }
    }
}

function historyList(array $articles, string $class = ''): void
{
    echo "    <ul class=\"articles $class\">\n";
    foreach ($articles as $slug => $article) {
        $dates = historyDates($article);
        $summary = $article['summary'];
        if ($class === 'brief') { // One line has no room to repeat the title
            $summary = preg_replace('/^(?:The )?' . preg_quote($article['title'], '/') . '(?: \([^)]*\))?,? /u', '', $summary);
        }
        echo "        <li><a href=\"/history/$slug\">{$article['titleHtml']}</a>",
            $dates === '' ? '' : ' <span class="dates">' . htmlspecialchars($dates) . '</span>',
            '<p>', htmlspecialchars($summary), "</p></li>\n";
    }
    echo "    </ul>\n";
}

function historyMissing(string $name): void
{
    [$named] = historySearch(str_replace('-', ' ', $name));
    ?>
    <h1>Article not found</h1>
    <p>There is no article at this address.<?= $named ? ' You may be looking for:' : '' ?></p>
<?php
    if ($named) {
        historyList($named);
    }
    historySearchForm();
}

function historyArticle(array $article, string $body, array $facts): void
{
    ob_start();
    if ($facts) {
        echo "\n<dl class=\"facts\">\n";
        foreach ($facts as $label => $fact) {
            echo '<div><dt>', htmlspecialchars($label), "</dt><dd>$fact</dd></div>\n";
        }
        echo '</dl>';
    }
    if ($visits = historyVisits($article)) {
        echo "\n<p class=\"visits\">";
        foreach ($visits as $url => $label) {
            echo '<a href="', htmlspecialchars($url), '">', htmlspecialchars($label), '</a> ';
        }
        echo '</p>';
    }
    preg_match_all('~<h2 id="([^"]*)">(.*?)</h2>~s', $body, $headings, PREG_SET_ORDER);
    if (count($headings) > 3) {
        echo "\n<nav class=\"jumps\" aria-label=\"Contents\">\n";
        foreach ($headings as [, $id, $heading]) {
            echo "<a href=\"#$id\">", strip_tags(preg_replace('~<sup.*?</sup>~s', '', $heading)), "</a>\n";
        }
        echo '</nav>';
    }
    $aside = ob_get_clean();
    // After the opening paragraph
    $body = preg_replace_callback(HISTORY_OPENING, fn($match) => $match[0] . $aside, $body, 1);

    echo "<article>\n<h1>{$article['titleHtml']}</h1>\n";
    if ($namesakes = historyNamesakes($article)) {
        echo '<p class="namesakes">Other articles with this name: ', implode(', ', array_map(fn($other) =>
            "<a href=\"/history/{$other['slug']}\">" . htmlspecialchars(historyLabel($other)) . '</a>', $namesakes)), "</p>\n";
    }
    echo $body, "\n</article>\n";
    $mentions = [];
    foreach (historyMentions($article['slug']) as $other) {
        $mentions["/history/{$other['slug']}"] = historyLabel($other);
    }
    $lists = array_filter(['Mentioned in' => $mentions, 'In the novel' => historyChapters($article)]);
    if ($lists) {
        echo '<aside class="mentions">';
        foreach ($lists as $heading => $links) {
            echo "<h2>$heading</h2><p>", implode(' · ', array_map(fn($href, $label) =>
                "<a href=\"$href\">" . htmlspecialchars($label) . '</a>', array_keys($links), $links)), '</p>';
        }
        echo "</aside>\n";
    }
}
