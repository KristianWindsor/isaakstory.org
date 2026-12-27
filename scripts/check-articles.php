<?php
// Check that every file in website/history can be published and that its links, citations, pictures and records work.
$site = $argv[1] ?? dirname(__DIR__) . '/website';
require "$site/lib/history.php";
chdir(dirname(__DIR__));

$problems = [];
$notes = []; // Worth knowing, but no reason to fail
$claimed = [];
foreach (array_diff(scandir("$site/history"), ['.', '..', '.DS_Store', 'history.css', 'search.js']) as $file) {
    if (!str_ends_with($file, '.md')) {
        $problems[$file][] = 'Only articles belong here. Put pictures in website/img and notes outside website';
        continue;
    }
    try {
        $article = historyParse(basename($file, '.md'), file_get_contents("$site/history/$file"));
        $problems[$file] = articleProblems($article);
        foreach (['tree', 'eureka', 'borders'] as $source) {
            $id = $source === 'tree' ? $article['tree'] : historyPlace($article, $source)['id'] ?? $article[$source];
            if ($id !== null && isset($claimed["$source $id"])) {
                $problems[$file][] = "$source: $id already belongs to " . $claimed["$source $id"];
            }
            $claimed["$source $id"] = $file;
        }
    } catch (DomainException $e) {
        $problems[$file] = [$e->getMessage()];
    }
}
foreach (array_filter($problems) as $file => $list) {
    fwrite(STDERR, "website/history/$file\n  " . implode("\n  ", $list) . "\n");
}
if (array_filter($problems)) {
    exit(1);
}
echo count($problems), " encyclopedia articles checked\n";
echo implode('', array_map(fn($line) => "Note: $line\n", $notes));

