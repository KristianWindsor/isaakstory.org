<?php
// The encyclopedia's articles. Each website/history/<slug>.md is one, in the format described in docs/history.md.
// historyArticles() is the publication boundary: a file it leaves out has no page, preview, search result or link.
require_once __DIR__ . '/Parsedown.php';
require_once __DIR__ . '/eureka-archive.php';

const HISTORY_KINDS = ['person' => 'People', 'place' => 'Places', 'business' => 'Businesses',
    'event' => 'Events', 'ship' => 'Ships', 'topic' => 'Topics'];
// The first paragraph that isn't part of a quotation or list
const HISTORY_OPENING = '~<(blockquote|ul|ol|table)\b.*?</\1>(*SKIP)(*FAIL)|<p>(.*?)</p>~s';
const HISTORY_REPO = 'https://github.com/KristianWindsor/isaakstory.org/blob/main/';

// All published articles by slug, in order of title
function historyArticles(): array
{
    static $articles;
    if ($articles === null) {
        $articles = [];
        foreach (array_filter(glob(__DIR__ . '/../history/*.md'), 'is_file') as $file) {
            try {
                $article = historyParse(basename($file, '.md'), file_get_contents($file));
                $articles[$article['slug']] = $article;
            } catch (DomainException) {
                // scripts/check-articles.php reports the problem
            }
        }
        uasort($articles, fn($a, $b) => strnatcmp(historyFold($a['title']), historyFold($b['title']))
            ?: strnatcmp($a['slug'], $b['slug']));
    }
    return $articles;
}

// Reads one article, or throws a DomainException if it isn't fit to publish
function historyParse(string $slug, string $text): array
{
    if (!preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/D', $slug) || $slug === 'index') {
        throw new DomainException('Its name must be lowercase words and numbers joined by single hyphens');
    }
    if (!mb_check_encoding($text, 'UTF-8')) {
        throw new DomainException('It isn’t UTF-8 text');
    }
    if (str_contains($text, '<!--')) {
        throw new DomainException('It contains an HTML comment');
    }
    $text = rtrim(str_replace(["\u{FEFF}", "\r\n", "\r"], ['', "\n", "\n"], $text)) . "\n";
    $article = ['slug' => $slug, 'kind' => null, 'dates' => '', 'aliases' => [], 'formerly' => [], 'moved' => [], 'facts' => [],
        'tree' => null, 'eureka' => [], 'borders' => null, 'novel' => []];
    if (str_starts_with($text, "---\n")) {
        if (!preg_match('/\A---\n(.*?)^---\n/ms', $text, $front)) {
            throw new DomainException('Its front matter has no closing ---');
        }
        $article = historyFrontMatter($front[1]) + $article;
        $text = substr($text, strlen($front[0]));
    }
    if (!preg_match('/\A\s*# +(\S.*)\n/', $text, $title)) {
        throw new DomainException('It doesn’t start with a # title');
    }
    $body = substr($text, strlen($title[0]));
    if (preg_match('/^# /m', $body)) {
        throw new DomainException('It has more than one # title');
    }

    $markdown = new ArticleMarkdown();
    $summary = $markdown->opening($body);
    if ($summary === '') {
        throw new DomainException('It has no opening paragraph');
    }
    $titleHtml = $markdown->line($title[1]);
    if ($article['tree'] !== null) {
        $article['kind'] ??= 'person';
    } elseif ($article['borders'] !== null) {
        $article['kind'] ??= 'place';
    }
    return ['title' => historyPlain($titleHtml), 'titleHtml' => $titleHtml, 'summary' => $summary, 'body' => $body] + $article;
}

