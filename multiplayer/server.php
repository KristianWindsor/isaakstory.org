<?php
// Lets the visitors of /eureka/ see each other ride and knock over the same buildings. A page connects over a WebSocket
// and says which year it shows. Whoever rides there reports a place about ten times a second, along with the buildings
// that are flying about because of them, and everyone else in that year is told.
//
//     php multiplayer/server.php localhost:9000
//
// Nobody has a name. A ride is a random number, a kind, a color and a place. It is forgotten when it ends, its
// buildings go home, and nothing is written down. The service knows nothing of physics. It only decides whose a
// building is when two riders hit it. docs/eureka.md describes the messages and docs/deployment.md the deployment.

const PATH = '/eureka/live';
const VISITORS = 200;  // pages at once. stream_select can't watch more than about 1,000 connections
const RIDES = 16;      // in one year, so that a phone can draw them all
const LOOSE = 120;     // buildings knocked loose in one year, so that a phone can draw them too
const HOUSES = 2000;   // more than any year has
const MESSAGE = 8192;  // bytes in the longest message a page may send
const TICK = .04;      // seconds between two rounds of news
const SILENCE = 4;     // seconds until a ride that isn't reported any more is over
const PATIENCE = 40;   // seconds until a page that says nothing at all has gone. It speaks up every 15

function now(): float
{
    return hrtime(true) / 1e9;
}

/** One WebSocket frame, a text unless `kind` says otherwise. */
function frame(string $data, int $kind = 1): string
{
    $length = strlen($data);
    $size = $length < 126 ? chr($length) : ($length < 65536 ? "\x7e" . pack('n', $length) : "\x7f" . pack('J', $length));
    return chr(0x80 | $kind) . $size . $data;
}

/** Are these numbers, and none of them further from zero than its limit? Everyone else's page draws them. */
function within(array $numbers, array $limits): bool
{
    foreach ($limits as $i => $most) {
        $number = $numbers[$i];
        if (!is_int($number) && !is_float($number) || abs($number) > $most) {
            return false;
        }
    }
    return true;
}

/**
 * Is this a ride as the page describes one: kind, color, time, east, south, heading, speed, steering, height above
 * the ground and somersaults so far? Too much steering gives a horse a very long neck.
 */
function isRide(mixed $ride): bool
{
    if (!is_array($ride) || !array_is_list($ride) || count($ride) !== 10) {
        return false;
    }
    [$kind, $color, $time] = $ride;
    return within(array_slice($ride, 3), [20000, 20000, 4, 400, 1, 200, 100000]) && is_string($kind) && preg_match('/^[a-z0-9]{1,12}$/D', $kind)
        && is_int($color) && $color >= 0 && $color <= 0xffffff
        && is_int($time) && $time >= 0 && $time < 2 ** 40;
}

/** Is this a loose building: its number, its center (east, up and south), its rotation as a quaternion and its velocity? */
function isHouse(mixed $house): bool
{
    return is_array($house) && array_is_list($house) && count($house) === 11
        && is_int($house[0]) && $house[0] >= 0 && $house[0] < HOUSES
        && within(array_slice($house, 1), [20000, 20000, 20000, 1, 1, 1, 1, 400, 400, 400]);
}

/** The buildings of one year that somebody has knocked loose. Every other building stands where it belongs. */
final class Town
{
    /** Counts how often a building has changed hands. */
    public int $at = 0;
    /** @var array<int, int> whose each loose building is, as the number of the visitor */
    public array $owners = [];
    /** @var array<int, array> where each loose building is */
    public array $places = [];
    /** @var array<int, string> the same with the time of the ride, ready to be sent */
    public array $reports = [];
    /** @var array<int, int> when each building last changed hands, or went home, as told by `at` */
    public array $changed = [];
    /** @var array<int, int> and which visitor did it. 0 stands for the service */
    public array $by = [];
}

