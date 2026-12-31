<?php
// Check that every file in website/history can be published, that its links, citations, pictures and records work,
// and that the rest of the site links only to what is there.
$site = $argv[1] ?? dirname(__DIR__) . '/website';
require "$site/lib/history.php";
chdir(dirname(__DIR__));

$problems = [];
$notes = []; // Worth knowing, but no reason to fail
foreach (array_diff(scandir("$site/history"), ['.', '..', '.DS_Store', 'history.css', 'search.js', 'links.js', 'links.css']) as $file) {
    if (!str_ends_with($file, '.md')) {
        $problems["history/$file"][] = 'Only articles belong here. Put pictures in website/img and notes outside website';
        continue;
    }
    try {
        $problems["history/$file"] = articleProblems(historyParse(basename($file, '.md'), file_get_contents("$site/history/$file")));
    } catch (DomainException $e) {
        $problems["history/$file"] = [$e->getMessage()];
    }
}
$count = count($problems);

// A hedge in an article that this branch changes deserves a second look: see "Editorial review" in docs/history.md
$changed = [];
if (realpath($site) === realpath('website')) {
    exec('git diff --name-only "$(git merge-base origin/main HEAD 2>/dev/null || echo HEAD)" -- website/history 2>/dev/null;'
        . ' git ls-files --others --exclude-standard -- website/history 2>/dev/null', $changed);
}
foreach (preg_grep('/\.md$/', $changed) as $file) {
    foreach (is_file($file) ? file($file) : [] as $number => $line) {
        // A reference may name its source
        if (!preg_match('/^(\[\^[\w-]+\]:|\d+\.\s)/', $line) && preg_match_all('/\b(?:probably|may have|according to|an account|not known)\b/i', $line, $hedges)) {
            $notes[] = basename($file) . ' line ' . ($number + 1) . ' says “' . implode('” and “', array_unique(array_map(strtolower(...), $hedges[0])))
                . '”. Keep a hedge only where the detail is unresolved';
        }
    }
}

// Each person, place or building leads to one article
$claimed = [];
foreach (historyPreviews() as $slug => $preview) {
    foreach (['tree', 'eureka', 'borders'] as $source) {
        $ids = (array) ($preview[$source] ?? []);
        if ($source === 'eureka') {
            // A named place and each of its buildings open the very same panel.
            foreach ($ids as $place) {
                foreach (historyRecord('eureka', $place)['buildings'] ?? [] as $year => $building) {
                    $ids[] = "$year/$building";
                }
            }
        }
        foreach (array_unique($ids) as $id) {
            if (isset($claimed["$source $id"])) {
                $problems["history/$slug.md"][] = "$source: $id already belongs to " . $claimed["$source $id"];
            }
            $claimed["$source $id"] = "$slug.md";
        }
    }
}

// The rest of the site shows links in these fields only, and website/history/links.js leaves out those to articles
// that aren't published yet
$fields = [
    'family-tree/data/family.json' => ['bio', 'note'],
    'eureka/data/places.json' => ['story', 'years'],
    'eureka/data/surveys.json' => ['text', 'weather'],
    'eureka/data/tour.json' => ['text'],
    'eureka/data/views.json' => ['text'],
    'borders/data/story.json' => ['text', 'note'],
];
foreach ($fields as $file => $names) {
    $texts = new RecursiveIteratorIterator(new RecursiveArrayIterator(json_decode(file_get_contents("$site/$file"), true)));
    foreach ($texts as $text) {
        preg_match_all('~\[[^]]+\]\(([^)]*)\)~', (string) $text, $links);
        $keys = array_map(fn($depth) => $texts->getSubIterator($depth)->key(), range(0, $texts->getDepth()));
        foreach ($links[1] as $href) {
            if (!array_intersect($names, $keys)) {
                $problems[$file][] = 'Links don’t work in “' . end($keys) . "”: $href";
            } elseif (preg_match('~^/history/([a-z0-9-]+)(#|$)~', $href, $match) && historySlug($match[1]) === null) {
                $notes[] = "$file mentions $href, which has no article yet";
            } elseif (!linkWorks($href, '')) {
                $problems[$file][] = "Broken link to $href";
            }
        }
    }
}
foreach (array_filter($problems) as $file => $list) {
    fwrite(STDERR, "website/$file\n  " . implode("\n  ", $list) . "\n");
}
if (array_filter($problems)) {
    exit(1);
}
echo "$count encyclopedia articles checked, and the links to them\n";
echo implode('', array_map(fn($line) => "Note: $line\n", $notes));

