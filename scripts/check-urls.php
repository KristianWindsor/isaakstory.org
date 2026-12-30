<?php
// Check every address the site has or has had, on a running copy of it: php scripts/check-urls.php http://localhost:8000
chdir(dirname(__DIR__));
require 'website/lib/history.php';
$server = rtrim($argv[1] ?? 'http://localhost:8000', '/');
$problems = [];

// Status, Location and body
function get(string $path): array
{
    global $server;
    static $answers = [];
    if (!isset($answers[$path])) {
        $context = stream_context_create(['http' => ['follow_location' => 0, 'ignore_errors' => true]]);
        $response = @fopen($server . $path, 'r', false, $context);
        if (!$response) {
            echo "FAIL: no answer from $server$path\n";
            exit(1);
        }
        $headers = implode("\n", stream_get_meta_data($response)['wrapper_data']);
        preg_match('~^HTTP/\S+ (\d+)~', $headers, $status);
        preg_match('~^Location: *(\S+)~mi', $headers, $location);
        $answers[$path] = [(int) $status[1], $location[1] ?? '', stream_get_contents($response)];
    }
    return $answers[$path];
}

// What an address leads to: the path of a page or file that opens, "gone", "missing", or a problem
function outcome(string $path): string
{
    [$status, $location] = get($path);
    return match ($status) {
        200 => $path,
        301 => str_starts_with($location, '/') && get($location)[0] === 200 ? $location : "a broken redirect to '$location'",
        404 => 'missing',
        410 => 'gone',
        default => "status $status",
    };
}

// The text of a page or file, or nothing if it doesn't open
function body(string $path): string
{
    [$status, , $body] = get($path);
    return $status === 200 ? $body : '';
}

// What the interactive pages open from the end of their address: people, places, photographs, buildings and stops
$records = [
    ['/family-tree/#person/', 'website/family-tree/data/family.json', ['people']],
    ['/borders/#1793/', 'website/borders/data/story.json', ['places', 'cities']],
    ['/eureka/#1893/', 'website/eureka/data/places.json', ['places']],
    ['/eureka/#1893/photo/', 'website/eureka/data/views.json', ['views']],
    ['/globe/#person/', 'website/globe/data/journey.json', ['people']],
    ['/globe/#journey/', 'website/globe/data/journey.json', ['stops']],
    ['/globe/#place/', 'website/globe/data/places.geojson', ['features']],
    ...array_map(fn($file) => ['/eureka/#' . basename($file, '.json') . '/', $file, ['buildings']], glob('website/eureka/data/[0-9]*.json')),
];
function recordAddresses(string $prefix, string $json, array $lists): array
{
    $data = json_decode($json, true) ?? [];
    $ids = array_merge(...array_map(fn($list) => array_column($data[$list] ?? [], 'id'), $lists));
    return array_map(fn($id) => $prefix . $id, $ids);
}
$live = [];
foreach ($records as [$prefix, $file, $lists]) {
    $live += array_fill_keys(recordAddresses($prefix, file_get_contents($file), $lists), true);
}

// Whether an address with a # finds something: a section of an article or one of the records above
function opens(string $address): bool
{
    global $live;
    [$path, $section] = explode('#', $address, 2);
    if (!str_starts_with($path, '/history/')) {
        return isset($live[$address]);
    }
    $page = outcome($path);
    return $page[0] === '/' && str_contains(body($page), ' id="' . htmlspecialchars($section) . '"');
}