// A small part of YAML: "key: value" lines, with the facts indented below their own key
function historyFrontMatter(string $text): array
{
    $meta = [];
    $section = '';
    foreach (array_filter(explode("\n", $text), 'trim') as $line) {
        if (!preg_match('/^( *)([^\s:][^:]*): *(.*)$/', $line, $match)) {
            throw new DomainException("Its front matter has a line without a key: $line");
        }
        [, $indent, $key, $value] = $match;
        $value = preg_replace('/^(["\'])(.*)\1$/', '$2', rtrim($value));
        if ($indent !== '') {
            if ($section !== 'facts') {
                throw new DomainException("Only facts can be indented: $key");
            }
            if ($value !== '') {
                $meta['facts'][$key] = $value;
            }
            continue;
        }
        $section = $key;
        if (!in_array($key, ['kind', 'dates', 'aliases', 'formerly', 'moved', 'facts', 'tree', 'eureka', 'borders', 'novel'], true)) {
            throw new DomainException("Its front matter has an unknown key: $key");
        }
        if ($key === 'kind' && $value !== '' && !isset(HISTORY_KINDS[$value])) {
            throw new DomainException("Its kind isn’t one of " . implode(', ', array_keys(HISTORY_KINDS)) . ": $value");
        }
        if ($key === 'facts' && $value !== '') {
            throw new DomainException('List the facts on indented lines below facts:');
        }
        if ($value !== '') {
            if (in_array($key, ['aliases', 'formerly', 'moved', 'eureka', 'novel'], true)) {
                // YAML's own [a, b] works too
                $names = preg_match('/^\[(.*)\]$/', $value, $list) ? explode(',', $list[1]) : explode(';', $value);
                $value = array_values(array_filter(array_map(fn($name) => trim($name, " \"'"), $names)));
            }
            $meta[$key] = $value;
        }
    }
    return $meta;
}

function historyPlain(string $html): string
{
    return trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8')));
}

// Lowercase words without accents or punctuation, for comparing names
function historyFold(string $text): string
{
    static $plain;
    $plain ??= ['ß' => 'ss', 'æ' => 'ae', 'œ' => 'oe', '.' => '', '’' => '', "'" => ''] + array_combine(
        mb_str_split('áàâäãåąăçćčďđéèêëęěíìîïłľñńňóòôöõøőřśšşșťţțúùûüůűýÿźżž'),
        str_split('aaaaaaaacccddeeeeeeiiiillnnnooooooorsssstttuuuuuuyyzzz'),
    );
    return trim(preg_replace('/[^\p{L}\p{N}]+/u', ' ', strtr(mb_strtolower($text), $plain)));
}

// An entry in another part of the site, from that part's own data: tree, eureka or borders
function historyRecord(string $source, string $id): ?array
{
    static $records = [];
    if (!isset($records[$source])) {
        $data = json_decode(file_get_contents(__DIR__ . '/../' . ['tree' => 'family-tree/data/family.json',
            'eureka' => 'eureka/data/places.json', 'borders' => 'borders/data/story.json'][$source]), true);
        $list = $source === 'tree' ? $data['people'] : [...$data['places'], ...$data['cities'] ?? []];
        $records[$source] = array_column($list, null, 'id');
    }
    return $records[$source][$id] ?? null;
}

function historyPerson(array $article): ?array
{
    return $article['tree'] === null ? null : historyRecord('tree', $article['tree']);
}

// The article's own dates, or else the years on the family tree, worded as they are there
function historyDates(array $article): string
{
    if ($article['dates'] !== '' || !($person = historyPerson($article))) {
        return $article['dates'];
    }
    [$born, $died] = array_map(function ($date) {
        preg_match('/(?:c\. )?\d{4}\??/', $date, $year);
        return $year ? $year[0] . (str_contains($date, ' or ') ? '?' : '') : '';
    }, [$person['born'] ?? '', $person['died'] ?? '']);
    return match (true) {
        $born !== '' && $died !== '' => "{$born}–{$died}",
        $born !== '' => str_starts_with($born, 'c.') ? $born : "b. $born",
        default => $died === '' ? '' : "d. $died",
    };
}

// The title with the dates that tell it apart from a namesake
function historyLabel(array $article): string
{
    $dates = historyDates($article);
    return $article['title'] . ($dates === '' ? '' : " ($dates)");
}

function historyAliases(array $article): array
{
    $recorded = preg_split('/\s*·\s*/u', historyPerson($article)['aliases'] ?? '', -1, PREG_SPLIT_NO_EMPTY);
    return array_values(array_unique([...$article['aliases'], ...$recorded]));
}

// Label => Markdown. Births and deaths come from the family tree unless the article gives its own.
function historyFacts(array $article): array
{
    $facts = [];
    foreach (['Born' => ['born', 'birthplace'], 'Died' => ['died', 'deathplace']] as $label => $keys) {
        $person = historyPerson($article) ?? [];
        $facts[$label] = implode(' · ', array_filter(array_map(fn($key) => $person[$key] ?? '', $keys)));
    }
    $facts = array_replace($facts, $article['facts']);
    $facts['Other names'] ??= implode(', ', historyAliases($article));
    return array_filter($facts, fn($fact) => $fact !== '');
}