/** One open page. */
final class Visitor
{
    public string $in = '';       // what has arrived and isn't read yet
    public string $out = '';      // what is still to be sent
    public string $message = '';  // a message that comes in several frames
    public bool $open = false;    // has the WebSocket been set up?
    public bool $leaving = false; // hang up once everything is sent
    public ?int $year = null;
    public ?array $ride = null;   // its number, then what isRide() describes
    public bool $refused = false; // is the year too full for this one's ride?
    public float $reported = 0;
    public float $heard;
    public float $credit = 100;   // frames it may still send. It earns 20 a second

    /** @param resource $socket */
    public function __construct(public readonly int $id, public readonly mixed $socket)
    {
        $this->heard = now();
    }

    public function say(string $json): void
    {
        $this->out .= frame($json);
    }

    public function dismiss(int $code): void
    {
        $this->out .= frame(pack('n', $code), 8);
        $this->leaving = true;
    }
}

final class Server
{
    /** @var array<int, Visitor> */
    private array $visitors = [];
    /** For each year, the visitors whose rides have moved, the numbers of the rides that are over with their riders,
     *  the buildings that have changed hands and those that have moved. */
    private array $news = [];
    /** @var array<int, Town> by year, as long as anyone is there */
    private array $towns = [];

    /** @param resource $door */
    public function __construct(private readonly mixed $door)
    {
    }

    public function run(): never
    {
        $told = $swept = now();
        while (true) {
            $read = [$this->door];
            $write = [];
            foreach ($this->visitors as $id => $visitor) {
                if (!$visitor->leaving) {
                    $read[$id] = $visitor->socket;
                }
                if ($visitor->out !== '') {
                    $write[$id] = $visitor->socket;
                }
            }
            $wait = $this->news ? max(0, $told + TICK - now()) : 1;
            $none = null;
            if (@stream_select($read, $write, $none, 0, (int) ($wait * 1e6)) === false) {
                usleep(10_000); // interrupted by a signal
                continue;
            }
            foreach ($read as $id => $socket) {
                $socket === $this->door ? $this->admit() : $this->read($this->visitors[$id]);
            }
            $this->sweep(now() - $swept);
            $swept = now();
            if ($this->news && $swept >= $told + TICK) {
                $this->tell();
                $told = $swept;
            }
            foreach ($this->visitors as $visitor) {
                $this->send($visitor);
            }
        }
    }

    private function admit(): void
    {
        $socket = @stream_socket_accept($this->door, 0);
        if (!$socket) {
            return;
        }
        if (count($this->visitors) >= VISITORS * 2) {
            fclose($socket);
            return;
        }
        stream_set_blocking($socket, false);
        $id = get_resource_id($socket);
        $this->visitors[$id] = new Visitor($id, $socket);
    }

    private function drop(Visitor $visitor): void
    {
        $this->leave($visitor);
        unset($this->visitors[$visitor->id]);
        fclose($visitor->socket);
    }

    private function read(Visitor $visitor): void
    {
        $data = @fread($visitor->socket, 8192);
        if ($data === '' || $data === false) {
            if (feof($visitor->socket)) {
                $this->drop($visitor);
            }
            return;
        }
        $visitor->heard = now();
        $visitor->in .= $data;
        if (!$visitor->open) {
            $this->greet($visitor);
        }
        while ($visitor->open && !$visitor->leaving && $this->unpack($visitor));
    }

    private function send(Visitor $visitor): void
    {
        if ($visitor->out !== '') {
            $sent = @fwrite($visitor->socket, $visitor->out);
            if ($sent === false) {
                $this->drop($visitor);
                return;
            }
            $visitor->out = substr($visitor->out, $sent);
        }
        if ($visitor->leaving && $visitor->out === '') {
            $this->drop($visitor);
        }
    }

    /** Hang up on whoever has gone quiet or can't keep up. */
    private function sweep(float $elapsed): void
    {
        foreach ($this->visitors as $visitor) {
            $visitor->credit = min(100, $visitor->credit + 20 * $elapsed);
            $quiet = now() - $visitor->heard;
            if ($quiet > ($visitor->open && !$visitor->leaving ? PATIENCE : 10) || strlen($visitor->out) > 65536) {
                $this->drop($visitor);
            } elseif ($visitor->ride && now() - $visitor->reported > SILENCE) {
                $this->dismount($visitor, false);
            }
        }
    }

