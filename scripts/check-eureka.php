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
checkEureka($years === [1893, 1898, 1904, 1913, 1921, 2026], 'Survey order');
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
        checkEureka(numbers($part['px_to_ft'], 6) && in_array($part['turned'], [0, 90], true), "Invalid $year sheet transform");
        checkEureka(eurekaPlate($part['image'] ?? $year . '-sheet-' . $part['sheet'] . '.jpg') !== null, "Missing $year sheet");
    }
    foreach ($survey['buildings'] as $b) {
        $id = $b['id'];
        if ($year !== 2026) {
            $kinds[$b['kind']] = true; // the kinds that 2026 may use too, below
        }
        checkEureka(!isset($buildings[$year][$id]) && !empty($b['parts']), "Duplicate or empty $year building $id");
        checkEureka(!isset($b['moved']) || numbers($b['moved'], 2), "Invalid $year shift for $id");
        checkEureka(!isset($b['added']) || (!array_diff($b['added'], array_keys($sources)) && !empty($b['note'])), "Unexplained addition of $id to $year");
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
// Heights measured in photographs, in feet above the ground
$checkLook = function (string $id, array $look, array $known) use ($years): void {
    $used = array_merge(array_keys($look['cornice'] ?? []), array_keys($look['floors'] ?? []), $look['awning']['years'] ?? [], $look['measured']['years'] ?? [], $look['bells']['years'] ?? []);
    foreach ($used as $year) {
        checkEureka(in_array($year, $years, true) && in_array($year, $known, true), "Missing $year building $id for its measurements");
    }
    foreach ($look['display'] ?? [] as $year => $front) {
        checkEureka(in_array($year, $known, true) && in_array($front, ['store', 'gable', 'bazaar', 'southShop', 'restaurant', 'northShop'], true), "Invalid $year shop display for $id");
        checkEureka(in_array($front, ['gable', 'bazaar'], true) || isset($look['cornice'][$year]), "Missing $year cornice for $id");
    }
    checkEureka(min([1, ...array_values($look['cornice'] ?? [])]) > 0, "Invalid cornice on $id");
    checkEureka(!isset($look['until']) || in_array($look['until'], $known, true), "Paint on $id ends in a year without it");
    if (isset($look['awning'])) {
        ['top' => $top, 'edge' => $edge, 'out' => $out] = $look['awning'];
        checkEureka(!empty($look['awning']['years']) && $top > $edge && $edge > 0 && $out > 0, "Invalid awning on $id");
        foreach ($look['awning']['years'] as $year) {
            checkEureka($top < ($look['cornice'][$year] ?? INF), "Awning above the front of $id in $year");
        }
    }
    if (isset($look['measured'])) {
        $seen = $look['measured'];
        checkEureka(!empty($seen['years']) && ($seen['top'] ?? 0) > ($seen['eaves'] ?? 0) && ($seen['eaves'] ?? 0) > 0 && (($seen['pitch'] ?? 0) > 0 || ($seen['ridge'] ?? 0) > ($seen['eaves'] ?? 0))
            && (!isset($seen['cupola']) || numbers($seen['cupola'], 2))
            && (!isset($seen['plan']) || (count($seen['plan']) >= 4 && count(array_filter($seen['plan'], fn($spot) => numbers($spot, 2))) === count($seen['plan']))), "Invalid measurements for $id");
    }
    if (isset($look['bells'])) {
        checkEureka(!empty($look['bells']['why']) && numbers($look['bells']['at'], 2) && $look['bells']['top'] > 0 && $look['bells']['wide'] > 0, "Invalid bell turret on $id");
    }
};
foreach ($looks as $id => $look) {
    checkEureka(!array_diff($look['sources'] ?? [], array_keys($sources)), "Missing source for the appearance of $id");
    checkEureka(!empty($look['why']) || !array_intersect(['cornice', 'awning', 'measured'], array_keys($look)), "Unexplained measurements for $id");
    $checkLook($id, $look, array_values(array_filter($years, fn($year) => isset($buildings[$year][$id]))));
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
    foreach ($place['pins'] ?? [] as $year => $label) {
        checkEureka(in_array($year, $years, true) && is_string($label) && trim($label) !== '', "Invalid $year label for $id");
    }
    foreach ($place['buildings'] ?? [] as $year => $building) {
        checkEureka(isset($buildings[$year][$building]), "Missing $year building $building for $id");
    }
    foreach ($place['photos'] ?? [] as $photo) {
        checkPhoto($photo);
    }
}
// A later building can be a tentative match on a documented family lot.
foreach (['david', 'gottlieb', 'solomon'] as $id) {
    $home = $seen[$id];
    checkEureka($home['certainty'] === 'documented', "Missing documented family connection for $id");
    foreach ([$home['pin'], ...array_values($home['pins'] ?? [])] as $pin) {
        checkEureka(!str_ends_with($pin, '?'), "Doubtful label for a known family site: $pin");
    }
}
$lake = townData('town')['lake'];
checkEureka(in_array($lake['since'], $years, true) && count(array_filter($lake['shore'], fn($pt) => numbers($pt, 2))) === count($lake['shore'])
    && count($lake['shore']) > 2, 'Invalid lake');
// The railway past the surveys starts where the main track of every survey stops, and ran in none of 2026
foreach (townData('town')['railway']['lines'] as $line) {
    $points = $line['line'];
    checkEureka(count($points) >= 2 && count(array_filter($points, fn($p) => numbers($p, 2))) === count($points)
        && $line['since'] < $line['until'] && $line['until'] < 2026 && in_array($line['far'] ?? null, [null, 'north', 'south'], true), "Invalid railway line {$line['name']}");
    foreach (array_slice($years, 0, -1) as $year) {
        if ($line['since'] > $year || $year >= $line['until']) continue;
        $main = array_column(array_filter(townData("$year")['tracks'], fn($t) => $t['name'] === 'main'), 'line')[0];
        $gap = min(array_map(fn($end) => hypot($end[0] - $points[0][0], $end[1] - $points[0][1]), [$main[0], end($main)]));
        checkEureka($gap < 120, "The railway line {$line['name']} starts $gap feet from the main track of $year");
    }
}
foreach (townData('town')['railway']['wires'] as $wire) {
    checkEureka(!empty($wire['what']) && !empty($wire['why']) && $wire['since'] < $wire['until'], "Invalid railway wire {$wire['what']}");
}
$views = townData('views')['views'];
// A photographer may stand on the roof walk of a boxcar that the photograph's scene puts under the tripod.
function onCar(array $view): bool {
    static $scenes = null;
    $scenes ??= array_column(townData('scenes')['scenes'], null, 'view');
    [$x, $z] = $view['position'];
    $a = deg2rad($view['bearing']);
    [$x, $z] = [$x - 3 * sin($a), $z + 3 * cos($a)]; // where the operator stands, behind the lens
    foreach ($scenes[$view['id']]['rigs'] ?? [] as [$kind, $cx, $cz, $heading]) {
        $h = deg2rad($heading);
        $along = ($x - $cx) * sin($h) - ($z - $cz) * cos($h);
        $across = ($x - $cx) * cos($h) + ($z - $cz) * sin($h);
        if ($kind === 'boxcar' && abs($along) < 15 && abs($across) < 1 && abs($view['stand'] - 13.03) < .05) return true;
    }
    return false;
}
foreach (townData('town')['pictured'] as $item) {
    checkEureka(in_array($item['kind'], ['tree', 'pole', 'lamp', 'standard', 'stack'], true) && numbers($item['at'], 2) && !empty($item['why']) && in_array($item['forks'] ?? 4, range(3, 7), true)
        && !array_diff(array_keys($item['height']), $years) && min($item['height']) > 0, 'Invalid tree, pole, lamp or stack from a photograph');
    foreach (['wide', 'diameter', 'guard', 'head', 'arm'] as $size) {
        checkEureka(!isset($item[$size]) || ((is_int($item[$size]) || is_float($item[$size])) && $item[$size] > 0), "Invalid $size on a {$item['kind']} from a photograph");
    }
    checkEureka(numbers($item['lean'] ?? [0, 0], 2), 'Invalid lean of a tree from a photograph');
}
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
    foreach ($view['cameras'] ?? [] as $year => $camera) {
        checkEureka(in_array($year, $view['years'], true) && numbers($camera['position'], 3) && $camera['position'][2] > 0
            && is_numeric($camera['fov']) && $camera['fov'] > 0 && $camera['fov'] < 180, "Invalid $year camera for $id");
    }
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
        && (!$stand || isset($view['stand_on']) || isset($view['boards']) || (!empty($view['elevated']) && onCar($view))), "Invalid footing for $id");
    checkEureka(is_numeric($view['boards'] ?? 0), "Invalid boards for $id");
    checkEureka(empty($view['elevated']) || isset($view['overlook']), "Missing overlook for $id");
    foreach (array_filter([$view['overlook'] ?? null, $view['overlook']['narrow'] ?? null]) as $overlook) {
        checkEureka(numbers($overlook['from'], 3) && numbers($overlook['toward'], 2), "Invalid overlook for $id");
    }
}
// The town of 2026 is measured from the air: docs/eureka.md explains its extra fields
$modern = townData('2026');
checkEureka($modern['tracks'] === [], 'No railway was left in 2026');
foreach ($modern['records'] as $key => $record) {
    $linked = isset($record['repo']) ? is_file(explode('#', $record['repo'])[0]) : filter_var($record['url'] ?? '', FILTER_VALIDATE_URL);
    checkEureka(!empty($record['title']) && $linked, "2026 record $key needs a title and a working link");
}
$cited = fn(array $thing): bool => !array_diff($thing['records'] ?? [], array_keys($modern['records']));
$reach = $modern['terrain']['near']['extent'];
$shape = fn(array $points, int $least): bool => count($points) >= $least
    && count(array_filter($points, fn($point) => numbers($point, 2) && max(abs($point[0]), abs($point[1])) <= $reach)) === count($points);