// Links to a person work only if the tree reads #person/<id> from its address
function historyTreeOpensPeople(): bool
{
    static $opens;
    return $opens ??= (bool) preg_match('~#person\\\\?/~',
        implode('', array_map('file_get_contents', glob(__DIR__ . '/../family-tree/js/*.js'))));
}

// The map links the head of a household in its heading and other people in
// the census rows. Several biographies can lead to the same household.
function historyDakotaHousehold(string $slug): ?string
{
    static $ids;
    if ($ids === null) {
        $ids = [];
        $dir = __DIR__ . '/../dakota/data/';
        $map = json_decode(file_get_contents($dir . 'settlement.json'), true);
        $homes = json_decode(file_get_contents($dir . 'homes.json'), true);
        foreach ([...$map['households'], ...$homes] as $home) {
            if (isset($home['article'])) {
                $ids[$home['article']] = $home['id'];
            }
            foreach (array_column($home['people'] ?? [], 4) as $member) {
                $ids[$member] = $home['id'];
            }
        }
    }
    return $ids[$slug] ?? null;
}

// Address => label for the article's subject in the interactive pages
function historyVisits(array $article): array
{
    $visits = [];
    if (($person = historyPerson($article)) && historyTreeOpensPeople()) {
        $visits["/family-tree/#person/{$person['id']}"] = "{$person['name']} in the family tree";
    }
    if ($article['kind'] === 'person' && ($household = historyDakotaHousehold($article['slug']))) {
        $visits["/dakota/#$household"] = "{$article['title']} in Dakota, 1880";
    }
    $first = $article['eureka'][0] ?? '';
    if ($first === 'town') {
        $visits['/eureka/'] = 'Eureka in 3D';
    } elseif ($place = historyPlace('eureka', $first)) {
        $year = $place['year'] ?? array_key_first($place['buildings'] ?? []) ?? $place['always'][0] ?? 1898;
        $visits["/eureka/#$year/{$place['id']}"] = ($place['title'] ?? $place['name'] ?? $article['title']) . " in 3D, $year";
    }
    if ($place = historyPlace('borders', (string) $article['borders'])) {
        $names = $place['names'] ?? [[0, $place['name']]];
        $year = $place['year'] ?? $place['from'] ?? max(1793, $names[0][0]); // the map opens in 1793
        $names = array_filter($names, fn($name) => $name[0] <= $year) ?: [$names[0]];
        $visits["/borders/#$year/{$place['id']}"] = end($names)[1] . " on the map of Europe, $year";
    }
    return $visits;
}

// The record behind "store", "1893/store" or "kulm", with the year if there is one. In the town, a building that isn't
// one of the named places goes by the year of its survey and its ID there, as in "1898/market-229".
function historyPlace(string $source, string $entry): ?array
{
    if (!preg_match('~^(?:(\d{4})/)?([a-z0-9-]+)$~D', $entry, $match)) {
        return null;
    }
    [, $year, $id] = $match;
    if ($year !== '' && !historyHasYear($source, (int) $year)) {
        return null; // Not on the timeline
    }
    $place = historyRecord($source, $id);
    if (!$place && $source === 'eureka' && $year !== '') {
        $survey = json_decode(file_get_contents(__DIR__ . "/../eureka/data/$year.json"), true);
        $place = array_column($survey['buildings'], null, 'id')[$id] ?? null;
    }
    return $place && $year !== '' ? ['year' => $year] + $place : $place;
}

// What the 3D town calls the article's subject: "store" in every year, or "1898/market-229" for a building in one survey
function historyTownIds(array $article): array
{
    return array_values(array_unique(array_map(fn($entry) =>
        historyRecord('eureka', basename($entry)) ? basename($entry) : $entry, $article['eureka'])));
}

// Use the same timelines for article metadata and links in the text.
function historyHasYear(string $source, int $year): bool
{
    if ($source === 'borders') {
        return $year >= 1700 && $year <= 2000;
    }
    static $years;
    $years ??= array_column(json_decode(file_get_contents(__DIR__ . '/../eureka/data/surveys.json'), true)['surveys'], 'year');
    return in_array($year, $years, true);
}

