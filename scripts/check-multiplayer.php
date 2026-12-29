<?php
// Start the service that lets the visitors of /eureka/ see each other ride and crash, and talk to it as their browsers would.
// scripts/check-multiplayer.mjs tests the page's side.
chdir(dirname(__DIR__));

$service = proc_open([PHP_BINARY, 'multiplayer/server.php', '127.0.0.1:0'], [1 => ['pipe', 'w'], 2 => $complaints = tmpfile()], $pipes);
register_shutdown_function(fn() => proc_terminate($service, 9));
$address = trim(substr((string) fgets($pipes[1]), strlen('Listening on ')));
check((bool) preg_match('/^127\.0\.0\.1:\d+$/', $address), 'The service must start and say where it listens');

function check(bool $ok, string $message): void
{
    if (!$ok) {
        throw new RuntimeException($message);
    }
}

/** Send an HTTP request and return the connection and the head of the answer. */
function request(string $path, array $headers): array
{
    global $address;
    $socket = stream_socket_client("tcp://$address", $code, $error, 5) ?: throw new RuntimeException($error);
    stream_set_timeout($socket, 5);
    $lines = array_map(fn($name, $value) => "$name: $value\r\n", array_keys($headers), $headers);
    fwrite($socket, "GET $path HTTP/1.1\r\n" . implode('', $lines) . "\r\n");
    return [$socket, (string) stream_get_line($socket, 9999, "\r\n\r\n")];
}

const BROWSER = [
    'Host' => 'isaakstory.org', 'Origin' => 'https://isaakstory.org', 'Connection' => 'Upgrade', 'Upgrade' => 'websocket',
    'Sec-WebSocket-Version' => '13', 'Sec-WebSocket-Key' => 'dGhlIHNhbXBsZSBub25jZQ==',
];

/** Open a page that shows this year. `$loose` gets what the service says of the buildings there. */
function open(int $year, ?array &$loose = null): mixed
{
    [$socket, $head] = request('/eureka/live', BROWSER);
    // The example of RFC 6455, section 1.3
    check(str_starts_with($head, 'HTTP/1.1 101 ') && str_contains($head, "\r\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo="), "No WebSocket: $head");
    say($socket, ['year' => $year]);
    $loose = hear($socket);
    check($loose['year'] === $year && is_int($loose['start']), "The service must answer for $year");
    return $socket;
}

/** A frame as a browser sends it, masked. */
function masked(string $data, int $first = 0x81): string
{
    $length = strlen($data);
    $mask = random_bytes(4);
    return chr($first) . ($length < 126 ? chr(0x80 | $length) : "\xfe" . pack('n', $length)) . $mask
        . ($data ^ substr(str_repeat($mask, intdiv($length, 4) + 1), 0, $length));
}

function say(mixed $socket, mixed $message): void
{
    fwrite($socket, masked(is_string($message) ? $message : json_encode($message)));
}

/** The next frame as [kind, data], or null if nothing comes in time. */
function next_frame(mixed $socket, float $seconds = 2): ?array
{
    $read = [$socket];
    $none = null;
    if (!stream_select($read, $none, $none, 0, (int) ($seconds * 1e6))) {
        return null;
    }
    $head = stream_get_contents($socket, 2);
    if (strlen($head) < 2) {
        return [-1, '']; // the connection is closed
    }
    check(!(ord($head[1]) & 0x80), 'A server must not mask its frames');
    $length = ord($head[1]) < 126 ? ord($head[1]) : unpack('n', stream_get_contents($socket, 2))[1];
    return [ord($head[0]) & 15, $length ? stream_get_contents($socket, $length) : ''];
}

function hear(mixed $socket, float $seconds = 2): ?array
{
    $frame = next_frame($socket, $seconds);
    check(!$frame || $frame[0] === 1, 'Text expected: ' . json_encode($frame && $frame[0] === 8 ? unpack('n', $frame[1]) : $frame));
    return $frame ? json_decode($frame[1], true, 9, JSON_THROW_ON_ERROR) : null;
}

/** Was this page hung up on, and for this reason? */
function dismissed(mixed $socket, int $code): bool
{
    while (($frame = next_frame($socket)) && $frame[0] === 1);
    return $frame === [8, pack('n', $code)] && next_frame($socket) === [-1, ''];
}

$car = fn(int $time = 0, float $east = 0) => ['auto', 0x995435, $time, $east, 13.5, -1.5708, 56, -.25, 0, 0];