$materials = ['wall' => ['frame', 'iron', 'brick', 'tile', 'stone', 'concrete', 'adobe'], 'roof' => ['shingle', 'metal', 'composition']];
foreach ($modern['buildings'] as $b) {
    $id = $b['id'];
    checkEureka(!isset($now[$id]) && !empty($b['use']) && isset($kinds[$b['kind']]) && !empty($b['parts']), "Duplicate, unnamed or unknown 2026 building $id");
    checkEureka($cited($b), "Unknown record for 2026 building $id");
    checkEureka(!empty($b['records']) || !array_intersect(['address', 'built', 'facade'], array_keys($b)), "2026 building $id needs a record for its details");
    checkEureka($b['kind'] !== 'dwelling' || !isset($b['address']), "2026 house $id must not carry an address");
    if (isset($b['tower'])) {
        checkEureka($shape($b['tower']['poly'], 4) && $b['tower']['top'] > $b['eaves'], "Invalid 2026 cupola for $id");
    }
    $now[$id] = true;
    foreach ($b['match_1921'] ?? [] as $match) {
        [$old, $score] = $match;
        checkEureka(isset($buildings[1921][$old]) && !isset($matched[$old]) && $score >= .55 && $score <= 1
            && ($match[2] ?? 'main part') === 'main part', "Invalid or repeated 1921 match $old for $id");
        $matched[$old] = $id;
    }
    // A close match (0.70 up) hands over its 1921 ID. Two buildings have theirs on other evidence.
    [$old, $score] = $b['match_1921'][0] ?? [null, 0];
    $inherits = $score >= .7 || in_array($id, ['f4-elevator-1', 'market-113-b'], true);
    checkEureka($inherits ? $id === $old : !isset($buildings[1921][$id]), "2026 building $id has the wrong 1921 ID");
    foreach ($b['parts'] as $part) {
        $height = $part['height'] ?? 1;
        checkEureka($shape($part['poly'], 3) && ($part['storeys'] ?? 1) > 0, "Invalid 2026 footprint for $id");
        checkEureka($height > 0 && ($part['top'] ?? $height) >= $height, "Invalid 2026 height for $id");
        foreach ($materials as $field => $known) {
            checkEureka(!isset($part[$field]) || (!empty($b['records']) && in_array($part[$field], $known, true)), "Unknown or unsupported 2026 $field for $id");
        }
        checkEureka(in_array($part['roof_shape'] ?? 'flat', ['flat', 'shed', 'gable', 'gambrel', 'hip', 'arch'], true)
            && (!isset($part['ridge']) || (count($part['ridge']) === 2 && $shape($part['ridge'], 2)))
            && ($part['falls'] ?? 0) >= 0 && ($part['falls'] ?? 0) < 360
            && preg_match('/^#[0-9a-f]{6}$/', $part['roof_color'] ?? '#000000'), "Invalid 2026 roof for $id");
    }
}
foreach ($places as $place) {
    checkEureka(!empty($place['years'][2026]), "Nothing about {$place['id']} in 2026");
}
// Poles, lights, tanks and towers stand at one point, most of them with a height. Piers, steps and walls have a line.
$standing = ['tank', 'lying_tank', 'reservoir', 'steel_watertower', 'utility_pole', 'light_mast', 'mast', 'flagpole', 'welcome_sign', 'windmill', 'wheat', 'bell', 'road_sign'];
$needs = ['pier' => 'width', 'steps' => 'width', 'garden_gate' => 'height', 'stone_wall' => 'height', 'retaining_wall' => null];
$fixed = ['street_light', 'grader', 'hydrant', 'dumpster', 'mailbox'];
$also = ['windmill' => ['across', 'toward'], 'grader' => ['bearing'], 'dumpster' => ['bearing'], 'lying_tank' => ['across', 'long', 'bearing'], 'road_sign' => ['face', 'toward'], 'mailbox' => ['toward'], 'hydrant' => ['colors'], 'welcome_sign' => ['across', 'toward']];
foreach ($modern['features'] as $feature) {
    $type = $feature['type'];
    if (array_key_exists($type, $needs)) {
        checkEureka($shape($feature['line'], 2) && ($needs[$type] === null || $feature[$needs[$type]] > 0), "Invalid 2026 $type");
    } else {
        checkEureka((in_array($type, $standing, true) ? $feature['height'] > 0 : in_array($type, $fixed, true)) && $shape([$feature['at']], 1), "Invalid 2026 $type");
    }
    checkEureka(!array_diff($also[$type] ?? [], array_keys($feature)), "A 2026 $type lacks one of: " . implode(', ', $also[$type] ?? []));
    checkEureka($cited($feature), "Unknown record for a 2026 $type");
    foreach (['toward', 'bearing'] as $way) {
        checkEureka(!isset($feature[$way]) || ($feature[$way] >= 0 && $feature[$way] < 360), "Invalid bearing for a 2026 $type");
    }
    foreach (array_merge($feature['colors'] ?? [], array_filter([$feature['color'] ?? null, $feature['lid'] ?? null])) as $color) {
        checkEureka(preg_match('/^#[0-9a-f]{6}$/', $color) === 1, "Invalid color for a 2026 $type");
    }
}
foreach ($modern['lots'] as $lot) {
    checkEureka(!empty($lot['what']) && $cited($lot) && $shape($lot['poly'], 3) && count($lot['level']) === 3 && count(array_filter($lot['level'], fn($point) => numbers($point, 3))) === 3
        && numbers($lot['bank'], count($lot['poly'])) && min($lot['bank']) >= 0, 'Invalid raised lot in 2026');
    [[$x0, $z0], [$x1, $z1], [$x2, $z2]] = $lot['level'];
    checkEureka(abs(($x1 - $x0) * ($z2 - $z0) - ($z1 - $z0) * ($x2 - $x0)) > 1, 'The level points of a raised lot in 2026 lie in a line');
}
foreach ($modern['patches'] as $patch) {
    checkEureka(!empty($patch['what']) && $cited($patch) && $shape($patch['poly'], 3) && in_array($patch['ground'], ['grass', 'gravel', 'concrete'], true)
        && preg_match('/^#[0-9a-f]{6}$/', $patch['color']) === 1, 'Invalid ground patch in 2026');
}
foreach ($modern['streets'] as $street) {
    $name = $street['name'];
    checkEureka($shape($street['line'], 2) && $street['width'] > 0 && in_array($street['surface'], ['asphalt', 'gravel'], true), "Invalid 2026 street $name");
    checkEureka(in_array($street['curb'] ?? 'both', ['both', 'left', 'right'], true), "Invalid 2026 curb on $name");
    $length = 0;
    foreach ($street['line'] as $i => [$x, $z]) {
        $length += $i ? hypot($x - $street['line'][$i - 1][0], $z - $street['line'][$i - 1][1]) : 0;
    }
    // Driveways cut the curb between two distances from the start of the line.
    foreach ($street['cuts'] ?? [] as $side => $cuts) {
        checkEureka(isset($street['curb']) && in_array($side, ['left', 'right'], true), "2026 curb cuts without a curb on $name");
        foreach ($cuts as $cut) {
            checkEureka(numbers($cut, 2) && $cut[0] >= 0 && $cut[0] < $cut[1] && $cut[1] <= $length + 1, "Invalid 2026 curb cut on $name");
        }
    }
}
foreach ($modern['marks'] as $mark) {
    checkEureka(!empty($mark['what']) && $mark['width'] > 0 && in_array($mark['color'], ['white', 'yellow'], true)
        && $mark['lines'] === array_filter($mark['lines'], fn($line) => numbers($line, 4)), 'Invalid 2026 pavement marking');
}
foreach (array_merge($modern['water'], $modern['grounds']) as $area) {
    checkEureka($shape($area['poly'], 3), 'Invalid 2026 water or ground');
}
foreach ($modern['trees'] as $tree) {
    checkEureka((numbers($tree, 4) || (numbers($tree, 5) && $tree[4] === 1)) && $shape([array_slice($tree, 0, 2)], 1) && min($tree[2], $tree[3]) > 0, 'Invalid 2026 tree');
}
foreach (['town', 'near'] as $grid) {
    $rows = $modern['terrain'][$grid]['feet'];
    checkEureka($modern['terrain'][$grid]['step'] > 0 && count(array_filter($rows, fn($row) => numbers($row, count($rows[0])))) === count($rows), "Uneven 2026 $grid terrain");
}
foreach (['cover', 'pavement', 'lawns', 'country', 'water', 'walls', 'walls-height'] as $picture) {
    checkEureka(getimagesize("website/eureka/textures/2026/$picture.webp") !== false, "Missing 2026 texture $picture");
}
echo 'Checked ' . count($now) . " buildings of 2026.\n";