// What /history/index.json holds, for previews elsewhere on the site
function historyPreviews(): array
{
    return array_map(fn($article) => array_filter([
        'title' => $article['title'],
        'summary' => $article['summary'],
        'kind' => $article['kind'],
        'dates' => historyDates($article),
        'tree' => $article['tree'],
        'eureka' => historyTownIds($article),
        'borders' => historyPlace('borders', (string) $article['borders'])['id'] ?? null,
    ], fn($value) => !in_array($value, [null, '', []], true)), historyArticles());
}

// The novel's chapters listed in an article, as address => title. It names them without their numbers, which can change.
function historyChapters(array $article): array
{
    $chapters = [];
    foreach ($article['novel'] as $name) {
        foreach (glob(__DIR__ . "/../novel/chapter[0-9][0-9]-$name.md") as $file) {
            preg_match('/^# +(.+)$/m', file_get_contents($file), $title);
            $chapters['/novel/' . basename($file, '.md')] = $title[1];
        }
    }
    ksort($chapters);
    return $chapters;
}

// The articles that list a chapter, such as chapter15-the-hardware-store
function historyBehind(string $chapter): array
{
    $name = preg_replace('/^chapter\d+-/', '', $chapter);
    return array_filter(historyArticles(), fn($article) => in_array($name, $article['novel'], true));
}

// The current slug for a slug or a former one, or null if no such article is published
function historySlug(string $slug): ?string
{
    $slug = strtolower($slug);
    if (isset(historyArticles()[$slug])) {
        return $slug;
    }
    foreach (historyArticles() as $current => $article) {
        if (in_array($slug, $article['formerly'], true)) {
            return $current;
        }
    }
    return null;
}

// Turns a link as written in an article into an address that works on the site. Relative links start from the
// article's file, as they do on GitHub. Null means there is nothing to open, so the link should be plain text.
function historyLink(string $href): ?string
{
    $href = preg_replace('~^https?://(?:www\.)?isaakstory\.org(?=/)~i', '', $href);
    if ($href === '' || preg_match('~^(?:#|//|[a-z][a-z0-9+.-]*:)~i', $href)) {
        return $href;
    }
    preg_match('~^([^?#]*)(.*)$~s', $href, $match);
    [, $path, $rest] = $match;
    if (!str_starts_with($path, '/')) {
        $parts = ['website', 'history'];
        foreach (explode('/', $path) as $part) {
            if ($part === '..') {
                array_pop($parts);
            } elseif ($part !== '.') {
                $parts[] = $part;
            }
        }
        $path = '/' . implode('/', $parts);
        if (!str_starts_with($path, '/website/')) {
            return HISTORY_REPO . ltrim($path, '/') . $rest;
        }
        $path = substr($path, strlen('/website'));
    }
    if (str_starts_with($path, '/research/')) {
        return HISTORY_REPO . ltrim($path, '/') . $rest;
    }
    if (preg_match('~^/history/([a-z0-9-]+)(?:\.md|/)?$~i', $path, $match)) {
        $slug = historySlug($match[1]);
        return $slug === null ? null : "/history/$slug$rest";
    }
    if (rtrim($path, '/') === '/family-tree' && preg_match('~^#person/(.*)$~s', $rest, $match)) {
        return historyTreeOpensPeople() && historyRecord('tree', $match[1]) ? "/family-tree/$rest" : null;
    }
    return preg_replace('~^(/novel/.+)\.md$~', '$1', $path) . $rest;
}

// Old section => the one that replaced it, from entries such as "the-store > storekeeper"
function historyMoved(array $article): array
{
    $moved = [];
    foreach ($article['moved'] as $entry) {
        [$old, $new] = array_map('trim', explode('>', $entry, 2)) + [1 => ''];
        $moved[$old] = $new;
    }
    return $moved;
}

// Other articles that share the title or list it as another name
function historyNamesakes(array $article): array
{
    $name = historyFold($article['title']);
    return array_filter(historyArticles(), fn($other) => $other['slug'] !== $article['slug']
        && in_array($name, array_map('historyFold', [$other['title'], ...historyAliases($other)]), true));
}