// ── Addresses that have moved or gone ──
$chapters = []; // the-crossing => /novel/chapter15-the-crossing
foreach (glob('website/novel/chapter*.md') as $file) {
    $name = preg_replace('~^chapter\d+-~', '', basename($file, '.md'));
    if (isset($chapters[$name])) {
        $problems[] = "Two chapters are called $name, so old links can't tell them apart";
    }
    $chapters[$name] = '/novel/' . basename($file, '.md');
}
foreach (array_intersect_key(require 'website/redirects.php', $chapters) as $name => $new) {
    $problems[] = "redirects.php sends $name elsewhere, but it is a current chapter. Give the chapter other words";
}
$old = [];
foreach (preg_grep('~^/~', file('scripts/old-urls.txt', FILE_IGNORE_NEW_LINES)) as $line) {
    [$address, $expected] = preg_split('/\s+/', trim($line), 2) + [1 => ''];
    if (isset($old[$address])) {
        $problems[] = "old-urls.txt lists $address twice";
    }
    $old[$address] = $expected;
    [$path, $section] = explode('#', $address, 2) + [1 => ''];
    if ($section !== '' && $expected === 'missing') {
        if (get($path)[0] !== 200 || opens($address)) {
            $problems[] = "$address should open its page and nothing on it";
        }
    } elseif ($section !== '' && str_starts_with($path, '/history/')) {
        // The heading that replaced the section holds its old anchor too
        [$path, $heading] = explode('#', $expected, 2) + [1 => ''];
        if (!preg_match('~ id="' . preg_quote($heading) . '">(<span id="[^"]*"></span>)*<span id="' . preg_quote($section) . '">~', body($path))) {
            $problems[] = "$address doesn't open $expected";
        }
    } elseif ($section !== '') {
        if ($path !== '/eureka/' || !str_starts_with($expected, '/eureka/#')) { // check-modern-town.mjs reads these
            $problems[] = "Nothing checks that $address opens $expected";
        }
    } else {
        if (preg_match('~^([a-z][a-z-]*)(\.md)?$~D', $expected, $match) && isset($chapters[$match[1]])) {
            $expected = $chapters[$match[1]] . ($match[2] ?? '');
        }
        $outcome = outcome($path);
        if ($outcome !== $expected) {
            $problems[] = "$path should lead to $expected, not $outcome";
        }
    }
}
$count = count($old);

// ── Addresses that never existed ──
foreach (['/nonsense', '/chapter6', '/chapter06-nonsense', '/chapter06-the-crossing.md', '/novel/nonsense', '/novel/chapter06-nonsense',
    '/novel/chapter06-nonsense.md', '/story/', '/story/chapter06-nonsense.md', '/story/chapter06-the-crossing', '/chapter06-chapter6',
    '/?chapter=chapter99', '/?chapter=nonsense', '/?chapter=chapter1-' . str_repeat('a', 40000), '/index.html', '/index.php/nonsense', '/photo-gallery/nonsense', '/history/nonsense', '/eureka/nonsense',
    '/eureka/js/', '/borders/nonsense', '/family-tree/nonsense', '/img/', '/img/nonsense.jpg', '/redirects.php', '/lib/sitemap.php'] as $path) {
    if (outcome($path) !== 'missing') {
        $problems[] = substr($path, 0, 80) . ' should return 404, not lead to ' . substr(outcome($path), 0, 80);
    }
}

// ── Current pages ──
libxml_use_internal_errors(true); // An invalid sitemap counts as an empty one
$sitemap = simplexml_load_string(body('/sitemap.xml'));
$pages = [];
foreach ($sitemap ? $sitemap->url : [] as $url) {
    $pages[] = preg_replace('~^https://isaakstory\.org(?=/)~', '', (string) $url->loc);
}
if (!$pages || count($pages) !== count(array_unique($pages))) {
    $problems[] = 'The sitemap is empty or repeats a page';
}
if (!str_contains(body('/robots.txt'), "\nSitemap: https://isaakstory.org/sitemap.xml\n")) {
    $problems[] = 'robots.txt doesn’t name the sitemap';
}
// Visitors find every page at the top level from the homepage. The novel is left out on purpose.
preg_match_all('~ href="(/[^"?#]*)~', body('/'), $links);
foreach (array_diff(preg_grep('~^/[^/]+/?$~', $pages), $links[1], ['/novel/']) as $page) {
    $problems[] = "The homepage doesn’t link to $page";
}
foreach ($pages as $page) {
    [$status, , $html] = get($page);
    preg_match_all('~<link rel="canonical" href="([^"]*)">~', $html, $canonical);
    if ($status !== 200 || $canonical[1] !== ["https://isaakstory.org$page"]) {
        $problems[] = "$page is in the sitemap, but returns $status with the canonical link " . (implode(' and ', $canonical[1]) ?: 'missing');
    }
    $other = str_ends_with($page, '/') ? substr($page, 0, -1) : "$page/";
    if ($other !== '' && outcome($other) !== $page) {
        $problems[] = "$other should lead to $page, not " . outcome($other);
    }
    // Every link goes straight to a page in the sitemap or to a file
    preg_match_all('~ href="(/[^"?#]*)~', $html, $links);
    foreach (array_diff(array_unique($links[1]), $pages) as $link) {
        if (!preg_match('~\.[a-z0-9]+$~', $link) || outcome($link) !== $link) {
            $problems[] = "$page links to $link, which isn't in the sitemap or a file";
        }
    }
}