$views = array_column($views, null, 'id');
$posed = 0;
$poses = file_get_contents(__DIR__ . '/../website/eureka/js/posed.js');
foreach (townData('scenes')['scenes'] as $scene) {
    $id = $scene['view'];
    checkEureka(isset($views[$id]) && !isset($staged[$id]) && !empty($scene['why']), "Unknown, repeated or unexplained scene $id");
    $sceneYears = $scene['years'] ?? $views[$id]['years'];
    checkEureka($sceneYears && !array_diff($sceneYears, $views[$id]['years']), "Invalid scene years for $id");
    $staged[$id] = true;
    foreach ($scene['clear'] ?? [] as $ground) {
        checkEureka(count($ground) >= 3, "Invalid clearing for $id");
    }
    foreach (array_merge($scene['rigs'] ?? [], $scene['crowd'] ?? []) as $rig) {
        checkEureka(in_array($rig[0], ['load', 'driven', 'bare', 'team', 'oxen', 'idle', 'buggy', 'saddle', 'boxcar', 'coach', 'engine'], true)
            && numbers(array_slice($rig, 1, 3), 3), "Invalid wagon in $id");
    }
    foreach ($scene['things'] ?? [] as $thing) {
        checkEureka(in_array($thing['kind'], ['touring car', 'farm wagon', 'hose cart', 'ducks', 'shotgun', 'chair', 'bench', 'slab', 'sack', 'baby carriage'], true)
            && numbers($thing['at'], 2), "Invalid object in $id");
    }
    foreach ($scene['rounds'] ?? [] as $round) {
        checkEureka(isset(array_merge($scene['rigs'] ?? [], $scene['crowd'] ?? [])[$round['rig']])
            && (isset($round['up']) ? $round['up'] > 0 : numbers([$round['wide'], $round['on']], 2)), "Invalid round for a wagon in $id");
    }
    foreach ($scene['floors'] ?? [] as $building => $floor) {
        checkEureka(numbers($floor, 4) && $floor[0] < $floor[2] && $floor[1] < $floor[3]
            && in_array($building, array_column($scene['people'], 'building'), true), "Invalid floor in $id");
    }
    $strolling = array_filter([...$scene['people'] ?? [], ...$scene['things'] ?? []], fn($one) => !empty($one['strolls']));
    checkEureka(count($scene['stroll'] ?? []) >= 3 === (bool) $strolling, "A walk needs people, and people who stroll need a walk, in $id");
    foreach (array_merge($scene['people'] ?? [], $scene['others'] ?? []) as $person) {
        $who = $person['who'] ?? '';
        $on = $person['on'] ?? 0;
        checkEureka($who !== '' && numbers($person['at'], 2), "Invalid person in $id");
        foreach ($person['positions'] ?? [] as $year => $at) {
            checkEureka(in_array($year, $sceneYears, true) && numbers($at, 2), "Invalid $year position for $who in $id");
        }
        foreach ($person['hands'] ?? [] as $hand) {
            checkEureka(is_string($hand) ? preg_match('/\b' . preg_quote($hand, '/') . ': \[/', $poses) : numbers($hand, 3), "Unknown pose for $who in $id");
        }
        checkEureka(is_numeric($on) || (in_array($on, ['stairs', 'floor'], true) && ($person['building'] ?? '') === 'main-310'), "Invalid height for $who in $id");
        foreach (isset($person['building']) ? $sceneYears : [] as $year) {
            checkEureka(isset($buildings[$year][$person['building']]), "Missing $year building under $who in $id");
        }
        $posed++;
    }
}
checkEureka(count($available) === count($years) - 1 && !isset($available[2026]), 'Each fire map needs an opening photograph');
$tour = townData('tour');
checkEureka($index['start'] === $tour['stops'][0]['year'], 'The town should open in the year the tour starts');
checkEureka(!isset($tour['more']), 'Keep all the photographs in one tour');
foreach ($tour['places'] as $name => $spot) {
    $keys = isset($spot['look']) ? ['x', 'z', 'yaw', 'look'] : ['x', 'z', 'dist', 'yaw', 'pitch'];
    foreach ([$spot['medium'] ?? [], $spot['narrow'] ?? [], array_diff_key($spot, ['medium' => 1, 'narrow' => 1])] as $i => $part) {
        checkEureka(numbers($part, $i === 2 ? count($keys) : count($part)) && !array_diff(array_keys($part), $keys), "Invalid place $name in the tour");
    }
}
$fits = fn($box) => numbers($box, 4) && min($box) >= 0 && $box[2] > 0 && $box[3] > 0;
$seenPhotos = [];
$previousYear = $index['start'];
$previousId = null;
foreach ($tour['stops'] as $stop) {
    $id = $stop['id'];
    checkEureka(!isset($visited[$id]) && !empty($stop['title']) && !empty($stop['text']) && !empty($stop['next']), "Repeated or incomplete tour stop $id");
    $visited[$id] = true;
    checkEureka(in_array($stop['year'], $years, true), "Unknown year for tour stop $id");
    // A look back must name the stop we just left, so a reorder cannot silently introduce one.
    $lookBack = $stop['year'] < $previousYear;
    checkEureka($lookBack === isset($stop['lookBackFrom']) && (!$lookBack || $stop['lookBackFrom'] === $previousId),
        "Unexpected change of direction in time at $id");
    $previousId = $id;
    $previousYear = $stop['year'];
    checkEureka(!empty($stop['sources']) && !array_diff($stop['sources'], array_keys($sources)), "Missing or unknown source for tour stop $id");
    // Something to look for needs a way to be shown it, and an answer.
    checkEureka(isset($stop['try']) === isset($stop['found']) && isset($stop['try']) === isset($stop['ring']), "Incomplete question at tour stop $id");
    $view = $views[$stop['photo'] ?? ''] ?? null;
    checkEureka($view && in_array($stop['year'], $view['years'], true), "No {$stop['year']} photograph for tour stop $id");
    checkEureka(empty($view['inside']) && !isset($seenPhotos[$view['id']]), "Indoor or repeated photograph at tour stop $id");
    $seenPhotos[$view['id']] = true;
    // Visitors can step away beside a street camera. A rooftop needs its own safe landing.
    if (isset($stop['place']) || !empty($view['elevated'])) {
        checkEureka(isset($tour['places'][$stop['place'] ?? '']), "Missing or unknown place for tour stop $id");
    }
    if (isset($stop['ring'])) {
        [$x, $y, $w, $h] = $view['print'] ?? [0, 0, 1, 1];
        $boxes = [$stop['ring']];
        if (isset($stop['loupe'])) {
            $boxes[] = [...$stop['loupe'], $stop['loupe'][2] * $stop['ring'][3] / $stop['ring'][2]];
        }
        foreach ($boxes as $box) {
            checkEureka($fits($box) && $box[0] >= $x && $box[1] >= $y
                && $box[0] + $box[2] <= $x + $w && $box[1] + $box[3] <= $y + $h, "Ring or loupe outside the print at tour stop $id");
        }
    }
}
foreach ($views as $id => $view) {
    checkEureka(!empty($view['inside']) || isset($seenPhotos[$id]), "The tour misses the $id photograph");
}
$order = array_keys($seenPhotos);
foreach ($tour['crossings'] as $crossing) {
    [$a, $b] = $crossing['between'];
    checkEureka(isset($seenPhotos[$a], $seenPhotos[$b]) && abs(array_search($a, $order) - array_search($b, $order)) === 1
        && (!isset($crossing['midpoint']) || numbers($crossing['midpoint'], 2))
        && (!isset($crossing['rise']) || (is_numeric($crossing['rise']) && $crossing['rise'] >= 0))
        && (!isset($crossing['seconds']) || (is_numeric($crossing['seconds']) && $crossing['seconds'] > 0))
        && is_bool($crossing['cruise'] ?? false)
        && numbers([$crossing['bearing'], $crossing['pitch']], 2) && abs($crossing['pitch']) < 90, "Invalid tour crossing between $a and $b");
}
echo 'Checked Eureka surveys, ' . count($places) . ' place histories, ' . count($views) . " viewpoints, $posed people posed for them and " . count($visited) . " tour stops.\n";