// Articles with a link to this one
function historyMentions(string $slug): array
{
    return array_filter(historyArticles(), function ($other) use ($slug) {
        preg_match_all('~\]\(\s*([^)\s]+)|^\[[^]]+\]:\s*(\S+)~m', $other['body'] . implode("\n", $other['facts']), $links);
        foreach (array_filter([...$links[1], ...$links[2]]) as $href) {
            if (strtok((string) historyLink($href), '#') === "/history/$slug") {
                return $other['slug'] !== $slug;
            }
        }
        return false;
    });
}

// Two lists: articles with a matching name, best first, and others that mention the words
function historySearch(string $query): array
{
    $query = historyFold(mb_substr($query, 0, 100));
    $ranks = $mentions = [];
    foreach ($query === '' ? [] : historyArticles() as $slug => $article) {
        $title = historyFold($article['title']);
        $names = explode(' ', historyFold(implode(' ', [$title, ...historyAliases($article), historyDates($article), $slug])));
        $rank = $title === $query ? 0 : (str_starts_with($title, $query) ? 1 : 2);
        foreach (explode(' ', $query) as $word) {
            // Failing the letters, compare the sound, so that Isaac finds Isaak
            if (!array_filter($names, fn($name) => str_starts_with($name, $word))) {
                $sound = metaphone($word);
                $alike = strlen($sound) > 1 && in_array($sound, array_map('metaphone', $names), true);
                $rank = max($rank, $alike ? 3 : 9);
            }
        }
        if ($rank < 9) {
            $ranks[$slug] = $rank;
        } elseif (str_contains(' ' . historyFold(preg_replace('~\]\([^)]*\)|^\[[^]]+\]:.*$~m', ']', $article['body'])), " $query")) {
            $mentions[$slug] = $article;
        }
    }
    asort($ranks);
    return [array_replace($ranks, array_intersect_key(historyArticles(), $ranks)), $mentions];
}

// The local file behind an image address, if the site serves one
function historyImage(string $src): ?string
{
    $file = str_starts_with($src, '/eureka/archive/') ? eurekaPlate(basename($src)) : __DIR__ . "/..$src";
    return $file !== null && str_starts_with($src, '/') && is_file($file) ? $file : null;
}

// Markdown with the additions an article needs: citations, captions, linkable headings and checked links.
// HTML in the source is shown as text.
final class ArticleMarkdown extends Parsedown
{
    private const REFERENCES = '/^##\s+(?:References|Sources|Notes|Citations)[\s#]*$/i';
    private const LIST = "\u{E000}"; // With a number, holds the place of a list of references
    private array $notes = []; // "^name" for footnotes, or the number in a list
    private array $anchors = [];

    public function __construct()
    {
        $this->setSafeMode(true);
        array_unshift($this->InlineTypes['['], 'Citation');
    }

    // The article's HTML without its title, and its facts as label => HTML
    public function article(array $article): array
    {
        $html = $this->text($this->takeReferences($article['body']));
        $html = $this->captionImages(preg_replace('~\s+(?=<sup id="cite-)~', '', $html));
        $html = str_replace(['<table>', '</table>'], ['<div class="scroll"><table>', '</table></div>'], $html);
        foreach (historyMoved($article) as $old => $new) { // Links to the old section still open the right place
            $html = preg_replace('~<h[2-6] id="' . preg_quote($new, '~') . '">~', '$0<span id="' . htmlspecialchars($old) . '"></span>', $html, 1);
        }
        $facts = array_map(fn($fact) => $this->line($fact), historyFacts($article));
        $texts = array_map(fn($note) => $this->line($note['text']), $this->notes);
        $html = preg_replace_callback('~<p>' . self::LIST . '(\d+)</p>~u', fn($match) => $this->referenceList((int) $match[1], $texts), $html);
        return [$html, $facts];
    }

    // The first paragraph as plain text, without citations. Pictures and quotations can come before it.
    public function opening(string $body): string
    {
        $markdown = $this->takeReferences($body);
        preg_match_all('/^\[[^]^]+\]:.*$/m', $markdown, $definitions);
        $html = $this->text(preg_split('/^##/m', $markdown, 2)[0] . "\n\n" . implode("\n", $definitions[0]));
        $html = preg_replace('~\s*<sup id="cite-.*?</sup>~s', '', $this->captionImages($html));
        return preg_match(HISTORY_OPENING, $html, $match) ? historyPlain($match[2]) : '';
    }