// Who may connect
$ways = [
    ['200 OK', '/', []], // Kubernetes asks whether the service is well
    ['404 Not Found', '/eureka/', BROWSER],
    ['400 Bad Request', '/eureka/live', ['Host' => 'isaakstory.org']],
    ['400 Bad Request', '/eureka/live', ['Upgrade' => 'h2c'] + BROWSER],
    ['400 Bad Request', '/eureka/live', ['Sec-WebSocket-Key' => 'short'] + BROWSER],
    ['403 Forbidden', '/eureka/live', ['Origin' => 'https://example.com'] + BROWSER],
    ['403 Forbidden', '/eureka/live', ['Origin' => 'null'] + BROWSER],
    ['403 Forbidden', '/eureka/live', array_diff_key(BROWSER, ['Origin' => ''])],
    ['101 Switching Protocols', '/eureka/live', ['Host' => 'localhost:9000', 'Origin' => 'http://localhost:8000'] + BROWSER],
];
foreach ($ways as [$status, $path, $headers]) {
    [, $head] = request($path, $headers);
    check(str_starts_with($head, "HTTP/1.1 $status\r\n"), "$status expected for $path: $head");
}

// Two visitors see each other, but not themselves. Someone in another year sees neither.
$laptop = open(1913);
$phone = open(1913);
$elsewhere = open(1921);
say($laptop, ['ride' => $car(1000, 10.25)]);
$news = hear($phone);
[$id] = $news['rides'][0];
check($news === ['year' => 1913, 'rides' => [[$id, ...$car(1000, 10.25)]]] && $id > 0, 'The phone sees the laptop: ' . json_encode($news));
say($phone, ['ride' => ['saddle', 0x75422c, 5, -3, 4, 0, 0, 0, 2.5, 0]]);
$news = hear($laptop);
check(array_slice($news['rides'][0], 1) === ['saddle', 0x75422c, 5, -3, 4, 0, 0, 0, 2.5, 0] && $news['rides'][0][0] !== $id, 'The laptop sees the phone');
say($laptop, ['ride' => $car(1100, 15.5)]);
$news = hear($phone);
check($news['rides'] === [[$id, ...$car(1100, 15.5)]], 'A ride keeps its number while it lasts');
check(!hear($elsewhere, .2) && !hear($laptop, .1), 'Nobody hears of another year or of their own ride');

// Someone who comes later hears of a ride with its next report. Getting off, changing the year, leaving and vanishing all end it.
$late = open(1913);
say($laptop, ['ride' => $car(1200, 20.5)]);
check(hear($late)['rides'] === [[$id, ...$car(1200, 20.5)]] && hear($phone)['rides'][0][0] === $id, 'Whoever comes later hears the same');
say($laptop, ['ride' => null]);
check(hear($phone) === ['year' => 1913, 'gone' => [$id]] && hear($late)['gone'] === [$id], 'Getting off ends the ride');
say($laptop, ['ride' => $car(2000)]);
$again = hear($phone)['rides'][0][0];
check($again !== $id && hear($late)['rides'][0][0] === $again, 'The next ride has another number');
say($laptop, ['year' => 1921]);
check(hear($laptop) === ['year' => 1921, 'start' => 0] && hear($phone)['gone'] === [$again] && hear($late)['gone'] === [$again], 'Changing the year ends the ride');
say($laptop, ['ride' => $car(3000)]);
$there = hear($elsewhere);
check($there['year'] === 1921 && count($there['rides']) === 1 && !hear($phone, .2), 'The ride goes on in the other year only');
fwrite($laptop, masked(pack('n', 1001), 0x88)); // a browser says goodbye like this
check(hear($elsewhere)['gone'] === [$there['rides'][0][0]] && dismissed($laptop, 1000), 'Closing the page ends the ride');
fclose($phone);
check(count(hear($late)['gone']) === 1, 'So does a lost connection');

// A page whose network has gone never says goodbye
$lost = open(1904);
$watcher = open(1904);
say($lost, ['ride' => $car()]);
check(count(hear($watcher)['rides']) === 1 && !hear($watcher, 3), 'A ride may miss a few reports');
check(count(hear($watcher)['gone']) === 1, 'A ride that is no longer reported ends');
say($lost, ['ride' => $car(9000)]);
check(count(hear($watcher)['rides']) === 1, 'and comes back with the next report');

// Several frames may come at once, and one in pieces
$rider = open(1898);
$watcher = open(1898);
$frame = masked(json_encode(['ride' => $car(1)]));
fwrite($rider, substr($frame, 0, 5));
check(!hear($watcher, .1), 'Wait for the rest of a frame');
fwrite($rider, substr($frame, 5) . masked('{"ride":', 0x01) . masked('ping', 0x89) . masked(json_encode($car(2)) . '}', 0x80));
check(next_frame($rider) === [10, 'ping'], 'Answer a ping, even amid a message');
$news = hear($watcher);
check(($news['rides'][0][3] === 2 || hear($watcher)['rides'][0][3] === 2), 'Join the parts of a message');