    /** Answer the HTTP request that opens a WebSocket. The health check asks for / and gets a plain reply. */
    private function greet(Visitor $visitor): void
    {
        $end = strpos($visitor->in, "\r\n\r\n");
        if ($end === false) {
            if (strlen($visitor->in) > 16384) {
                $this->drop($visitor);
            }
            return;
        }
        $lines = explode("\r\n", substr($visitor->in, 0, $end));
        $visitor->in = substr($visitor->in, $end + 4);
        [$method, $path] = explode(' ', array_shift($lines)) + ['', ''];
        $headers = [];
        foreach ($lines as $line) {
            [$name, $value] = explode(':', $line, 2) + ['', ''];
            $headers[strtolower($name)] = trim($value);
        }
        $header = fn($name) => $headers[$name] ?? '';
        $key = $header('sec-websocket-key');
        // Only the site's own pages may connect. The port is ignored, because a local preview uses two.
        $host = parse_url('//' . $header('host'), PHP_URL_HOST);
        $origin = parse_url($header('origin'), PHP_URL_HOST);

        $status = match (true) {
            $path === '/' => '200 OK',
            $path !== PATH => '404 Not Found',
            $method !== 'GET' || strtolower($header('upgrade')) !== 'websocket' || $header('sec-websocket-version') !== '13'
                || strlen(base64_decode($key)) !== 16 => '400 Bad Request',
            !$host || $origin !== $host => '403 Forbidden',
            count(array_filter($this->visitors, fn($other) => $other->open)) >= VISITORS => '503 Service Unavailable',
            default => null,
        };
        if ($status) {
            $visitor->out = "HTTP/1.1 $status\r\nConnection: close\r\nContent-Length: 0\r\n\r\n";
            $visitor->leaving = true;
            return;
        }
        $accept = base64_encode(sha1($key . '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', true));
        $visitor->out = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            . "Sec-WebSocket-Accept: $accept\r\n\r\n";
        $visitor->open = true;
    }

    /** Take one frame off what has arrived. False if none is complete. */
    private function unpack(Visitor $visitor): bool
    {
        $in = $visitor->in;
        if (strlen($in) < 2) {
            return false;
        }
        [$first, $second] = [ord($in[0]), ord($in[1])];
        [$last, $kind, $length, $start] = [$first & 128, $first & 15, $second & 127, 2];
        if ($length === 126 && strlen($in) >= 4) {
            [$length, $start] = [unpack('n', $in, 2)[1], 4];
        } elseif ($length === 126) {
            return false;
        } elseif ($length === 127) {
            $length = PHP_INT_MAX;
        }
        if (!($second & 128) || $first & 0x70 || $kind > 7 && (!$last || $length > 125)) {
            $visitor->dismiss(1002); // not masked, or not a frame at all
            return false;
        }
        if ($length > MESSAGE) {
            $visitor->dismiss(1009);
            return false;
        }
        $end = $start + 4 + $length;
        if (strlen($in) < $end) {
            return false;
        }
        $data = substr($in, $start + 4, $length) ^ str_repeat(substr($in, $start, 4), intdiv($length, 4) + 1);
        $visitor->in = substr($in, $end);

        if (--$visitor->credit < 0) {
            $visitor->dismiss(1008);
        } elseif ($kind === 8) {
            $visitor->dismiss(1000);
        } elseif ($kind === 9) {
            $visitor->out .= frame($data, 10);
        } elseif ($kind < 2) {
            $visitor->message .= $data;
            if (strlen($visitor->message) > MESSAGE) {
                $visitor->dismiss(1009);
            } elseif ($last) {
                [$message, $visitor->message] = [$visitor->message, ''];
                $this->hear($visitor, $message);
            }
        } elseif ($kind !== 10) {
            $visitor->dismiss(1003);
        }
        return true;
    }