function articleProblems(array $article): array
{
    $problems = [];
    if ($article['tree'] !== null && !historyPerson($article)) {
        $problems[] = "The family tree has no $article[tree]";
    }
    foreach (['eureka', 'borders'] as $source) {
        foreach ((array) $article[$source] as $entry) {
            if (!($source === 'eureka' && $entry === 'town') && !historyPlace($source, $entry)) {
                $problems[] = "Unknown $source place: $entry";
            }
        }
    }
    foreach ($article['novel'] as $name) {
        if (!historyChapters(['novel' => [$name]])) {
            $problems[] = "The novel has no chapter named $name";
        }
    }
    foreach ($article['formerly'] as $slug) {
        if (historySlug($slug) !== $article['slug']) {
            $problems[] = "Its former address $slug belongs to another article";
        }
    }
    preg_match_all('~<h[2-6] id="([^"]*)"~', (new ArticleMarkdown())->article($article)[0], $sections);
    foreach (historyMoved($article) as $old => $new) {
        if (in_array($old, $sections[1], true) || !in_array($new, $sections[1], true)) {
            $problems[] = "List a moved section as old > current: $old > $new";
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
        if (!isset(historyArticles()[$match[1]])) {
            return false;
        }
        $anchors[$match[1]] ??= (new ArticleMarkdown())->article(historyArticles()[$match[1]])[0];
        return $hash === '' || str_contains($anchors[$match[1]], "id=\"$hash\"");
    }
    if ($path === '/dakota/' && $hash !== '') {
        $map = json_decode(file_get_contents("$site/dakota/data/settlement.json"), true, 512, JSON_THROW_ON_ERROR);
        $homes = json_decode(file_get_contents("$site/dakota/data/homes.json"), true, 512, JSON_THROW_ON_ERROR);
        return in_array($hash, array_column([...$map['households'], ...$map['shipmates'], ...$homes], 'id'), true);
    }
    if ($hash !== '' && preg_match('~^/(eureka|borders|family-tree)/?$~', $path, $match)) {
        return viewExists($match[1], $hash);
    }
    return in_array(rtrim($path, '/'), ['', '/novel', '/history', '/eureka', '/borders', '/family-tree'], true)
        || (preg_match('~^/novel/chapter[a-z0-9-]+$~', $path) && is_file("$site$path.md"))
        || historyImage($path) !== null;
}

// Whether the town, the map or the tree opens at this address. They show their usual start for anything else.
function viewExists(string $page, string $hash): bool
{
    global $site;
    static $photographs;
    if ($page === 'family-tree') {
        return preg_match('~^person/(.+)$~', $hash, $match) && historyRecord('tree', $match[1]);
    }
    if ($page === 'eureka' && preg_match('~^(\d{4})/photo/(.+)$~', $hash, $match)) {
        $photographs ??= array_column(json_decode(file_get_contents("$site/eureka/data/views.json"), true)['views'], 'years', 'id');
        return in_array((int) $match[1], $photographs[$match[2]] ?? [], true);
    }
    return preg_match('~^(\d{4})(/.+)?$~', $hash, $match) && historyHasYear($page, (int) $match[1])
        && (!isset($match[2]) || historyPlace($page, $hash));
}