// Anything else a page might say is ignored, and nobody else hears of it
$bad = [
    'nonsense', '[]', '7', 'null', '{"year":"1898"}', str_repeat('[', 200), "\"\xff\"",
    ...array_map(fn($ride) => json_encode(['ride' => $ride]), [
        [], 'auto', array_slice($car(), 1), [...$car(), 1], ['auto' => 1], ['AUTO'] + $car(), ['<b>'] + $car(), [7] + $car(),
        array_replace($car(), [1 => -1]), array_replace($car(), [1 => 0x1000000]), array_replace($car(), [2 => 1.5]), array_replace($car(), [2 => -1]),
        array_replace($car(), [3 => 20001]), array_replace($car(), [4 => -20001]), array_replace($car(), [5 => 4.1]), array_replace($car(), [6 => 401]), array_replace($car(), [7 => -1.1]),
        array_replace($car(), [8 => 201]), array_replace($car(), [9 => 100001]), array_slice($car(), 0, 8), // as an older page says it
        array_replace($car(), [4 => '4']), array_replace($car(), [5 => null]), array_replace($car(), [7 => [1]]),
    ]),
    '{"ride":["auto",1,1,1e999,0,0,0,0,0,0]}', '{"reset":1}', '{"loose":[[1,0,0,0,0,0,0,1,0,0,0]],"at":0}', // of nobody who rides
];
$guest = open(1898);
foreach ($bad as $message) {
    say($guest, $message);
    check(!hear($watcher, .03) && !hear($guest, 0), "Ignore $message");
}
$flat_out = ['k5', 0, 7, -5280.5, 5280, 3.1416, 198.25, 1, 15.5, 7.25];
say($guest, ['ride' => $flat_out]);
check(array_slice(hear($watcher)['rides'][0], 1) === $flat_out, 'and hear what comes after it');

// What no browser would send ends the connection
$broken = [
    [1002, "\x81\x02hi"], // not masked
    [1002, masked('hi', 0xc1)], // an extension that nobody agreed on
    [1002, masked(str_repeat('.', 126), 0x89)], // a ping that is too long
    [1003, masked('hi', 0x82)], // not text
    [1009, masked(str_repeat(' ', 8193))],
    [1009, masked(str_repeat(' ', 5000), 0x01) . masked(str_repeat(' ', 5000), 0x80)],
    [1009, "\x81\xff" . str_repeat("\x7f", 12)], // says that it's enormous
    [1008, str_repeat(masked('{}'), 150)], // a flood
];
foreach ($broken as $i => [$code, $bytes]) {
    $page = open(1893);
    fwrite($page, $bytes);
    check(dismissed($page, $code), "Hang up with $code on broken page $i");
}

// A year holds 16 rides. The next one to ask gets in once somebody leaves.
$watcher = open(2026);
$riders = array_map(fn() => open(2026), range(0, 16));
foreach ($riders as $i => $rider) {
    say($rider, ['ride' => $car($i)]);
    usleep(2000);
}
$there = [];
while ($news = hear($watcher, .3)) {
    $there += array_column($news['rides'], 0, 3); // the number of each ride, by its time
}
check(array_keys($there) === range(0, 15), 'Sixteen rides expected: ' . json_encode($there));
fclose($riders[0]);
check(hear($watcher)['gone'] === [$there[0]], 'One of them leaves');
say($riders[16], ['ride' => $car(99)]);
check(hear($watcher)['rides'][0][3] === 99, 'and the last one gets in');

// ---- Buildings ----------------------------------------------------------------------------------------------------

/** A building somewhere along the way, as a page reports it. */
$house = fn(int $number, float $east = 0) => [$number, $east, 41.5, -12.25, .5, .5, -.5, .5, 60.5, -32, 0];
/** The same as the others hear it, with the time of the ride. */
$told = fn(int $time, array $house) => json_decode(json_encode([$house[0], $time, ...array_slice($house, 1)]));
/** Report a ride and its buildings. `$at` is what the page has heard of. */
$crash = fn(mixed $page, int $time, int $at, array ...$houses) => say($page, ['ride' => $car($time), 'at' => $at, 'loose' => $houses]);
/** What a page hears of buildings until it has been quiet for a moment: who has each, its last report and the last `at`. */
function buildings(mixed $page): array
{
    $hands = $loose = [];
    $at = null;
    while ($news = hear($page, .1)) {
        foreach ($news['hands'] ?? [] as [$number, $owner]) {
            $hands[$number] = $owner;
        }
        foreach ($news['loose'] ?? [] as $report) {
            $loose[$report[0]] = $report;
        }
        check(isset($news['at']) === isset($news['hands']), 'Say how far the news goes whenever a building changes hands, and only then');
        $at = $news['at'] ?? $at;
    }
    return [$hands, $loose, $at];
}

