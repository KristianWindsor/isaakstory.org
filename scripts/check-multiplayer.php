<?php
// Start the service that lets the visitors of /eureka/ see each other ride, and talk to it as their browsers would.
// scripts/check-multiplayer.mjs tests the page's side.
chdir(dirname(__DIR__));

$service = proc_open([PHP_BINARY, 'multiplayer/server.php', '127.0.0.1:0'], [1 => ['pipe', 'w'], 2 => STDERR], $pipes);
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

/** Open a page that shows this year. */
function open(int $year): mixed
{
    [$socket, $head] = request('/eureka/live', BROWSER);
    // The example of RFC 6455, section 1.3
    check(str_starts_with($head, 'HTTP/1.1 101 ') && str_contains($head, "\r\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo="), "No WebSocket: $head");
    say($socket, ['year' => $year]);
    check(hear($socket) === ['year' => $year], "The service must answer for $year");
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

$car = fn(int $time = 0, float $east = 0) => ['auto', 0x995435, $time, $east, 13.5, -1.5708, 56, -.25];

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
check($news === ['year' => 1913, 'rides' => [[$id, ...$car(1000, 10.25)]], 'gone' => []] && $id > 0, 'The phone sees the laptop: ' . json_encode($news));
say($phone, ['ride' => ['saddle', 0x75422c, 5, -3, 4, 0, 0, 0]]);
$news = hear($laptop);
check(array_slice($news['rides'][0], 1) === ['saddle', 0x75422c, 5, -3, 4, 0, 0, 0] && $news['rides'][0][0] !== $id, 'The laptop sees the phone');
say($laptop, ['ride' => $car(1100, 15.5)]);
$news = hear($phone);
check($news['rides'] === [[$id, ...$car(1100, 15.5)]], 'A ride keeps its number while it lasts');
check(!hear($elsewhere, .2) && !hear($laptop, .1), 'Nobody hears of another year or of their own ride');

// Someone who comes later hears of a ride with its next report. Getting off, changing the year, leaving and vanishing all end it.
$late = open(1913);
say($laptop, ['ride' => $car(1200, 20.5)]);
check(hear($late)['rides'] === [[$id, ...$car(1200, 20.5)]] && hear($phone)['rides'][0][0] === $id, 'Whoever comes later hears the same');
say($laptop, ['ride' => null]);
check(hear($phone) === ['year' => 1913, 'rides' => [], 'gone' => [$id]] && hear($late)['gone'] === [$id], 'Getting off ends the ride');
say($laptop, ['ride' => $car(2000)]);
$again = hear($phone)['rides'][0][0];
check($again !== $id && hear($late)['rides'][0][0] === $again, 'The next ride has another number');
say($laptop, ['year' => 1921]);
check(hear($laptop) === ['year' => 1921] && hear($phone)['gone'] === [$again] && hear($late)['gone'] === [$again], 'Changing the year ends the ride');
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
        array_replace($car(), [4 => '4']), array_replace($car(), [5 => null]), array_replace($car(), [7 => [1]]),
    ]),
    '{"ride":["auto",1,1,1e999,0,0,0,0]}',
];
$guest = open(1898);
foreach ($bad as $message) {
    say($guest, $message);
    check(!hear($watcher, .03) && !hear($guest, 0), "Ignore $message");
}
$flat_out = ['k5', 0, 7, -5280.5, 5280, 3.1416, 198.25, 1];
say($guest, ['ride' => $flat_out]);
check(array_slice(hear($watcher)['rides'][0], 1) === $flat_out, 'and hear what comes after it');

// What no browser would send ends the connection
$broken = [
    [1002, "\x81\x02hi"], // not masked
    [1002, masked('hi', 0xc1)], // an extension that nobody agreed on
    [1002, masked(str_repeat('.', 126), 0x89)], // a ping that is too long
    [1003, masked('hi', 0x82)], // not text
    [1009, masked(str_repeat(' ', 513))],
    [1009, masked(str_repeat(' ', 300), 0x01) . masked(str_repeat(' ', 300), 0x80)],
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

check(proc_get_status($service)['running'], 'The service is still up');
echo "Checked the multiplayer service: connections, years, disconnects and broken input.\n";