// ── Everything Git remembers publishing ──
// This finds whatever was renamed or deleted and no longer opens. Only main is deployed, so only main counts, up to
// where this branch left it.
function git(string $command): string
{
    exec("git -c core.quotePath=false $command", $lines, $code);
    if ($code !== 0) {
        echo "FAIL: git $command\n";
        exit(1);
    }
    return implode("\n", $lines);
}
$base = trim((string) shell_exec('git merge-base HEAD origin/main 2>/dev/null'));
if ($base !== '' && git('rev-parse --is-shallow-repository') === 'false') {
    $published = [];
    foreach (explode("\n", git("log --format= --name-only --no-renames --diff-filter=A $base -- website story img")) as $file) {
        array_push($published, ...match (true) {
            (bool) preg_match('~^story/(chapter\d+(?:-[a-z0-9]+)*)\.md$~D', $file, $match) => ["/?chapter=$match[1]"],
            (bool) preg_match('~^website/story/(chapter[^/]+)\.md$~D', $file, $match) => ["/$match[1]", "/story/$match[1].md"],
            (bool) preg_match('~^website/novel/(chapter[^/]+)\.md$~D', $file, $match) => ["/novel/$match[1]", "/novel/$match[1].md"],
            (bool) preg_match('~^website/(history/[^/]+)\.md$~D', $file, $match) => ["/$match[1]"],
            (bool) preg_match('~^(?:website/)?img/([^/]+)\.md$~D', $file, $match) => ["/$match[1]"],
            (bool) preg_match('~^website/([^/]+/)index\.html$~D', $file, $match) => ["/$match[1]"],
            (bool) preg_match('~^(?:website/)?(img/.+)$~D', $file, $match) => ["/$match[1]"],
            default => [],
        });
    }
    // Sections of articles
    preg_match_all('~^\+(?:\+\+ b/website/(history/.+)\.md|(#{2,6} .+))$~m', git("log -p -U0 --format= --no-renames $base -- 'website/history/*.md'"), $lines, PREG_SET_ORDER);
    foreach ($lines as $line) {
        if (!isset($line[2])) {
            $article = $line[1];
        } elseif (preg_match('~ id="([^"]*)"~', (new ArticleMarkdown())->text($line[2]), $id)) {
            $published[] = "/$article#" . html_entity_decode($id[1]);
        }
    }
    foreach ($records as [$prefix, $file, $lists]) {
        foreach (array_filter(explode("\n", git("log --format=%h --diff-filter=AM $base -- $file"))) as $commit) {
            array_push($published, ...recordAddresses($prefix, git("show $commit:$file"), $lists));
        }
    }
    $published = array_unique($published);
    foreach ($published as $address) {
        if (isset($old[$address])) {
            continue; // Checked above
        }
        if (str_contains($address, '#')) {
            if (!opens($address)) {
                $problems[] = "$address was published but no longer opens";
            }
        } elseif (outcome($address)[0] !== '/') {
            $problems[] = "$address was published, but now leads to " . outcome($address);
        }
    }
    $count = count(array_unique([...array_keys($old), ...$published]));
} else {
    echo "Skipping the addresses in Git's history (requires a full clone with origin/main)\n";
}

foreach ($problems as $problem) {
    echo "FAIL: $problem\n";
}
echo $problems ? "docs/addresses.md explains how to keep old links working\n" : "$count addresses from the site's history and " . count($pages) . " current pages checked\n";
exit($problems ? 1 : 0);