// One rider knocks two buildings loose. Everyone else hears whose they are and where, also whoever comes later.
[$ann, $ben, $eve] = [open(1913, $empty), open(1913), open(1913)];
check(array_keys($empty) === ['year', 'start'], 'Nothing is loose at first');
[$first] = [$empty['start']];
$crash($ann, 100, $first, $house(0), $house(550, 7.5));
$news = hear($ben);
$a = $news['rides'][0][0];
check($news['hands'] === [[0, $a], [550, $a]] && $news['at'] === $first + 2 && $news['loose'] === [$told(100, $house(0)), $told(100, $house(550, 7.5))], 'Two buildings are loose: ' . json_encode($news));
[$hands, $loose, $at] = buildings($eve);
check($hands === [0 => $a, 550 => $a] && !buildings($ann)[0], 'Everyone hears of it except whoever did it');
$crash($ann, 200, $first, $house(0, 9));
check(buildings($ben) === [[], [0 => $told(200, $house(0, 9))], null] && buildings($eve)[1], 'Afterwards only of what moves');
$late = open(1913, $there);
check($there === ['year' => 1913, 'start' => $at, 'hands' => [[0, $a], [550, $a]], 'loose' => [$told(200, $house(0, 9)), $told(100, $house(550, 7.5))]], 'Whoever comes later hears of all of them: ' . json_encode($there));
say($late, ['year' => 1913]);
check(hear($late) === ['year' => 1913], 'but only once');

// Another rider hits one of them. Whoever says so first has it, and what the last owner still says no longer counts.
$crash($ben, 50, $at, $house(0, 20));
$news = hear($ann);
$b = $news['rides'][0][0];
check($news['hands'] === [[0, $b]] && $news['at'] === $at + 1 && $news['loose'] === [$told(50, $house(0, 20))], 'It changes hands: ' . json_encode($news));
[$hands, $loose, $at] = buildings($eve);
check($hands === [0 => $b] && !buildings($ben)[0], 'Everyone else hears so too');
$crash($ann, 300, $at - 1, $house(0, 10), $house(550, 8)); // said before the news arrived
[$hands, $loose] = buildings($eve);
check(!$hands && array_keys($loose) === [550], 'Ann has been too late');
$crash($eve, 10, $at - 1, $house(0, 30));
check(!buildings($ben)[0] && !buildings($ann)[0], 'and so has Eve, who had not heard of it either');
$crash($ann, 400, $at, $house(0, 11));
[$hands, $loose, $at] = buildings($ben);
check($hands === [0 => $a] && $loose[0] === $told(400, $house(0, 11)), 'Now that she knows, she can hit it again');
buildings($eve);

// Resetting the town puts back one's own buildings, and one can knock them over again at once.
$crash($ben, 60, $at, $house(7));
buildings($ann);
buildings($eve);
say($ann, ['reset' => true]);
check(buildings($ben)[0] === [0 => 0, 550 => 0] && buildings($eve)[0] === [0 => 0, 550 => 0] && !buildings($ann)[0], 'Two go home and one stays');
$crash($eve, 20, $at, $house(0));
check(!buildings($ben)[0], 'Nobody can hit a building that has gone home without having heard so');
$crash($ann, 500, $at, $house(0));
check(buildings($ben)[0] === [0 => $a] && buildings($eve)[0] === [0 => $a], 'except for whoever sent it there');

// Getting off, changing the year, leaving and vanishing do the same.
say($ann, ['ride' => null]);
check(buildings($ben)[0] === [0 => 0], 'Getting off');
$crash($ben, 70, 999, $house(8));
fclose($ben);
check(buildings($ann)[0] == [7 => 0, 8 => 0], 'A lost connection');
buildings($eve);
$crash($ann, 600, 999, $house(9));
$crash($ann, 700, 999, $house(9, 1));
buildings($eve);
say($ann, ['year' => 1921]);
check(buildings($eve)[0] === [9 => 0], 'Another year');
$gone = open(1904);
$watcher = open(1904);
$crash($gone, 1, 0, $house(3));
check(count(buildings($watcher)[0]) === 1 && buildings($watcher) === [[], [], null], 'A building lies still');
usleep(4_200_000);
check(buildings($watcher)[0] === [3 => 0] && buildings($gone)[0] === [3 => 0], 'If a page falls silent, it hears that its buildings are gone as well');