    // References are written as [^1]: footnotes, or as a numbered list in the References section and cited as [1].
    // Each such section keeps its own list. Footnotes from elsewhere go in the first.
    private function takeReferences(string $markdown): string
    {
        $kept = $places = [];
        $item = $section = null;
        $listed = 0;
        $blank = false;
        foreach (explode("\n", $markdown) as $line) {
            if (str_starts_with($line, '#')) {
                $item = $section = null;
                if (preg_match(self::REFERENCES, $line)) {
                    $section = count($places);
                    $places[] = count($kept) + 1;
                }
            } elseif (preg_match('/^\[(\^[\w-]+)\]:\s*(.*)$/', $line, $match)
                || ($section !== null && preg_match('/^(\d+)[.)]\s+(.*)$/', $line, $match))) {
                $item = $line[0] === '[' ? $match[1] : ++$listed;
                // The list belongs after any words that introduce it
                if ($section !== null && !in_array($section, array_column($this->notes, 'section'), true)) {
                    $places[$section] = count($kept);
                }
                $this->notes[$item] ??= ['section' => $section ?? 0, 'text' => $match[2], 'uses' => 0];
                $blank = false;
                continue;
            } elseif ($item !== null && trim($line) !== '' && (!$blank || ctype_space($line[0]))) {
                $this->notes[$item]['text'] .= "\n" . trim($line);
                continue;
            }
            $blank = trim($line) === '';
            if (!$blank) {
                $item = null;
            }
            $kept[] = $line;
        }
        if ($this->notes && !$places) {
            array_push($kept, '', '## References');
            $places[] = count($kept);
        }
        uasort($this->notes, fn($a, $b) => $a['section'] <=> $b['section']);
        foreach (array_keys($this->notes) as $index => $key) {
            $this->notes[$key]['number'] = $index + 1;
        }
        foreach (array_reverse($places, true) as $section => $place) {
            if (in_array($section, array_column($this->notes, 'section'), true)) {
                array_splice($kept, $place, 0, ['', self::LIST . $section, '']);
            }
        }
        return implode("\n", $kept);
    }

    private function referenceList(int $section, array $texts): string
    {
        $notes = array_filter($this->notes, fn($note) => $note['section'] === $section);
        $html = '<ol class="references" start="' . reset($notes)['number'] . "\">\n";
        foreach ($notes as $id => ['number' => $number, 'uses' => $uses]) {
            // Links that follow a citation, as in "Title, 1914. · [Transcription](…)", are set apart from it
            $text = preg_replace_callback('~ · (?=.*<a )(?:[^<]|<a [^>]*>[^<]*</a>)+$~s',
                fn($more) => ' <span class="more">' . str_replace('· ', '·&nbsp;', ltrim($more[0])) . '</span>', $texts[$id]);
            $html .= "<li id=\"ref-$number\">$text";
            for ($use = 1; $use <= $uses; $use++) {
                $cite = "cite-$number" . ($use > 1 ? "-$use" : '');
                $label = "Back to citation $number" . ($uses > 1 ? ", use $use" : '');
                $html .= ($use === 1 ? '&nbsp;' : ' ') . "<a class=\"back\" href=\"#$cite\" aria-label=\"$label\">↑" . ($uses > 1 ? $use : '') . '</a>';
            }
            $html .= "</li>\n";
        }
        return "$html</ol>";
    }

    // [^1], [1], [1](#ref-1) and [[1]](#ref-1)
    protected function inlineCitation($Excerpt)
    {
        if (!preg_match('/^(?|\[(\^[\w-]+)\]|\[\\\\?\[?(\d+)\\\\?\]?\](?:\(#[^)]*\)|(?!\()))/', $Excerpt['text'], $match)) {
            return null;
        }
        // Either form can cite the other kind of reference if only that one exists
        $id = isset($this->notes[$match[1]]) ? $match[1] : ($match[1][0] === '^' ? substr($match[1], 1) : "^$match[1]");
        if (!isset($this->notes[$id])) {
            return null;
        }
        $number = $this->notes[$id]['number'];
        $use = ++$this->notes[$id]['uses'];
        return ['extent' => strlen($match[0]), 'element' => [
            'name' => 'sup',
            'attributes' => ['id' => "cite-$number" . ($use > 1 ? "-$use" : '')],
            'element' => ['name' => 'a', 'attributes' => ['href' => "#ref-$number", 'aria-label' => "Reference $number"], 'text' => "[$number]"],
        ]];
    }