    /**
     * What a page says: {"year": 1913}, {"ride": [...], "at": 7, "loose": [[...], ...]}, {"reset": true} to put the
     * rider's own buildings back or, on foot again, {"ride": null}. Ignore the rest.
     */
    private function hear(Visitor $visitor, string $message): void
    {
        $said = json_decode($message, true, 4);
        if (!is_array($said)) {
            return;
        }
        if (is_int($said['year'] ?? null)) {
            $this->visit($visitor, $said['year']);
        }
        if (($said['reset'] ?? null) === true && $visitor->ride) {
            $this->restore($visitor, true);
        }
        if (isRide($said['ride'] ?? null)) {
            $this->ride($visitor, $said['ride']);
            if ($visitor->ride && is_int($said['at'] ?? null) && $said['at'] >= 0 && is_array($said['loose'] ?? null)) {
                foreach ($said['loose'] as $house) {
                    if (isHouse($house)) {
                        $this->loosen($visitor, $house, $said['at']);
                    }
                }
            }
        } elseif (array_key_exists('ride', $said) && $said['ride'] === null) {
            $this->dismount($visitor);
        }
    }

    /**
     * Go to a year and hear which buildings are loose there. A page that stays says the year again and again, and the
     * answer shows that the line still works.
     */
    private function visit(Visitor $visitor, int $year): void
    {
        if ($visitor->year === $year) {
            $visitor->say(json_encode(['year' => $year]));
            return;
        }
        $this->leave($visitor);
        $this->tell(); // what has just happened is part of the answer. Hearing it again afterwards would undo what the page does next
        $visitor->year = $year;
        $town = $this->towns[$year] ??= new Town();
        $hands = [];
        foreach ($town->owners as $house => $owner) {
            $hands[] = [$house, $this->visitors[$owner]->ride[0]];
        }
        $visitor->say($this->compose($year, ['start' => $town->at], ['hands' => array_map(json_encode(...), $hands), 'loose' => $town->reports]));
    }

    /** Leave a year for another one, or for good. */
    private function leave(Visitor $visitor): void
    {
        $this->dismount($visitor);
        $year = $visitor->year;
        $visitor->year = null;
        if ($year !== null && !array_filter($this->visitors, fn($other) => $other->year === $year)) {
            unset($this->towns[$year], $this->news[$year]);
        }
    }

    private function ride(Visitor $visitor, array $ride): void
    {
        if ($visitor->year === null) {
            return;
        }
        if (!$visitor->ride && count($this->riders($visitor->year)) >= RIDES) {
            if (!$visitor->refused) {
                $visitor->say(json_encode(['year' => $visitor->year, 'full' => true]));
            }
            $visitor->refused = true;
            return;
        }
        $visitor->refused = false;
        $visitor->ride = [$visitor->ride[0] ?? random_int(1, 2 ** 48), ...$ride];
        $visitor->reported = now();
        $this->news[$visitor->year]['moved'][$visitor->id] = $visitor;
    }

    /** The ride is over, and its buildings go home. Does the rider know? */
    private function dismount(Visitor $visitor, bool $knows = true): void
    {
        if ($visitor->ride) {
            $this->restore($visitor, $knows);
            $this->news[$visitor->year]['gone'][$visitor->ride[0]] = $visitor->id;
            unset($this->news[$visitor->year]['moved'][$visitor->id]);
            $visitor->ride = null;
        }
    }

    /**
     * Take down where a building is that this visitor has knocked loose. If it is somebody else's, or still stands, it
     * becomes this visitor's. But `at` tells what the page had heard when it said so. If the building has changed hands
     * since, somebody was quicker, and the page is about to hear that.
     */
    private function loosen(Visitor $visitor, array $report, int $at): void
    {
        $town = $this->towns[$visitor->year];
        $house = $report[0];
        $owner = $town->owners[$house] ?? null;
        if ($owner !== $visitor->id) {
            $late = $at < ($town->changed[$house] ?? 0) && $town->by[$house] !== $visitor->id;
            if ($late || $owner === null && count($town->owners) >= LOOSE) {
                return;
            }
            $town->owners[$house] = $visitor->id;
            $this->change($visitor->year, $house, $visitor->id);
        }
        // The time is that of the ride, which was reported along with it. Pages repeat now and then where a building lies,
        // in case it was refused at first. Nobody else needs to hear that again.
        $place = array_slice($report, 1);
        if ($owner === $visitor->id && ($town->places[$house] ?? null) === $place) {
            return;
        }
        $town->places[$house] = $place;
        $town->reports[$house] = json_encode([$house, $visitor->ride[3], ...$place]);
        $this->news[$visitor->year]['loose'][$house] = true;
    }