// A page may be back on a new line just as the service notices that the old one is gone. It hears how things stand after
// that, and not once more afterwards that its buildings have gone home.
$watcher = open(1898);
foreach (range(1, 8) as $try) {
    $old = open(1898);
    $crash($old, 1, 999999, $house(6));
    buildings($watcher);
    [$new] = request('/eureka/live', BROWSER);
    say($watcher, ['ride' => $car($try)]); // The service has just told of this, so it saves up what comes next.
    usleep(5000);
    fclose($old);
    usleep(1000 * $try);
    say($new, ['year' => 1898]);
    $start = hear($new);
    if (!isset($start['hands'])) {
        check(!buildings($new)[0], 'What has gone home before the start is news no more');
    }
    fclose($new);
    buildings($watcher);
}

// Where a building lies is repeated now and then. Nobody else hears that again.
$ann = open(1898);
$crash($ann, 1, 999999, $house(6));
buildings($watcher);
$crash($ann, 5000, 999999, $house(6));
check(buildings($watcher)[1] === [], 'A repeated report is no news');
$crash($ann, 5100, 999999, $house(6, 1));
check(count(buildings($watcher)[1]) === 1, 'but a new one is');
array_map(fclose(...), [$ann, $watcher]);

// A seventeenth rider hears once that the year is full, and has a place as soon as there is one.
$riders = array_map(fn() => open(1909), range(1, 16));
foreach ($riders as $rider) {
    say($rider, ['ride' => $car()]);
}
usleep(100_000);
$last = open(1909);
$full = 0;
foreach (range(1, 3) as $_) {
    $crash($last, 1, 999999, $house(1));
}
while ($news = hear($last, .2)) {
    $full += isset($news['full']);
}
check($full === 1, "Being told $full times that the year is full");
fclose(array_pop($riders));
usleep(100_000);
$crash($last, 2, 999999, $house(1));
check(count(buildings($riders[0])[0]) === 1, 'There is room again');
array_map(fclose(...), [...$riders, $last]);

// Nobody can report nonsense, or more than a phone can draw.
$rogue = open(1893);
$watcher = open(1893);
$bad = [[], 'house', [1], array_slice($house(1), 1), [...$house(1), 0], ['1'] + $house(1), [-1] + $house(1), [2000] + $house(1), [1.5] + $house(1),
    array_replace($house(1), [1 => 20001]), array_replace($house(1), [2 => null]), array_replace($house(1), [4 => 1.01]), array_replace($house(1), [8 => 401]), array_replace($house(1), [10 => '0'])];
say($rogue, ['ride' => $car(), 'at' => 0, 'loose' => [...$bad, $house(4)]]);
check(buildings($watcher)[0] !== [] && count(buildings($watcher)[0]) === 0, 'One building among the nonsense');
foreach ([['at' => null], ['at' => '0'], ['at' => -1], ['loose' => 7], ['loose' => null]] as $wrong) {
    say($rogue, $wrong + ['ride' => $car(), 'at' => 0, 'loose' => [$house(5)]]);
    check(!buildings($watcher)[0], 'Ignore ' . json_encode($wrong));
}
foreach ([0, 50, 100] as $from) {
    say($rogue, ['ride' => $car(), 'at' => 0, 'loose' => array_map($house, range($from, $from + 49))]);
}
$late = open(1893, $there);
usleep(100_000);
fclose($late);
$late = open(1893, $there);
check(count($there['hands']) === 120 && count($there['loose']) === 120, 'A town has 120 loose buildings at most: ' . count($there['hands']));
say($rogue, ['ride' => $car(), 'at' => 0, 'loose' => [$house(4, 5)]]);
check(!isset(buildings($late)[0][4]), 'which can still move');

// When the last visitor has left, the town is whole again.
array_map(fclose(...), [$rogue, $watcher, $late]);
usleep(100_000);
open(1893, $there);
check($there === ['year' => 1893, 'start' => 0], 'An empty town is forgotten');

check(proc_get_status($service)['running'], 'The service is still up');
rewind($complaints);
check(($said = stream_get_contents($complaints)) === '', "It has nothing to complain about: $said");
echo "Checked the multiplayer service: connections, years, buildings, disconnects and broken input.\n";
