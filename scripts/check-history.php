<?php
// Test the encyclopedia with invented articles, in a temporary copy of the site.
// That way the tests cover every feature and don't depend on what the real articles say.
chdir(dirname(__DIR__));

$site = exampleSite();
register_shutdown_function(function () use ($site) {
    exec('rm -rf ' . escapeshellarg(dirname($site))); // Doesn't follow the links to the real site
});

function exampleSite(): string
{
    $root = sys_get_temp_dir() . '/isaakstory-' . bin2hex(random_bytes(6));
    $site = "$root/website";
    foreach (['history', 'family-tree/js', 'family-tree/data', 'dakota/data', 'lib', 'img'] as $name) {
        mkdir("$site/$name", 0777, true);
    }
    symlink(realpath('research'), "$root/research");
    foreach ([...array_diff(glob('website/*', GLOB_ONLYDIR), ['website/history', 'website/family-tree', 'website/dakota', 'website/lib', 'website/img']),
        ...glob('website/img/*', GLOB_ONLYDIR)] as $directory) {
        symlink(realpath($directory), $site . substr($directory, strlen('website')));
    }
    foreach ([...glob('website/*.*'), ...glob('website/lib/*'), ...glob('website/history/*.{css,js}', GLOB_BRACE), 'website/family-tree/data/family.json'] as $file) {
        copy($file, $site . substr($file, strlen('website')));
    }
    file_put_contents("$site/family-tree/js/main.js", "// A tree without links to people\n");
    file_put_contents("$site/dakota/data/settlement.json", json_encode(['households' => [
        ['id' => 'muster', 'article' => 'example', 'people' => [
            ['David', '20', 'Head', 'Russia'], ['Anna', '30', 'Sister', 'Russia', 'anna-muster-1850'],
        ]],
    ], 'shipmates' => []]));
    file_put_contents("$site/dakota/data/homes.json", '[]');
    return $site;
}

function check(bool $ok, string $message): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function article(string $name, ?string $text): void
{
    global $site;
    $text === null ? unlink("$site/history/$name") : file_put_contents("$site/history/$name", $text);
}

