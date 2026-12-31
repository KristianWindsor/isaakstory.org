<?php
// Validate the border map's data, then check who ruled well-known places in known years.
chdir(dirname(__DIR__));

function checkBorders(bool $ok, string $message): void {
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

function borderData(string $name): array {
    return json_decode(file_get_contents("website/borders/data/$name.json"), true, 512, JSON_THROW_ON_ERROR);
}

// Years must rise, and start no later than the first year needed
function checkYears(array $list, string $what, int $first = 2000): void {
    $years = array_column($list, 0);
    $sorted = array_unique($years);
    sort($sorted);
    checkBorders($years !== [] && $years === $sorted && $years[0] <= $first, "Years out of order: $what");
}

function inYear(array $list, int $year): string {
    $value = '';
    foreach ($list as [$from, $v]) {
        if ($from <= $year) {
            $value = $v;
        }
    }
    return $value;
}

$map = borderData('map');
$story = borderData('story');

// Arcs are lists of steps in tenths of a kilometer. A negative number in a ring means ~number, drawn backward.
$arcs = [];
foreach ($map['arcs'] as $i => $steps) {
    checkBorders(count($steps) >= 4 && count($steps) % 2 === 0, "Arc $i is too short");
    $x = $y = 0;
    foreach (array_chunk($steps, 2) as [$dx, $dy]) {
        $arcs[$i][] = [$x += $dx, $y += $dy];
    }
}
checkBorders(count($map['sides']) === 2 * count($arcs), 'Every arc needs a region on each side, or -1');

$shapes = [];
$firstUse = [];
$uses = 0;
foreach ($map['regions'] as $n => $region) {
    foreach ($region['r'] as $ring) {
        $points = [];
        foreach ($ring as $i) {
            $arc = $i < 0 ? array_reverse($arcs[~$i]) : $arcs[$i];
            checkBorders($map['sides'][$i < 0 ? 2 * ~$i + 1 : 2 * $i] === $n, "Region $n isn't on the listed side of arc $i");
            $uses++;
            checkBorders($points === [] || end($points) === $arc[0], "Region $n has a gap in its outline");
            array_push($points, ...$arc);
        }
        checkBorders($points[0] === end($points), "Region $n has an open outline");
        $shapes[$n][] = $points;
    }
    $rulers = array_chunk($region['h'], 3);
    checkYears($rulers, "region $n", 0);
    foreach ($rulers as [$from, $unit, $territory]) {
        checkBorders($unit >= -1 && $unit < count($map['units']) && $territory >= -1 && $territory < count($map['territories']), "Region $n has an unknown ruler");
        $firstUse[$unit] = min($firstUse[$unit] ?? 300, $from);
    }
}
checkBorders($uses === count(array_filter($map['sides'], fn($n) => $n >= 0)), 'An arc is missing from the outline of a region beside it');
$states = array_column($map['units'], 0);
unset($firstUse[-1]);
foreach ($firstUse as $i => $from) {
    [$own, $title, $by] = $map['units'][$i];
    checkBorders($by === 0 || in_array($by, $states, true), "Unknown occupier or overlord: $by");
    checkBorders($title || inYear($story['names'][$own] ?? [], 1700 + $from) !== '', "No name for $own in " . 1700 + $from);
}

foreach ($story['names'] as $own => $names) {
    checkYears($names, "names of $own");
}
foreach ($story['countries'] as $country) {
    checkYears($country['titles'], $country['name'], 1700);
    checkYears($country['rulers'], 'rulers of ' . $country['name']);
}
$years = array_column($story['events'], 'year');
checkYears(array_map(fn($y) => [$y], $years), 'events', 1700);
checkBorders(end($years) === 2026, 'The last event should be in 2026');
foreach ($story['events'] as $event) {
    checkBorders(trim($event['title']) !== '' && trim($event['text']) !== '', "Missing text for {$event['year']}");
}

// The projection in website/borders/js/geo.js, in tenths of a kilometer with y pointing up
function project(float $lon, float $lat): array {
    $e2 = 0.00669437999014;
    $e = sqrt($e2);
    $q = fn($s) => (1 - $e2) * ($s / (1 - $e2 * $s * $s) - log((1 - $e * $s) / (1 + $e * $s)) / (2 * $e));
    $rq = 6378.137 * sqrt($q(1) / 2);
    $lat0 = deg2rad(52);
    $b1 = asin($q(sin($lat0)) / $q(1));
    $d = 6378.137 * cos($lat0) / sqrt(1 - $e2 * sin($lat0) ** 2) / ($rq * cos($b1));
    $b = asin($q(sin(deg2rad($lat))) / $q(1));
    $l = deg2rad($lon - 20);
    $r = $rq * sqrt(2 / (1 + sin($b1) * sin($b) + cos($b1) * cos($b) * cos($l)));
    return [10 * $r * $d * cos($b) * sin($l), 10 * $r / $d * (cos($b1) * sin($b) - sin($b1) * cos($b) * cos($l))];
}

function regionAt(float $lon, float $lat): ?int {
    global $shapes;
    [$x, $y] = project($lon, $lat);
    foreach ($shapes as $n => $rings) {
        $inside = false;
        foreach ($rings as $ring) {
            for ($i = 1; $i < count($ring); $i++) {
                [[$x0, $y0], [$x1, $y1]] = [$ring[$i - 1], $ring[$i]];
                if ($y0 > $y !== $y1 > $y && $x < $x0 + ($y - $y0) / ($y1 - $y0) * ($x1 - $x0)) {
                    $inside = !$inside;
                }
            }
        }
        if ($inside) {
            return $n;
        }
    }
    return null;
}

// Who held a region on 31 December, such as "Kingdom of Poland < ru" when Russia was in control
function rulerOf(int $region, int $year): string {
    global $map, $story;
    foreach (array_chunk($map['regions'][$region]['h'], 3) as [$from, $unit]) {
        if ($from <= $year - 1700) {
            $current = $map['units'][$unit] ?? ['', '', 0];
        }
    }
    [$own, $title, $by] = $current;
    return ($title ?: inYear($story['names'][$own] ?? [], $year)) . ($by ? " < $by" : '');
}

$expected = [
    'Pabianice' => [1792 => 'Poland–Lithuania', 1793 => 'Kingdom of Prussia', 1806 => 'Kingdom of Prussia < fr', 1807 => 'Duchy of Warsaw',
        1813 => 'Duchy of Warsaw < ru', 1815 => 'Kingdom of Poland < ru', 1867 => 'Russian Empire', 1914 => 'Russian Empire < de',
        1916 => 'Kingdom of Poland < de', 1918 => 'Poland', 1939 => 'Poland < de', 1945 => 'Poland'],
    'Kulm' => [1805 => 'Ottoman Empire', 1806 => 'Ottoman Empire < ru', 1812 => 'Russian Empire', 1856 => 'Russian Empire', 1918 => 'Romania',
        1940 => 'Soviet Union', 1941 => 'Romania', 1944 => 'Soviet Union', 1991 => 'Ukraine', 2026 => 'Ukraine'],
    'Sofiental' => [1805 => 'Ottoman Empire', 1812 => 'Russian Empire', 1856 => 'Russian Empire', 1918 => 'Romania', 1944 => 'Soviet Union', 1991 => 'Ukraine', 2026 => 'Ukraine'],
    'Izmail' => [1812 => 'Russian Empire', 1856 => 'Principality of Moldavia < tr', 1878 => 'Russian Empire', 1918 => 'Romania'],
    'Chișinău' => [1805 => 'Principality of Moldavia < tr', 1812 => 'Russian Empire', 1918 => 'Romania', 1940 => 'Soviet Union', 1991 => 'Moldova'],
    'Odesa' => [1791 => 'Ottoman Empire', 1792 => 'Russian Empire', 1941 => 'Soviet Union < ro', 1991 => 'Ukraine'],
    'Kaliningrad' => [1700 => 'Brandenburg-Prussia', 1701 => 'Kingdom of Prussia', 1758 => 'Kingdom of Prussia < ru', 1762 => 'Kingdom of Prussia',
        1871 => 'German Empire', 1945 => 'Soviet Union', 1991 => 'Russia'],
    'Gdańsk' => [1792 => 'Poland–Lithuania', 1793 => 'Kingdom of Prussia', 1807 => 'Free City of Danzig', 1814 => 'Kingdom of Prussia',
        1920 => 'Free City of Danzig', 1939 => 'Danzig < de', 1945 => 'Poland'],
    'Poznań' => [1792 => 'Poland–Lithuania', 1793 => 'Kingdom of Prussia', 1807 => 'Duchy of Warsaw', 1815 => 'Kingdom of Prussia', 1918 => 'Germany', 1919 => 'Germany < pl', 1920 => 'Poland'],
    'Toruń' => [1772 => 'Poland–Lithuania', 1793 => 'Kingdom of Prussia', 1807 => 'Duchy of Warsaw', 1815 => 'Kingdom of Prussia', 1920 => 'Poland'],
    'Szczecin' => [1719 => 'Sweden', 1720 => 'Kingdom of Prussia', 1945 => 'Poland'],
    'Wrocław' => [1741 => 'Habsburg Monarchy', 1742 => 'Kingdom of Prussia', 1945 => 'Poland'],
    'Warsaw' => [1794 => 'Poland–Lithuania', 1795 => 'Kingdom of Prussia', 1807 => 'Duchy of Warsaw', 1815 => 'Kingdom of Poland < ru', 1915 => 'Russian Empire < de', 1918 => 'Poland', 1944 => 'Poland < de', 1945 => 'Poland'],
    'Cracow' => [1794 => 'Poland–Lithuania', 1795 => 'Habsburg Monarchy', 1809 => 'Duchy of Warsaw', 1815 => 'Free City of Cracow', 1846 => 'Austrian Empire', 1918 => 'Poland'],
    'Lublin' => [1795 => 'Habsburg Monarchy', 1809 => 'Duchy of Warsaw', 1815 => 'Kingdom of Poland < ru', 1944 => 'Poland < ru'],
    'Białystok' => [1795 => 'Kingdom of Prussia', 1807 => 'Russian Empire', 1920 => 'Poland', 1939 => 'Poland < ru', 1945 => 'Poland'],
    'Lviv' => [1771 => 'Poland–Lithuania', 1772 => 'Habsburg Monarchy', 1914 => 'Austria-Hungary < ru', 1922 => 'Poland', 1939 => 'Poland < ru', 1945 => 'Soviet Union', 1991 => 'Ukraine'],
    'Vilnius' => [1794 => 'Poland–Lithuania', 1795 => 'Russian Empire', 1922 => 'Poland', 1939 => 'Lithuania', 1940 => 'Soviet Union', 1991 => 'Lithuania'],
    'Minsk' => [1792 => 'Poland–Lithuania', 1793 => 'Russian Empire', 1941 => 'Soviet Union < de', 1991 => 'Belarus'],
    'Riga' => [1709 => 'Sweden', 1710 => 'Sweden < ru', 1721 => 'Russian Empire', 1920 => 'Latvia', 1940 => 'Soviet Union', 1991 => 'Latvia'],
    'Saint Petersburg' => [1700 => 'Sweden', 1703 => 'Sweden < ru', 1721 => 'Russian Empire'],
    'Belgrade' => [1717 => 'Ottoman Empire', 1718 => 'Habsburg Monarchy', 1739 => 'Ottoman Empire', 2000 => 'Yugoslavia (Serbia and Montenegro)',
        2003 => 'Serbia and Montenegro', 2006 => 'Serbia'],
    // Since 2000, from the dated sources in the research notes
    'Podgorica' => [2005 => 'Serbia and Montenegro', 2006 => 'Montenegro'],
    'Pristina' => [2007 => 'Serbia', 2008 => 'Kosovo'],
    'Sukhumi' => [2007 => 'Georgia', 2008 => 'Georgia < ru'],
    'Tskhinvali' => [2007 => 'Georgia', 2008 => 'Georgia < ru'],
    'Simferopol' => [2013 => 'Ukraine', 2014 => 'Ukraine < ru', 2026 => 'Ukraine < ru'],
    'Sevastopol' => [2013 => 'Ukraine', 2014 => 'Ukraine < ru'],
    'Donetsk' => [2013 => 'Ukraine', 2014 => 'Ukraine < ru', 2026 => 'Ukraine < ru'],
    'Debaltseve' => [2014 => 'Ukraine', 2015 => 'Ukraine < ru'],
    'Mariupol' => [2021 => 'Ukraine', 2022 => 'Ukraine < ru'],
    'Melitopol' => [2021 => 'Ukraine', 2022 => 'Ukraine < ru'],
    'Kherson' => [2022 => 'Ukraine', 2026 => 'Ukraine'],
    'Kharkiv' => [2022 => 'Ukraine', 2026 => 'Ukraine'],
    'Zaporizhzhia' => [2026 => 'Ukraine'],
    'Bakhmut' => [2022 => 'Ukraine', 2023 => 'Ukraine < ru'],
    'Avdiivka' => [2023 => 'Ukraine', 2024 => 'Ukraine < ru'],
    'Pokrovsk' => [2024 => 'Ukraine', 2026 => 'Ukraine < ru'],
    'Sudzha' => [2023 => 'Russia', 2024 => 'Russia < ua', 2025 => 'Russia'],
    'Berlin' => [1700 => 'Brandenburg-Prussia', 1871 => 'German Empire', 1949 => 'East Germany', 1990 => 'Germany'],
    'Grudziądz' => [1771 => 'Poland–Lithuania', 1772 => 'Kingdom of Prussia', 1807 => 'Kingdom of Prussia', 1920 => 'Poland'],
    'Marijampolė' => [1795 => 'Kingdom of Prussia', 1807 => 'Duchy of Warsaw', 1918 => 'Lithuania (war of independence)', 1920 => 'Lithuania'],
    'Rîbnița' => [1792 => 'Poland–Lithuania', 1793 => 'Russian Empire', 1941 => 'Soviet Union < ro', 1991 => 'Moldova'],
    'Azov' => [1773 => 'Crimean Khanate < tr', 1774 => 'Russian Empire'],
    'Kubey' => [1856 => 'Russian Empire'],
    'Holytsia' => [1856 => 'Russian Empire'],
];
// Towns that the page doesn't name
$spots = [
    'Grudziądz' => ['lon' => 18.756, 'lat' => 53.488],
    'Marijampolė' => ['lon' => 23.35, 'lat' => 54.56],
    'Rîbnița' => ['lon' => 29.0, 'lat' => 47.77],
    'Azov' => ['lon' => 39.42, 'lat' => 47.11],
    'Kubey' => ['lon' => 28.7475, 'lat' => 45.7925],
    'Holytsia' => ['lon' => 28.9894, 'lat' => 45.7494],
    'Podgorica' => ['lon' => 19.26, 'lat' => 42.441],
    'Pristina' => ['lon' => 21.166, 'lat' => 42.663],
    'Sukhumi' => ['lon' => 40.99, 'lat' => 43.0],
    'Tskhinvali' => ['lon' => 43.964, 'lat' => 42.227],
    'Simferopol' => ['lon' => 34.1, 'lat' => 44.952],
    'Sevastopol' => ['lon' => 33.522, 'lat' => 44.6],
    'Debaltseve' => ['lon' => 38.3999, 'lat' => 48.3397],
    'Melitopol' => ['lon' => 35.365, 'lat' => 46.849],
    'Zaporizhzhia' => ['lon' => 35.139, 'lat' => 47.838],
    'Bakhmut' => ['lon' => 38.0, 'lat' => 48.595],
    'Avdiivka' => ['lon' => 37.752, 'lat' => 48.139],
    'Pokrovsk' => ['lon' => 37.181, 'lat' => 48.282],
    'Sudzha' => ['lon' => 35.2709, 'lat' => 51.1906],
];
$spots += array_column($story['places'], null, 'name');
$ids = array_column([...$story['places'], ...$story['cities']], 'id');
checkBorders(count($ids) === count($story['places']) + count($story['cities']) && $ids === array_unique($ids), 'Each place and city needs its own ID');
foreach ($story['cities'] as $city) {
    checkYears($city['names'], 'names of ' . end($city['names'])[1]);
    checkBorders(preg_match('/^[a-z]+$/D', $city['id']) === 1, "A city’s ID can hold only a to z: $city[id]");
    checkBorders(in_array($city['rank'], [1, 2, 3], true), 'A city needs a rank from 1 to 3');
    $spots[end($city['names'])[1]] = $city;
}
foreach ($spots as $name => ['lon' => $lon, 'lat' => $lat]) {
    $region = regionAt($lon, $lat);
    checkBorders($region !== null, "$name is outside the mapped land");
    foreach ($expected[$name] ?? [] as $year => $ruler) {
        $got = rulerOf($region, $year);
        checkBorders($got === $ruler, "$name in $year should be $ruler, not $got");
    }
}
checkBorders(array_diff_key($expected, $spots) === [], 'Unknown place in the list of rulers');

preg_match_all('~blob/main/([^"#]+)~', file_get_contents('website/borders/index.html'), $links);
foreach ($links[1] as $file) {
    checkBorders(is_file($file), "The page links to a missing file: $file");
}

// ---- world.json, the rest of the world, in the same form but in parts of a degree given by its unit. A side of -2
// is the date line or the pole, and -3 the edge of map.json
$world = borderData('world');
$worldArcs = [];
foreach ($world['arcs'] as $i => $steps) {
    checkBorders(count($steps) >= 4 && count($steps) % 2 === 0, "World arc $i is too short");
    $x = $y = 0;
    foreach (array_chunk($steps, 2) as [$dx, $dy]) {
        $worldArcs[$i][] = [$x += $dx, $y += $dy];
    }
}
checkBorders(count($world['sides']) === 2 * count($worldArcs), 'Every world arc needs a region on each side, or a negative number');
checkBorders(min($world['sides']) >= -3, 'Unknown kind of side in world.json');
checkBorders(in_array(-3, $world['sides'], true), 'world.json should meet map.json');
$worldShapes = [];
$uses = 0;
foreach ($world['regions'] as $n => $region) {
    checkBorders($region['r'] !== [], "World region $n has no outline");
    foreach ($region['r'] as $ring) {
        $points = [];
        foreach ($ring as $i) {
            $arc = $i < 0 ? array_reverse($worldArcs[~$i]) : $worldArcs[$i];
            checkBorders($world['sides'][$i < 0 ? 2 * ~$i + 1 : 2 * $i] === $n, "World region $n isn't on the listed side of arc $i");
            $uses++;
            checkBorders($points === [] || end($points) === $arc[0], "World region $n has a gap in its outline");
            array_push($points, ...$arc);
        }
        checkBorders($points[0] === end($points), "World region $n has an open outline");
        $worldShapes[$n][] = $points;
    }
    $rulers = array_chunk($region['h'], 3);
    checkYears($rulers, "world region $n", 0);
    foreach ($rulers as [$from, $unit, $territory]) {
        checkBorders($unit >= -1 && $unit < count($world['units']) && $territory >= -1 && $territory < count($world['territories']), "World region $n has an unknown ruler");
        if ($unit >= 0) {
            [$own, $title, $by] = $world['units'][$unit];
            checkBorders($title || inYear($story['names'][$own] ?? [], 1700 + $from) !== '', "No name for $own in " . 1700 + $from);
        }
    }
}
checkBorders($uses === count(array_filter($world['sides'], fn($n) => $n >= 0)), 'An arc is missing from the outline of a world region beside it');
checkBorders(str_contains($world['credit'], 'CC BY 4.0'), 'world.json needs its credit');

// The ruler of a place beyond Europe in a year, or with $province its American state or territory
function worldRulerAt(float $lon, float $lat, int $year, bool $province = false): ?string {
    global $world, $worldShapes, $story;
    [$x, $y] = [$lon * $world['unit'], $lat * $world['unit']];
    foreach ($worldShapes as $n => $rings) {
        $inside = false;
        foreach ($rings as $ring) {
            for ($i = 1; $i < count($ring); $i++) {
                [[$x0, $y0], [$x1, $y1]] = [$ring[$i - 1], $ring[$i]];
                if ($y0 > $y !== $y1 > $y && $x < $x0 + ($y - $y0) / ($y1 - $y0) * ($x1 - $x0)) {
                    $inside = !$inside;
                }
            }
        }
        if (!$inside) {
            continue;
        }
        $current = $territory = null;
        foreach (array_chunk($world['regions'][$n]['h'], 3) as [$from, $unit, $t]) {
            if ($from <= $year - 1700) {
                [$current, $territory] = [$world['units'][$unit] ?? null, $world['territories'][$t] ?? 'none'];
            }
        }
        if ($province) {
            return $territory;
        }
        if (!$current) {
            return 'no state';
        }
        [$own, $title, $by] = $current;
        return ($title ?: inYear($story['names'][$own] ?? [], $year)) . ($by ? " < $by" : '');
    }
    return null;
}

// Places beyond Europe, including the family's in Dakota, and places that test the build's repairs: Toronto and
// Buffalo lie where Cliopatria draws the Great Lakes, Tehran where it draws the Dutch East Indies in 1895-97, Wrangel
// Island beyond every outline, and Baghdad in "British Africa". Tokyo, Kabul, Manila, Cairo, Damascus and Baghdad
// were occupied for a few years, but the United States in 1776 and the Confederacy were no occupiers
$worldExpected = [
    'Eureka' => [-99.621, 45.77, [1890 => 'United States', 1935 => 'United States', 2026 => 'United States']],
    'Milltown Township' => [-97.827, 43.353, [1878 => 'United States']],
    'Yankton' => [-97.397, 42.871, [1878 => 'United States']],
    'New York' => [-74.0, 40.71, [1800 => 'United States']],
    'Toronto' => [-79.38, 43.66, [1900 => 'British Colonial Empire', 1950 => 'Canada']],
    'Buffalo' => [-78.86, 42.89, [1900 => 'United States']],
    'Tehran' => [51.39, 35.69, [1850 => 'Qajar Dynasty', 1896 => 'Qajar Dynasty']],
    'Tokyo' => [139.69, 35.69, [1800 => 'Tokugawa Shogunate', 1950 => 'Japan < us', 2000 => 'Japan']],
    'Kabul' => [69.17, 34.53, [1980 => 'Afghanistan < ru']],
    'Philadelphia' => [-75.16, 39.95, [1776 => 'United States']],
    'Little Rock' => [-92.29, 34.75, [1862 => 'United States < w-confederate-states-of-america', 1870 => 'United States']],
    'Santa Fe' => [-105.94, 35.69, [1840 => 'Centralist Republic of Mexico', 1848 => 'United States']],
    'Lubbock' => [-101.85, 33.58, [1862 => 'United States < w-confederate-states-of-america', 1866 => 'United States']],
    'Austin' => [-97.74, 30.27, [1864 => 'United States < w-confederate-states-of-america', 1865 => 'United States']],
    'Longyearbyen' => [15.63, 78.22, [1950 => 'Norway']],
    'Wrangel Island' => [-179.7, 71.2, [1950 => 'Soviet Union']],
    'Baghdad' => [44.4, 33.3, [1925 => 'British Empire', 1945 => 'Kingdom of Iraq < gb']],
    'Yakutsk' => [129.73, 62.03, [1800 => 'Russian Empire', 1950 => 'Soviet Union', 2000 => 'Russia']],
    'Anchorage' => [-149.9, 61.22, [1800 => 'Russian Empire', 1866 => 'Russian Empire', 1867 => 'United States']],
    'Delhi' => [77.21, 28.61, [1900 => 'British Raj', 1950 => 'India']],
    'Sydney' => [151.21, -33.87, [1700 => 'no state', 1950 => 'Australia']],
    'Kinshasa' => [15.31, -4.32, [1700 => 'no state', 1950 => 'Belgian Congo']],
    'Manila' => [121.0, 14.6, [1900 => 'United States', 1943 => 'United States < w-empire-of-japan', 1950 => 'Philippines']],
    'Cairo' => [31.24, 30.04, [1800 => 'Ottoman Empire < fr', 1810 => 'Ottoman Empire']],
    'Damascus' => [36.3, 33.5, [1835 => 'Ottoman Empire < w-muhammad-ali-dynasty', 1950 => 'Second Syrian Republic']],
];
foreach ($worldExpected as $name => [$lon, $lat, $rulers]) {
    foreach ($rulers as $year => $ruler) {
        $got = worldRulerAt($lon, $lat, $year);
        checkBorders($got === $ruler, "$name in $year should be $ruler, not " . ($got ?? 'outside the mapped land'));
    }
}
// American states and territories, from the treaties and laws that made them
$worldProvinces = [
    'Eureka' => [-99.621, 45.77, [1803 => 'Louisiana Purchase', 1850 => 'Minnesota Territory', 1861 => 'Dakota Territory', 1878 => 'Dakota Territory', 1890 => 'South Dakota']],
    'Milltown Township' => [-97.827, 43.353, [1878 => 'Dakota Territory', 1900 => 'South Dakota']],
    'Mercer County' => [-101.6, 47.385, [1890 => 'North Dakota']],
    'Santa Fe' => [-105.94, 35.69, [1850 => 'New Mexico Territory', 1920 => 'New Mexico']],
    'Denver' => [-104.99, 39.74, [1870 => 'Colorado Territory', 1880 => 'Colorado']],
    'Little Rock' => [-92.29, 34.75, [1862 => 'Arkansas']],
];
foreach ($worldProvinces as $name => [$lon, $lat, $provinces]) {
    foreach ($provinces as $year => $province) {
        $got = worldRulerAt($lon, $lat, $year, true);
        checkBorders($got === $province, "$name in $year should be in $province, not " . ($got ?? 'outside the mapped land'));
    }
}

echo count($map['regions']), ' regions in Europe and ', count($world['regions']), ' beyond, ', count($years), ' events and ',
    array_sum(array_map('count', $expected)) + array_sum(array_map(fn($p) => count($p[2]), $worldExpected))
    + array_sum(array_map(fn($p) => count($p[2]), $worldProvinces)), " known rulers checked\n";
