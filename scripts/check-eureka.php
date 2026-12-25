<?php
// Validate the links that connect the timeline, source list, place index and plans.
chdir(dirname(__DIR__));
require 'website/lib/eureka-archive.php';

function checkEureka(bool $ok, string $message): void {
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function townData(string $name): array {
    return json_decode(file_get_contents("website/eureka/data/$name.json"), true, 512, JSON_THROW_ON_ERROR);
}

function checkPhoto(array $photo): void {
    $src = $photo['src'];
    checkEureka(!empty($photo['alt']) && !empty($photo['credit']), "Missing alt or credit for $src");
    $path = str_starts_with($src, '/eureka/archive/')
        ? eurekaPlate(substr($src, strlen('/eureka/archive/')))
        : 'website' . $src;
    checkEureka($path !== null && is_file($path) && getimagesize($path) !== false, "Missing or invalid photo $src");
}

$index = townData('surveys');
$places = townData('places')['places'];
$sources = townData('sources')['sources'];
$years = array_column($index['surveys'], 'year');
checkEureka($years === [1893, 1898, 1904, 1913, 1921] && $index['start'] === 1898, 'Survey order or starting year');
foreach (['looks', 'town', 'terrain'] as $file) {
    townData($file);
}
foreach ($sources as $key => $source) {
    $valid = isset($source['repo']) ? is_file(explode('#', $source['repo'])[0]) : filter_var($source['url'], FILTER_VALIDATE_URL);
    checkEureka((bool)$valid, "Missing source $key");
}
foreach (array_merge($places, $index['surveys']) as $entry) {
    foreach ($entry['sources'] as $id) {
        checkEureka(isset($sources[$id]), "Unknown source $id");
    }
}
foreach ($index['surveys'] as $info) {
    $year = $info['year'];
    $survey = townData((string)$year);
    checkEureka($survey['year'] === $year && $survey['survey'] === $info['label'], "Wrong survey for $year");
    checkEureka(!empty($survey['coverage']) && !empty($survey['sheets']), "Missing coverage for $year");
    foreach ($survey['sheets'] as $part) {
        checkEureka(count($part['px_to_ft']) === 6 && in_array($part['turned'], [0, 90], true), "Invalid $year sheet transform");
        $scan = 'research/sources/dakota/img/eureka-sanborn-fire-insurance-maps-1893-1921/';
        checkEureka(is_file($scan . $year . '-sheet-' . $part['sheet'] . '.jpg'), "Missing $year sheet");
    }
    foreach ($survey['buildings'] as $b) {
        $id = $b['id'];
        checkEureka(!isset($buildings[$year][$id]) && !empty($b['parts']), "Duplicate or empty $year building $id");
        $buildings[$year][$id] = true;
        foreach ($b['parts'] as $part) {
            checkEureka(count($part['poly']) >= 3, "Invalid $year footprint for $id");
            foreach ($part['poly'] as $pt) {
                checkEureka(count($pt) === 2 && is_numeric($pt[0]) && is_numeric($pt[1]), "Invalid $year point for $id");
            }
        }
    }
}
foreach ($places as $place) {
    $id = $place['id'];
    checkEureka(!isset($seen[$id]) && !empty($place['story']), "Duplicate or empty place $id");
    $seen[$id] = $place;
    foreach ($place['buildings'] ?? [] as $year => $building) {
        checkEureka(isset($buildings[$year][$building]), "Missing $year building $building for $id");
    }
    foreach ($place['photos'] ?? [] as $photo) {
        checkPhoto($photo);
    }
}
$views = townData('views')['views'];
foreach ($views as $view) {
    $id = $view['id'];
    checkEureka(!empty($id) && !isset($ids[$id]) && !empty($view['years']), "Duplicate or empty view $id");
    $ids[$id] = true;
    checkEureka(isset($sources[$view['source']], $seen[$view['place']]), "Missing source or place for $id");
    $place = $seen[$view['place']];
    foreach ($view['years'] as $year) {
        checkEureka(in_array($year, $years, true) && (isset($place['buildings'][$year])
            || in_array($year, $place['always'] ?? [], true)), "Invalid $year comparison for $id");
        checkEureka(!isset($view['building']) || isset($buildings[$year][$view['building']]), "Missing $year landmark for $id");
        $available[$year] = true;
    }
    checkPhoto($view);
    checkEureka(count($view['position']) === 3 && $view['position'][2] > 0, "Invalid camera position for $id");
    $print = $view['print'] ?? [0, 0, 1, 1];
    foreach (array_merge($view['position'], $print, [$view['fov'], $view['bearing'], $view['pitch'],
        $view['roll'] ?? 0, $view['shift'], $view['center'] ?? .5]) as $number) {
        checkEureka(is_numeric($number) && is_finite($number), "Invalid camera value for $id");
    }
    checkEureka($view['fov'] > 0 && $view['fov'] < 180 && $view['bearing'] >= 0 && $view['bearing'] < 360, "Invalid lens or bearing for $id");
    [$x, $y, $w, $h] = $print;
    checkEureka(count($print) === 4 && $x >= 0 && $y >= 0 && $w > 0 && $h > 0
        && $x + $w <= 1 && $y + $h <= 1, "Invalid print bounds for $id");
}
checkEureka(count($available) === count($years), 'Each survey needs an opening photograph');
echo 'Checked Eureka surveys, ' . count($places) . ' place histories and ' . count($views) . " viewpoints.\n";
