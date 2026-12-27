<?php
// Check every address the site has or has had, on a running copy of it: php scripts/check-urls.php http://localhost:8000
chdir(dirname(__DIR__));
$server = rtrim($argv[1] ?? 'http://localhost:8000', '/');
$problems = [];

// Status, Location and body
function get(string $path): array
{
    global $server;
    static $answers = [];
    if (!isset($answers[$path])) {
        $context = stream_context_create(['http' => ['follow_location' => 0, 'ignore_errors' => true]]);
        $response = fopen($server . $path, 'r', false, $context) ?: exit("FAIL: no answer from $server$path\n");
        $headers = implode("\n", stream_get_meta_data($response)['wrapper_data']);
        preg_match('~^HTTP/\S+ (\d+)~', $headers, $status);
        preg_match('~^Location: *(\S+)~mi', $headers, $location);
        $answers[$path] = [(int) $status[1], $location[1] ?? '', stream_get_contents($response)];
    }
    return $answers[$path];
}

// What an address leads to: a page, "gone", "missing", or a problem
function outcome(string $path): string
{
    [$status, $location] = get($path);
    return match ($status) {
        200 => $path,
        301 => get($location)[0] === 200 ? $location : "$location, which isn't a page",
        404 => 'missing',
        410 => 'gone',
        default => "status $status",
    };
}

// ── Addresses that have moved or gone ──
$chapters = []; // the-crossing => /novel/chapter11-the-crossing
foreach (glob('website/novel/chapter*.md') as $file) {
    $name = preg_replace('~^chapter\d+-~', '', basename($file, '.md'));
    if (isset($chapters[$name])) {
        $problems[] = "Two chapters are called $name, so old links can't tell them apart";
    }
    $chapters[$name] = '/novel/' . basename($file, '.md');
}
$old = [];
foreach (preg_grep('~^/~', file('scripts/old-urls.txt', FILE_IGNORE_NEW_LINES)) as $line) {
    [$address, $expected] = preg_split('/\s+/', trim($line), 2) + [1 => ''];
    if (isset($old[$address])) {
        $problems[] = "old-urls.txt lists $address twice";
    }
    $old[$address] = $expected;
    [$path, $section] = explode('#', $address, 2) + [1 => ''];
    if (str_starts_with($path, '/history/') && $section !== '') {
        // The heading that replaced the section holds its old anchor too
        [$path, $heading] = explode('#', $expected, 2) + [1 => ''];
        if (!str_contains(get($path)[2], " id=\"$heading\"><span id=\"$section\">")) {
            $problems[] = "$address doesn't open $expected";
        }
    } elseif ($section === '') { // check-modern-town.mjs reads the addresses within the 3D town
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
    '/novel/chapter06-nonsense.md', '/story/', '/story/chapter06-nonsense.md', '/story/chapter06-the-crossing', '/?chapter=chapter99',
    '/?chapter=nonsense', '/index.html', '/index.php/nonsense', '/photo-gallery/nonsense', '/history/nonsense', '/eureka/nonsense',
    '/eureka/js/', '/borders/nonsense', '/family-tree/nonsense', '/img/', '/img/nonsense.jpg', '/redirects.php', '/lib/sitemap.php'] as $path) {
    if (outcome($path) !== 'missing') {
        $problems[] = "$path should return 404, not lead to " . outcome($path);
    }
}

// ── Current pages ──
libxml_use_internal_errors(true); // An invalid sitemap counts as an empty one
$sitemap = simplexml_load_string(get('/sitemap.xml')[2]);
$pages = [];
foreach ($sitemap ? $sitemap->url : [] as $url) {
    $pages[] = preg_replace('~^https://isaakstory\.org(?=/)~', '', (string) $url->loc);
}
if (!$pages || count($pages) !== count(array_unique($pages))) {
    $problems[] = 'The sitemap is empty or repeats a page';
}
if (!str_contains(get('/robots.txt')[2], "\nSitemap: https://isaakstory.org/sitemap.xml\n")) {
    $problems[] = 'robots.txt doesn’t name the sitemap';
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
// This finds a renamed or deleted page that nobody has redirected. Only main counts, because it alone is deployed.
$git = fn(string $command): array => explode("\n", trim((string) shell_exec("git $command 2>/dev/null")));
if ($git('rev-parse --is-shallow-repository') === ['false'] && $git('rev-parse --verify origin/main') !== ['']) {
    $published = $lost = [];
    foreach (array_unique($git('-c core.quotePath=false log --format= --name-only --no-renames --diff-filter=A origin/main -- website story img')) as $file) {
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
    // The people, places and photographs that the interactive pages open from their address
    foreach ([
        ['family-tree/data/family.json', ['people'], '/family-tree/#person/'],
        ['eureka/data/places.json', ['places'], '/eureka/#1893/'],
        ['eureka/data/views.json', ['views'], '/eureka/#1893/photo/'],
        ['borders/data/story.json', ['places', 'cities'], '/borders/#1793/'],
    ] as [$file, $lists, $prefix]) {
        $ids = function (string $json) use ($lists): array {
            $data = json_decode($json, true);
            return array_column(array_merge(...array_map(fn($list) => $data[$list] ?? [], $lists)), 'id');
        };
        $current = $ids(file_get_contents("website/$file"));
        foreach ($git("log --format=%h origin/main -- website/$file") as $commit) {
            foreach (array_diff($ids((string) shell_exec("git show $commit:website/$file 2>/dev/null")), $current) as $id) {
                $lost["$prefix$id"] = true;
            }
        }
    }
    foreach (array_unique($published) as $address) {
        if (outcome($address) === 'missing') {
            $lost[$address] = true;
        }
    }
    foreach (array_keys(array_diff_key($lost, $old)) as $address) {
        $problems[] = "$address was published but no longer opens";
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
