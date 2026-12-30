<?php
// Validate the 1880 settlement map's data: its links, its places and the evidence behind each match.
chdir(dirname(__DIR__));
require 'website/lib/history.php';

function checkDakota(bool $ok, string $message): void {
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function dakotaData(string $name): array {
    return json_decode(file_get_contents("website/dakota/data/$name.json"), true, 512, JSON_THROW_ON_ERROR);
}

function uniqueIds(array $records, string $what): array {
    $ids = array_column($records, 'id');
    checkDakota(count($ids) === count($records) && count(array_unique($ids)) === count($ids), "Missing or repeated $what ID");
    return array_combine($ids, $records);
}

['places' => $places, 'voyages' => $voyages, 'sources' => $sources, 'households' => $households, 'shipmates' => $shipmates] = dakotaData('settlement');
$county = dakotaData('county');
$grants = uniqueIds(dakotaData('land'), 'grant');
$homes = uniqueIds(dakotaData('homes'), 'county household');
$byRecord = [];
foreach ($grants as $id => $grant) {
    foreach ($grant['records'] as $record) {
        checkDakota(!isset($byRecord[$record]), "Patent $record appears twice");
        $byRecord[$record] = $id;
    }
}
$places = uniqueIds($places, 'place');
$voyages = uniqueIds($voyages, 'voyage');
$all = uniqueIds([...$households, ...$shipmates], 'household');

// Every source needs a link, and links into this repository need a file here
foreach ($sources as $key => $source) {
    foreach ([$source['url'], ...array_column($source['links'], 1)] as $url) {
        checkDakota(str_starts_with($url, 'https://'), "Source $key has a bad link");
        $local = explode('#', str_replace('https://github.com/KristianWindsor/isaakstory.org/blob/main/', '', $url))[0];
        checkDakota(str_starts_with($local, 'https://') || is_file($local), "Source $key links to a missing file: $local");
    }
}
$used = [];
$checkRefs = function (?array $refs, string $what) use ($sources, &$used): void {
    foreach ($refs ?? [] as $ref) {
        checkDakota(isset($sources[$ref[0]]) && is_string($ref[1]) && str_starts_with($ref[2] ?? 'https://', 'https://'), "Bad reference in $what");
        $used[$ref[0]] = true;
    }
};

// A household can have several biographies. Each must lead back to this household alone.
$articles = historyArticles();
$linked = [];
foreach ([...$households, ...$homes] as $h) {
    $id = $h['id'];
    $slugs = array_column($h['people'] ?? [], 4);
    if (isset($h['article'])) {
        $slugs[] = $h['article'];
    }
    foreach ($slugs as $slug) {
        checkDakota(($articles[$slug]['kind'] ?? null) === 'person', "$id links to a missing biography: $slug");
        checkDakota(!isset($linked[$slug]), "$slug has more than one entry on the map");
        $linked[$slug] = $id;
        checkDakota(isset(historyVisits($articles[$slug])["/dakota/#$id"]), "$slug has no button for $id");
    }
}

$owners = [];
foreach ($all as $id => $h) {
    $checkRefs($h['near']['refs'] ?? [], $id);
    if (isset($h['near'])) {
        checkDakota(in_array($h['near']['grade'], ['documented', 'probable', 'village', 'none', 'unknown'], true) && $h['near']['why'] !== '', "$id has no reason for its grade");
        checkDakota($h['near']['grade'] === 'unknown' || $h['near']['refs'] !== [], "$id is graded without a record");
    }
    foreach ($h['stays'] ?? [] as $stay) {
        checkDakota(isset($places[$stay['place']]) && $stay['refs'] !== [], "$id has a village without a place or record");
        $checkRefs($stay['refs'], $id);
    }
    if (isset($h['voyage']['id'])) {
        checkDakota(isset($voyages[$h['voyage']['id']]) && $h['voyage']['refs'] !== [], "$id has a voyage without a record");
    }
    $checkRefs($h['voyage']['refs'] ?? [], $id);
    $checkRefs($h['after']['refs'] ?? [], $id);
}
foreach ($households as $h) {
    $id = $h['id'];
    checkDakota($h['people'] !== [] && $h['dwellings'] !== [] && $h['census'] !== [], "$id has no census entry");
    $checkRefs($h['census'], $id);
    $checkRefs($h['landRefs'] ?? [], $id);
    checkDakota(in_array($h['home']['kind'], ['village', 'land', 'unknown'], true), "$id has no kind of home");
    checkDakota(($h['home']['kind'] === 'land') === isset($h['home']['patent']), "$id is placed on land without a patent");
    checkDakota(!isset($h['home']['patent']) || in_array($h['home']['patent'], $h['land'] ?? [], true), "$id is placed on land that isn't theirs");
    foreach ([...($h['land'] ?? []), ...($h['maybeLand'] ?? [])] as $patent) {
        checkDakota(isset($byRecord[$patent]), "$id names an unknown patent");
    }
    foreach ($h['land'] ?? [] as $patent) {
        checkDakota(!isset($owners[$patent]), "Patent $patent belongs to two households");
        $owners[$patent] = $id;
    }
}

// The dwellings the enumerator numbered in this township, each once
$dwellings = array_merge(...array_column($households, 'dwellings'));
sort($dwellings);
checkDakota($dwellings === [...range(1, 32), ...range(147, 166)], 'The 1880 dwellings aren’t complete');
checkDakota(array_sum(array_map(fn($h) => count($h['people']), $households)) === 290, 'The census counted 290 people');

// The rest of the county: every household has its census page, and its land exists
$farms = array_flip(array_map(fn($h) => $byRecord[$h['home']['patent']], array_filter($households, fn($h) => isset($h['home']['patent']))));
$leaves = [29 => [669, 689], 30 => [691, 712], 31 => [713, 734], 93 => [736, 798]];
// Blank forms were filmed before pages 24 and 35 of district 93, so the scans run ahead of the page numbers
$leaf93 = fn($page) => $page + ($page < 24 ? 735 : ($page < 35 ? 736 : 737));
$counted = 0;
foreach ($homes as $id => $h) {
    checkDakota(preg_match('/^[a-z0-9-]+$/D', $id) === 1, "$id can't be linked to");
    checkDakota($h['name'] !== '' && $h['born'] !== '' && $h['t'] >= 97 && $h['t'] <= 100 && $h['r'] >= 56 && $h['r'] <= 61 && [$h['t'], $h['r']] !== [99, 59], "$id has no name, birthplace or township");
    if (isset($h['census'])) {
        [$district, $page, $leaf] = $h['census'];
        checkDakota($leaf >= $leaves[$district][0] && $leaf <= $leaves[$district][1] && $page >= 1 && ($district !== 93 || $leaf === $leaf93($page)), "$id has a wrong census page");
        $counted += $district === 93 ? count($h['people']) : 0;
    } else {
        checkDakota(isset($h['note'], $h['noteRefs'], $h['home']), "$id is neither in the census nor explained");
    }
    $checkRefs($h['noteRefs'] ?? [], $id);
    $checkRefs($h['voyage']['refs'] ?? [], $id);
    foreach ($h['stays'] ?? [] as $stay) {
        checkDakota(isset($places[$stay['place']]) && $stay['refs'] !== [], "$id has a village without a place or record");
        $checkRefs($stay['refs'], $id);
    }
    foreach ($h['land'] ?? [] as [$grant, $grade]) {
        checkDakota(isset($grants[$grant]) && in_array($grade, ['township', 'next', 'shared', 'maybe', 'colony'], true) && ($grade !== 'colony' || isset($h['colony'])), "$id names unknown land");
    }
    if (isset($h['home'])) {
        checkDakota(!isset($h['colony']), "$id has a farm of its own in a colony");
        checkDakota(in_array($h['home'], array_column(array_filter($h['land'], fn($l) => in_array($l[1], ['township', 'next'], true)), 0), true), "$id lives on land that isn't certainly theirs");
        checkDakota(!isset($farms[$h['home']]), "Two households live on {$h['home']}");
        $farms[$h['home']] = $id;
    }
}
checkDakota($counted === 2608 - 290, 'District 93 counted 2,608 people');
foreach ($shipmates as $s) {
    if (isset($s['article'])) {
        checkDakota(($articles[$s['article']]['kind'] ?? null) === 'person', "$s[id] links to a missing biography");
    }
    foreach ($s['homes'] ?? [] as $id) {
        checkDakota(isset($homes[$id]), "{$s['id']} lives with an unknown household");
    }
}
$used += array_fill_keys(['census', 'ed29', 'ed30', 'ed31'], true);
checkDakota(array_diff_key($sources, $used) === [], 'Unused source: ' . implode(', ', array_keys(array_diff_key($sources, $used))));

// Land lies in the county, and the Isaaks' tracts match the homestead research
$unpack = function (array $flat): array {
    $x = $y = 0;
    return array_map(function ($step) use (&$x, &$y) { return [($x += $step[0]) / 1e5, ($y += $step[1]) / 1e5]; }, array_chunk($flat, 2));
};
checkDakota(count($county['townships']) === 24 && count($county['sections']) > 800, 'The county needs its 24 townships and their sections');
foreach ($grants as $id => $grant) {
    checkDakota($grant['names'] !== [] && $grant['records'] !== [] && preg_match('/^(\d{4}-\d\d-\d\d)?$/D', $grant['date']) === 1, "Grant $id has no name, record or date");
    checkDakota(in_array($grant['kind'], ['homestead', 'cash', 'timber', 'warrant', 'scrip', 'allotment'], true) && $grant['shape'] !== [], "Grant $id has no kind or shape");
    foreach (array_merge(...array_map($unpack, $grant['shape'])) as [$lon, $lat]) {
        checkDakota($lon > -98.13 && $lon < -97.38 && $lat > 43.15 && $lat < 43.52, "Grant $id lies outside the county");
    }
}
$dossier = file_get_contents('research/dossiers/topics/isaak-homesteads-milltown-township.md');
checkDakota(preg_match('/```geojson\n(.*?)```/s', $dossier, $match) === 1, 'The homestead dossier has no GeoJSON');
foreach (json_decode($match[1], true, 512, JSON_THROW_ON_ERROR)['features'] as $feature) {
    if ($feature['geometry']['type'] !== 'Polygon') {
        continue;
    }
    ['name' => $name, 'Certificate' => $certificate] = $feature['properties'];
    $tract = array_values(array_filter($grants, fn($g) => $g['names'] === [$name] && $g['number'] === (string) $certificate));
    checkDakota(count($tract) === 1 && count($tract[0]['shape']) === 1, "$name's tract is missing");
    foreach ($unpack($tract[0]['shape'][0]) as $i => [$lon, $lat]) {
        [$x, $y] = $feature['geometry']['coordinates'][0][$i];
        checkDakota(abs($lon - $x) < 1e-6 && abs($lat - $y) < 1e-6, "$name's tract differs from the homestead dossier");
    }
}

// Present-day addresses are numbers and roads only
['streets' => $streets, 'points' => $points, 'land' => $onLand] = dakotaData('addresses');
foreach ($points as $point) {
    [$x, $y, $number, $street] = $point;
    checkDakota(count($point) <= 5 && (!isset($point[4]) || isset($grants[$point[4]])), "Address $number is on unknown land");
    checkDakota(isset($streets[$street]) && $number > 0 && $x > -9813000 && $x < -9738000 && $y > 4315000 && $y < 4352000, "Address $number is wrong");
}
foreach ($onLand as $id => $list) {
    checkDakota(isset($grants[$id]) && $list !== [] && array_diff($list, array_keys($points)) === [], "Land $id has unknown addresses");
}

echo 'Checked ' . count($households) + count($homes) . ' households, ' . count($shipmates) . ' groups of shipmates, ' . count($grants) . ' land grants and ' . count($points) . " addresses on the 1880 map.\n";
