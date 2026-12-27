<?php
// Validate the 1880 settlement map's data: its links, its places and the evidence behind each match.
chdir(dirname(__DIR__));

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
$base = dakotaData('base');
$patents = uniqueIds(dakotaData('patents'), 'patent');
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
        checkDakota(isset($patents[$patent]), "$id names an unknown patent");
    }
    foreach ($h['land'] ?? [] as $patent) {
        checkDakota(!isset($owners[$patent]), "Patent $patent belongs to two households");
        $owners[$patent] = $id;
    }
}
checkDakota(array_diff_key($sources, $used) === [], 'Unused source: ' . implode(', ', array_keys(array_diff_key($sources, $used))));

// The dwellings the enumerator numbered in this township, each once
$dwellings = array_merge(...array_column($households, 'dwellings'));
sort($dwellings);
checkDakota($dwellings === [...range(1, 32), ...range(147, 166)], 'The 1880 dwellings aren’t complete');
checkDakota(array_sum(array_map(fn($h) => count($h['people']), $households)) === 290, 'The census counted 290 people');

// Tracts lie inside the township, and the Isaaks' match the homestead research
checkDakota(count($base['dakota']['sections']) === 36, 'The township needs 36 sections');
foreach ($patents as $id => $patent) {
    checkDakota($patent['names'] !== [] && preg_match('/^\d{4}-\d\d-\d\d$/D', $patent['date']) === 1, "Patent $id has no name or date");
    foreach (array_merge([$patent['label']], ...$patent['shape']) as [$lon, $lat]) {
        checkDakota($lon > -97.89 && $lon < -97.74 && $lat > 43.33 && $lat < 43.44, "Patent $id lies outside the township");
    }
}
$dossier = file_get_contents('research/dossiers/topics/isaak-homesteads-milltown-township.md');
checkDakota(preg_match('/```geojson\n(.*?)```/s', $dossier, $match) === 1, 'The homestead dossier has no GeoJSON');
foreach (json_decode($match[1], true, 512, JSON_THROW_ON_ERROR)['features'] as $feature) {
    if ($feature['geometry']['type'] !== 'Polygon') {
        continue;
    }
    ['name' => $name, 'Certificate' => $certificate] = $feature['properties'];
    $tract = array_values(array_filter($patents, fn($p) => $p['names'] === [$name] && (string) $p['certificate'] === (string) $certificate));
    checkDakota(count($tract) === 1 && $tract[0]['shape'] === [array_slice($feature['geometry']['coordinates'][0], 0, -1)], "$name's tract differs from the homestead dossier");
}

echo 'Checked ' . count($households) . ' households, ' . count($shipmates) . ' shipmates and ' . count($patents) . " patents on the 1880 map.\n";