    /** Put back whatever this visitor has knocked loose. The page has done so already if it `knows`. */
    private function restore(Visitor $visitor, bool $knows): void
    {
        $town = $this->towns[$visitor->year];
        foreach (array_keys($town->owners, $visitor->id, true) as $house) {
            unset($town->owners[$house], $town->places[$house], $town->reports[$house], $this->news[$visitor->year]['loose'][$house]);
            $this->change($visitor->year, $house, $knows ? $visitor->id : 0);
        }
    }

    /** A building has changed hands or gone home. Everyone is told, except whoever did it. */
    private function change(int $year, int $house, int $by): void
    {
        $town = $this->towns[$year];
        $town->changed[$house] = ++$town->at;
        $town->by[$house] = $by;
        $this->news[$year]['hands'][$house] = true;
    }

    /** @return array<int, Visitor> */
    private function riders(int $year): array
    {
        return array_filter($this->visitors, fn($visitor) => $visitor->ride && $visitor->year === $year);
    }

    /** One message, from numbers and from lists of what is JSON already. An empty list is left out. */
    private function compose(int $year, array $numbers, array $lists): string
    {
        $json = '{"year":' . $year;
        foreach ($numbers as $name => $number) {
            $json .= ",\"$name\":$number";
        }
        foreach (array_filter($lists) as $name => $list) {
            $json .= ",\"$name\":[" . implode(',', $list) . ']';
        }
        return $json . '}';
    }

    /** Tell each year what has changed there. Nobody hears about their own ride, or of what they have done themselves. */
    private function tell(): void
    {
        foreach ($this->news as $year => $news) {
            $town = $this->towns[$year];
            $rides = array_map(fn($visitor) => json_encode($visitor->ride), $news['moved'] ?? []);
            $hands = $loose = [];
            foreach ($news['hands'] ?? [] as $house => $_) {
                $owner = $town->owners[$house] ?? null;
                $hands[$house] = json_encode([$house, $owner ? $this->visitors[$owner]->ride[0] : 0]);
            }
            foreach ($news['loose'] ?? [] as $house => $_) {
                $loose[$house] = $town->reports[$house];
            }
            foreach ($this->visitors as $id => $visitor) {
                if ($visitor->year !== $year) {
                    continue;
                }
                $lists = [
                    'rides' => array_diff_key($rides, [$id => true]),
                    'gone' => array_keys(array_diff($news['gone'] ?? [], [$id])),
                    'hands' => array_filter($hands, fn($house) => $town->by[$house] !== $id, ARRAY_FILTER_USE_KEY),
                    'loose' => array_filter($loose, fn($house) => $town->owners[$house] !== $id, ARRAY_FILTER_USE_KEY),
                ];
                if (array_filter($lists)) {
                    $visitor->say($this->compose($year, $lists['hands'] ? ['at' => $town->at] : [], $lists));
                }
            }
        }
        $this->news = [];
    }
}

$address = $argv[1] ?? 'localhost:9000';
$options = stream_context_create(['socket' => ['backlog' => 128, 'tcp_nodelay' => true]]);
$door = @stream_socket_server("tcp://$address", $code, $error, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $options);
if (!$door) {
    fwrite(STDERR, "Can't listen on $address: $error\n");
    exit(1);
}
stream_set_blocking($door, false);
echo 'Listening on ' . stream_socket_get_name($door, false) . "\n";
(new Server($door))->run();