$photo = '![A view](../img/photos/1892-eureka-wheat-market.jpg)';
$examples = [
    'anna-muster-1850' => <<<MD
        ---
        kind: person
        aliases: Anna Beispiel; Änne Mustar
        dates: 1850–c. 1921
        facts:
          Occupation: Shopkeeper in [Musterdorf](musterdorf.md)[^register]
        ---
        # Anna Muster

        Anna Muster (1850–c. 1921) ran the [Muster & Beispiel store](muster-beispiel-store.md) in [Musterdorf](musterdorf.md) with her cousin [Otto](otto-muster-1848.md).[^register]

        $photo

        *The wheat market. Museum.*

        ## Early life

        She sailed on the [*Beispiel*](ss-beispiel.md).[^letter]

        ## The store

        See [its opening](muster-beispiel-store.md#opening-day). She sold lamp oil.

        ## Later years

        She sold her share to [another Anna Muster](anna-muster-1881.md).

        ## References

        [^register]: Parish register, 1850.
        [^letter]: [Letter](https://example.com) of 1884. · [Transcription](../../research/templates/dossier-example.md) · Notes: [one](https://example.com/1), [two](https://example.com/2)
        MD,
    'anna-muster-1881' => "---\nkind: person\ndates: 1881–1950\n---\n# Anna Muster\n\nAnna Muster (1881–1950) was the niece of [the shopkeeper](anna-muster-1850.md).\n",
    'muster-beispiel-store' => "---\nkind: business\neureka: 1893/store\n---\n# Muster & Beispiel\n\nMuster & Beispiel was a store opened by [Anna Muster](anna-muster-1850.md) [1].\n\n"
        . "## Opening day\n\nThe first customer bought a nail [2].\n\n## References\n\n1. Trade directory.\n2. Day book.\n",
    'musterdorf' => "# Musterdorf\n\nMusterdorf is a village with a mill.\n",
    'ss-beispiel' => "---\nkind: ship\n---\n# SS *Beispiel*\n\nThe *Beispiel* was a steamship.\n",
];
foreach ($examples as $slug => $text) {
    article("$slug.md", $text);
}

$log = "$site/../server.log";
$server = proc_open(['php', '-S', '127.0.0.1:0', '-t', $site, "$site/index.php"], [1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes);
register_shutdown_function(fn() => proc_terminate($server));
for ($i = 0; !preg_match('~http://127\.0\.0\.1:(\d+)~', (string) file_get_contents($log), $port); $i++) {
    check($i < 100 && proc_get_status($server)['running'], 'The server didn’t start');
    usleep(50000);
}

// Sends the path exactly as given, unlike curl and browsers. Returns the status, the Location and the body.
function get(string $path): array
{
    global $port;
    $socket = fsockopen('127.0.0.1', (int) $port[1]);
    fwrite($socket, "GET $path HTTP/1.0\r\nHost: localhost\r\n\r\n");
    [$head, $body] = explode("\r\n\r\n", stream_get_contents($socket), 2);
    preg_match('/^Location: (.*)$/mi', $head, $location);
    return [(int) substr($head, 9, 3), trim($location[1] ?? ''), $body];
}

function page(string $path): string
{
    [$status, , $body] = get($path);
    check($status === 200, "$path returned $status");
    return $body;
}

function contains(string $path, string ...$texts): void
{
    $body = page($path);
    foreach ($texts as $text) {
        check(str_contains($body, $text), "$path doesn’t contain $text");
    }
}

// Runs scripts/check-articles.php on the example site
function problems(): string
{
    global $site;
    exec('php scripts/check-articles.php ' . escapeshellarg($site) . ' 2>&1', $output, $status);
    return $status === 0 ? '' : implode("\n", $output);
}

// The index, with one section per kind
contains('/history/', 'href="/history/anna-muster-1850">Anna Muster</a> <span class="dates">1850–c. 1921</span>',
    'href="/history/ss-beispiel">SS <em>Beispiel</em></a>', '<h2 id="ship">Ships</h2>', '<h2 id="more">More articles</h2>');
check(get('/history')[0] === 301, '/history should redirect to /history/');
contains('/', 'href="/history/"', 'src="/home/encyclopedia.webp"');

// The lookup that other pages read
$index = json_decode(page('/history/index.json'), true, 512, JSON_THROW_ON_ERROR);
check(count($index) === 5 && $index['musterdorf'] === ['title' => 'Musterdorf',
    'summary' => 'Musterdorf is a village with a mill.'], 'Wrong preview of Musterdorf');
check($index['anna-muster-1850']['summary'] === 'Anna Muster (1850–c. 1921) ran the Muster & Beispiel store in Musterdorf with her cousin Otto.', 'The summary isn’t plain text');
check($index['muster-beispiel-store']['eureka'] === ['store'] && $index['ss-beispiel']['title'] === 'SS Beispiel', 'Wrong preview details');

// A long article: links, a dropped link, a caption, citations and facts
contains('/history/anna-muster-1850', '<title>Anna Muster (1850–c. 1921) | IsaakStory.org</title>',
    '<link rel="canonical" href="https://isaakstory.org/history/anna-muster-1850">',
    'Other articles with this name: <a href="/history/anna-muster-1881">Anna Muster (1881–1950)</a>',
    'her cousin Otto.<sup', '<a href="/history/muster-beispiel-store">Muster &amp; Beispiel store</a>',
    '<figcaption><em>The wheat market. Museum.</em></figcaption>', '<h2 id="early-life">', '<a href="#early-life">Early life</a>',
    '<sup id="cite-1"><a href="#ref-1" aria-label="Reference 1">[1]</a></sup>', '<li id="ref-2"><a href="https://example.com">Letter</a> of 1884. <span class="more">·&nbsp;<a ', '>Transcription</a> ·&nbsp;Notes: <a href="https://example.com/1">one</a>, <a href="https://example.com/2">two</a></span>&nbsp;<a class="back"',
    'href="https://github.com/KristianWindsor/isaakstory.org/blob/main/research/templates/dossier-example.md"',
    '<dt>Occupation</dt><dd>Shopkeeper in <a href="/history/musterdorf">Musterdorf</a><sup', '<dd>Anna Beispiel, Änne Mustar</dd>');
contains('/history/anna-muster-1850', '<p class="visits"><a href="/dakota/#muster">Anna Muster in Dakota, 1880</a>');
check(!str_contains(page('/history/anna-muster-1881'), '/dakota/'), 'The map link went to a namesake');
// A short one, with a numbered list of references and a way into the town
check($index['muster-beispiel-store']['summary'] === 'Muster & Beispiel was a store opened by Anna Muster.', 'A citation left a space');
contains('/history/muster-beispiel-store', 'Anna Muster</a><sup', '<a href="#ref-2" aria-label="Reference 2">[2]</a>', '<li id="ref-1">Trade directory',
    'href="/eureka/#1893/store"', 'Mentioned in</h2><p><a href="/history/anna-muster-1850">Anna Muster (1850–c. 1921)</a>');
check(!str_contains(page('/history/musterdorf'), '<dl'), 'An article without facts has an empty list of them');

// Lookup by title, variant name, other spelling and contents
$found = function (string $query): array {
    preg_match_all('~<li><a href="/history/([^"]+)"~', page('/history/?q=' . urlencode($query)), $slugs);
    return $slugs[1];
};
check($found('anna muster') === ['anna-muster-1850', 'anna-muster-1881', 'muster-beispiel-store'], 'Both Anna Musters should come first');
check($found('ÄNNE mustar') === ['anna-muster-1850', 'anna-muster-1881'], 'A variant name should come before similar sounds');
check($found('Moosterdorf') === ['musterdorf'], 'Other spellings aren’t searched');
check($found('lamp oil') === ['anna-muster-1850'], 'The text isn’t searched');
check($found('zzz') === [] && $found('github') === [], 'Unexpected results');
contains('/history/?q=%22%3Cscript%3E', '&quot;&lt;script&gt;');
page('/history/?q[]=1');
page('/history/?q=%ff');

// Other addresses for an article lead to its permanent one
foreach (['/history/musterdorf.md', '/history/musterdorf/', '/history/Musterdorf'] as $path) {
    check(array_slice(get($path), 0, 2) === [301, '/history/musterdorf'], "$path should redirect");
}
article('musterdorf-am-see.md', "---\nformerly: old-musterdorf\n---\n# Musterdorf am See\n\nAnother village.\n");
check(array_slice(get('/history/old-musterdorf'), 0, 2) === [301, '/history/musterdorf-am-see'], 'A former address should redirect');
article('musterdorf-am-see.md', "---\nmoved: beginnings > the-mill\n---\n# Musterdorf am See\n\nAnother village.\n\n## The mill\n\nIt burned.\n");
contains('/history/musterdorf-am-see', '<h2 id="the-mill"><span id="beginnings"></span>The mill</h2>');
check(problems() === '', 'A moved section has problems: ' . problems());
article('musterdorf-am-see.md', "---\nmoved: beginnings > the-inn\n---\n# Musterdorf am See\n\nAnother village.\n");
check(str_contains(problems(), 'beginnings > the-inn'), 'A moved section needs a current one');
article('musterdorf-am-see.md', null);
check(problems() === '', 'The examples have problems: ' . problems());

// Nothing else in the directory can be read
$home = page('/');
$article = "# Private\n\nSECRET opening.\n";
$broken = [
    'private.md' => "# Private\n\nSECRET <!-- a note -->\n",
    'private-front.md' => "---\nkind: person\n# Private\n\nSECRET\n",
    'private-draft.md' => "---\ndraft: true\n---\n$article",
    'private-kind.md' => "---\nkind: secret\n---\n$article",
    'private-notes.md' => "SECRET notes\n\n$article",
    'private-twice.md' => "$article\n# SECRET\n",
    'private-empty.md' => "# SECRET\n\n## Life\n",
    'private-blank.md' => '',
    'private-encoding.md' => "# Private\n\nSECRET \xff\n",
    'private--v2.md' => $article,
    'Private.draft.md' => $article,
    'private.txt' => 'SECRET',
];
foreach ($broken as $name => $text) {
    article($name, $text);
    $slug = basename($name, '.md');
    foreach (["/history/$name", "/history/$slug", "/history/$slug/", "/novel/../history/$name", "/./history/$name",
        "/history/%2e/$name", "//history/$name", "//.//history/$name", "//..//history/$name", "http://localhost//history/$name", "//x//history/$name", "/HISTORY/$name", "/%68istory/$name", "/novel/..%2fhistory/$name"] as $path) {
        [$status, , $body] = get($path);
        check(($status === 404 || $body === $home) && !str_contains($body, 'SECRET'), "$path returned $status or leaked $name");
    }
    check(str_contains(problems(), "website/history/$name\n"), "scripts/check-articles.php missed $name");
    foreach (['/history/', '/history/index.json', '/history/?q=secret', '/history/?q=private'] as $path) {
        check(!preg_match('~SECRET|/private~', page($path)), "$path shows $name");
    }
    article($name, null);
}
foreach (['/history/no-such-article', '/history/../index.php', '/history/..%2findex.php', '/history/index.php', '/history/a/b', '/history/%00'] as $path) {
    check(get($path)[0] === 404, "$path should return 404");
}
check(str_contains(get('/history/anna-muster')[2], 'href="/history/anna-muster-1881"'), 'A near miss should suggest articles');

// Formats that an author who hasn't read docs/history.md might use
$picture = '![A view](/img/photos/1892-eureka-wheat-market.jpg';
$plate = '../../research/sources/dakota/img/eureka-views/p30-wireless-room.jpg';
$formats = [
    "Open.\n\n![Ladies Aid](../../research/sources/dakota/img/eureka-1887-1937/p197-lutheran-ladies-aid.jpg)\n\n*Eureka, p. 197.*" =>
        ['Open.', '<a href="/eureka/archive/p197-lutheran-ladies-aid.jpg"><img ', 'src="/img/screen/p197-lutheran-ladies-aid.webp"'],
    "Open.\n\n![A radio set]($plate)\n\n*Radio. Museum.*\n\n[Original]($plate)" =>
        ['Open.', 'src="/eureka/archive/p30-wireless-room.jpg"', 'href="https://github.com/KristianWindsor/isaakstory.org/blob/main/research/sources/dakota/img/eureka-views/p30-wireless-room.jpg"'],
    "Open.[^1]\n\n[^1]: A note" => ['Open.', '<h2 id="references">References</h2>', '<li id="ref-1">A note'],
    "Came in [1893] [1].\n\n## Sources\n\nThe sources:\n\n1. One\n   more\n\n2. Two" => ['Came in [1893].', 'in [1893]<sup id="cite-1">',
        "<p>The sources:</p>\n<ol", '<li id="ref-1">One' . "\nmore", '<li id="ref-2">Two</li>'],
    "Open.[^1] [1]\n\n## Notes\n\n[^1]: A note\n\n## Sources\n\n1. Book" => ['Open.', '<li id="ref-1">A note', 'start="2"', '<li id="ref-2">Book'],
    "$picture)\n\n*The _Ems_ at sea. Museum.*\n\nOpen." => ['Open.', '<figcaption><em>The <em>Ems</em> at sea. Museum.</em></figcaption>'],
    "$picture)\n*At sea.* [Museum](https://example.com)\n\nOpen." => ['Open.', 'Museum</a></figcaption>'],
    "$picture \"At sea. Museum.\")\n\n*Mosel* sailed." => ['Mosel sailed.', '<figcaption>At sea. Museum.</figcaption>', '<p><em>Mosel</em> sailed.</p>'],
    "> A motto.\n\nOpen.\r\n\r\n- [A map](/eureka/archive/1893-sheet-1.jpg)\n- [The novel](/novel)\n- `[^x]`" => ['Open.', '<li><code>[^x]</code></li>'],
];
foreach ($formats as $text => $expected) {
    article('example.md', "---\naliases: [Dee, \"Didi\"]\nfacts:\n  1893: Built\n---\n# Example\n\n$text");
    $summary = json_decode(page('/history/index.json'), true)['example']['summary'] ?? null;
    check($summary === array_shift($expected), "Wrong summary for $text: $summary");
    contains('/history/example', '<dt>1893</dt><dd>Built</dd>', '<dd>Dee, Didi</dd>', ...$expected);
    check(problems() === '', "Unexpected problems for $text: " . problems());
}

// Broken references keep an article readable, but fail the check
$faults = [
    "was here.\n\n![Radio](../../research/wrong/p30-wireless-room.jpg)\n\n*Radio. Museum.*" => 'The site has no image',
    'cites a source [^9].' => '[^9] has no reference',
    'cites a source [7].' => '[7] has no reference',
    "was here.[^a]\n\n[^a]: One\n[^a]: Two" => 'defined more than once',
    'was [here](/eureka/#1700/store).' => 'Broken link to /eureka/#1700/store',
    'was [here](/eureka/#1939/store).' => 'Broken link to /eureka/#1939/store', // Not on the timeline
    'was [here](#nowhere).' => 'Broken link to #nowhere',
    'was [here](musterdorf.md#nowhere).' => 'Broken link to /history/musterdorf#nowhere',
    'was [here](/nowhere).' => 'Broken link to /nowhere',
    'was [here](../../research/nowhere.md).' => 'research/nowhere.md',
    'was [here](/eureka/#1893/nowhere).' => 'Broken link to /eureka/#1893/nowhere',
    'was [here](/family-tree/#person/c999).' => 'the family tree has no c999',
    'was <b>here</b>.' => 'Use Markdown instead of <b>',
    "was here.\n\n![A view](/img/nowhere.jpg)\n\n*Caption*" => 'The site has no image /img/nowhere.jpg',
    "was here.\n\n![](/img/photos/1892-eureka-wheat-market.jpg)\n\n*Caption*" => 'alt text',
    "was here.\n\n![A view](/img/photos/1892-eureka-wheat-market.jpg)\n\nText" => 'caption',
];
foreach ($faults as $text => $problem) {
    article('example.md', "# Example\n\nIt $text\n");
    contains('/history/example', '<h1>Example</h1>', '<p>It ');
    check(str_contains(problems(), $problem), "scripts/check-articles.php should report: $problem");
}
article('example.md', "---\neureka: 1700/store\n---\n# Example[^1]\n\nOpen.\n");
check(str_contains(problems(), 'Unknown eureka place') && str_contains(problems(), 'Move the citation'), 'scripts/check-articles.php missed a year or title');
article('example.md', "---\ntree: c999\neureka: store\n---\n# Musterdorf\n\nNo dates.\n");
foreach (['The family tree has no c999', 'eureka: store already belongs to', 'Readers can\'t tell it from'] as $problem) {
    check(str_contains(problems(), $problem), "scripts/check-articles.php should report: $problem");
}

article('example.md', "---\neureka: 1893/main-310\n---\n# Example\n\nOpen.\n");
check(str_contains(problems(), '1893/main-310 already belongs'), 'A place and its building led to different articles');
foreach (['town', '1699/kulm', '2001/kulm'] as $entry) {
    article('example.md', "---\nborders: $entry\n---\n# Example\n\nOpen.\n");
    check(str_contains(problems(), "Unknown borders place: $entry"), "Accepted invalid map location $entry");
}

// An article can cover individual buildings, a city on the map and chapters of the novel.
// The town link uses the building's name at the time, even if the article has a different title.
[$one, $two, $three] = array_map(fn($file) => basename($file, '.md'), glob('website/novel/chapter[0-9][0-9]-*.md'));
[$first, $second] = preg_replace('/^chapter\d+-/', '', [$one, $two]);
article('example.md', "---\neureka: 1898/market-229; 1893/market-229\nborders: 1873/warsaw\nnovel: $second; $first\n---\n# Example\n\nOpen.\n");
check(json_decode(page('/history/index.json'), true)['example'] === ['title' => 'Example', 'summary' => 'Open.', 'kind' => 'place',
    'eureka' => ['1898/market-229', '1893/market-229'], 'borders' => 'warsaw'], 'Wrong preview of buildings and a city');
contains('/history/example', 'href="/eureka/#1898/market-229">Bank of Eureka in 3D, 1898</a>', 'href="/borders/#1873/warsaw">Warsaw on the map of Europe, 1873</a>',
    "In the novel</h2><p><a href=\"/novel/$one\">", "</a> · <a href=\"/novel/$two\">");
contains("/novel/$two", 'The history behind this chapter</h2>', '<p><a href="/history/example">Example</a></p>');
check(!str_contains(page("/novel/$three"), 'The history behind'), 'A chapter without articles has an empty list of them');
check(problems() === '', 'Buildings, cities and chapters should work: ' . problems());
article('example.md', "---\neureka: 1898/market-117\n---\n# Example\n\nOpen.\n");
contains('/history/example', 'href="/eureka/#1898/market-117">Example in 3D, 1898</a>');
article('example.md', "---\neureka: store; 1898/nowhere; market-229\nborders: nowhere\nnovel: $first; $two\n---\n# Example\n\nOpen.\n");
foreach (['store already belongs', 'eureka place: 1898/nowhere', 'eureka place: market-229', 'borders place: nowhere', "no chapter named $two"] as $problem) {
    check(str_contains(problems(), $problem), "scripts/check-articles.php should report: $problem");
}
// A city can be younger than the year in which the map opens
foreach (['odesa' => '1795/odesa">Odessa', '1700/saintpetersburg' => '1700/saintpetersburg">Saint Petersburg'] as $city => $link) {
    article('example.md', "---\nborders: $city\n---\n# Example\n\nOpen.\n");
    contains('/history/example', "href=\"/borders/#$link on the map of Europe, " . substr($link, 0, 4));
}
article('example.md', null);

// Links to articles from the rest of the site
$file = "$site/family-tree/data/family.json";
$family = json_decode(file_get_contents($file), true);
$linked = function (string $key, string $text) use ($file, $family): string {
    $family['people'][0][$key] = $text;
    file_put_contents($file, json_encode($family));
    return problems();
};
$works = '[One](/history/anna-muster-1850#the-store), [two](/history/not-yet#part), [three](/family-tree/#person/c207), [four](/eureka/#1893/photo/wheat)'
    . ', [five](/eureka/#1898/market-229) and [six](/borders/#1809)';
check($linked('bio', $works) === '', 'These links should work: ' . $linked('bio', $works));
foreach (['/history/anna-muster-1850#nowhere', '/history/Anna-Muster-1850', '/history/musterdorf.md', '/family-tree/#person/c999', '/family-tree/#c207',
    '/eureka/#1898/photo/wheat', '/eureka/#1898/nowhere', '/eureka/#1893/Store', '/eureka/#store', '/eureka/#1700', '/borders/#kulm', '/borders/#1650/kulm', '/nowhere'] as $href) {
    check(str_contains($linked('note', "See [this]($href)."), "website/family-tree/data/family.json\n  Broken link to $href"), "scripts/check-articles.php missed $href");
}
check(str_contains($linked('born', '[1796](/history/musterdorf)'), 'Links don’t work in “born”: /history/musterdorf'), 'scripts/check-articles.php missed a link that isn’t shown');
file_put_contents($file, json_encode($family));
file_put_contents("$site/img/gallery.md", "# Gallery\n\n![A view](/img/photos/1892-eureka-wheat-market.jpg)\n\n*[Musterdorf](/history/musterdorf), [later](/history/not-yet)*\n");
check(preg_match_all('/Broken link/', problems()) === 1 && str_contains(problems(), "img/gallery.md\n  Broken link to /history/not-yet"), 'scripts/check-articles.php missed a gallery');
unlink("$site/img/gallery.md");

// References that never reach the source itself get a note
article('example.md', "# Example\n\nOpen.[^copy][^both][^offline][^why]\n\n[^copy]: [Life](../../research/sources/dakota/gottlieb-isaak-1834-1921-autobiography.md)\n"
    . "[^both]: [Life](https://example.com/life) ([our copy](../../research/sources/dakota/gottlieb-isaak-1834-1921-autobiography.md))\n"
    . "[^offline]: [Obituary](../../research/sources/dakota/gottlieb-isaak-1834-1921-obituary.md)\n[^why]: [Dossier](../../research/templates/dossier-example.md)\n");
preg_match_all('/^Note: example\.md (\S+) (?:links only to our copy .* is at https:|cites only a dossier)/m', (string) shell_exec('php scripts/check-articles.php ' . escapeshellarg($site)), $notes);
check($notes[1] === ['[^copy]', '[^why]'], 'scripts/check-articles.php should note references without a link to the source');

// A record on the family tree supplies dates and names. Its link waits until the tree can open a person.
article('example.md', "---\ntree: c207\nborders: kulm\n---\n# Example\n\nSee [the tree](/family-tree/#person/c207).\n");
$index = json_decode(page('/history/index.json'), true);
check($index['example'] === ['title' => 'Example', 'summary' => 'See the tree.', 'kind' => 'person', 'dates' => '1860–1917',
    'tree' => 'c207', 'borders' => 'kulm'], 'Wrong details from the family tree');
contains('/history/example', '<dt>Born</dt><dd>April 17, 1860 · Kulm, Bessarabia</dd>', 'href="/borders/#1815/kulm"');
check(!str_contains(page('/history/example'), '#person/'), 'The page links to a person before the tree can open one');
file_put_contents("$site/family-tree/js/main.js", 'const [, id] = location.hash.match(/^#person\/(\w+)$/) ?? [];');
contains('/history/example', '<a href="/family-tree/#person/c207">the tree</a>',
    '">David Isaak in the family tree</a> <a href="/dakota/#muster">Example in Dakota, 1880</a>');
check(problems() === '', 'Links to people should now work: ' . problems());
article('example.md', null);

// Hundreds of articles
for ($i = 0; $i < 300; $i++) {
    article("person-$i.md", "---\nkind: person\n---\n# " . chr(65 + $i % 26) . "ester Muster $i\n\nNumber $i of many, from [Musterdorf](musterdorf.md).\n\n"
        . str_repeat("A paragraph about an invented life, [with a link](anna-muster-1850.md). ", 60));
}
$start = microtime(true);
contains('/history/', 'href="#person-Q">Q</a>', '<h3 id="person-Q">Q</h3>', 'class="articles brief"');
$seconds = microtime(true) - $start;
check($seconds < 2, sprintf('The index of 300 articles took %.1f s', $seconds));

check(!preg_match('/PHP (Warning|Deprecated|Notice|Fatal|Parse)/', file_get_contents($log), $error), 'PHP errors: ' . file_get_contents($log));
printf("Encyclopedia pages, search, previews and boundaries checked. The index of 300 articles took %d ms\n", $seconds * 1000);