function articleProblems(array $article): array
{
    $problems = [];
    if ($article['tree'] !== null && !historyPerson($article)) {
        $problems[] = "The family tree has no $article[tree]";
    }
    foreach (['eureka', 'borders'] as $source) {
        if ($article[$source] !== null && $article[$source] !== 'town' && !historyPlace($article, $source)) {
            $problems[] = "Unknown $source place: $article[$source]";
        }
    }
    foreach ($article['formerly'] as $slug) {
        if (historySlug($slug) !== $article['slug']) {
            $problems[] = "Its former address $slug belongs to another article";
        }
    }
    foreach (historyNamesakes($article) as $other) {
        if (historyLabel($other) === historyLabel($article)) {
            $problems[] = "Readers can't tell it from $other[slug]. Give both articles dates";
        }
    }

    // Escaped HTML and citations without a reference are left in the text
    $source = preg_replace('/`[^`\n]*`/', '', $article['body'] . "\n" . implode("\n", $article['facts']));
    if (preg_match('~</?[a-z][a-z0-9]*(\s[^>\n]*)?/?>~i', $source, $tag)) {
        $problems[] = "Use Markdown instead of $tag[0]";
    }
    [$body, $facts] = (new ArticleMarkdown())->article($article);
    $html = $body . implode('', $facts);
    preg_match_all('/\[\^[^]\s]+\]|\[\d{1,3}\]/', strip_tags(preg_replace('~<(sup|code)\b.*?</\1>~s', '', $html)), $citations);
    foreach (array_unique($citations[0]) as $citation) {
        $problems[] = "$citation has no reference";
    }

    if (preg_match('/\[\^?[\w-]+\]/', $article['title'])) {
        $problems[] = 'Move the citation from the title to the text';
    }
    preg_match_all('/^\[\^[\w-]+\]:/m', $source, $notes);
    foreach (array_unique(array_diff_assoc($notes[0], array_unique($notes[0]))) as $note) {
        $problems[] = "$note is defined more than once";
    }

    // Unusable links were dropped from the HTML, so look for them in the source
    preg_match_all('~(?<!!)\[(?:[^][]|\[[^]]*\])*\]\(\s*([^)\s]+)|^\[[^]^]+\]:\s*(\S+)~m', $source, $links);
    foreach (array_unique(array_filter([...$links[1], ...$links[2]])) as $href) {
        if (historyLink($href) !== null) {
            continue;
        }
        if (!preg_match('~#person/(.*)$~', $href, $person)) {
            $GLOBALS['notes'][] = "$article[slug].md mentions $href, which has no article yet";
        } elseif (historyRecord('tree', $person[1])) {
            $GLOBALS['notes'][] = "$article[slug].md links to $href, which the family tree can’t open yet";
        } else {
            $problems[] = "Broken link to $href: the family tree has no $person[1]";
        }
    }
    // Readers should reach the source itself, not only our copy of it or our own reasoning
    preg_match_all('~^(?:\[\^[\w-]+\]:|\d+\.\s).*~m', $source, $references);
    foreach ($references[0] as $reference) {
        preg_match_all('~\]\(\s*([^)\s#]+)~', $reference, $links);
        $ours = preg_filter('~^' . preg_quote(HISTORY_REPO) . '(?=research/)~', '', array_map(historyLink(...), $links[1]));
        if (!$ours || count($ours) < count($links[1])) {
            continue;
        }
        $name = "$article[slug].md " . strtok($reference, ': ');
        if (!preg_grep('~^research/sources/~', $ours)) {
            $GLOBALS['notes'][] = "$name cites only a dossier: " . basename($ours[0]);
        }
        foreach ($ours as $file) {
            if (preg_match('~\A---\n(?:(?!---\n).*\n)*?(?:source|alternate)_url\w*:\s*(?:[\w-]+:\s*)?"?(https?://[^"\s]+)~', is_file($file) ? file_get_contents($file) : '', $online)) {
                $GLOBALS['notes'][] = "$name links only to our copy of $file. The original is at $online[1]";
            }
        }
    }

    preg_match_all('/<a [^>]*?href="([^"]*)"/', $html, $links);
    foreach (array_unique($links[1]) as $href) {
        if (!linkWorks(html_entity_decode($href), $html)) {
            $problems[] = "Broken link to $href";
        }
    }

    preg_match_all('/<img [^>]*>/', $html, $images);
    preg_match_all('~<figure>(<img [^>]*>)<figcaption>~', $html, $captioned);
    foreach ($images[0] as $image) {
        preg_match('/ src="([^"]*)"/', $image, $src);
        if (historyImage(html_entity_decode($src[1])) === null) {
            $problems[] = "The site has no image $src[1]";
        }
        if (!preg_match('/ alt="[^"]+"/', $image)) {
            $problems[] = "Describe $src[1] in its alt text";
        }
        if (!in_array($image, $captioned[1], true)) {
            $problems[] = "Give $src[1] a caption with its credit, in italics on the line below";
        }
    }
    return $problems;
}

// Other websites aren't contacted
function linkWorks(string $href, string $html): bool
{
    global $site;
    static $anchors = [];
    [$path, $hash] = explode('#', $href, 2) + [1 => ''];
    if ($path === '') {
        return str_contains($html, "id=\"$hash\"");
    }
    if (str_starts_with($href, HISTORY_REPO)) {
        return file_exists(urldecode(substr($path, strlen(HISTORY_REPO))));
    }
    if (!str_starts_with($path, '/')) {
        return preg_match('~^(https?://[^/]+\.|mailto:.+@)~', $path) === 1;
    }
    if (preg_match('~^/history/(.+)$~', $path, $match)) {
        $anchors[$match[1]] ??= (new ArticleMarkdown())->article(historyArticles()[$match[1]])[0];
        return $hash === '' || str_contains($anchors[$match[1]], "id=\"$hash\"");
    }
    if (preg_match('~^/(eureka|borders)/?$~', $path, $match) && preg_match('~^\d{4}/[a-z0-9-]+$~', $hash)) {
        return historyPlace([$match[1] => $hash], $match[1]) !== null;
    }
    return in_array(rtrim($path, '/'), ['', '/novel', '/history', '/eureka', '/borders', '/family-tree', '/photo-gallery', '/map-gallery'], true)
        || (preg_match('~^/novel/chapter[a-z0-9-]+$~', $path) && is_file("$site$path.md"))
        || historyImage($path) !== null;
}
