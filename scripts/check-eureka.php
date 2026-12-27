<?php
// Validate the links that connect the timeline, source list, place index and plans.
chdir(dirname(__DIR__));
require 'website/lib/eureka-archive.php';

function checkEureka(bool $ok, string $message): void {
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function numbers(mixed $value, int $count): bool {
    return is_array($value) && count($value) === $count && count(array_filter($value, 'is_numeric')) === $count;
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
$looks = townData('looks')['buildings'];
foreach (['town', 'terrain'] as $file) {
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
        checkEureka(!isset($b['moved']) || numbers($b['moved'], 2), "Invalid $year shift for $id");
        $buildings[$year][$id] = true;
        foreach ($b['parts'] as $part) {
            checkEureka(count($part['poly']) >= 3, "Invalid $year footprint for $id");
            [$from, $feet] = $part['height_photo'] ?? [null, 1];
            checkEureka((!$from || isset($sources[$from])) && $feet > 0, "Invalid $year height from a photograph for $id");
            foreach ($part['poly'] as $pt) {
                checkEureka(count($pt) === 2 && is_numeric($pt[0]) && is_numeric($pt[1]), "Invalid $year point for $id");
            }
        }
    }
}
foreach ($looks as $id => $look) {
    if (!isset($look['jubilee'])) {
        continue;
    }
    $detail = $look['jubilee'];
    checkEureka(!empty($detail['form']) && !empty($detail['years']) && is_array($detail['years']) && !empty($detail['why']), "Incomplete Jubilee details for $id");
    checkEureka(is_numeric($detail['viewFrom'] ?? null) && $detail['viewFrom'] >= 0 && $detail['viewFrom'] < 360, "Invalid approach to $id");
    foreach ($detail['years'] as $year) {
        checkEureka(in_array($year, $years, true) && isset($buildings[$year][$id]), "Missing $year Jubilee building $id");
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
foreach (townData('town')['pictured'] as $item) {
    checkEureka(in_array($item['kind'], ['tree', 'pole', 'lamp'], true) && numbers($item['at'], 2) && !empty($item['why'])
        && !array_diff(array_keys($item['height']), $years) && min($item['height']) > 0, 'Invalid tree, pole or lamp from a photograph');
}
$views = townData('views')['views'];
foreach ($views as $view) {
    $id = $view['id'];
    checkEureka(!empty($id) && !isset($ids[$id]) && !empty($view['years']), "Duplicate or empty view $id");
    $ids[$id] = true;
    $place = isset($view['place']) ? $seen[$view['place']] ?? null : null;
    checkEureka(isset($sources[$view['source']]) && ($place || (!isset($view['place']) && isset($view['building']))), "Missing source, place or building for $id");
    foreach ($view['years'] as $year) {
        checkEureka(in_array($year, $years, true) && (!$place || isset($place['buildings'][$year])
            || in_array($year, $place['always'] ?? [], true)), "Invalid $year comparison for $id");
        foreach (['building', 'stand_on'] as $key) {
            checkEureka(!isset($view[$key]) || isset($buildings[$year][$view[$key]]), "Missing $year $key for $id");
        }
        $available[$year] = true;
    }
    checkPhoto($view);
    $src = $view['src'];
    $path = str_starts_with($src, '/eureka/archive/') ? eurekaPlate(basename($src)) : 'website' . $src;
    checkEureka(($view['size'] ?? null) === array_slice(getimagesize($path), 0, 2), "Wrong scan size for $id");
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
    $stand = $view['stand'] ?? 0;
    checkEureka(is_numeric($stand) && $stand >= 0 && $stand < $view['position'][2]
        && (!$stand || isset($view['stand_on'])), "Invalid footing for $id");
    checkEureka(is_numeric($view['boards'] ?? 0), "Invalid boards for $id");
    checkEureka(empty($view['elevated']) || isset($view['overlook']), "Missing overlook for $id");
    foreach (array_filter([$view['overlook'] ?? null, $view['overlook']['narrow'] ?? null]) as $overlook) {
        checkEureka(numbers($overlook['from'], 3) && numbers($overlook['toward'], 2), "Invalid overlook for $id");
    }
}
$views = array_column($views, null, 'id');
$posed = 0;
$poses = file_get_contents(__DIR__ . '/../website/eureka/js/posed.js');
foreach (townData('scenes')['scenes'] as $scene) {
    $id = $scene['view'];
    checkEureka(isset($views[$id]) && !isset($staged[$id]) && !empty($scene['why']), "Unknown, repeated or unexplained scene $id");
    $staged[$id] = true;
    foreach ($scene['clear'] ?? [] as $ground) {
        checkEureka(count($ground) >= 3, "Invalid clearing for $id");
    }
    foreach (array_merge($scene['rigs'] ?? [], $scene['crowd'] ?? []) as $rig) {
        checkEureka(in_array($rig[0], ['load', 'driven', 'bare', 'oxen', 'idle'], true)
            && numbers(array_slice($rig, 1, 3), 3), "Invalid wagon in $id");
    }
    foreach ($scene['things'] ?? [] as $thing) {
        checkEureka(in_array($thing['kind'], ['touring car', 'farm wagon', 'ducks', 'shotgun'], true)
            && numbers($thing['at'], 2), "Invalid object in $id");
    }
    foreach ($scene['people'] ?? [] as $person) {
        $who = $person['who'] ?? '';
        $on = $person['on'] ?? 0;
        checkEureka($who !== '' && numbers($person['at'], 2), "Invalid person in $id");
        foreach ($person['hands'] ?? [] as $hand) {
            checkEureka(is_string($hand) ? preg_match('/\b' . preg_quote($hand, '/') . ': \[/', $poses) : numbers($hand, 3), "Unknown pose for $who in $id");
        }
        checkEureka(is_numeric($on) || (in_array($on, ['stairs', 'floor'], true) && ($person['building'] ?? '') === 'main-310'), "Invalid height for $who in $id");
        foreach (isset($person['building']) ? $views[$id]['years'] : [] as $year) {
            checkEureka(isset($buildings[$year][$person['building']]), "Missing $year building under $who in $id");
        }
        $posed++;
    }
}
checkEureka(count($available) === count($years), 'Each survey needs an opening photograph');
$tour = townData('tour');
foreach ($tour['places'] as $name => $spot) {
    $keys = isset($spot['look']) ? ['x', 'z', 'yaw', 'look'] : ['x', 'z', 'dist', 'yaw', 'pitch'];
    foreach ([$spot['medium'] ?? [], $spot['narrow'] ?? [], array_diff_key($spot, ['medium' => 1, 'narrow' => 1])] as $i => $part) {
        checkEureka(numbers($part, $i === 2 ? count($keys) : count($part)) && !array_diff(array_keys($part), $keys), "Invalid place $name in the tour");
    }
}
$fits = fn($box) => numbers($box, 4) && min($box) >= 0 && $box[2] > 0 && $box[3] > 0;
foreach ($tour['stops'] as $stop) {
    $id = $stop['id'];
    checkEureka(!isset($visited[$id]) && !empty($stop['title']) && !empty($stop['text']) && !empty($stop['next']), "Repeated or incomplete tour stop $id");
    $visited[$id] = true;
    checkEureka(isset($tour['places'][$stop['place']]) && in_array($stop['year'], $years, true)
        && in_array($stop['compare'] ?? $stop['year'], $years, true), "Unknown place or year for tour stop $id");
    checkEureka(!empty($stop['sources']) && !array_diff($stop['sources'], array_keys($sources)), "Missing or unknown source for tour stop $id");
    // Something to look for needs a way to be shown it, and an answer.
    checkEureka(isset($stop['try']) === isset($stop['found'])
        && isset($stop['try']) === (isset($stop['ring']) || isset($stop['compare'])), "Incomplete question at tour stop $id");
    $view = isset($stop['photo']) ? $views[$stop['photo']] ?? [] : null;
    checkEureka($view === null || in_array($stop['year'], $view['years'] ?? [], true), "No {$stop['year']} photograph for tour stop $id");
    if (isset($stop['ring'])) {
        [$x, $y, $w, $h] = $view['print'] ?? [0, 0, 1, 1];
        $boxes = [$stop['ring']];
        if (isset($stop['loupe'])) {
            $boxes[] = [...$stop['loupe'], $stop['loupe'][2] * $stop['ring'][3] / $stop['ring'][2]];
        }
        foreach ($boxes as $box) {
            checkEureka($view && $fits($box) && $box[0] >= $x && $box[1] >= $y
                && $box[0] + $box[2] <= $x + $w && $box[1] + $box[3] <= $y + $h, "Ring or loupe outside the print at tour stop $id");
        }
    }
}
echo 'Checked Eureka surveys, ' . count($places) . ' place histories, ' . count($views) . " viewpoints, $posed people posed for them and " . count($visited) . " tour stops.\n";