    // GitHub reads the relative file path. Serve the same photograph through the
    // town archive only if the full path matches one of its published plates.
    protected function inlineImage($Excerpt)
    {
        $image = parent::inlineImage($Excerpt);
        $src = $image['element']['attributes']['src'] ?? '';
        if (str_starts_with($src, HISTORY_REPO . 'research/')) {
            $name = basename($src);
            $file = eurekaPlate($name);
            if ($file !== null && str_ends_with($file, '/' . substr($src, strlen(HISTORY_REPO)))) {
                $image['element']['attributes']['src'] = '/eureka/archive/' . $name;
            }
        }
        return $image;
    }

    protected function inlineLink($Excerpt)
    {
        $link = parent::inlineLink($Excerpt);
        if ($link !== null) {
            $link['element']['nonNestables'][] = 'Citation';
            $href = historyLink($link['element']['attributes']['href']);
            if ($href === null) {
                unset($link['element']['name']); // Leaves the words without the link
            } else {
                $link['element']['attributes']['href'] = $href;
            }
        }
        return $link;
    }

    protected function blockHeader($Line)
    {
        return $this->withAnchor(parent::blockHeader($Line));
    }

    protected function blockSetextHeader($Line, ?array $Block = null)
    {
        return $this->withAnchor(parent::blockSetextHeader($Line, $Block));
    }

    // The same anchors as GitHub gives headings
    private function withAnchor(?array $block): ?array
    {
        if ($block !== null) {
            $text = preg_replace('/\[\^[\w-]+\]/', '', $block['element']['handler']['argument']);
            $id = str_replace(' ', '-', preg_replace('/[^\p{L}\p{N} _-]/u', '', mb_strtolower(historyPlain((new Parsedown())->line($text)))));
            $count = $this->anchors[$id] = ($this->anchors[$id] ?? -1) + 1;
            $block['element']['attributes']['id'] = $id . ($count ? "-$count" : '');
        }
        return $block;
    }

    // An image alone in its paragraph becomes a figure. Its caption is the image's title, an italic line below it,
    // and a line after that which starts with a word such as Source.
    private function captionImages(string $html): string
    {
        $text = '((?:[^<]++|<(?!/p>))*+)';
        return preg_replace_callback("~<p>(<img [^>]*+>)\s*+$text</p>(?:\n<p>(?!<img )$text</p>)?+(?:\n<p>(?!<img )$text</p>)?+~", function ($match) {
            [$original, $image, $below] = $match;
            $after = array_slice($match, 3); // The next paragraphs, which may hold the caption
            $lines = [];
            if (preg_match('/ title="([^"]*)"/', $image, $title)) {
                $image = str_replace($title[0], '', $image);
                $lines[] = $title[1];
            }
            if ($below !== '') {
                if (!$this->isCaption($below)) {
                    return $original; // A picture within a line of text
                }
                $lines[] = $below;
            } elseif ($after && $this->isCaption($after[0])) {
                $lines[] = array_shift($after);
            }
            if ($lines && $after && preg_match('/^(?:Source|Credit|Photo(?:graph)?):/', $after[0])) {
                $lines[] = array_shift($after);
            }
            preg_match('/ src="([^"]*)"/', $image, $src);
            $file = historyImage(html_entity_decode($src[1]));
            if ($file !== null && ($size = getimagesize($file))) {
                // No wider than the text and no taller than most screens
                $scale = min(1, 608 / $size[0], 560 / $size[1]);
                $image = str_replace('<img ', sprintf('<img width="%d" height="%d" loading="lazy" ', round($size[0] * $scale), round($size[1] * $scale)), $image);
            }
            return "<figure>$image" . ($lines ? '<figcaption>' . implode(' ', $lines) . '</figcaption>' : '') . '</figure>'
                . implode('', array_map(fn($paragraph) => "\n<p>$paragraph</p>", $after));
        }, $html);
    }

    // Italic apart from links and citations, or an italic sentence and then its credit
    private function isCaption(string $html): bool
    {
        return preg_match('~^(<em>(?:[^<]++|<(?!/?em>)|(?1))*+</em>)(.*)$~s', $html, $match)
            && (preg_match('/[.!?]$/', strip_tags($match[1]))
                || !preg_match('/[\p{L}\p{N}]/u', strip_tags(preg_replace('~<(a|sup)\b.*?</\1>~s', '', $match[2]))));
    }
}
